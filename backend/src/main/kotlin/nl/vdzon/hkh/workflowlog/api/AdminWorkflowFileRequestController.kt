package nl.vdzon.hkh.workflowlog.api

import java.util.UUID
import nl.vdzon.hkh.auth.AdminAuthenticator
import nl.vdzon.hkh.auth.PreviewRuntimeConfig
import nl.vdzon.hkh.workflowlog.FileRequest
import nl.vdzon.hkh.workflowlog.FileRequestKind
import nl.vdzon.hkh.workflowlog.FileRequestRejected
import nl.vdzon.hkh.workflowlog.WorkflowFileRequestService
import org.slf4j.LoggerFactory
import org.springframework.core.io.FileSystemResource
import org.springframework.core.io.Resource
import org.springframework.http.ContentDisposition
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestHeader
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException

/** Wat de beheerder opvraagt: de inhoud van één map ([kind] LIST, een leeg pad geeft de mappen waar de app bij mag) of een aantal bestanden (FILES). */
data class NewFileRequest(val source: String = "", val kind: FileRequestKind = FileRequestKind.LIST, val paths: List<String> = emptyList(), val recursive: Boolean = false, val reason: String? = null)

/** Beheer: bestanden opvragen bij de workflow-app en ze downloaden. Alles hier vraagt een ingelogde beheerder. */
@RestController
@RequestMapping("/api/admin/workflow-log/file-requests")
class AdminWorkflowFileRequestController(private val service: WorkflowFileRequestService, private val authenticator: AdminAuthenticator) {
    private val logger = LoggerFactory.getLogger(javaClass)

    @GetMapping
    fun requests(
        @RequestHeader("Authorization", required = false) authorization: String?,
        @RequestHeader(PreviewRuntimeConfig.ADMIN_HEADER, required = false) previewHeader: String?,
        @RequestParam(required = false) source: String?,
        @RequestParam(required = false) limit: Int?,
    ): List<FileRequest> {
        authenticator.authenticate(authorization, previewHeader)
        return service.requests(limit ?: 100, source?.takeIf { it.isNotBlank() })
    }

    /** Eén verzoek, met de regels van de maplijst. */
    @GetMapping("/{id}")
    fun request(
        @RequestHeader("Authorization", required = false) authorization: String?,
        @RequestHeader(PreviewRuntimeConfig.ADMIN_HEADER, required = false) previewHeader: String?,
        @PathVariable id: UUID,
    ): FileRequest {
        authenticator.authenticate(authorization, previewHeader)
        return service.request(id) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Verzoek niet gevonden")
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    fun create(
        @RequestHeader("Authorization", required = false) authorization: String?,
        @RequestHeader(PreviewRuntimeConfig.ADMIN_HEADER, required = false) previewHeader: String?,
        @RequestBody body: NewFileRequest,
    ): FileRequest {
        val admin = authenticator.authenticate(authorization, previewHeader)
        if (body.source.isBlank()) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Kies de bron (de server) waar het verzoek voor is")
        val id = try {
            service.create(admin.email, body.source.trim(), body.kind, body.paths, body.recursive, body.reason)
        } catch (e: FileRequestRejected) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, e.reason)
        }
        logger.info("Verzoek om bestanden {} klaargezet door {} voor bron {}: {} {}", id, admin.email, body.source, body.kind, body.paths)
        return service.request(id)!!
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun delete(
        @RequestHeader("Authorization", required = false) authorization: String?,
        @RequestHeader(PreviewRuntimeConfig.ADMIN_HEADER, required = false) previewHeader: String?,
        @PathVariable id: UUID,
    ) {
        authenticator.authenticate(authorization, previewHeader)
        if (!service.delete(id)) throw ResponseStatusException(HttpStatus.NOT_FOUND, "Verzoek niet gevonden")
    }

    /** De inhoud van een aangekomen bestand. 410 als het na een herstart van de server niet meer bewaard is. */
    @GetMapping("/{id}/files/{fileId}")
    fun download(
        @RequestHeader("Authorization", required = false) authorization: String?,
        @RequestHeader(PreviewRuntimeConfig.ADMIN_HEADER, required = false) previewHeader: String?,
        @PathVariable id: UUID,
        @PathVariable fileId: Long,
    ): ResponseEntity<Resource> {
        val admin = authenticator.authenticate(authorization, previewHeader)
        val (file, name) = service.download(id, fileId) ?: throw ResponseStatusException(HttpStatus.GONE, "Het bestand is er niet (meer); vraag het opnieuw op")
        logger.info("Opgevraagd bestand {} van verzoek {} gedownload door {}", name, id, admin.email)
        return ResponseEntity.ok()
            .contentType(MediaType.APPLICATION_OCTET_STREAM)
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name, Charsets.UTF_8).build().toString())
            .header("X-Content-Type-Options", "nosniff")
            .body(FileSystemResource(file))
    }
}
