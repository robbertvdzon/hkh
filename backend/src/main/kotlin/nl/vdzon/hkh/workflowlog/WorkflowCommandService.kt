package nl.vdzon.hkh.workflowlog

import java.sql.ResultSet
import java.time.Instant
import java.util.UUID
import org.slf4j.LoggerFactory
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Service
import tools.jackson.databind.ObjectMapper

/** Een opdracht zoals het beheerscherm hem toont. [status] is OPEN, DONE, FAILED of CANCELLED. */
data class WorkflowCommand(
    val id: UUID, val createdAt: Instant, val createdBy: String, val source: String, val command: String, val arguments: Map<String, String>,
    val status: String, val pickedAt: Instant?, val finishedAt: Instant?, val computer: String?, val message: String?,
)

/** Wat de app te horen krijgt als hij vraagt of er een opdracht is. */
data class OpenCommand(val id: UUID, val command: String, val arguments: Map<String, String>, val createdBy: String)

class CommandRejected(val reason: String) : RuntimeException(reason)

/**
 * Opdrachten op afstand voor de workflow-app: de beheerder zet er een klaar, de app haalt hem op via het open meldpunt, voert hem uit en meldt
 * de afloop. Wat er kan, staat in [COMMANDS]; de app zelf weigert bovendien alles wat hij niet kent. Een opdracht die de app niet binnen een uur
 * ophaalt vervalt, zodat er nooit iets onverwacht alsnog gebeurt.
 */
@Service
class WorkflowCommandService(private val jdbc: JdbcTemplate, private val objectMapper: ObjectMapper) {
    private val logger = LoggerFactory.getLogger(javaClass)

    fun create(admin: String, source: String, command: String, arguments: Map<String, String>): UUID {
        val name = command.trim().uppercase()
        val allowed = COMMANDS[name] ?: throw CommandRejected("Onbekende opdracht: $command")
        val clean = arguments.mapValues { it.value.trim() }.filter { it.key in allowed && it.value.isNotEmpty() }
        if (clean.values.any { it.length > MAX_ARGUMENT }) throw CommandRejected("Een waarde is te lang")
        if (name == "FINISH_FLOW" && clean["user"].isNullOrEmpty()) throw CommandRejected("Geef de gebruiker van de doorloop op")
        if (jdbc.queryForObject("SELECT count(*) FROM workflow_command WHERE source = ? AND command = ? AND status = 'OPEN' AND created_at > now() - interval '$OPEN_MINUTES minutes'", Int::class.java, source, name)!! > 0) {
            throw CommandRejected("Deze opdracht staat al klaar voor deze bron")
        }
        val id = UUID.randomUUID()
        jdbc.update(
            "INSERT INTO workflow_command (id, created_by, source, command, arguments) VALUES (?, ?, ?, ?, ?::jsonb)",
            id, admin.take(200), source.take(80), name, objectMapper.writeValueAsString(clean),
        )
        return id
    }

    /** De opdrachten, nieuwste eerst. Wat te lang openstond, staat hier als vervallen. */
    fun commands(limit: Int = 50, source: String? = null): List<WorkflowCommand> {
        expire()
        return jdbc.query("$SELECT WHERE (?::text IS NULL OR source = ?) ORDER BY created_at DESC LIMIT ?", { rs, _ -> command(rs) }, source, source, limit.coerceIn(1, 200))
    }

    fun command(id: UUID): WorkflowCommand? = jdbc.query("$SELECT WHERE id = ?", { rs, _ -> command(rs) }, id).firstOrNull()

    /** Trekt een opdracht in die de app nog niet heeft uitgevoerd. */
    fun cancel(id: UUID): Boolean =
        jdbc.update("UPDATE workflow_command SET status = 'CANCELLED', finished_at = now(), message = 'Ingetrokken door de beheerder' WHERE id = ? AND status = 'OPEN'", id) > 0

    /** Voor de app: de openstaande opdrachten van deze bron, oudste eerst. */
    fun open(source: String, computer: String?): List<OpenCommand> {
        expire()
        val found = jdbc.query(
            "SELECT id, command, arguments::text AS arguments, created_by FROM workflow_command WHERE source = ? AND status = 'OPEN' ORDER BY created_at LIMIT 3",
            { rs, _ -> OpenCommand(rs.getObject("id", UUID::class.java), rs.getString("command"), arguments(rs.getString("arguments")), rs.getString("created_by")) }, source,
        )
        found.forEach { jdbc.update("UPDATE workflow_command SET picked_at = COALESCE(picked_at, now()), computer = COALESCE(?, computer) WHERE id = ?", computer?.take(120), it.id) }
        return found
    }

    /** De app meldt de afloop. Geeft false als de opdracht niet (meer) openstaat. */
    fun finish(id: UUID, source: String, computer: String?, ok: Boolean, message: String?): Boolean {
        val updated = jdbc.update(
            "UPDATE workflow_command SET status = ?, finished_at = now(), computer = COALESCE(?, computer), message = ? WHERE id = ? AND source = ? AND status = 'OPEN'",
            if (ok) "DONE" else "FAILED", computer?.take(120), message?.take(MAX_MESSAGE), id, source,
        )
        if (updated > 0) logger.info("Opdracht {} voor bron {} afgerond door de app: {}", id, source, if (ok) "gelukt" else "niet gelukt")
        return updated > 0
    }

    private fun expire() {
        jdbc.update(
            "UPDATE workflow_command SET status = 'CANCELLED', finished_at = now(), message = 'Vervallen: de app heeft de opdracht niet binnen $OPEN_MINUTES minuten uitgevoerd' " +
                "WHERE status = 'OPEN' AND created_at < now() - interval '$OPEN_MINUTES minutes'",
        )
    }

    @Scheduled(cron = "0 55 3 * * *", zone = "Europe/Amsterdam")
    fun cleanUp() {
        runCatching { jdbc.update("DELETE FROM workflow_command WHERE created_at < now() - interval '$RETENTION_DAYS days'") }
            .onFailure { logger.warn("Opruimen van de opdrachten mislukt", it) }
    }

    private fun arguments(json: String): Map<String, String> = objectMapper.readTree(json).let { node -> node.propertyNames().associateWith { node.path(it).asString("") } }

    private fun command(rs: ResultSet) = WorkflowCommand(
        id = rs.getObject("id", UUID::class.java), createdAt = rs.getTimestamp("created_at").toInstant(), createdBy = rs.getString("created_by"), source = rs.getString("source"),
        command = rs.getString("command"), arguments = arguments(rs.getString("arguments")), status = rs.getString("status"),
        pickedAt = rs.getTimestamp("picked_at")?.toInstant(), finishedAt = rs.getTimestamp("finished_at")?.toInstant(), computer = rs.getString("computer"), message = rs.getString("message"),
    )

    companion object {
        private const val SELECT = "SELECT id, created_at, created_by, source, command, arguments::text AS arguments, status, picked_at, finished_at, computer, message FROM workflow_command"

        /** De opdrachten die er zijn, met de argumenten die erbij mogen. De app heeft dezelfde lijst en weigert de rest. */
        val COMMANDS = mapOf("UPDATE" to emptySet(), "FINISH_FLOW" to setOf("user", "collection", "skipFailedUpload"))
        const val MAX_ARGUMENT = 200
        const val MAX_MESSAGE = 4000
        /** Zo lang blijft een opdracht die de app niet ophaalt klaarstaan; daarna vervalt hij. */
        const val OPEN_MINUTES = 60
        const val RETENTION_DAYS = 90
    }
}
