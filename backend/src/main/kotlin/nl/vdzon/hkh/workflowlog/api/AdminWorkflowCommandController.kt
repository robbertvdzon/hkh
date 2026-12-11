package nl.vdzon.hkh.workflowlog.api

import java.util.UUID
import nl.vdzon.hkh.auth.AdminAuthenticator
import nl.vdzon.hkh.auth.PreviewRuntimeConfig
import nl.vdzon.hkh.workflowlog.CommandRejected
import nl.vdzon.hkh.workflowlog.WorkflowCommand
import nl.vdzon.hkh.workflowlog.WorkflowCommandService
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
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

/** Wat de beheerder de app laat doen: `UPDATE` (nu bijwerken) of `FINISH_FLOW` (een doorloop afmaken; argumenten `user`, `collection`, `skipFailedUpload`). */
data class NewCommand(val source: String = "", val command: String = "", val arguments: Map<String, String> = emptyMap())

/** Beheer: opdrachten op afstand voor de workflow-app. Alles hier vraagt een ingelogde beheerder. */
@RestController
@RequestMapping("/api/admin/workflow-log/commands")
class AdminWorkflowCommandController(private val service: WorkflowCommandService, private val authenticator: AdminAuthenticator) {
    private val logger = LoggerFactory.getLogger(javaClass)

    @GetMapping
    fun commands(
        @RequestHeader("Authorization", required = false) authorization: String?,
        @RequestHeader(PreviewRuntimeConfig.ADMIN_HEADER, required = false) previewHeader: String?,
        @RequestParam(required = false) source: String?,
        @RequestParam(required = false) limit: Int?,
    ): List<WorkflowCommand> {
        authenticator.authenticate(authorization, previewHeader)
        return service.commands(limit ?: 50, source?.takeIf { it.isNotBlank() })
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    fun create(
        @RequestHeader("Authorization", required = false) authorization: String?,
        @RequestHeader(PreviewRuntimeConfig.ADMIN_HEADER, required = false) previewHeader: String?,
        @RequestBody body: NewCommand,
    ): WorkflowCommand {
        val admin = authenticator.authenticate(authorization, previewHeader)
        if (body.source.isBlank()) throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Kies de bron (de server) waar de opdracht voor is")
        val id = try {
            service.create(admin.email, body.source.trim(), body.command, body.arguments)
        } catch (e: CommandRejected) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, e.reason)
        }
        logger.info("Opdracht {} klaargezet door {} voor bron {}: {} {}", id, admin.email, body.source, body.command, body.arguments)
        return service.command(id)!!
    }

    /** Trekt een opdracht in die de app nog niet heeft uitgevoerd. */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun cancel(
        @RequestHeader("Authorization", required = false) authorization: String?,
        @RequestHeader(PreviewRuntimeConfig.ADMIN_HEADER, required = false) previewHeader: String?,
        @PathVariable id: UUID,
    ) {
        val admin = authenticator.authenticate(authorization, previewHeader)
        if (!service.cancel(id)) throw ResponseStatusException(HttpStatus.CONFLICT, "Deze opdracht staat niet meer open")
        logger.info("Opdracht {} ingetrokken door {}", id, admin.email)
    }
}
