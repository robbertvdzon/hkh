package nl.vdzon.hkh.aisearch.router

import java.net.URI
import java.net.http.HttpClient
import java.time.Duration
import java.util.UUID
import java.util.concurrent.CancellationException
import nl.vdzon.hkh.aisearch.*
import nl.vdzon.hkh.research.KeywordSearchService
import nl.vdzon.hkh.research.ResearchDocumentStore
import org.jsoup.Jsoup
import org.jsoup.nodes.Element
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Service
import org.springframework.web.server.ResponseStatusException
import tools.jackson.databind.JsonNode

@Service
class OpenRouterSearch(
    private val jdbc: JdbcTemplate,
    private val repository: AiSearchRepository,
    private val renderer: AiAnswerRenderer,
    private val keywords: KeywordSearchService,
    private val documents: ResearchDocumentStore,
    private val properties: AiSearchProperties,
    private val budget: RouterBudget,
    @param:Value("\${OPENROUTER_TOKEN:}") private val secret: String,
) {
    private val client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(12)).build()

    fun configured() = properties.enabled && secret.isNotBlank()

    fun create(
        identity: AiSearchIdentity,
        question: String,
        session: String? = null,
        previous: String? = null,
        depth: Boolean = false,
    ): AiSearchTurn {
        if (!configured())
            throw ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "OpenRouter is niet ingesteld.",
            )
        return budget.accept(identity.id, previous, depth) {
            if (repository.activeTurnCount() >= properties.maxActiveSearches.coerceAtLeast(1))
                throw ResponseStatusException(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Er lopen al meerdere onderzoeken.",
                )
            val id =
                session
                    ?: repository.createSession(
                        AiSearchOwner(
                            visitorId = identity.visitorId,
                            userId = identity.userId,
                            userEmail = identity.userEmail,
                        )
                    )
            if (session != null) {
                val turns = repository.turns(id)
                if (
                    !repository.sessionExists(id, identity) ||
                        turns.none { it.id == previous && it.status == AiTurnStatus.SUCCEEDED }
                )
                    throw ResponseStatusException(HttpStatus.NOT_FOUND, "Antwoord niet gevonden.")
                if (turns.count { it.expandsTurnId == null } >= 20 && !depth)
                    throw ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Begin een nieuw gesprek na twintig vragen.",
                    )
                if (
                    repository.hasActiveTurn(id) ||
                        (depth &&
                            turns.any {
                                it.expandsTurnId == previous && it.status == AiTurnStatus.SUCCEEDED
                            })
                )
                    throw ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Dit onderzoek is al gestart.",
                    )
            }
            repository.createTurn(
                id,
                question,
                method = AiResearchMethod.OPENROUTER,
                expandsTurnId = previous.takeIf { depth },
            )
        }
    }

    internal open fun completionUri() = URI.create("https://openrouter.ai/api/v1/chat/completions")

    private fun gateway(turn: AiSearchTurn) =
        object : RouterGateway {
            override val client = this@OpenRouterSearch.client
            override val token = secret
            override val endpoint = completionUri()

            override fun reserve(upper: Double): UUID? {
                checkActive()
                return budget.reserve(turn.id, upper)
            }

            override fun settle(id: UUID, cost: Double?) = budget.settle(id, cost)

            private var checked = 0L

            @Synchronized
            override fun checkActive() {
                if (System.currentTimeMillis() - checked < 250) return
                if (
                    repository.findTurn(turn.id)?.status !in
                        listOf(AiTurnStatus.RUNNING, AiTurnStatus.QUEUED)
                )
                    throw CancellationException()
                checked = System.currentTimeMillis()
            }
        }

    private fun context(source: AiSearchTurn): JsonNode {
        val saved = source.researchStats?.let { mapper.readTree(it) }
        if (source.method == AiResearchMethod.OPENROUTER && saved?.hasNonNull("article") == true)
            return saved
        return mapper.readTree(
            mapper.writeValueAsString(
                mapOf(
                    "question" to source.question,
                    "status" to "done",
                    "article" to Jsoup.parse(source.answerHtml.orEmpty()).text(),
                )
            )
        )
    }

    fun execute(turn: AiSearchTurn, feedback: () -> Unit) {
        if (turn.runtimeJobId != null) {
            repository.fail(turn.id, "Het onderzoek is onderbroken bij een herstart.")
            return
        }
        if (!repository.attachJob(turn.id, "pipeline:router-" + turn.id)) return
        check(configured())
        val (profile, previous) =
            jdbc.queryForObject(
                "SELECT profile,previous_id FROM ai_router_question WHERE turn_id=?::uuid",
                { rs, _ -> rs.getString(1) to rs.getString(2) },
                turn.id,
            )!!
        val set =
            if (profile == "gratis") profiles.getValue(profile)
            else budget.policy().models.getValue(profile)
        val earlier =
            previous?.let { id -> context(repository.turns(turn.sessionId).first { it.id == id }) }
        val depth = turn.expandsTurnId != null
        val prior = if (depth) EarlierArticle(requireNotNull(earlier)) else null
        val follow = if (!depth && earlier != null) FollowUp(earlier) else null
        val run = Run(prior?.question ?: turn.question, set)
        run.resolvedQuestion = prior?.resolvedQuestion
        val gateway = gateway(turn)
        var last = 0L
        var first = true
        var lastPhase = -1
        var showedFact = false
        var showedQuick = false
        var showedArticle = false
        val started = java.time.Instant.now()
        val label =
            when (profile) {
                "budget" -> "Vanwege drukte of de vraaglimiet gebruiken we een goedkoper model."
                "gratis" -> "We gebruiken het gratis model."
                else -> ""
            }
        Research(
                Archive(keywords, documents),
                gateway,
                run,
                {
                    val (progress, message) =
                        when {
                            it.proposalsToVerify > 0 -> 96 to "Correcties controleren"
                            it.articleReady != null ->
                                90 to "Bronnen controleren · ${it.reviewSources} stukken"
                            it.steps.any { s -> s.name == "Artikel" } ->
                                65 to "Artikel schrijven"
                            it.workers > 0 ->
                                20 + 40 * it.workersDone / it.workers to
                                    "Archief doorzoeken · ${it.workersDone} van ${it.workers} onderzoekers klaar"
                            else -> 8 to "Vraag onderzoeken"
                        }
                    // Never throttle the first visible result or a phase transition.
                    val hasArticle = it.article.any(Char::isLetter)
                    val hasQuick = it.quick.isNotBlank()
                    val hasFact = it.facts.isNotEmpty()
                    if (progress != lastPhase || hasFact != showedFact || hasQuick != showedQuick ||
                        hasArticle != showedArticle || it.elapsed - last >= 300 || it.status != "running") {
                        last = it.elapsed
                        lastPhase = progress
                        showedFact = hasFact
                        showedQuick = hasQuick
                        showedArticle = hasArticle
                        // A single provider chunk can contain many facts between two browser polls.
                        val recent = if (hasArticle || it.status != "running") emptyList() else
                            it.facts.takeLast(40).map { fact ->
                                mapOf("at" to started.plusMillis(fact.at).toString(), "text" to fact.text)
                            }
                        val html = markup(it, false)
                        val notice =
                            if (profile != "gratis" && it.steps.any { step -> step.model == FREE })
                                "Een deel van het onderzoek gebruikt het gratis model."
                            else label
                        if (first && (html.isNotEmpty() || it.facts.isNotEmpty())) {
                            feedback()
                            first = false
                        }
                        jdbc.update(
                            """UPDATE ai_search_turn SET status='RUNNING', progress_message=?, progress_percent=?,
                    live_activity=?, steps=?::jsonb, answer_html=?, updated_at=now() WHERE id=?::uuid AND status IN ('RUNNING','QUEUED')""",
                            "$notice $message".trim(),
                            progress,
                            it.facts.lastOrNull()?.text?.takeUnless { hasArticle },
                            mapper.writeValueAsString(recent),
                            html.ifEmpty { null },
                            turn.id,
                        )
                    }
                },
                prior,
                follow,
            )
            .execute()
        val stats =
            mapOf(
                "question" to run.question,
                "status" to run.status,
                "article" to run.article,
                "profile" to profile,
                "resolvedQuestion" to run.resolvedQuestion,
                "findings" to run.findings,
                "warnings" to run.warnings,
                "sources" to run.sources.map { mapOf("number" to it.number, "id" to it.id) },
                "rounds" to run.rounds,
                "firstTextMs" to run.firstText,
                "originalArticle" to run.originalArticle,
                "jobs" to
                    run.steps
                        .filter { it.model != null }
                        .map {
                            mapOf(
                                "role" to it.name,
                                "model" to it.model,
                                "costUsd" to it.cost,
                                "inputTokens" to it.input,
                                "outputTokens" to it.output,
                                "durationMs" to it.duration,
                                "firstMs" to it.first,
                            )
                        },
                "firstFactMs" to run.firstFact,
                "quickMs" to run.quickReady,
                "articleMs" to run.articleReady,
            )
        repository.saveStats(turn.id, mapper.writeValueAsString(stats))
        if (run.status != "done") {
            repository.fail(
                turn.id,
                if (run.status == "empty") "Geen bronnen gevonden."
                else "Het OpenRouter-onderzoek kon niet worden afgerond.",
            )
            return
        }
        val refs = run.sources.associateBy { it.number }
        val citedIds =
            references
                .findAll(run.quick + "\n" + run.article)
                .flatMap { numbers(it) }
                .toMutableSet()
        run.article.lines().mapNotNullTo(citedIds) {
            photo.matchEntire(it.trim())?.groupValues?.get(1)?.toIntOrNull()
        }
        val cited = citedIds.mapNotNull { refs[it] }
        val finalLabel =
            if (profile != "gratis" && run.steps.any { it.model == FREE })
                "Een deel van het onderzoek gebruikte het gratis model."
            else label
        val html =
            (if (finalLabel.isBlank()) "" else Element("p").text(finalLabel).outerHtml()) +
                markup(run, true)
        val output =
            mapOf(
                "title" to run.question,
                "answerHtml" to html,
                "sources" to
                    cited.map {
                        AiSourceRef(it.id.substringBefore('/'), it.id.substringAfter('/'))
                    },
                "suggestedFollowUps" to run.suggestions,
                "moreAvailable" to !depth,
            )
        repository.succeed(
            turn.id,
            renderer.render(mapper.readTree(mapper.writeValueAsString(output))),
        )
    }
}

