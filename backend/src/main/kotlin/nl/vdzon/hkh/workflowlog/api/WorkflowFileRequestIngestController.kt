package nl.vdzon.hkh.workflowlog.api

import jakarta.servlet.http.HttpServletRequest
import java.security.MessageDigest
import java.util.UUID
import nl.vdzon.hkh.workflowlog.FileOutcome
import nl.vdzon.hkh.workflowlog.FileRequestRejected
import nl.vdzon.hkh.workflowlog.IngestLimits
import nl.vdzon.hkh.workflowlog.IngestRateLimiter
import nl.vdzon.hkh.workflowlog.ListedEntry
import nl.vdzon.hkh.workflowlog.OpenFileRequest
import nl.vdzon.hkh.workflowlog.WorkflowFileRequestService
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import tools.jackson.databind.ObjectMapper

/**
 * Het deel van het open meldpunt waarmee de workflow-app verzoeken om bestanden ophaalt en het resultaat aflevert. Zelfde sleutel in de kop als
 * de rest van het meldpunt. Hier is niets te downloaden: de app kan alleen zien wat er voor zijn bron klaarstaat en daar iets voor afleveren,
 * en alleen voor een verzoek dat een beheerder heeft klaargezet.
 */
@RestController
@RequestMapping("/api/workflow-log/file-requests")
class WorkflowFileRequestIngestController(
    private val service: WorkflowFileRequestService,
    private val limiter: IngestRateLimiter,
    private val objectMapper: ObjectMapper,
    @param:Value("\${hkh.workflow-log.forwarded-hops:1}") private val forwardedHops: Int,
) {
    /** De openstaande verzoeken voor deze bron. De app vraagt dit ongeveer elke minuut. */
    @GetMapping
    fun open(
        @RequestHeader(WorkflowLogIngestController.INGEST_KEY_HEADER, required = false) key: String?,
        @RequestParam source: String,
        @RequestParam(required = false) computer: String?,
        request: HttpServletRequest,
    ): ResponseEntity<Any> {
        val ip = WorkflowLogIngestController.rateKey(request, forwardedHops)
        if (!limiter.tryAcquire("global", IngestLimits.GLOBAL_PER_MINUTE, IngestLimits.GLOBAL_PER_MINUTE.toDouble()) ||
            !limiter.tryAcquire("ip:$ip", IngestLimits.IP_PER_MINUTE, IngestLimits.IP_PER_MINUTE.toDouble())
        ) return tooMany()
        if (!keyMatches(key)) return reject(HttpStatus.UNAUTHORIZED, "Sleutel ontbreekt of klopt niet")
        if (source.isBlank() || source.length > 80) return reject(HttpStatus.BAD_REQUEST, "source ontbreekt")
        val found: List<OpenFileRequest> = service.open(source, computer)
        return ResponseEntity.ok(found)
    }

    /** Een stuk van een opgevraagd bestand, als ruwe bytes. Antwoord: hoeveel bytes er nu zijn. */
    @PutMapping("/{id}/files")
    fun chunk(
        @RequestHeader(WorkflowLogIngestController.INGEST_KEY_HEADER, required = false) key: String?,
        @PathVariable id: UUID,
        @RequestParam source: String,
        @RequestParam path: String,
        @RequestParam offset: Long,
        @RequestParam total: Long,
        @RequestParam sha256: String,
        request: HttpServletRequest,
    ): ResponseEntity<Any> {
        val ip = WorkflowLogIngestController.rateKey(request, forwardedHops)
        if (!limiter.tryAcquire("global", IngestLimits.GLOBAL_PER_MINUTE, IngestLimits.GLOBAL_PER_MINUTE.toDouble()) ||
            !limiter.tryAcquire("files:all", IngestLimits.FILE_CHUNKS_GLOBAL_BURST, IngestLimits.FILE_CHUNKS_GLOBAL_PER_HOUR / 60.0) ||
            !limiter.tryAcquire("files:$ip", IngestLimits.FILE_CHUNKS_PER_IP_BURST, IngestLimits.FILE_CHUNKS_PER_IP_PER_HOUR / 60.0)
        ) return tooMany()
        if (!keyMatches(key)) return reject(HttpStatus.UNAUTHORIZED, "Sleutel ontbreekt of klopt niet")
        if (request.contentLengthLong > IngestLimits.MAX_BODY_BYTES) return reject(HttpStatus.BAD_REQUEST, "Het stuk is te groot")
        val bytes = request.inputStream.readNBytes(IngestLimits.MAX_BODY_BYTES + 1)
        if (bytes.size > IngestLimits.MAX_BODY_BYTES) return reject(HttpStatus.BAD_REQUEST, "Het stuk is te groot")
        return try {
            ResponseEntity.ok(mapOf("received" to service.chunk(id, source, path, offset, total, sha256, bytes)))
        } catch (e: FileRequestRejected) {
            reject(if (e.full) HttpStatus.INSUFFICIENT_STORAGE else HttpStatus.BAD_REQUEST, e.reason)
        }
    }

    /** De app is klaar: `{source, computer?, failed?, message?, truncated?, entries?: [{path, directory, size?, modified?}], files?: [{path, status, message?}]}`. */
    @PostMapping("/{id}/result")
    fun result(
        @RequestHeader(WorkflowLogIngestController.INGEST_KEY_HEADER, required = false) key: String?,
        @PathVariable id: UUID,
        request: HttpServletRequest,
    ): ResponseEntity<Any> {
        val ip = WorkflowLogIngestController.rateKey(request, forwardedHops)
        if (!limiter.tryAcquire("global", IngestLimits.GLOBAL_PER_MINUTE, IngestLimits.GLOBAL_PER_MINUTE.toDouble()) ||
            !limiter.tryAcquire("ip:$ip", IngestLimits.IP_PER_MINUTE, IngestLimits.IP_PER_MINUTE.toDouble())
        ) return tooMany()
        if (!keyMatches(key)) return reject(HttpStatus.UNAUTHORIZED, "Sleutel ontbreekt of klopt niet")
        if (request.contentLengthLong > IngestLimits.MAX_BODY_BYTES) return reject(HttpStatus.BAD_REQUEST, "Geen geldig bericht (of te groot)")
        val bytes = request.inputStream.readNBytes(IngestLimits.MAX_BODY_BYTES + 1)
        val root = bytes.takeIf { it.isNotEmpty() && it.size <= IngestLimits.MAX_BODY_BYTES }?.let { runCatching { objectMapper.readTree(it) }.getOrNull() }?.takeIf { it.isObject }
            ?: return reject(HttpStatus.BAD_REQUEST, "Geen geldig bericht (of te groot)")
        val source = root.path("source").asString("").trim().takeIf { it.isNotEmpty() && it.length <= 80 } ?: return reject(HttpStatus.BAD_REQUEST, "source ontbreekt")
        fun clean(value: String, max: Int) = value.replace("\u0000", "").take(max)
        val entries = root.get("entries")?.takeIf { it.isArray }?.let { node ->
            (0 until minOf(node.size(), WorkflowFileRequestService.MAX_ENTRIES + 1)).map { i ->
                val e = node.get(i)
                ListedEntry(clean(e.path("path").asString(""), WorkflowFileRequestService.MAX_PATH), e.path("directory").asBoolean(false), e.get("size")?.takeIf { it.isNumber }?.longValue(), e.get("modified")?.takeIf { it.isString }?.stringValue()?.take(40))
            }
        }
        val outcomes = root.get("files")?.takeIf { it.isArray }?.let { node ->
            (0 until minOf(node.size(), WorkflowFileRequestService.MAX_FILES)).mapNotNull { i ->
                val f = node.get(i)
                val status = f.path("status").asString("").uppercase().takeIf { it in WorkflowFileRequestService.OUTCOMES } ?: return@mapNotNull null
                FileOutcome(f.path("path").asString(""), status, f.get("message")?.takeIf { it.isString }?.stringValue()?.let { clean(it, 500) })
            }
        }.orEmpty()
        val done = service.finish(
            id, source, root.get("computer")?.takeIf { it.isString }?.stringValue()?.let { clean(it, 120) }, root.path("failed").asBoolean(false),
            root.get("message")?.takeIf { it.isString }?.stringValue()?.let { clean(it, 2000) }, root.path("truncated").asBoolean(false), entries, outcomes,
        )
        return if (done) ResponseEntity.noContent().build() else reject(HttpStatus.NOT_FOUND, "Dit verzoek staat niet (meer) open")
    }

    private fun keyMatches(key: String?): Boolean = key != null && MessageDigest.isEqual(key.toByteArray(), WorkflowLogIngestController.INGEST_KEY.toByteArray())

    private fun reject(status: HttpStatus, message: String): ResponseEntity<Any> = ResponseEntity.status(status).body(mapOf("error" to message))

    private fun tooMany(): ResponseEntity<Any> =
        ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).header("Retry-After", "60").body(mapOf("error" to "Te veel meldingen, probeer het over een minuut opnieuw"))
}
