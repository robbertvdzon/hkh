package nl.vdzon.hkh.research

import java.io.BufferedReader
import java.io.InputStreamReader
import java.util.zip.GZIPInputStream
import org.slf4j.LoggerFactory
import org.springframework.beans.factory.annotation.Value
import org.springframework.boot.context.event.ApplicationReadyEvent
import org.springframework.context.event.EventListener
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.core.ConnectionCallback
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import org.springframework.stereotype.Service
import org.springframework.transaction.support.TransactionTemplate
import tools.jackson.databind.JsonNode
import tools.jackson.databind.ObjectMapper

/** Eén stuk uit de bundel van de herverwerking. */
data class ReprocessedCard(
    val collection: String,
    val ident: String,
    /** md5 van de documenttekst waarop de samenvatting en sleutelwoorden gemaakt zijn. */
    val textHash: String,
    /** Eén tot drie zinnen: wat voor stuk het is en waar het over gaat. */
    val description: String,
    /** Verkorte samenvatting van de hele tekst, per onderwerp een alinea, met de herkomstregel bovenaan. */
    val digest: String,
    /** Sleutelwoord met het aantal keren dat het in de tekst staat. */
    val keywords: List<Pair<String, Int>>,
)

data class ReprocessedImportOutcome(val imported: Int, val alreadyImported: Int, val textChanged: Int, val missing: Int) {
    val total: Int get() = imported + alreadyImported + textChanged + missing
}

/**
 * Leest de uitkomst van de herverwerking in. Per stuk: de omschrijving wordt de samenvatting van de
 * kaart, de verkorte samenvatting komt in `digest`, en de sleutelwoorden die het model eerder
 * maakte (bron MODEL) maken plaats voor de nieuwe, met hun telling; de trefwoorden uit de
 * recordvelden (bron FIELD) blijven staan. Wat vervangen wordt gaat eerst naar
 * `document_card_replaced` en `keyword_mention_replaced`.
 *
 * Een stuk wordt overgeslagen als het al uit deze bundel is ingelezen, of als de documenttekst
 * sinds de herverwerking gewijzigd is: de samenvatting hoort dan niet meer bij de tekst.
 */
@Service
class ReprocessedCardImporter(private val jdbc: JdbcTemplate, private val transactions: TransactionTemplate) {

    fun import(source: String, cards: Sequence<ReprocessedCard>): ReprocessedImportOutcome {
        // De stand van alle stukken met tekst in één keer; in een lege database valt hier alles af.
        val state = mutableMapOf<ResearchRef, Pair<String, String?>>()
        jdbc.query(
            """
            SELECT i.collection, i.ident, md5(i.document_text) AS text_hash, c.digest_source
            FROM collection_item i LEFT JOIN document_card c ON c.collection = i.collection AND c.ident = i.ident
            WHERE coalesce(length(i.document_text), 0) > 0
            """.trimIndent(),
        ) { rs -> state[ResearchRef(rs.getString("collection"), rs.getString("ident"))] = rs.getString("text_hash") to rs.getString("digest_source") }
        var imported = 0
        var already = 0
        var changed = 0
        var missing = 0
        for (card in cards) {
            val current = state[ResearchRef(card.collection, card.ident)]
            when {
                current == null -> missing++
                current.second == source -> already++
                current.first != card.textHash -> changed++
                transactions.execute { importOne(source, card) } == true -> imported++
                else -> changed++
            }
        }
        if (imported > 0) {
            // Trefwoorden waar geen stuk meer bij hoort zouden als variant nog wel meedoen bij het zoeken.
            jdbc.update("DELETE FROM keyword k WHERE NOT EXISTS (SELECT 1 FROM keyword_mention m WHERE m.keyword_id = k.id)")
        }
        return ReprocessedImportOutcome(imported, already, changed, missing)
    }