private val references = Regex("""\[([0-9, ]+)]""")

private fun numbers(match: MatchResult) =
    match.groupValues[1].split(',').mapNotNull { it.trim().toIntOrNull() }

private val photo = Regex("""(?i)^\**foto\s*:?\s*\[?(\d+)\]?[ *.]*$""")

// Construct elements from text only. The existing renderer resolves archive links and images.
internal fun markup(run: Run, final: Boolean): String {
    val refs = run.sources.associate { it.number to it.id }
    val root = Element("div")
    fun line(tag: String, text: String) {
        val el = root.appendElement(tag)
        var start = 0
        for (m in references.findAll(text)) {
            el.appendText(text.substring(start, m.range.first))
            for (n in numbers(m)) {
                val ref = refs[n] ?: continue
                if (final) el.appendElement("a").attr("data-hkh-source", ref).text("[$n]")
                else el.appendText("[$n]")
            }
            start = m.range.last + 1
        }
        el.appendText(text.substring(start))
    }
    if (run.quick.isNotBlank()) {
        root.appendElement("h3").text("In het kort")
        line("p", run.quick)
    }
    if (run.article.isNotBlank()) root.appendElement("h3").text("Uitgebreid artikel")
    for (raw in run.article.lines()) {
        val text = raw.trim()
        val number = photo.matchEntire(text)?.groupValues?.get(1)?.toIntOrNull()
        if (number != null) {
            if (final)
                refs[number]?.let { root.appendElement("figure").attr("data-hkh-source", it) }
        } else if (text.isNotBlank())
            line(if (text.startsWith("#")) "h3" else "p", text.trimStart('#', ' '))
    }
    if (final)
        run.findings
            ?.filter { it.correctie == null }
            ?.forEach { root.appendElement("p").text("Onzeker bij de broncontrole: " + it.reden) }
    return root.html()
}
