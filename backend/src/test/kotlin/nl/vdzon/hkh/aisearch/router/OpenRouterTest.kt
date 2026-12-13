package nl.vdzon.hkh.aisearch.router

import com.sun.net.httpserver.HttpServer
import java.net.InetSocketAddress
import java.net.URI
import java.util.UUID
import java.util.concurrent.Executors
import kotlin.test.*
import nl.vdzon.hkh.aisearch.*
import nl.vdzon.hkh.collection.CollectionItemRepository
import nl.vdzon.hkh.collection.CollectionSearchService
import nl.vdzon.hkh.requestlog.RequestLogService
import nl.vdzon.hkh.research.*
import org.flywaydb.core.Flyway
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable
import org.mockito.Mockito
import org.springframework.context.ApplicationEventPublisher
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.datasource.DataSourceTransactionManager
import org.springframework.jdbc.datasource.DriverManagerDataSource
import org.springframework.transaction.support.TransactionTemplate
import tools.jackson.module.kotlin.jacksonObjectMapper

class OpenRouterTest {
    @Test
    fun escapedArticle() {
        val run = Run("vraag", standard)
        run.sources = listOf(Source(1, "beeldbank/1", "titel", "", ""))
        run.article = "## Kop\n<script>bad</script> [1] [99]\nFoto [1]"
        assertFalse(markup(run, false).contains("<script>"))
        assertTrue(markup(run, true).contains("figure data-hkh-source"))
        assertFalse(markup(run, true).contains("[99]"))
        assertFails { RouterPolicy(weeklyUsd = -1.0).validate() }
    }

