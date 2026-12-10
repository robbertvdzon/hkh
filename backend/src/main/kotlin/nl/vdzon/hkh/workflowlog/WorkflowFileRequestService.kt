package nl.vdzon.hkh.workflowlog

import java.io.RandomAccessFile
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import java.sql.ResultSet
import java.time.Instant
import java.util.UUID
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Service
import tools.jackson.databind.ObjectMapper

enum class FileRequestKind { LIST, FILES }

/** Een regel van een maplijst zoals de app hem opstuurde. */
data class ListedEntry(val path: String, val directory: Boolean, val size: Long?, val modified: String?)

/** Een opgevraagd bestand. [available] zegt of de inhoud nog in de pod staat (na een herstart niet meer). */
data class RequestedFile(val id: Long, val path: String, val status: String, val message: String?, val size: Long?, val sha256: String?, val receivedAt: Instant?, val available: Boolean)

/** Een verzoek zoals het beheerscherm het toont; [entries] alleen bij één verzoek, in de lijst staat het aantal. */
data class FileRequest(
    val id: UUID, val createdAt: Instant, val createdBy: String, val source: String, val kind: FileRequestKind, val paths: List<String>, val recursive: Boolean,
    val reason: String?, val status: String, val pickedAt: Instant?, val finishedAt: Instant?, val computer: String?, val message: String?, val truncated: Boolean,
    val entryCount: Int, val entries: List<ListedEntry>?, val files: List<RequestedFile>,
)

/** Wat de app te horen krijgt als hij vraagt of er werk is. */
data class OpenFileRequest(val id: UUID, val kind: FileRequestKind, val paths: List<String>, val recursive: Boolean)

/** Wat de app over een bestand meldt dat hij niet kon of mocht sturen. */
data class FileOutcome(val path: String, val status: String, val message: String?)

class FileRequestRejected(val reason: String, val full: Boolean = false) : RuntimeException(reason)

/**
 * Bestanden opvragen bij de workflow-app, voor onderzoek op afstand: de beheerder zet een verzoek klaar (de inhoud van een map, of een aantal
 * bestanden), de app haalt het op via het open meldpunt en levert het resultaat af. Maplijsten staan in de database. De bestanden zelf staan in
 * [directory], een map van de pod die bij een herstart leeg is; dat is afgesproken (het is voor nood). Downloaden kan alleen een ingelogde beheerder.
 */
