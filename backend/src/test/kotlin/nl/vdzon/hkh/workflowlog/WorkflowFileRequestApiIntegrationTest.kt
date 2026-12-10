package nl.vdzon.hkh.workflowlog

import java.nio.file.Files
import java.security.MessageDigest
import java.util.UUID
import kotlin.random.Random
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import nl.vdzon.hkh.auth.PreviewRuntimeConfig
import nl.vdzon.hkh.workflowlog.api.WorkflowLogIngestController
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.context.TestPropertySource
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.delete
import org.springframework.test.web.servlet.get
import org.springframework.test.web.servlet.post
import org.springframework.test.web.servlet.put
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import org.testcontainers.postgresql.PostgreSQLContainer
import tools.jackson.databind.ObjectMapper

/** De beheerder vraagt een maplijst of bestanden op, de workflow-app haalt het verzoek op en levert af, en alleen de beheerder kan downloaden. Elke test gebruikt een eigen bron. */
@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = ["hkh.preview.enabled=true", "hkh.preview.marker=hkh-acceptance", "HKH_DATABASE_URL=jdbc:postgresql://database:5432/hkh"])
class WorkflowFileRequestApiIntegrationTest(
    @param:Autowired private val mockMvc: MockMvc,
    @param:Autowired private val mapper: ObjectMapper,
    @param:Autowired private val service: WorkflowFileRequestService,
) {
    private val key = WorkflowLogIngestController.INGEST_KEY_HEADER to WorkflowLogIngestController.INGEST_KEY
    private fun source() = "bron-${UUID.randomUUID()}"

    private fun create(source: String, kind: String, paths: List<String>, recursive: Boolean = false): String {
        val json = mockMvc.post("/api/admin/workflow-log/file-requests") {
            header(PreviewRuntimeConfig.ADMIN_HEADER, PreviewRuntimeConfig.ADMIN_HEADER_VALUE)
            contentType = MediaType.APPLICATION_JSON
            content = mapper.writeValueAsString(mapOf("source" to source, "kind" to kind, "paths" to paths, "recursive" to recursive, "reason" to "onderzoek"))
        }.andExpect { status { isCreated() } }.andReturn().response.contentAsString
        return mapper.readTree(json).path("id").asString()
    }

    private fun admin(path: String) = mockMvc.get(path) { header(PreviewRuntimeConfig.ADMIN_HEADER, PreviewRuntimeConfig.ADMIN_HEADER_VALUE) }

    private fun open(source: String) = mockMvc.get("/api/workflow-log/file-requests") { header(key.first, key.second); param("source", source); param("computer", "SERVER"); header("X-Forwarded-For", "203.0.113.70, 10.0.0.1") }

    private fun chunk(id: String, source: String, path: String, offset: Int, bytes: ByteArray, all: ByteArray, withKey: Boolean = true, sha: String = sha(all)) =
        mockMvc.put("/api/workflow-log/file-requests/$id/files") {
            if (withKey) header(key.first, key.second)
            param("source", source); param("path", path); param("offset", offset.toString()); param("total", all.size.toString()); param("sha256", sha)
            contentType = MediaType.APPLICATION_OCTET_STREAM; content = bytes
        }

    private fun result(id: String, body: Map<String, Any?>) = mockMvc.post("/api/workflow-log/file-requests/$id/result") {
        header(key.first, key.second); contentType = MediaType.APPLICATION_JSON; content = mapper.writeValueAsString(body)
    }

    private fun sha(bytes: ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    @Test
    fun `een maplijst wordt opgehaald door de app, afgeleverd en door beheer teruggelezen`() {
        val source = source()
        val id = create(source, "LIST", listOf("C:\\zcbs\\werkmap"), recursive = true)

        open(source).andExpect {
            status { isOk() }
            jsonPath("$.length()") { value(1) }
            jsonPath("$[0].id") { value(id) }
            jsonPath("$[0].kind") { value("LIST") }
            jsonPath("$[0].paths[0]") { value("C:\\zcbs\\werkmap") }
            jsonPath("$[0].recursive") { value(true) }
        }
        open(source()).andExpect { jsonPath("$.length()") { value(0) } }

        result(id, mapOf("source" to source, "computer" to "SERVER", "truncated" to true, "entries" to listOf(
            mapOf("path" to "C:\\zcbs\\werkmap\\Carla", "directory" to true),
            mapOf("path" to "C:\\zcbs\\werkmap\\Carla\\12050.jpg", "directory" to false, "size" to 7673, "modified" to "2026-12-09T21:40:00Z"),
        ))).andExpect { status { isNoContent() } }

        admin("/api/admin/workflow-log/file-requests/$id").andExpect {
            status { isOk() }
            jsonPath("$.status") { value("DONE") }
            jsonPath("$.computer") { value("SERVER") }
            jsonPath("$.truncated") { value(true) }
            jsonPath("$.entryCount") { value(2) }
            jsonPath("$.entries[1].path") { value("C:\\zcbs\\werkmap\\Carla\\12050.jpg") }
            jsonPath("$.entries[1].size") { value(7673) }
            jsonPath("$.entries[0].directory") { value(true) }
        }
        admin("/api/admin/workflow-log/file-requests?source=$source").andExpect {
            jsonPath("$.length()") { value(1) }
            jsonPath("$[0].entryCount") { value(2) }
            jsonPath("$[0].entries") { doesNotExist() }
        }
        open(source).andExpect { jsonPath("$.length()") { value(0) } }
        result(id, mapOf("source" to source)).andExpect { status { isNotFound() } }
    }

    @Test
    fun `een bestand komt in stukken binnen en alleen de beheerder kan het downloaden`() {
        val source = source()
        val good = "C:\\zcbs\\werkmap\\Carla\\archief\\images\\small\\12050.jpg"
        val missing = "C:\\zcbs\\werkmap\\weg.jpg"
        val id = create(source, "FILES", listOf(good, missing))
        val bytes = Random(7).nextBytes(150_000).also { it[180] = 0x1A }

        chunk(id, source, good, 0, bytes.copyOfRange(0, 100_000), bytes, withKey = false).andExpect { status { isUnauthorized() } }
        chunk(id, source, "C:\\iets\\anders.txt", 0, bytes, bytes).andExpect { status { isBadRequest() } }
        chunk(id, source(), good, 0, bytes, bytes).andExpect { status { isBadRequest() } }
        chunk(id, source, good, 0, bytes.copyOfRange(0, 100_000), bytes).andExpect { status { isOk() }; jsonPath("$.received") { value(100_000) } }
        chunk(id, source, good, 90_000, bytes.copyOfRange(90_000, 150_000), bytes).andExpect { status { isBadRequest() } }
        chunk(id, source, good, 100_000, bytes.copyOfRange(100_000, 150_000), bytes).andExpect { status { isOk() }; jsonPath("$.received") { value(150_000) } }
        result(id, mapOf("source" to source, "computer" to "SERVER", "files" to listOf(mapOf("path" to missing, "status" to "MISSING", "message" to "Bestaat niet")))).andExpect { status { isNoContent() } }

        val detail = mapper.readTree(admin("/api/admin/workflow-log/file-requests/$id").andExpect { status { isOk() } }.andReturn().response.contentAsString)
        assertEquals("DONE", detail.path("status").asString())
        val files = (0 until detail.path("files").size()).map { detail.path("files").get(it) }.associateBy { it.path("path").asString() }
        assertEquals("OK", files.getValue(good).path("status").asString())
        assertEquals(150_000, files.getValue(good).path("size").asInt())
        assertTrue(files.getValue(good).path("available").asBoolean())
        assertEquals("MISSING", files.getValue(missing).path("status").asString())
        val fileId = files.getValue(good).path("id").asLong()

        val download = admin("/api/admin/workflow-log/file-requests/$id/files/$fileId").andExpect {
            status { isOk() }
            header { string("Content-Disposition", org.hamcrest.Matchers.containsString("12050.jpg")) }
        }.andReturn().response.contentAsByteArray
        assertContentEquals(bytes, download)
        mockMvc.get("/api/admin/workflow-log/file-requests/$id/files/$fileId").andExpect { status { isServiceUnavailable() } } // geen inlog: geweigerd (in productie 401)
        mockMvc.get("/api/workflow-log/file-requests/$id/files/$fileId") { header(key.first, key.second) }.andExpect { status { is4xxClientError() } }

        // Na een herstart van de pod is de map leeg: het bestand is er dan niet meer, het verzoek nog wel.
        Files.list(service.directory).use { list -> list.forEach { Files.delete(it) } }
        admin("/api/admin/workflow-log/file-requests/$id/files/$fileId").andExpect { status { isGone() } }
        admin("/api/admin/workflow-log/file-requests/$id").andExpect { jsonPath("$.files[0].available") { value(false) } }

        mockMvc.delete("/api/admin/workflow-log/file-requests/$id") { header(PreviewRuntimeConfig.ADMIN_HEADER, PreviewRuntimeConfig.ADMIN_HEADER_VALUE) }.andExpect { status { isNoContent() } }
        admin("/api/admin/workflow-log/file-requests/$id").andExpect { status { isNotFound() } }
    }

    @Test
    fun `een beschadigd bestand wordt geweigerd en zonder inlog kan niemand een verzoek plaatsen of lezen`() {
        val source = source()
        val path = "C:\\zcbs\\werkmap\\a.txt"
        val id = create(source, "FILES", listOf(path))
        val bytes = "inhoud".toByteArray()
        chunk(id, source, path, 0, bytes, bytes, sha = sha("iets anders".toByteArray())).andExpect { status { isBadRequest() } }
        admin("/api/admin/workflow-log/file-requests/$id").andExpect { jsonPath("$.files[0].status") { value("FAILED") } }

        mockMvc.post("/api/admin/workflow-log/file-requests") { contentType = MediaType.APPLICATION_JSON; content = """{"source":"x","kind":"LIST","paths":[]}""" }.andExpect { status { isServiceUnavailable() } }
        mockMvc.post("/api/admin/workflow-log/file-requests") {
            header(key.first, key.second); contentType = MediaType.APPLICATION_JSON; content = """{"source":"x","kind":"LIST","paths":[]}"""
        }.andExpect { status { isServiceUnavailable() } }
        mockMvc.get("/api/admin/workflow-log/file-requests").andExpect { status { isServiceUnavailable() } }
        mockMvc.get("/api/workflow-log/file-requests") { param("source", source) }.andExpect { status { isUnauthorized() } }
    }

    companion object {
        @Container
        @ServiceConnection
        @JvmField
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }
}