    /** Leest één stuk in; false als het intussen door een ander proces is ingelezen of de tekst gewijzigd is. */
    private fun importOne(source: String, card: ReprocessedCard): Boolean {
        val fresh = jdbc.query(
            """
            SELECT 1 FROM collection_item i LEFT JOIN document_card c ON c.collection = i.collection AND c.ident = i.ident
            WHERE i.collection = ? AND i.ident = ? AND md5(i.document_text) = ? AND c.digest_source IS DISTINCT FROM ?
            FOR UPDATE OF i
            """.trimIndent(),
            { rs, _ -> rs.getInt(1) }, card.collection, card.ident, card.textHash, source,
        )
        if (fresh.isEmpty()) return false
        jdbc.update(
            """
            INSERT INTO document_card_replaced (collection, ident, replaced_by, summary, extraction_version, model, source_hash, error, created_at)
            SELECT collection, ident, ?, summary, extraction_version, model, source_hash, error, created_at
            FROM document_card WHERE collection = ? AND ident = ?
            ON CONFLICT DO NOTHING
            """.trimIndent(),
            source, card.collection, card.ident,
        )
        jdbc.update(
            """
            INSERT INTO keyword_mention_replaced (collection, ident, replaced_by, normalized, type, literal, year_from, year_to, source)
            SELECT m.collection, m.ident, ?, k.normalized, k.type, m.literal, m.year_from, m.year_to, m.source
            FROM keyword_mention m JOIN keyword k ON k.id = m.keyword_id
            WHERE m.collection = ? AND m.ident = ? AND m.source = 'MODEL'
              AND NOT EXISTS (SELECT 1 FROM keyword_mention_replaced r WHERE r.collection = m.collection AND r.ident = m.ident AND r.replaced_by = ?)
            """.trimIndent(),
            source, card.collection, card.ident, source,
        )
        jdbc.update(
            """
            INSERT INTO document_card (collection, ident, summary, digest, digest_source, has_image, extraction_version, model, source_hash, error, created_at)
            SELECT i.collection, i.ident, ?, ?, ?, i.image_url IS NOT NULL, ?, ?, md5(i.search_text || ' ' || coalesce(i.document_text, '')), NULL, CURRENT_TIMESTAMP
            FROM collection_item i WHERE i.collection = ? AND i.ident = ?
            ON CONFLICT (collection, ident) DO UPDATE SET
                summary = EXCLUDED.summary, digest = EXCLUDED.digest, digest_source = EXCLUDED.digest_source, has_image = EXCLUDED.has_image,
                extraction_version = EXCLUDED.extraction_version, model = EXCLUDED.model, source_hash = EXCLUDED.source_hash, error = NULL,
                created_at = CURRENT_TIMESTAMP
            """.trimIndent(),
            card.description.trim().take(4000), card.digest.trim(), source, CARD_EXTRACTION_VERSION, MODEL, card.collection, card.ident,
        )
        jdbc.update("DELETE FROM keyword_mention WHERE collection = ? AND ident = ? AND source = 'MODEL'", card.collection, card.ident)
        val keywords = card.keywords.map { it.first.trim().replace(Regex("\\s+"), " ") to it.second }.filter { it.first.isNotEmpty() }.distinctBy { it.first }
        if (keywords.isNotEmpty()) {
            jdbc.execute(ConnectionCallback { connection ->
                connection.prepareStatement(
                    """
                    WITH input AS (
                        SELECT t.normalized, t.occurrences,
                               CASE WHEN t.normalized ~ '^(1[5-9][0-9]{2}|20[0-9]{2})$' THEN 'YEAR' ELSE 'OTHER' END AS type
                        FROM unnest(?::text[], ?::int[]) AS t(normalized, occurrences)
                    ), stored AS (
                        INSERT INTO keyword (normalized, type) SELECT normalized, type FROM input
                        ON CONFLICT (normalized, type) DO UPDATE SET normalized = EXCLUDED.normalized
                        RETURNING id, normalized, type
                    )
                    INSERT INTO keyword_mention (keyword_id, collection, ident, literal, year_from, year_to, source, occurrences)
                    SELECT s.id, ?, ?, i.normalized,
                           CASE WHEN i.type = 'YEAR' THEN i.normalized::int END, CASE WHEN i.type = 'YEAR' THEN i.normalized::int END,
                           'MODEL', i.occurrences
                    FROM stored s JOIN input i ON i.normalized = s.normalized AND i.type = s.type
                    ON CONFLICT (keyword_id, collection, ident) DO UPDATE SET occurrences = EXCLUDED.occurrences
                    """.trimIndent(),
                ).use { statement ->
                    statement.setArray(1, connection.createArrayOf("text", keywords.map { it.first }.toTypedArray()))
                    statement.setArray(2, connection.createArrayOf("int4", keywords.map { it.second }.toTypedArray()))
                    statement.setString(3, card.collection)
                    statement.setString(4, card.ident)
                    statement.executeUpdate()
                }
            })
        }
        return true
    }

    companion object {
        /** Het model waarmee de herverwerking gedraaid is. */
        const val MODEL = "claude-sonnet-5-5 (herverwerking)"
    }
}

/**
 * Leest na het opstarten de meegeleverde bundel in, op de achtergrond zodat het opstarten er niet op
 * wacht. Stukken die al ingelezen zijn worden overgeslagen, dus een herstart doet alleen wat nog
 * ontbreekt (bijvoorbeeld een stuk waarvan de kaart intussen opnieuw gemaakt is).
 */
@Component
class ReprocessedCardStartup(
    private val importer: ReprocessedCardImporter,
    private val objectMapper: ObjectMapper,
    @Value("\${hkh.reprocessed-cards.resource:herverwerking/kaarten.jsonl.gz}") private val resource: String,
    @Value("\${hkh.reprocessed-cards.source:herverwerking-2026-11}") private val source: String,
    @Value("\${hkh.reprocessed-cards.enabled:true}") private val enabled: Boolean,
) {
    private val logger = LoggerFactory.getLogger(javaClass)

    @EventListener(ApplicationReadyEvent::class)
    fun start() {
        if (!enabled || !ClassPathResource(resource).exists()) return
        Thread({
            try {
                val outcome = importBundle()
                logger.info(
                    "Herverwerking {}: {} ingelezen, {} al aanwezig, {} overgeslagen omdat de tekst gewijzigd is, {} niet in de database",
                    source, outcome.imported, outcome.alreadyImported, outcome.textChanged, outcome.missing,
                )
            } catch (ex: Exception) {
                logger.error("Inlezen van de herverwerking {} mislukt", source, ex)
            }
        }, "herverwerking-inlezen").apply { isDaemon = true }.start()
    }

    fun importBundle(): ReprocessedImportOutcome =
        BufferedReader(InputStreamReader(GZIPInputStream(ClassPathResource(resource).inputStream), Charsets.UTF_8)).use { reader ->
            importer.import(source, reader.lineSequence().filter { it.isNotBlank() }.map(::parse))
        }

    internal fun parse(line: String): ReprocessedCard {
        val node = objectMapper.readTree(line)
        return ReprocessedCard(
            collection = node.path("collection").asText(), ident = node.path("ident").asText(), textHash = node.path("textHash").asText(),
            description = node.path("description").asText(""), digest = node.path("digest").asText(""),
            keywords = (node.path("keywords") as Iterable<JsonNode>).map { it.path(0).asText() to it.path(1).asInt(0) },
        )
    }
}
