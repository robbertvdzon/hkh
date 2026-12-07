package nl.vdzon.hkh.aisearch

import java.time.Instant
import java.util.UUID
import nl.vdzon.hkh.collection.CollectionLinks
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.ObjectMapper

data class ArchiveSourceRow(val collection: String, val ident: String, val title: String)

data class AiAnswerShareState(val token: String?)

data class SharedAiAnswer(
    val question: String,
    val title: String?,
    val answerHtml: String,
    /** Bronnenlijst voor een aparte pagina; null bij antwoorden van vóór die scheiding. */
    val sourcesHtml: String?,
    val sources: List<AiSourceRef>,
    val answeredAt: Instant?,
    val sharedAt: Instant,
    val foundSources: List<ArchiveSourceRow>,
)

@Service
class AiAnswerShareService(
    private val repository: AiSearchRepository,
    private val jdbc: JdbcTemplate,
    private val mapper: ObjectMapper,
) {
    fun sources(identity: AiSearchIdentity, answerId: UUID): List<ArchiveSourceRow> {
        requireOwner(identity, answerId)
        return repository.sourceList(answerId)
    }

    fun state(identity: AiSearchIdentity, answerId: UUID): AiAnswerShareState {
        requireOwner(identity, answerId)
        return AiAnswerShareState(token(answerId))
    }

    @Transactional
    fun create(identity: AiSearchIdentity, answerId: UUID): AiAnswerShareState {
        val answer = requireOwner(identity, answerId)
        if (answer.status != AiTurnStatus.SUCCEEDED || answer.answerHtml.isNullOrBlank()) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Alleen een afgerond antwoord kan worden gedeeld.")
        }
        val question = answer.expandsTurnId?.let(repository::findTurn)?.question ?: answer.question
        // Een herhaalde klik houdt dezelfde link en dezelfde leesversie in stand.
        jdbc.update(
            """
            INSERT INTO ai_answer_share (answer_id, token, question, title, answer_html, sources_html, sources, answered_at)
            SELECT turn_item.id, ?::uuid, ?, ?, ?, ?, ?::jsonb, turn_item.completed_at
            FROM ai_search_turn turn_item JOIN ai_search_session session ON session.id = turn_item.session_id
            WHERE turn_item.id = ?::uuid AND ${identity.predicate("session")}
            ON CONFLICT (answer_id) DO NOTHING
            """.trimIndent(),
            UUID.randomUUID(), CollectionLinks.rewrite(question),
            answer.title?.let(CollectionLinks::rewrite), CollectionLinks.rewrite(answer.answerHtml),
            answer.sourcesHtml?.let(CollectionLinks::rewrite), mapper.writeValueAsString(answer.sources), answerId, identity.id,
        )
        return AiAnswerShareState(token(answerId) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND))
    }

    fun revoke(identity: AiSearchIdentity, answerId: UUID) {
        requireOwner(identity, answerId)
        jdbc.update("DELETE FROM ai_answer_share WHERE answer_id = ?", answerId)
    }

    @Transactional(readOnly = true)
    fun read(token: UUID): SharedAiAnswer = jdbc.query(
        """
        SELECT share.* FROM ai_answer_share share
        JOIN ai_search_turn turn_item ON turn_item.id = share.answer_id
        JOIN ai_search_session session ON session.id = turn_item.session_id
        WHERE share.token = ? AND session.dossier_id IS NULL
        """.trimIndent(),
        { rs, _ ->
            SharedAiAnswer(
                question = rs.getString("question"),
                title = rs.getString("title"),
                answerHtml = rs.getString("answer_html"),
                sourcesHtml = rs.getString("sources_html"),
                sources = buildList {
                    for (node in mapper.readTree(rs.getString("sources"))) {
                        add(AiSourceRef(node.path("collection").asText(), node.path("ident").asText()))
                    }
                },
                answeredAt = rs.getTimestamp("answered_at")?.toInstant(),
                sharedAt = rs.getTimestamp("shared_at").toInstant(),
                foundSources = repository.sourceList(rs.getObject("answer_id", UUID::class.java)),
            )
        },
        token,
    ).singleOrNull() ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Deze deellink is niet meer beschikbaar.")

    private fun token(answerId: UUID): String? = jdbc.queryForList(
        "SELECT token::text FROM ai_answer_share WHERE answer_id = ?", String::class.java, answerId,
    ).singleOrNull()

    private fun requireOwner(identity: AiSearchIdentity, answerId: UUID): AiSearchTurn {
        val answer = repository.findTurn(answerId.toString())
        if (answer == null || !repository.sessionExists(answer.sessionId, identity)) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND)
        }
        return answer
    }
}