    // Only a disposable local PostgreSQL instance, in a unique schema. No provider credentials.
    @Test
    @EnabledIfEnvironmentVariable(named = "HKH_ROUTER_TEST_PORT", matches = "[0-9]+")
    fun archiveRoundTrip() {
        val schema = "router_" + UUID.randomUUID().toString().replace("-", "")
        val port = System.getenv("HKH_ROUTER_TEST_PORT")
        val ds =
            DriverManagerDataSource(
                "jdbc:postgresql://127.0.0.1:$port/postgres?currentSchema=$schema,public",
                "localtest",
                "",
            )
        val jdbc = JdbcTemplate(ds)
        val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
        try {
            Flyway.configure().dataSource(ds).schemas(schema).load().migrate()
            jdbc.update(
                """INSERT INTO collection_item(collection,ident,title,search_text,document_text,detail_url)
                VALUES ('artikelen','1','De kermis','De kermis in het dorp','De kermis werd in het dorp gehouden.','')"""
            )
            server.createContext("/") { exchange ->
                val data = mapper.readTree(exchange.requestBody)
                val instruction = data.path("messages").path(0).path("content").asText()
                val output =
                    when {
                        "Maak van de vervolgvraag" in instruction -> "Waar was de kermis?"
                        "archiefredacteur" in instruction ->
                            """{"bevindingen":[],"vervolgvragen":["Welke attracties waren er?"]}"""
                        "Bepaal vervolgstappen" in instruction -> """{"termen":[],"behoud":[1]}"""
                        "als archiefonderzoeker" in instruction ->
                            "1 | Kermis in het dorp. | De kermis werd in het dorp gehouden."
                        else -> "De kermis werd in het dorp gehouden. [1]"
                    }
                val bytes =
                    ("data: " +
                            mapper.writeValueAsString(
                                mapOf(
                                    "choices" to
                                        listOf(
                                            mapOf(
                                                "finish_reason" to "stop",
                                                "delta" to mapOf("content" to output),
                                            )
                                        ),
                                    "usage" to mapOf("cost" to 0.001),
                                )
                            ) +
                            "\n\n")
                        .toByteArray()
                exchange.sendResponseHeaders(200, bytes.size.toLong())
                exchange.responseBody.use { it.write(bytes) }
            }
            server.start()
            val json = jacksonObjectMapper()
            val repo = AiSearchRepository(jdbc, json)
            val budget =
                RouterBudget(jdbc, TransactionTemplate(DataSourceTransactionManager(ds)), json)
            budget.configure(RouterPolicy(ordinary = 2, deepening = 1), "test")
            val settings = AiModelSettings(jdbc, json, AiSearchProperties())
            settings.updateMethod(AiResearchMethod.OPENROUTER, "test")
            assertEquals(AiResearchMethod.OPENROUTER, settings.archiveMethod())
            assertEquals(AiResearchMethod.AGENT, settings.method())
            val router =
                object :
                    OpenRouterSearch(
                        jdbc,
                        repo,
                        AiAnswerRenderer(
                            CollectionSearchService(CollectionItemRepository(jdbc, json))
                        ),
                        KeywordSearchService(jdbc),
                        ResearchDocumentRepository(jdbc, json),
                        AiSearchProperties(enabled = true),
                        budget,
                        "fake",
                    ) {
                    override fun completionUri() =
                        URI.create("http://127.0.0.1:${server.address.port}/")
                }
            val user = AiSearchIdentity(visitorId = UUID.randomUUID().toString())
            fun ask(q: String, prev: AiSearchTurn? = null, deep: Boolean = false): AiSearchTurn {
                val turn = router.create(user, q, prev?.sessionId, prev?.id, deep)
                router.execute(turn) {}
                val done = repo.findTurn(turn.id)!!
                assertEquals(AiTurnStatus.SUCCEEDED, done.status, done.researchStats)
                assertEquals("1", done.sources.single().ident)
                assertEquals(1, done.suggestedFollowUps.size)
                return done
            }
            val runtime = Mockito.mock(AgentRuntimeClient::class.java)
            val service =
                AiSearchService(
                    repo,
                    runtime,
                    AiAnswerRenderer(CollectionSearchService(CollectionItemRepository(jdbc, json))),
                    AiSearchProperties(enabled = true),
                    ApplicationEventPublisher {},
                    Mockito.mock(ResearchPipelineService::class.java),
                    Mockito.mock(AdoPresentation::class.java),
                    settings,
                    json,
                    Mockito.mock(RequestLogService::class.java),
                    Mockito.mock(AiCapacityStore::class.java),
                    Mockito.mock(AiCapacityPhases::class.java),
                    router = router,
                )
            val first =
                try {
                    val session =
                        service.start(
                            user,
                            "Waar was de kermis?",
                            quickFirst = true,
                            includeArticle = true,
                        )
                    val id = session.turns.first().id
                    val end = System.nanoTime() + 10_000_000_000L
                    while (repo.hasActiveTurn(session.id) && System.nanoTime() < end) Thread.sleep(
                        25
                    )
                    assertEquals(
                        AiTurnStatus.SUCCEEDED,
                        service.get(user, session.id).turns.single().status,
                    )
                    Mockito.verifyNoInteractions(runtime)
                    repo.findTurn(id)!!
                } finally {
                    service.close()
                }
            val depth = ask(first.question, first, true)
            val next = ask("En waar precies?", depth)
            assertEquals(
                "gebruikers",
                mapper.readTree(next.researchStats!!).path("profile").asText(),
            )
            assertEquals(
                "budget",
                mapper.readTree(ask("Wat nog meer?", next).researchStats!!).path("profile").asText(),
            )
            assertFails { router.create(user, next.question, next.sessionId, next.id, true) }
            assertFails {
                router.create(
                    AiSearchIdentity(visitorId = UUID.randomUUID().toString()),
                    "Vraag",
                    first.sessionId,
                    first.id,
                )
            }
            assertEquals(
                4,
                jdbc.queryForObject("SELECT count(*) FROM ai_router_question", Int::class.java),
            )
            assertEquals(
                0,
                jdbc.queryForObject(
                    "SELECT count(*) FROM ai_router_charge WHERE NOT settled",
                    Int::class.java,
                ),
            )
            Executors.newFixedThreadPool(3).use { pool ->
                val holds = List(3) { pool.submit<UUID?> { budget.reserve(first.id, 10.0) } }
                assertEquals(2, holds.count { it.get() != null })
            }
            budget.configure(RouterPolicy(weeklyUsd = 0.0, free = 1), "test")
            val free = ask("Waar was de kermis?")
            val freeJobs = mapper.readTree(free.researchStats!!).path("jobs")
            assertTrue(
                freeJobs.size() > 1 && freeJobs.all { it.path("model").asText().endsWith(":free") }
            )
            assertFails { router.create(user, "Nog een vraag?") }
            assertFails { router.create(user, free.question, free.sessionId, free.id, true) }
            settings.updateMethod(AiResearchMethod.PIPELINE, "test")
            assertEquals(AiResearchMethod.PIPELINE, settings.archiveMethod())
        } finally {
            server.stop(0)
            jdbc.execute("DROP SCHEMA IF EXISTS $schema CASCADE")
        }
    }
}
