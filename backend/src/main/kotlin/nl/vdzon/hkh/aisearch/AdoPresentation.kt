package nl.vdzon.hkh.aisearch

import java.time.Duration
import java.time.Instant
import java.util.UUID
import nl.vdzon.hkh.research.ResearchRef
import nl.vdzon.hkh.requestlog.RequestLogService
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException

@Service
class AdoPresentation(
    private val jdbc: JdbcTemplate,
    private val repository: AiSearchRepository,
    private val shares: AiAnswerShareService,
    private val requestLog: RequestLogService,
) {
    fun enabled(): Boolean = jdbc.queryForList(
        "SELECT value FROM app_setting WHERE key = ?", String::class.java, SETTING,
    ).singleOrNull() == "true"

    fun matches(question: String): Boolean = CLUB.containsMatchIn(question) && enabled()

    fun configure(enabled: Boolean, email: String) {
        if (enabled) originalQuickAnswer()
        jdbc.update(
            """INSERT INTO app_setting (key, value, updated_at, updated_by) VALUES (?, ?, CURRENT_TIMESTAMP, ?)
               ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP, updated_by = EXCLUDED.updated_by""",
            SETTING, enabled.toString(), email,
        )
    }

    private fun originalQuickAnswer(): AiSearchTurn {
        val id = jdbc.queryForList(
            """SELECT q.id::text FROM ai_answer_share s JOIN ai_search_turn a ON a.id = s.answer_id
               JOIN ai_search_session session ON session.id = a.session_id
               JOIN ai_search_turn q ON q.id = a.expands_turn_id AND q.session_id = a.session_id
               WHERE s.token = ? AND session.dossier_id IS NULL AND q.answer_html IS NOT NULL""",
            String::class.java, SHARE_TOKEN,
        ).singleOrNull()
        return id?.let(repository::findTurn) ?: throw ResponseStatusException(
            HttpStatus.CONFLICT, "Het gedeelde ADO-artikel of het bijbehorende snelle antwoord ontbreekt in deze omgeving.",
        )
    }

    fun replay(turn: AiSearchTurn) {
        val parent = turn.expandsTurnId?.let(repository::findTurn)
        val quick = originalQuickAnswer()
        val article = shares.read(SHARE_TOKEN)
        val start = parent?.createdAt ?: turn.createdAt
        val stages = if (parent == null) quickStages(quick) else ARTICLE
        val deadline = start.plusSeconds(if (parent == null) QUICK_SECONDS else ARTICLE_SECONDS)
        val found = article.foundSources.map { ResearchRef(it.collection, it.ident) }
        var previewShown = turn.preview != null
        var lastStage: Stage? = null
        while (Instant.now().isBefore(deadline)) {
            if (!repository.hasActiveReplay(turn.id)) return
            val elapsed = Duration.between(start, Instant.now()).seconds
            val stage = stages.lastOrNull { it.at <= elapsed } ?: stages.first()
            if (stage != lastStage) {
                repository.updateProgress(turn.id, AiTurnStatus.RUNNING, stage.percent, stage.phase)
                repository.updateLiveActivity(turn.id, stage.activity)
                lastStage = stage
            }
            if (parent == null && elapsed >= FIRST_SOURCES_SECONDS && quick.preview != null && !previewShown) {
                repository.recordFoundSources(turn.id, found)
                repository.savePreview(turn.id, quick.preview)
                previewShown = true
                requestLog.firstFeedback(turn.id)
            }
            val next = stages.firstOrNull { it.at > elapsed }?.let { start.plusSeconds(it.at) } ?: deadline
            Thread.sleep(Duration.between(Instant.now(), next).toMillis().coerceAtLeast(1))
        }
        if (!repository.hasActiveReplay(turn.id)) return
        val result = if (parent == null) {
            RenderedAiAnswer(quick.title.orEmpty(), requireNotNull(quick.answerHtml), quick.sourcesHtml, quick.sources, emptyList(), moreAvailable = true)
        } else {
            RenderedAiAnswer(article.title.orEmpty(), article.answerHtml, article.sourcesHtml, article.sources, emptyList())
        }
        if (!previewShown && parent == null) repository.recordFoundSources(turn.id, found)
        repository.succeed(turn.id, result)
    }

    private data class Stage(val at: Long, val percent: Int, val phase: String, val activity: String)

    private companion object {
        const val QUICK_SECONDS = 10L
        const val ARTICLE_SECONDS = 60L
        const val FIRST_SOURCES_SECONDS = 3L
        const val SETTING = "ai-search.ado-presentation"
        val SHARE_TOKEN: UUID = UUID.fromString("507a974c-f199-42b7-8407-fa159a86d6f8")
        val CLUB = Regex("""(?<![\p{L}\p{M}\p{N}_])ADO(?:['’]?20)?(?![\p{L}\p{M}\p{N}_])""")
        fun quickStages(quick: AiSearchTurn): List<Stage> {
            val search = quick.steps.firstOrNull { it.text.startsWith("Zoekt in het archief") }?.text
            val found = quick.preview?.total?.let { "$it archiefstukken gevonden" }
            return listOf(
                Stage(0, 5, "Zoeken in het HKH-archief", search ?: "Zoekt naar ADO’20 en RKSV ADO’20"),
                Stage(FIRST_SOURCES_SECONDS, 36, found ?: "De eerste bronnen zijn gevonden", "Bekijkt de elftalfoto uit 1924"),
                Stage(5, 63, "Bronnen vergelijken", "Vergelijkt de jaartallen rond de oprichting"),
                Stage(8, 86, "Het snelle antwoord schrijven", "Zet de eerste bevindingen op een rij"),
            )
        }

        val ARTICLE = listOf(
            Stage(QUICK_SECONDS, 5, "Bronnen voor het artikel lezen", "Leest over de eerste wedstrijden op het Hofland"),
            Stage(15, 16, "Bronnen voor het artikel lezen", "Bekijkt de beschrijving van het K.S.A.-gebouw"),
            Stage(21, 29, "De clubgeschiedenis uitwerken", "Vergelijkt de bronnen over de verhuizing van het clubterrein"),
            Stage(28, 43, "De clubgeschiedenis uitwerken", "Leest over de aanleg van de sportvelden bij Assumburg"),
            Stage(35, 57, "Het uitgebreide artikel schrijven", "Ordent de gebeurtenissen op jaartal"),
            Stage(41, 69, "Het uitgebreide artikel schrijven", "Schrijft over de oprichting en de eerste elftallen"),
            Stage(47, 81, "Het uitgebreide artikel schrijven", "Verbindt de foto’s aan de geschiedenis van de club"),
            Stage(53, 91, "Het artikel afronden", "Controleert de verwijzingen naar de beeldbank"),
            Stage(57, 97, "Het artikel afronden", "Rondt de bronverwijzingen af"),
        )
    }
}
