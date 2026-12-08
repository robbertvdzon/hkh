package nl.vdzon.hkh.aisearch.api

import java.time.Duration
import java.util.UUID
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import nl.vdzon.hkh.aisearch.AdoPresentation
import nl.vdzon.hkh.aisearch.AiSearchIdentity
import nl.vdzon.hkh.aisearch.AiSearchOwner
import nl.vdzon.hkh.aisearch.AiSearchRepository
import nl.vdzon.hkh.aisearch.AiSearchService
import nl.vdzon.hkh.aisearch.AiSourceRef
import nl.vdzon.hkh.aisearch.AiTurnStatus
import nl.vdzon.hkh.aisearch.RenderedAiAnswer
import nl.vdzon.hkh.auth.api.AuthApiIntegrationTest
import org.awaitility.Awaitility.await
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.Import
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import org.testcontainers.postgresql.PostgreSQLContainer
import tools.jackson.databind.ObjectMapper

@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties = ["hkh.auth.google-client-id=test-client", "hkh.auth.admin-allowed-emails=admin@example.com", "hkh.ai-search.runtime-token=", "hkh.ai-search.runtime-base-url=http://127.0.0.1:1"])
@AutoConfigureMockMvc
@Import(AuthApiIntegrationTest.FakeGoogle::class)
class AdoPresentationIntegrationTest(
    @param:Autowired private val mvc: MockMvc,
    @param:Autowired private val mapper: ObjectMapper,
    @param:Autowired private val jdbc: JdbcTemplate,
    @param:Autowired private val repository: AiSearchRepository,
    @param:Autowired private val search: AiSearchService,
    @param:Autowired private val demo: AdoPresentation,
) {
    @Test
    fun `only the administrator can enable the timed replay and disabling affects new questions`() {
        val token = mapper.readTree(mvc.post("/api/auth/google") {
            contentType = MediaType.APPLICATION_JSON
            content = """{"idToken":"admin-token"}"""
        }.andExpect { status { isOk() } }.andReturn().response.contentAsString).path("token").asText()
        val path = "/api/admin/ai-search/mock-request"
        fun toggle(on: Boolean) = mvc.put(path) {
            header("Authorization", "Bearer $token")
            contentType = MediaType.APPLICATION_JSON
            content = """{"enabled":$on}"""
        }
        fun role(value: String) = mvc.post("/api/auth/beheerrol") {
            header("Authorization", "Bearer $token")
            contentType = MediaType.APPLICATION_JSON
            content = """{"role":"$value"}"""
        }.andExpect { status { isNoContent() } }

        mvc.get(path).andExpect { status { isUnauthorized() } }
        assertFalse(demo.enabled())
        role("agenda")
        toggle(true).andExpect { status { isForbidden() } }
        role("admin")
        toggle(true).andExpect { status { isConflict() } }
        val original = repository.createSession(AiSearchOwner(visitorId = UUID.randomUUID().toString()))
        val quick = repository.createTurn(original, "ADO20")
        val ref = AiSourceRef("beeldbank", "42")
        repository.succeed(quick.id, RenderedAiAnswer("Kort", "<p>Kort</p>", null, listOf(ref), emptyList()))
        val article = repository.createTurn(original, "Uitwerking", expandsTurnId = quick.id)
        repository.succeed(article.id, RenderedAiAnswer("Artikel", "<p>Archieftekst</p>", null, listOf(ref), emptyList()))
        jdbc.update("""INSERT INTO ai_answer_share (answer_id, token, question, title, answer_html, sources)
            SELECT id, '507a974c-f199-42b7-8407-fa159a86d6f8', question, title, answer_html, sources FROM ai_search_turn WHERE id=?::uuid""", article.id)
        toggle(true).andExpect { status { isOk() }; jsonPath("$.enabled") { value(true) } }
        for (word in listOf("ADO", "ADO'20", "ADO’20", "ADO20")) assertTrue(demo.matches("Vertel over $word."))
        for (word in listOf("ado", "Ado", "SHADOW", "ADOS", "ADOX")) assertFalse(demo.matches("Vertel over $word."))
        val visitor = AiSearchIdentity(visitorId = UUID.randomUUID().toString())
        val cancelled = search.start(visitor, "ADO stoppen")
        search.cancel(visitor, cancelled.id)
        val session = search.start(visitor, "Wat weet je over ADO?")
        toggle(false).andExpect { status { isOk() } }
        assertFalse(demo.matches("ADO"))
        val states = mutableSetOf<String>()
        await().atMost(Duration.ofSeconds(22)).until {
            val first = repository.turns(session.id).first()
            first.liveActivity?.let(states::add)
            first.status == AiTurnStatus.SUCCEEDED
        }
        val first = repository.turns(session.id).first()
        assertTrue(states.size >= 3)
        assertEquals("<p>Kort</p>", first.answerHtml)
        assertTrue(Duration.between(first.createdAt, first.completedAt).toMillis() in 14_950..17_000)
        await().atMost(Duration.ofSeconds(82)).until {
            repository.turns(session.id).last().let { it.expandsTurnId == first.id && it.status == AiTurnStatus.SUCCEEDED }
        }
        val last = repository.turns(session.id).last()
        assertTrue(Duration.between(first.createdAt, last.completedAt).toMillis() in 89_950..93_000)
        assertEquals("<p>Archieftekst</p>", last.answerHtml)
        assertEquals(listOf(ref), last.sources)
        assertEquals(AiTurnStatus.CANCELLED, repository.turns(cancelled.id).single().status)
    }

    companion object {
        @Container @ServiceConnection @JvmField
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }
}