@Service
class WorkflowFileRequestService(
    private val jdbc: JdbcTemplate,
    private val objectMapper: ObjectMapper,
    @Value("\${hkh.workflow-log.files-dir:\${java.io.tmpdir}/hkh-workflow-files}") filesDir: String,
) {
    private val logger = LoggerFactory.getLogger(javaClass)
    val directory: Path = Path.of(filesDir)

    fun create(admin: String, source: String, kind: FileRequestKind, paths: List<String>, recursive: Boolean, reason: String?): UUID {
        val clean = paths.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (kind == FileRequestKind.FILES && clean.isEmpty()) throw FileRequestRejected("Geef minstens één bestand op")
        if (clean.size > (if (kind == FileRequestKind.LIST) 1 else MAX_FILES)) throw FileRequestRejected(if (kind == FileRequestKind.LIST) "Een maplijst gaat over één map" else "Hooguit $MAX_FILES bestanden per verzoek")
        if (clean.any { it.length > MAX_PATH }) throw FileRequestRejected("Een pad is te lang")
        val id = UUID.randomUUID()
        jdbc.update(
            "INSERT INTO workflow_file_request (id, created_by, source, kind, paths, recursive, reason) VALUES (?, ?, ?, ?, ?::jsonb, ?, ?)",
            id, admin.take(200), source.take(80), kind.name, objectMapper.writeValueAsString(clean), recursive, reason?.trim()?.take(500)?.takeIf { it.isNotEmpty() },
        )
        if (kind == FileRequestKind.FILES) clean.forEach { jdbc.update("INSERT INTO workflow_file_upload (request_id, path) VALUES (?, ?)", id, it) }
        return id
    }

    /** De verzoeken, nieuwste eerst, zonder de regels van de maplijsten. */
    fun requests(limit: Int = 100, source: String? = null): List<FileRequest> = jdbc.query(
        "$SELECT WHERE (?::text IS NULL OR source = ?) ORDER BY created_at DESC LIMIT ?", { rs, _ -> request(rs, withEntries = false) }, source, source, limit.coerceIn(1, 300),
    )

    fun request(id: UUID): FileRequest? = jdbc.query("$SELECT WHERE id = ?", { rs, _ -> request(rs, withEntries = true) }, id).firstOrNull()

    /** Verwijdert het verzoek met alles wat ervoor is binnengekomen. */
    fun delete(id: UUID): Boolean {
        uploadIds(id).forEach(::removeStored)
        return jdbc.update("DELETE FROM workflow_file_request WHERE id = ?", id) > 0
    }

    /** Het bestand op schijf en de oorspronkelijke naam, of null als het er niet (meer) is. */
    fun download(requestId: UUID, fileId: Long): Pair<Path, String>? {
        val path = jdbc.query("SELECT path FROM workflow_file_upload WHERE id = ? AND request_id = ? AND status = 'OK'", { rs, _ -> rs.getString(1) }, fileId, requestId).firstOrNull() ?: return null
        val stored = stored(fileId).takeIf { Files.isRegularFile(it) } ?: return null
        return stored to path.substringAfterLast('\\').substringAfterLast('/').ifBlank { "bestand" }
    }

    /** Voor de app: de openstaande verzoeken van deze bron, oudste eerst. */
    fun open(source: String, computer: String?): List<OpenFileRequest> {
        val found = jdbc.query(
            "SELECT id, kind, paths::text AS paths, recursive FROM workflow_file_request WHERE source = ? AND status = 'OPEN' AND created_at > now() - interval '$OPEN_DAYS days' ORDER BY created_at LIMIT 5",
            { rs, _ -> OpenFileRequest(rs.getObject("id", UUID::class.java), FileRequestKind.valueOf(rs.getString("kind")), strings(rs.getString("paths")), rs.getBoolean("recursive")) }, source,
        )
        found.forEach { jdbc.update("UPDATE workflow_file_request SET picked_at = COALESCE(picked_at, now()), computer = COALESCE(?, computer) WHERE id = ?", computer?.take(120), it.id) }
        return found
    }

    /**
     * Een stuk van een bestand, op volgorde: [offset] moet aansluiten op wat er al is (0 begint opnieuw). Bij het laatste stuk wordt de
     * sha256 gecontroleerd. Geeft het aantal ontvangen bytes terug.
     */
    @Synchronized
    fun chunk(requestId: UUID, source: String, path: String, offset: Long, total: Long, sha256: String, bytes: ByteArray): Long {
        if (total < 1 || total > MAX_FILE_BYTES) throw FileRequestRejected("Het bestand is leeg of groter dan ${MAX_FILE_BYTES / 1_000_000} MB")
        if (!sha256.matches(SHA)) throw FileRequestRejected("sha256 klopt niet")
        val row = jdbc.query(
            "SELECT u.id, u.status, u.received_bytes FROM workflow_file_upload u JOIN workflow_file_request r ON r.id = u.request_id " +
                "WHERE r.id = ? AND r.source = ? AND r.status = 'OPEN' AND r.kind = 'FILES' AND u.path = ?",
            { rs, _ -> Triple(rs.getLong("id"), rs.getString("status"), rs.getLong("received_bytes")) }, requestId, source, path,
        ).firstOrNull() ?: throw FileRequestRejected("Dit bestand is niet opgevraagd (of het verzoek is al afgerond)")
        val (id, status, received) = row
        if (status == "OK") return total
        val part = directory.resolve("$id.part")
        if (offset == 0L) {
            if (used() + total > MAX_TOTAL_BYTES) throw FileRequestRejected("De opslag voor opgevraagde bestanden zit vol", full = true)
            Files.createDirectories(directory)
            Files.deleteIfExists(part)
        } else if (offset != received || !Files.isRegularFile(part)) throw FileRequestRejected("Het stuk sluit niet aan (verwacht vanaf $received)")
        if (bytes.isEmpty() || offset + bytes.size > total) throw FileRequestRejected("Het stuk is leeg of gaat over het einde heen")
        RandomAccessFile(part.toFile(), "rw").use { it.seek(offset); it.write(bytes) }
        val now = offset + bytes.size
        if (now < total) {
            jdbc.update("UPDATE workflow_file_upload SET received_bytes = ?, size = ?, sha256 = ?, status = 'WAITING', message = NULL WHERE id = ?", now, total, sha256, id)
            return now
        }
        val digest = MessageDigest.getInstance("SHA-256")
        Files.newInputStream(part).use { input -> val buffer = ByteArray(65536); while (true) { val n = input.read(buffer); if (n < 0) break; digest.update(buffer, 0, n) } }
        if (digest.digest().joinToString("") { "%02x".format(it) } != sha256.lowercase()) {
            Files.deleteIfExists(part)
            jdbc.update("UPDATE workflow_file_upload SET received_bytes = 0, status = 'FAILED', message = 'De inhoud kwam beschadigd aan (sha256 klopt niet)' WHERE id = ?", id)
            throw FileRequestRejected("De sha256 van het bestand klopt niet")
        }
        Files.move(part, stored(id), StandardCopyOption.REPLACE_EXISTING)
        jdbc.update("UPDATE workflow_file_upload SET received_bytes = ?, size = ?, sha256 = ?, status = 'OK', message = NULL, received_at = now() WHERE id = ?", total, total, sha256.lowercase(), id)
        return total
    }

    /** De app is klaar met het verzoek: de maplijst, en per bestand dat niet kwam de reden. Geeft false als het verzoek niet (meer) openstaat. */
    fun finish(requestId: UUID, source: String, computer: String?, failed: Boolean, message: String?, truncated: Boolean, entries: List<ListedEntry>?, outcomes: List<FileOutcome>): Boolean {
        val listing = entries?.take(MAX_ENTRIES)?.let { list -> objectMapper.writeValueAsString(list.map { mapOf("path" to it.path, "directory" to it.directory, "size" to it.size, "modified" to it.modified) }) }
        val updated = jdbc.update(
            "UPDATE workflow_file_request SET status = ?, finished_at = now(), computer = COALESCE(?, computer), message = ?, truncated = ?, listing = ?::jsonb WHERE id = ? AND source = ? AND status = 'OPEN'",
            if (failed) "FAILED" else "DONE", computer?.take(120), message?.take(2000), truncated || (entries?.size ?: 0) > MAX_ENTRIES, listing, requestId, source,
        )
        if (updated == 0) return false
        outcomes.forEach { jdbc.update("UPDATE workflow_file_upload SET status = ?, message = ? WHERE request_id = ? AND path = ? AND status <> 'OK'", it.status, it.message?.take(500), requestId, it.path) }
        jdbc.update("UPDATE workflow_file_upload SET status = 'FAILED', message = COALESCE(message, 'Niet aangekomen') WHERE request_id = ? AND status = 'WAITING'", requestId)
        uploadIds(requestId).forEach { Files.deleteIfExists(directory.resolve("$it.part")) }
        return true
    }

    /** Nachtelijk: verzoeken ouder dan de bewaartermijn weg, en bestanden in de map waar geen verzoek meer bij hoort. */
    @Scheduled(cron = "0 50 3 * * *", zone = "Europe/Amsterdam")
    fun cleanUp() {
        runCatching {
            val old = jdbc.query("SELECT id FROM workflow_file_request WHERE created_at < now() - interval '$RETENTION_DAYS days'", { rs, _ -> rs.getObject(1, UUID::class.java) })
            old.forEach(::delete)
            val known = jdbc.query("SELECT id FROM workflow_file_upload", { rs, _ -> rs.getLong(1).toString() }).toSet()
            if (Files.isDirectory(directory)) Files.list(directory).use { files -> files.filter { it.fileName.toString().substringBefore('.') !in known }.forEach { Files.deleteIfExists(it) } }
            if (old.isNotEmpty()) logger.info("{} verzoeken om bestanden verwijderd (ouder dan {} dagen)", old.size, RETENTION_DAYS)
        }.onFailure { logger.warn("Opruimen van de opgevraagde bestanden mislukt", it) }
    }

    private fun used(): Long = if (!Files.isDirectory(directory)) 0 else Files.list(directory).use { files -> files.mapToLong { runCatching { Files.size(it) }.getOrDefault(0) }.sum() }

    private fun stored(id: Long): Path = directory.resolve("$id.bin")

    private fun removeStored(id: Long) {
        Files.deleteIfExists(stored(id))
        Files.deleteIfExists(directory.resolve("$id.part"))
    }

    private fun uploadIds(requestId: UUID): List<Long> = jdbc.query("SELECT id FROM workflow_file_upload WHERE request_id = ?", { rs, _ -> rs.getLong(1) }, requestId)

    private fun strings(json: String): List<String> = objectMapper.readTree(json).let { node -> (0 until node.size()).map { node.get(it).asString("") } }

    private fun request(rs: ResultSet, withEntries: Boolean): FileRequest {
        val id = rs.getObject("id", UUID::class.java)
        val listing = rs.getString("listing")?.let(objectMapper::readTree)
        val files = jdbc.query(
            "SELECT id, path, status, message, size, sha256, received_at FROM workflow_file_upload WHERE request_id = ? ORDER BY id",
            { f, _ ->
                val fileId = f.getLong("id")
                RequestedFile(fileId, f.getString("path"), f.getString("status"), f.getString("message"), f.getObject("size") as Long?, f.getString("sha256"), f.getTimestamp("received_at")?.toInstant(), f.getString("status") == "OK" && Files.isRegularFile(stored(fileId)))
            }, id,
        )
        return FileRequest(
            id = id, createdAt = rs.getTimestamp("created_at").toInstant(), createdBy = rs.getString("created_by"), source = rs.getString("source"), kind = FileRequestKind.valueOf(rs.getString("kind")),
            paths = strings(rs.getString("paths")), recursive = rs.getBoolean("recursive"), reason = rs.getString("reason"), status = rs.getString("status"),
            pickedAt = rs.getTimestamp("picked_at")?.toInstant(), finishedAt = rs.getTimestamp("finished_at")?.toInstant(), computer = rs.getString("computer"), message = rs.getString("message"),
            truncated = rs.getBoolean("truncated"), entryCount = listing?.size() ?: 0,
            entries = if (!withEntries || listing == null) null else (0 until listing.size()).map { i ->
                val e = listing.get(i)
                ListedEntry(e.path("path").asString(""), e.path("directory").asBoolean(false), e.get("size")?.takeIf { it.isNumber }?.longValue(), e.get("modified")?.takeIf { it.isString }?.stringValue())
            },
            files = files,
        )
    }

    companion object {
        private const val SELECT = "SELECT id, created_at, created_by, source, kind, paths::text AS paths, recursive, reason, status, picked_at, finished_at, computer, message, truncated, listing::text AS listing FROM workflow_file_request"
        private val SHA = Regex("[0-9a-fA-F]{64}")
        const val MAX_FILES = 200
        const val MAX_PATH = 1000
        const val MAX_ENTRIES = 5000
        const val MAX_FILE_BYTES = 50L * 1000 * 1000
        const val MAX_TOTAL_BYTES = 800L * 1000 * 1000
        const val RETENTION_DAYS = 30
        /** Zo lang blijft een verzoek dat de app niet ophaalt voor hem klaarstaan. */
        const val OPEN_DAYS = 7
        val OUTCOMES = setOf("MISSING", "REFUSED", "TOO_LARGE", "FAILED")
    }
}
