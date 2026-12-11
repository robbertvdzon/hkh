package nl.vdzon.hkh.workflowlog

import java.util.UUID
import nl.vdzon.hkh.auth.PreviewRuntimeConfig
import nl.vdzon.hkh.workflowlog.api.WorkflowLogIngestController
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.context.TestPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import org.testcontainers.postgresql.PostgreSQLContainer
import tools.jackson.databind.ObjectMapper

/** De beheerder zet een opdracht klaar, de workflow-app haalt hem op en meldt de afloop. Alleen een beheerder kan een opdracht geven. Elke test gebruikt een eigen bron. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = ["hkh.preview.enabled=true", "hkh.preview.marker=hkh-acceptance", "HKH_DATABASE_URL=jdbc:postgresql://database:5432/hkh"])
class WorkflowCommandApiIntegrationTest(
    @param:Autowired private val mockMvc: MockMvc,
    @param:Autowired private val mapper: ObjectMapper,
    @param:Autowired private val jdbc: JdbcTemplate,
) {
    private val key = WorkflowLogIngestController.INGEST_KEY_HEADER to WorkflowLogIngestController.INGEST_KEY
    private fun source() = "bron-${UUID.randomUUID()}"

    private fun give(source: String, command: String, arguments: Map<String, String> = emptyMap(), asAdmin: Boolean = true) = mockMvc.post("/api/admin/workflow-log/commands") {
        if (asAdmin) header(PreviewRuntimeConfig.ADMIN_HEADER, PreviewRuntimeConfig.ADMIN_HEADER_VALUE)
        contentType = MediaType.APPLICATION_JSON
        content = mapper.writeValueAsString(mapOf("source" to source, "command" to command, "arguments" to arguments))
    }

    private fun id(source: String, command: String, arguments: Map<String, String> = emptyMap()): String =
        mapper.readTree(give(source, command, arguments).andExpect { status { isCreated() } }.andReturn().response.contentAsString).path("id").asString()

    private fun list(source: String) = mockMvc.get("/api/admin/workflow-log/commands") { header(PreviewRuntimeConfig.ADMIN_HEADER, PreviewRuntimeConfig.ADMIN_HEADER_VALUE); param("source", source) }

    private fun open(source: String, withKey: Boolean = true) =
        mockMvc.get("/api/workflow-log/commands") { if (withKey) header(key.first, key.second); param("source", source); param("computer", "SERVER"); header("X-Forwarded-For", "203.0.113.71, 10.0.0.1") }

    private fun result(id: String, body: Map<String, Any?>, withKey: Boolean = true) = mockMvc.post("/api/workflow-log/commands/$id/result") {
        if (withKey) header(key.first, key.second); contentType = MediaType.APPLICATION_JSON; content = mapper.writeValueAsString(body)
    }

    @Test
    fun `een opdracht wordt opgehaald door de app en de afloop staat daarna bij beheer`() {
        val source = source()
        val id = id(source, "finish_flow", mapOf("user" to " Carla ", "collection" to "archief", "vreemd" to "x"))

        open(source, withKey = false).andExpect { status { isUnauthorized() } }
        open(source()).andExpect { jsonPath("$.length()") { value(0) } }
        open(source).andExpect {
            status { isOk() }
            jsonPath("$.length()") { value(1) }
            jsonPath("$[0].id") { value(id) }
            jsonPath("$[0].command") { value("FINISH_FLOW") }
            jsonPath("$[0].arguments.user") { value("Carla") }
            jsonPath("$[0].arguments.collection") { value("archief") }
            jsonPath("$[0].arguments.vreemd") { doesNotExist() }
        }
        list(source).andExpect { jsonPath("$[0].status") { value("OPEN") }; jsonPath("$[0].computer") { value("SERVER") } }

        result(id, mapOf("source" to source, "ok" to true, "message" to "klaar"), withKey = false).andExpect { status { isUnauthorized() } }
        result(id, mapOf("source" to source(), "ok" to true)).andExpect { status { isNotFound() } }
        result(id, mapOf("source" to source, "computer" to "SERVER", "ok" to true, "message" to "Back-up gemaakt")).andExpect { status { isNoContent() } }

        list(source).andExpect {
            jsonPath("$.length()") { value(1) }
            jsonPath("$[0].status") { value("DONE") }
            jsonPath("$[0].message") { value("Back-up gemaakt") }
        }
        open(source).andExpect { jsonPath("$.length()") { value(0) } }
        result(id, mapOf("source" to source, "ok" to false)).andExpect { status { isNotFound() } }
    }

    @Test
    fun `alleen een beheerder geeft een opdracht, en alleen een die bestaat`() {
        val source = source()
        // Zonder beheerder: in de test is er geen inlog ingericht, dus 503 in plaats van 401.
        give(source, "UPDATE", asAdmin = false).andExpect { status { isServiceUnavailable() } }
        give(source, "RUN_SCRIPT").andExpect { status { isBadRequest() } }
        give("", "UPDATE").andExpect { status { isBadRequest() } }
        give(source, "FINISH_FLOW").andExpect { status { isBadRequest() } }
        give(source, "UPDATE").andExpect { status { isCreated() } }
        // Dezelfde opdracht twee keer klaarzetten heeft geen zin.
        give(source, "UPDATE").andExpect { status { isBadRequest() } }
        open(source).andExpect { jsonPath("$.length()") { value(1) } }
    }

    @Test
    fun `een mislukte, een ingetrokken en een vervallen opdracht doen niets meer`() {
        val source = source()
        val failed = id(source, "UPDATE")
        result(failed, mapOf("source" to source, "ok" to false, "message" to "Er loopt nog een programma")).andExpect { status { isNoContent() } }

        val cancelled = id(source, "UPDATE")
        mockMvc.delete("/api/admin/workflow-log/commands/$cancelled").andExpect { status { isServiceUnavailable() } }
        mockMvc.delete("/api/admin/workflow-log/commands/$cancelled") { header(PreviewRuntimeConfig.ADMIN_HEADER, PreviewRuntimeConfig.ADMIN_HEADER_VALUE) }.andExpect { status { isNoContent() } }
        mockMvc.delete("/api/admin/workflow-log/commands/$cancelled") { header(PreviewRuntimeConfig.ADMIN_HEADER, PreviewRuntimeConfig.ADMIN_HEADER_VALUE) }.andExpect { status { isConflict() } }
        open(source).andExpect { jsonPath("$.length()") { value(0) } }

        val old = id(source, "UPDATE")
        jdbc.update("UPDATE workflow_command SET created_at = now() - interval '2 hours' WHERE id = ?", UUID.fromString(old))
        open(source).andExpect { jsonPath("$.length()") { value(0) } }
        list(source).andExpect {
            jsonPath("$.length()") { value(3) }
            jsonPath("$[?(@.id == '$failed')].status") { value("FAILED") }
            jsonPath("$[?(@.id == '$cancelled')].status") { value("CANCELLED") }
            jsonPath("$[?(@.id == '$old')].status") { value("CANCELLED") }
        }
    }

    companion object {
        @Container
        @ServiceConnection
        @JvmField
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }
}
