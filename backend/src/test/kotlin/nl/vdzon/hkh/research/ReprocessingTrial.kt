package nl.vdzon.hkh.research

import java.io.File
import java.util.zip.GZIPInputStream
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import tools.jackson.databind.ObjectMapper

/**
 * Handmatige proefopstelling voor de herverwerking, tegen een lokale kopie van de database
 * (HKH_DATABASE_URL, HKH_DATABASE_USER, HKH_DATABASE_PASSWORD). Draait alleen als HKH_PROEF_STAP
 * gezet is, dus nooit in de gewone testrun.
 *
 * - HKH_PROEF_STAP=migreer: start alleen de applicatie, zodat Flyway het schema bijwerkt.
 * - HKH_PROEF_STAP=lees-in: leest de bundel HKH_PROEF_BUNDEL in onder de naam HKH_PROEF_BRON.
 * - HKH_PROEF_STAP=zoek: voert de zoekacties uit HKH_PROEF_VRAGEN uit (JSON: lijst van
 *   {"id", "goal", "terms": [...]}) en schrijft per vraag de uitvoer van de zoekfunctie, zoals het
 *   model die krijgt, naar HKH_PROEF_UIT/<id>.txt, plus de rangorde naar rangorde.json.
 */
@SpringBootTest(properties = ["hkh.reprocessed-cards.enabled=false"])
@EnabledIfEnvironmentVariable(named = "HKH_PROEF_STAP", matches = ".+")
class ReprocessingTrial(
    @param:Autowired private val importer: ReprocessedCardImporter,
    @param:Autowired private val startup: ReprocessedCardStartup,
    @param:Autowired private val tool: ArchiveSearchTool,
    @param:Autowired private val objectMapper: ObjectMapper,
) {
    @Test
    fun run() {
        when (System.getenv("HKH_PROEF_STAP")) {
            "lees-in" -> {
                val bundle = File(System.getenv("HKH_PROEF_BUNDEL"))
                val outcome = GZIPInputStream(bundle.inputStream()).bufferedReader().use { reader ->
                    importer.import(System.getenv("HKH_PROEF_BRON") ?: "proef", reader.lineSequence().filter { it.isNotBlank() }.map(startup::parse))
                }
                println("PROEF ingelezen: $outcome")
            }
            "zoek" -> {
                val out = File(System.getenv("HKH_PROEF_UIT")).apply { mkdirs() }
                val use = QuickSources.DigestUse.valueOf(System.getenv("HKH_PROEF_SAMENVATTING") ?: "WITH_FRAGMENTS")
                val ranking = mutableMapOf<String, List<String>>()
                for (question in objectMapper.readTree(File(System.getenv("HKH_PROEF_VRAGEN")))) {
                    val id = question.path("id").asText()
                    val request = ToolSearchRequest(goal = question.path("goal").asText(), terms = (question.path("terms") as Iterable<tools.jackson.databind.JsonNode>).map { it.asText() })
                    val reply = tool.search(SearchToolSession(), request, use)
                    File(out, "$id.txt").writeText(reply.text)
                    ranking[id] = reply.found?.candidates.orEmpty().map { it.ref.toString() }
                }
                File(out, "rangorde.json").writeText(objectMapper.writeValueAsString(ranking))
                println("PROEF gezocht: ${ranking.size} vragen naar $out")
            }
        }
    }
}
