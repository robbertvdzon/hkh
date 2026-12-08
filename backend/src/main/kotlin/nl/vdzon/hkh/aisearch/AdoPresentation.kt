package nl.vdzon.hkh.aisearch

import java.time.Duration
import java.time.Instant
import nl.vdzon.hkh.research.ResearchRef
import nl.vdzon.hkh.requestlog.RequestLogService
import org.springframework.core.io.ClassPathResource
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import tools.jackson.databind.ObjectMapper

@Service
class AdoPresentation(
    private val jdbc: JdbcTemplate,
    private val repository: AiSearchRepository,
    mapper: ObjectMapper,
    private val requestLog: RequestLogService,
) {
    private data class Recording(
        val quick: RenderedAiAnswer,
        val article: RenderedAiAnswer,
        val preview: AiSearchPreview,
        val foundSources: List<ResearchRef>,
    )

    private val recording = ClassPathResource("presentation/ado20.json").inputStream.use {
        mapper.readValue(it, Recording::class.java)
    }

    fun enabled(): Boolean = jdbc.queryForList(
        "SELECT value FROM app_setting WHERE key = ?", String::class.java, SETTING,
    ).singleOrNull() == "true"

    fun matches(question: String): Boolean = CLUB.containsMatchIn(question) && enabled()

    fun configure(enabled: Boolean, email: String) {
        jdbc.update(
            """INSERT INTO app_setting (key, value, updated_at, updated_by) VALUES (?, ?, CURRENT_TIMESTAMP, ?)
               ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP, updated_by = EXCLUDED.updated_by""",
            SETTING, enabled.toString(), email,
        )
    }

    fun replay(turn: AiSearchTurn) {
        val parent = turn.expandsTurnId?.let(repository::findTurn)
        val start = parent?.createdAt ?: turn.createdAt
        val stages = if (parent == null) quickStages(recording.preview.total) else ARTICLE
        val deadline = start.plusSeconds(if (parent == null) QUICK_SECONDS else ARTICLE_SECONDS)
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
            if (parent == null && elapsed >= FIRST_SOURCES_SECONDS && !previewShown) {
                repository.recordFoundSources(turn.id, recording.foundSources)
                repository.savePreview(turn.id, recording.preview)
                previewShown = true
                requestLog.firstFeedback(turn.id)
            }
            val next = stages.firstOrNull { it.at > elapsed }?.let { start.plusSeconds(it.at) } ?: deadline
            Thread.sleep(Duration.between(Instant.now(), next).toMillis().coerceAtLeast(1))
        }
        if (!repository.hasActiveReplay(turn.id)) return
        if (!previewShown && parent == null) repository.recordFoundSources(turn.id, recording.foundSources)
        repository.succeed(turn.id, if (parent == null) recording.quick else recording.article)
    }

    private data class Stage(val at: Long, val percent: Int, val phase: String, val activity: String)

    private companion object {
        const val QUICK_SECONDS = 10L
        const val ARTICLE_SECONDS = 60L
        const val FIRST_SOURCES_SECONDS = 3L
        const val SETTING = "ai-search.ado-presentation"
        val CLUB = Regex("""(?<![\p{L}\p{M}\p{N}_])ADO(?:['’]?20)?(?![\p{L}\p{M}\p{N}_])""")
        fun quickStages(total: Int) = listOf(
            Stage(0, 5, "Zoeken in het HKH-archief", "Zoekt naar ADO’20 en RKSV ADO’20"),
            Stage(FIRST_SOURCES_SECONDS, 36, "$total archiefstukken gevonden", "Bekijkt de elftalfoto uit 1924"),
            Stage(5, 63, "Bronnen vergelijken", "Vergelijkt de jaartallen rond de oprichting"),
            Stage(8, 86, "Het snelle antwoord schrijven", "Zet de eerste bevindingen op een rij"),
        )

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
