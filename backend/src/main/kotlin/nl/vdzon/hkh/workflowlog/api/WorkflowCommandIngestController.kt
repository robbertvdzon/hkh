package nl.vdzon.hkh.workflowlog.api

import jakarta.servlet.http.HttpServletRequest
import java.security.MessageDigest
import java.util.UUID
import nl.vdzon.hkh.workflowlog.IngestLimits
import nl.vdzon.hkh.workflowlog.IngestRateLimiter
import nl.vdzon.hkh.workflowlog.WorkflowCommandService
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import tools.jackson.databind.ObjectMapper

/**
 * Het deel van het open meldpunt waarmee de workflow-app opdrachten ophaalt en de afloop meldt. Zelfde sleutel in de kop als de rest van het
 * meldpunt. Een opdracht klaarzetten kan hier niet: dat kan alleen een ingelogde beheerder.
 */
@RestController
@RequestMapping("/api/workflow-log/commands")
class WorkflowCommandIngestController(
    private val service: WorkflowCommandService,
    private val limiter: IngestRateLimiter,
    private val objectMapper: ObjectMapper,
    @param:Value("\${hkh.workflow-log.forwarded-hops:1}") private val forwardedHops: Int,
) {
    /** De openstaande opdrachten voor deze bron. De app vraagt dit ongeveer elke minuut. */
    @GetMapping
    fun open(
        @RequestHeader(WorkflowLogIngestController.INGEST_KEY_HEADER, required = false) key: String?,
        @RequestParam source: String,
        @RequestParam(required = false) computer: String?,
        request: HttpServletRequest,
    ): ResponseEntity<Any> {
        if (!allowed(request)) return tooMany()
        if (!keyMatches(key)) return reject(HttpStatus.UNAUTHORIZED, "Sleutel ontbreekt of klopt niet")
        if (source.isBlank() || source.length > 80) return reject(HttpStatus.BAD_REQUEST, "source ontbreekt")
        return ResponseEntity.ok(service.open(source, computer))
    }

    /** De afloop: `{source, computer?, ok, message?}`. */
    @PostMapping("/{id}/result")
    fun result(
        @RequestHeader(WorkflowLogIngestController.INGEST_KEY_HEADER, required = false) key: String?,
        @PathVariable id: UUID,
        request: HttpServletRequest,
    ): ResponseEntity<Any> {
        if (!allowed(request)) return tooMany()
        if (!keyMatches(key)) return reject(HttpStatus.UNAUTHORIZED, "Sleutel ontbreekt of klopt niet")
        if (request.contentLengthLong > IngestLimits.MAX_BODY_BYTES) return reject(HttpStatus.BAD_REQUEST, "Geen geldig bericht (of te groot)")
        val bytes = request.inputStream.readNBytes(IngestLimits.MAX_BODY_BYTES + 1)
        val root = bytes.takeIf { it.isNotEmpty() && it.size <= IngestLimits.MAX_BODY_BYTES }?.let { runCatching { objectMapper.readTree(it) }.getOrNull() }?.takeIf { it.isObject }
            ?: return reject(HttpStatus.BAD_REQUEST, "Geen geldig bericht (of te groot)")
        val source = root.path("source").asString("").trim().takeIf { it.isNotEmpty() && it.length <= 80 } ?: return reject(HttpStatus.BAD_REQUEST, "source ontbreekt")
        fun text(name: String, max: Int) = root.get(name)?.takeIf { it.isString }?.stringValue()?.replace("\u0000", "")?.take(max)
        val done = service.finish(id, source, text("computer", 120), root.path("ok").asBoolean(false), text("message", WorkflowCommandService.MAX_MESSAGE))
        return if (done) ResponseEntity.noContent().build() else reject(HttpStatus.NOT_FOUND, "Deze opdracht staat niet (meer) open")
    }

    private fun allowed(request: HttpServletRequest): Boolean {
        val ip = WorkflowLogIngestController.rateKey(request, forwardedHops)
        return limiter.tryAcquire("global", IngestLimits.GLOBAL_PER_MINUTE, IngestLimits.GLOBAL_PER_MINUTE.toDouble()) &&
            limiter.tryAcquire("ip:$ip", IngestLimits.IP_PER_MINUTE, IngestLimits.IP_PER_MINUTE.toDouble())
    }

    private fun keyMatches(key: String?): Boolean = key != null && MessageDigest.isEqual(key.toByteArray(), WorkflowLogIngestController.INGEST_KEY.toByteArray())

    private fun reject(status: HttpStatus, message: String): ResponseEntity<Any> = ResponseEntity.status(status).body(mapOf("error" to message))

    private fun tooMany(): ResponseEntity<Any> =
        ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).header("Retry-After", "60").body(mapOf("error" to "Te veel meldingen, probeer het over een minuut opnieuw"))
}
