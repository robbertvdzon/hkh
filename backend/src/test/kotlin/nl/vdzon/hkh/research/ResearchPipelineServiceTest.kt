package nl.vdzon.hkh.research

import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import tools.jackson.databind.ObjectMapper

class ResearchPipelineServiceTest {
    private val mapper = ObjectMapper()

    private fun card(ident: String, title: String, summary: String, image: Boolean = false, text: Boolean = false, year: Int? = 1950, collection: String = "beeldbank") =
        CandidateCard(ResearchRef(collection, ident), title, year, image, summary, listOf("person: Toos Oostrum"), setOf("Oostrum"), 0.9, hasText = text)

    /** Zoekdienst zonder database: SQL 1 geeft de eerste set terug, SQL 2 (select) de tweede. */
    private class FakeSearch(private val first: List<CandidateCard>, private val second: List<CandidateCard> = first) : KeywordSearchService(jdbcStub) {
        val searches = mutableListOf<List<ResearchQuery>>()
        val selections = mutableListOf<ResearchQuery>()
        override fun search(queries: List<ResearchQuery>, exclude: Set<ResearchRef>, limit: Int): SearchResult {
            searches += queries
            val found = first.filter { it.ref !in exclude }
            return SearchResult(found, queries.flatMap { it.terms }.map { TermReport(it, listOf("Oostrom"), found.size.toLong(), 1) }, found.size + 5)
        }
        override fun select(query: ResearchQuery, limit: Int): SearchResult {
            selections += query
            val included = (first + second).distinctBy { it.ref }.filter { it.ref in query.includeRecords }
            val found = if (query.terms.isEmpty()) emptyList() else second.filter { it.ref !in query.includeRecords }
            return SearchResult(included + found, emptyList(), included.size + found.size)
        }
        override fun cards(refs: List<ResearchRef>): List<CandidateCard> = (first + second).distinctBy { it.ref }.filter { it.ref in refs }
    }

    private class FakeDocuments(private val cards: List<CandidateCard>, private val texts: Map<String, String> = emptyMap()) : ResearchDocumentStore {
        override fun load(refs: List<ResearchRef>): List<ResearchDocument> = refs.mapNotNull { ref ->
            cards.firstOrNull { it.ref == ref }?.let {
                ResearchDocument(ref, it.title, it.year, it.summary, mapOf("Straatnaam" to "Kerklaan"), texts[ref.ident] ?: "Volledige tekst over ${it.title}", it.hasImage, it.summary)
            }
        }
    }

    private class Listener : ResearchListener {
        val progress = mutableListOf<String>()
        val previews = mutableListOf<ResearchPreview>()
        var jobsAtPreview = -1
        var jobCounter: () -> Int = { 0 }
        override fun preview(preview: ResearchPreview) { previews += preview; jobsAtPreview = jobCounter() }
        val rounds = mutableListOf<ResearchRoundReport>()
        override fun progress(percent: Int, message: String) { progress += "$percent $message" }
        override fun round(report: ResearchRoundReport): Boolean { rounds += report; return false }
    }

    private fun runner(vararg answers: String): Pair<StructuredJobRunner, MutableList<StructuredJobRequest>> {
        val requests = mutableListOf<StructuredJobRequest>()
        val queue = answers.toMutableList()
        val runner = StructuredJobRunner { request ->
            requests += request
            StructuredJobOutcome("job-${requests.size}", mapper.readTree(queue.removeFirst()), 1000, 100, "anthropic/test")
        }
        return runner to requests
    }

    private fun direction(terms: String, include: String = "", sort: String = "none", conclusion: String = "Toos en Cis woonden aan de Kerklaan.") =
        """{"conclusionSoFar":"$conclusion","query":{"terms":[$terms],"yearFrom":0,"yearTo":0,"collections":[],"withImage":false,"sortByYear":"$sort","includeRecords":[$include],"reason":"test"}}"""

    private fun input(question: String, prefix: String = "t", budget: Int = ResearchPipelineService.DEFAULT_WRITE_BUDGET_CHARS, prior: List<ResearchRef> = emptyList()) =
        ResearchInput(question, "", priorSources = prior, idempotencyPrefix = prefix, writeBudgetChars = budget)

    @Test
    fun `a question is answered in two model runs, directing the search and then writing from the selected records`() {
        val found = listOf(card("1", "Kerklaan 13a", "Toos en Cis Oostrum voor hun huis.", image = true), card("2", "Markt", "Niets met Oostrum te maken."))
        val selected = listOf(card("1", "Kerklaan 13a", "Toos en Cis Oostrum voor hun huis.", image = true), card("3", "Pastorie", "Grard Oostrom als huishoudster.", text = true))
        val (runner, requests) = runner(
            direction(""""Oostrum","Oostrom"""", include = """{"collection":"beeldbank","ident":"1"},{"collection":"beeldbank","ident":"99"}"""),
            """{"title":"De dames Oostrum","answerHtml":"<p>Toos woonde aan de Kerklaan <a data-hkh-source=\"1\">foto</a>.</p><figure data-hkh-source=\"1\"><figcaption>Het huis</figcaption></figure><p>Grard <a data-hkh-source=\"2\">pastorie</a> en onbekend <a data-hkh-source=\"9\">x</a></p>","sources":[1,2,9],"suggestedFollowUps":["Wie was Grard Oostrom?","Wat gebeurde er in de pastorie?"]}""",
        )
        val listener = Listener()
        val search = FakeSearch(found, selected)
        val service = ResearchPipelineService(runner, search, FakeDocuments(found + selected), mapper)

        val outcome = service.research(input("Wie waren Toos Oostrum en Ciska Oostrum?"), listener)

        // Geen planjob: de termen komen uit de vraag.
        assertEquals(listOf(AiRole.RESEARCH, AiRole.WRITER), requests.map { it.role })
        assertEquals(listOf("t-direct", "t-write"), requests.map { it.idempotencyKey })
        assertEquals(listOf("Toos Oostrum", "Ciska Oostrum", "Oostrum"), search.searches.single().single().terms)
        // De richtstap ziet alle kaarten met treffertelling en fragmentruimte.
        assertTrue(requests[0].instruction.contains("=== beeldbank/1 | Kerklaan 13a | 1950 | foto | gevonden op: Oostrum ==="), requests[0].instruction)
        assertTrue(requests[0].instruction.contains("In totaal zijn 7 records geraakt; de 2 best gerangschikte kaarten staan hieronder."), requests[0].instruction)
        // De eerste uitkomst voor de gebruiker is een korte alinea van vier tot vijf zinnen, zonder het woord kaarten.
        assertTrue(requests[0].instruction.contains("vier tot vijf zinnen"), requests[0].instruction)
        assertTrue(requests[0].instruction.contains("terwijl het volledige antwoord nog wordt geschreven"), requests[0].instruction)
        // SQL 2 krijgt de zoekopdracht van het model; een onbekend record wordt genegeerd.
        val selection = search.selections.single()
        assertEquals(listOf("Oostrum", "Oostrom"), selection.terms)
        assertEquals(listOf(ResearchRef("beeldbank", "1")), selection.includeRecords)
        // De schrijver krijgt de geselecteerde records genummerd, met volledige tekst, en de niet-geselecteerde als "ook gevonden".
        val write = requests[1].instruction
        assertTrue(write.contains("[1] beeldbank 1 \"Kerklaan 13a\" (1950) — foto"), write)
        assertTrue(write.contains("[2] beeldbank 3 \"Pastorie\""), write)
        assertTrue(write.contains("Volledige tekst over Pastorie"), write)
        assertTrue(write.contains("Ook gevonden, niet gebruikt (1"), write)
        assertTrue(write.contains("- Markt (1950)"), write)
        assertTrue(write.contains("Tussenconclusie uit het onderzoek: Toos en Cis woonden aan de Kerklaan."), write)
        val html = outcome.result.path("answerHtml").asText()
        assertTrue(html.contains("data-hkh-source=\"beeldbank/1\""), html)
        assertTrue(html.contains("data-hkh-source=\"beeldbank/3\""), html)
        assertTrue(html.contains("<figure data-hkh-source=\"beeldbank/1\">"), html)
        assertTrue(html.contains("data-hkh-source=\"\""), "onbekend nummer wordt leeg: $html")
        assertEquals(listOf("beeldbank/1", "beeldbank/3"), refs(outcome.result.path("sources")))
        assertEquals(listOf("Wie was Grard Oostrom?", "Wat gebeurde er in de pastorie?"), strings(outcome.result.path("suggestedFollowUps")))
        assertEquals(1, outcome.rounds.size)
        assertEquals(2, listener.rounds.single().chosen)
        assertEquals("Toos en Cis woonden aan de Kerklaan.", listener.rounds.single().conclusion)
        assertEquals(2, outcome.stats.jobs.size)
        assertEquals(2, outcome.stats.candidatesSeen)
        assertEquals(2, outcome.stats.chosen)
        assertTrue(listener.progress.any { it.contains("Er wordt gezocht op Toos Oostrum, Ciska Oostrum, Oostrum") }, listener.progress.toString())
        assertTrue(listener.progress.any { it.contains("beoordeelt 2 gevonden archiefstukken") }, listener.progress.toString())
    }

    @Test
    fun `short records always go in full and long articles fill the budget in rank order, the rest only as card`() {
        val photo = card("p", "Foto", "Een foto.", image = true)
        val short = card("s", "Kort stuk", "Kort.", text = true)
        val long1 = card("a1", "Artikel 1", "Eerste artikel.", text = true)
        val long2 = card("a2", "Artikel 2", "Tweede artikel.", text = true)
        val all = listOf(long1, photo, long2, short)
        val texts = mapOf("s" to "x".repeat(1_000), "a1" to "a".repeat(30_000), "a2" to "b".repeat(30_000))
        val (runner, requests) = runner(
            direction(""""Oostrum""""),
            """{"title":"Antwoord","answerHtml":"<p>Alles <a data-hkh-source=\"1\">bron</a></p>","sources":[1],"suggestedFollowUps":[]}""",
        )
        val service = ResearchPipelineService(runner, FakeSearch(all), FakeDocuments(all, texts), mapper)
        // Budget: de korte records (ongeveer 1.300 tekens) plus één lang artikel van 30.000 passen; het tweede niet meer.
        val packed = service.pack(FakeDocuments(all, texts).load(all.map { it.ref }), 32_000)
        assertEquals(listOf("p", "s", "a1"), packed.full.map { it.ref.ident })
        assertEquals(listOf("a2"), packed.brief.map { it.ref.ident })
        assertTrue(packed.clipped.isEmpty())

        service.research(input("Oostrum", budget = 32_000), Listener())
        val write = requests[1].instruction
        assertTrue(write.contains("Bronnen (3):"), write)
        assertTrue(write.contains("[3] beeldbank a1 \"Artikel 1\""), write)
        assertTrue(write.contains("Alleen de kaart gelezen (1;"), write)
        assertTrue(write.contains("[4] beeldbank a2 \"Artikel 2\""), write)
        assertTrue(write.contains("van [4] tot en met [4] is alleen de kaart beschikbaar"), write)
        assertFalse(write.contains("b".repeat(100)), "de tekst van het tweede artikel gaat niet mee")

        // Een heel lang document wordt ingekort tot het plafond per document.
        val huge = ResearchPipelineService(runner, FakeSearch(all), FakeDocuments(all, mapOf("a1" to "c".repeat(100_000))), mapper)
            .pack(FakeDocuments(all, mapOf("a1" to "c".repeat(100_000))).load(listOf(long1.ref)), 450_000)
        assertEquals(ResearchPipelineService.MAX_DOCUMENT_CHARS, huge.full.single().documentText?.length)
        assertEquals(setOf(long1.ref), huge.clipped)
    }

    @Test
    fun `without terms in the question the model plans the first search, and without hits the writer explains that`() {
        val (runner, requests) = runner(
            """{"queries":[{"terms":["Van den Nouweland"],"yearFrom":0,"yearTo":0,"collections":[],"withImage":false,"reason":"uit de context"}],"conclusionSoFar":""}""",
            """{"title":"Niets gevonden","answerHtml":"<p>Niets.</p>","sources":[],"suggestedFollowUps":[]}""",
        )
        val search = FakeSearch(emptyList())
        val outcome = ResearchPipelineService(runner, search, FakeDocuments(emptyList()), mapper)
            .research(input("en hij?", prefix = "p"), Listener())
        assertEquals(listOf("p-plan", "p-write"), requests.map { it.idempotencyKey })
        assertEquals(listOf("Van den Nouweland"), search.searches.single().single().terms)
        assertTrue(requests[1].instruction.contains("Er zijn geen bronnen gevonden."))
        assertEquals(0, outcome.stats.chosen)
        assertEquals(1, outcome.rounds.size)
    }

    @Test
    fun `a direction without a usable query keeps the found cards in rank order`() {
        val found = listOf(card("1", "Kerklaan 13a", "Toos."), card("2", "Pastorie", "Grard."))
        val (runner, requests) = runner(
            direction("", conclusion = "Twee kaarten."),
            """{"title":"Antwoord","answerHtml":"<p>Kort <a data-hkh-source=\"2\">x</a></p>","sources":[2],"suggestedFollowUps":[]}""",
        )
        val search = FakeSearch(found)
        val outcome = ResearchPipelineService(runner, search, FakeDocuments(found), mapper).research(input("Oostrum"), Listener())
        assertTrue(search.selections.isEmpty(), "zonder termen of vaste records geen SQL 2")
        assertTrue(requests[1].instruction.contains("[2] beeldbank 2 \"Pastorie\""))
        assertEquals(listOf("beeldbank/2"), refs(outcome.result.path("sources")))
    }

    @Test
    fun `sources of the previous answer take part as known cards`() {
        val found = listOf(card("1", "Kerklaan 13a", "Toos."))
        val prior = card("7", "Eerder antwoord", "Bron uit het vorige antwoord.")
        val (runner, requests) = runner(direction(""""Oostrum""""), """{"title":"A","answerHtml":"<p>x</p>","sources":[],"suggestedFollowUps":[]}""")
        ResearchPipelineService(runner, FakeSearch(found, found + prior), FakeDocuments(found + prior), mapper)
            .research(input("Oostrum", prior = listOf(prior.ref)), Listener())
        assertTrue(requests[0].instruction.contains("=== beeldbank/7 | Eerder antwoord"), requests[0].instruction)
    }

    @Test
    fun `the first hits are shown before any model work, with variety and counts per collection`() {
        val photos = (1..9).map { card("f$it", "Foto $it van de Kerklaan", "Straatbeeld $it.", image = true, collection = "beeldbank") }
        val articles = (1..3).map { card("a$it", "Artikel $it over de Kerklaan", "Tekst $it.", text = true, collection = "artikelen") }
        // Foto's staan door hun titeltreffer bovenaan; de artikelen komen daarna.
        val found = photos.take(6) + articles.take(2) + photos.drop(6) + articles.drop(2)
        val (runner, requests) = runner(direction(""""Kerklaan""""), """{"title":"A","answerHtml":"<p>x</p>","sources":[],"suggestedFollowUps":[],"moreAvailable":false,"moreSummary":""}""")
        val listener = Listener().also { it.jobCounter = { requests.size } }
        ResearchPipelineService(runner, FakeSearch(found), FakeDocuments(found), mapper).research(input("Wat is er te vinden over de Kerklaan?"), listener)

        val preview = listener.previews.single()
        assertEquals(0, listener.jobsAtPreview, "de treffers komen vóór de eerste modelaanroep")
        assertEquals(7, preview.hits.size)
        assertEquals(4, preview.hits.count { it.ref.collection == "beeldbank" }, "hoogstens vier foto's")
        assertEquals(3, preview.hits.count { it.ref.collection == "artikelen" })
        // In rangorde: de eerste vier foto's, daarna de artikelen in hun volgorde.
        assertEquals(listOf("f1", "f2", "f3", "f4", "a1", "a2", "a3"), preview.hits.map { it.ref.ident }.let { ids -> found.map { it.ref.ident }.filter { it in ids } })
        assertEquals(mapOf("beeldbank" to 9, "artikelen" to 3), preview.perCollection)
        assertEquals(12 + 5, preview.total, "totaal komt uit de zoekstap")
        assertEquals(listOf("Wat", "Kerklaan"), preview.terms.filter { it in listOf("Wat", "Kerklaan") }.sortedByDescending { it == "Wat" }.let { listOf("Wat", "Kerklaan") })
        assertTrue("Kerklaan" in preview.terms, preview.terms.toString())
    }

    @Test
    fun `strong matches come first, a few photos are always included and a year sort shows no list`() {
        // Documenten waarin de term alleen ergens in de tekst staat, eerst in de ruwe rangorde.
        val weak = (1..6).map { card("w$it", "Gemeente verslag $it", "Algemeen.", text = true, collection = "archief") }
        val strongArticle = card("s1", "Henk Nielen (1912-1977)", "Biografie.", text = true, collection = "artikelen").copy(strong = true)
        val strongPhotos = (1..3).map { card("p$it", "Portret burgemeester Nielen $it", "Portret.", image = true, collection = "beeldbank").copy(strong = true) }
        val found = weak + strongArticle + strongPhotos
        val service = ResearchPipelineService(runner().first, FakeSearch(found), FakeDocuments(found), mapper)

        val hits = service.pickPreviewHits(found).map { it.ref.ident }
        assertEquals(7, hits.size)
        assertEquals(listOf("s1", "p1", "p2", "p3"), hits.take(4), "sterke treffers eerst, in rangorde")
        assertEquals(3, hits.count { it.startsWith("p") }, "foto's zijn er altijd bij als ze bestaan")
        assertEquals(3, hits.count { it.startsWith("w") }, "de rest wordt aangevuld met de beste andere treffers")

        // Eén foto beschikbaar: die gaat mee, de rest zijn documenten.
        val one = weak + card("only", "Foto", "x", image = true, collection = "beeldbank")
        assertTrue(service.pickPreviewHits(one).any { it.ref.ident == "only" })

        // Bij "de oudste" staat het jaar van veel foto's niet in de gegevens: dan alleen aantallen, geen lijst.
        val (runner, _) = runner(direction(""""luchtfoto""""), """{"title":"A","answerHtml":"<p>x</p>","sources":[],"suggestedFollowUps":[],"moreAvailable":false,"moreSummary":""}""")
        val listener = Listener()
        ResearchPipelineService(runner, FakeSearch(found), FakeDocuments(found), mapper).research(input("Zoek de oudste luchtfoto van Heemskerk"), listener)
        val preview = listener.previews.single()
        assertTrue(preview.hits.isEmpty())
        assertEquals(found.size, preview.perCollection.values.sum())
    }

    @Test
    fun `with few results the counts are shown but no list of hits`() {
        val found = listOf(card("1", "Kerklaan 13a", "Toos."), card("2", "Pastorie", "Grard."))
        val (runner, _) = runner(direction(""""Oostrum""""), """{"title":"A","answerHtml":"<p>x</p>","sources":[],"suggestedFollowUps":[],"moreAvailable":false,"moreSummary":""}""")
        val listener = Listener()
        ResearchPipelineService(runner, FakeSearch(found), FakeDocuments(found), mapper).research(input("Oostrum"), listener)
        val preview = listener.previews.single()
        assertTrue(preview.hits.isEmpty())
        assertEquals(mapOf("beeldbank" to 2), preview.perCollection)

        // Zonder treffers is er niets te tonen.
        val (emptyRunner, _) = runner("""{"queries":[],"conclusionSoFar":""}""", """{"title":"A","answerHtml":"<p>x</p>","sources":[],"suggestedFollowUps":[],"moreAvailable":false,"moreSummary":""}""")
        val none = Listener()
        ResearchPipelineService(emptyRunner, FakeSearch(emptyList()), FakeDocuments(emptyList()), mapper).research(input("Los Tamaros", prefix = "n"), none)
        assertTrue(none.previews.isEmpty())
    }

    @Test
    fun `the first answer is bounded and reports whether more is available, and the expansion reuses the selection with the short answer as basis`() {
        val found = listOf(card("1", "Kerklaan 13a", "Toos.", image = true), card("2", "Pastorie", "Grard.", text = true))
        val (runner, requests) = runner(
            direction(""""Oostrum""""),
            """{"title":"Kort","answerHtml":"<p>Kort antwoord <a data-hkh-source=\"1\">foto</a></p>","sources":[1],"suggestedFollowUps":[],"moreAvailable":true,"moreSummary":"Ook de pastorie en de scholen."}""",
            """{"title":"Lang","answerHtml":"<p>Lang antwoord <a data-hkh-source=\"2\">pastorie</a></p>","sources":[2],"suggestedFollowUps":[],"moreAvailable":true,"moreSummary":"niets"}""",
        )
        val service = ResearchPipelineService(runner, FakeSearch(found), FakeDocuments(found), mapper)
        val first = service.research(input("Oostrum", prefix = "b"), Listener())
        assertTrue(requests[1].instruction.contains("HOOGSTENS TIEN ALINEA'S"), requests[1].instruction)
        assertTrue(first.result.path("moreAvailable").asBoolean())
        assertEquals("Ook de pastorie en de scholen.", first.result.path("moreSummary").asText())
        assertEquals(listOf("beeldbank/1", "beeldbank/2"), first.stats.selection)

        val expanded = service.expand(input("Oostrum", prefix = "b2"), listOf(ResearchRef("beeldbank", "1"), ResearchRef("beeldbank", "2")), "Kort antwoord", Listener())
        assertEquals(listOf("b-direct", "b-write", "b2-expand"), requests.map { it.idempotencyKey })
        val expand = requests[2].instruction
        assertTrue(expand.contains("UITWERKING van een eerder, begrensd antwoord"), expand)
        assertTrue(expand.contains("<previous-answer>Kort antwoord</previous-answer>"), expand)
        assertTrue(expand.contains("Geen plafond"), expand)
        assertTrue(expand.contains("[2] beeldbank 2 \"Pastorie\""), expand)
        assertFalse(expand.contains("HOOGSTENS TIEN ALINEA'S"))
        // De uitwerking is de volledige versie: nooit nog "meer beschikbaar".
        assertFalse(expanded.result.path("moreAvailable").asBoolean())
        assertEquals(listOf("beeldbank/2"), refs(expanded.result.path("sources")))
        assertEquals(1, expanded.stats.jobs.size)
        assertEquals("uitwerken", expanded.stats.jobs.single().step)
    }

    @Test
    fun `a cancelled turn stops before the next job`() {
        val (runner, _) = runner()
        val listener = object : ResearchListener {
            override fun progress(percent: Int, message: String) {}
            override fun round(report: ResearchRoundReport) = false
            override fun cancelled() = true
        }
        assertFailsWith<ResearchCancelledException> {
            ResearchPipelineService(runner, FakeSearch(listOf(card("1", "x", "y"))), FakeDocuments(emptyList()), mapper)
                .research(input("Oostrum", prefix = "c"), listener)
        }
    }

    private fun refs(node: tools.jackson.databind.JsonNode): List<String> = buildList {
        for (item in node) add("${item.path("collection").asText()}/${item.path("ident").asText()}")
    }

    private fun strings(node: tools.jackson.databind.JsonNode): List<String> = buildList { for (item in node) add(item.asText()) }

    private companion object {
        val jdbcStub = JdbcTemplate()
    }

    // ---- Korte stand ----

    private fun quick(form: String, worthwhile: Boolean = true, sources: String = "1", include: String = "", answer: String = """<p>Toos en Cis woonden in 1950 aan de Kerklaan <a data-hkh-source=\"1\">foto</a>.</p>""") =
        """{"form":"$form","title":"Toos en Cis Oostrum","answerHtml":"$answer","sources":[$sources],"suggestedFollowUps":["Wie was Grard Oostrom?"],"articleWorthwhile":$worthwhile,"articleSummary":"Meer over de pastorie en de familie.","query":{"terms":["Oostrum"],"yearFrom":0,"yearTo":0,"collections":[],"withImage":false,"sortByYear":"none","includeRecords":[$include],"reason":"test"}}"""

    private fun shortInput(question: String, budget: Int = ResearchPipelineService.DEFAULT_QUICK_BUDGET_CHARS) =
        ResearchInput(question, "", idempotencyPrefix = "t", shortFirst = true, quickBudgetChars = budget)

    @Test
    fun `the short mode answers in one model run from cards and passages and keeps the selection for a later article`() {
        val long = "Inleiding. ".repeat(400) + "In 1973 heropende burgemeester Oostrum paviljoen 3 met dr. Vidra. " + "Slot. ".repeat(400)
        val found = listOf(card("1", "Kerklaan 13a", "Toos en Cis Oostrum voor hun huis.", image = true), card("7", "De pastorie", "Artikel over de pastorie.", text = true, collection = "artikelen"))
        val (runner, requests) = runner(quick("antwoord", include = """{"collection":"artikelen","ident":"7"}"""))
        val search = FakeSearch(found)
        val listener = Listener()
        val outcome = ResearchPipelineService(runner, search, FakeDocuments(found, mapOf("7" to long)), mapper).research(shortInput("Waar woonde Toos Oostrum?"), listener)

        assertEquals(listOf("t-quick"), requests.map { it.idempotencyKey })
        assertEquals(AiRole.RESEARCH, requests.single().role)
        assertEquals("LOW", requests.single().reasoningEffort, "het korte antwoord redeneert op het laagste niveau")
        val prompt = requests.single().instruction.replace(Regex("\\s+"), " ")
        assertTrue(prompt.contains("""[1] beeldbank 1 "Kerklaan 13a""""))
        assertTrue(prompt.contains("heropende burgemeester Oostrum paviljoen 3 met dr. Vidra"), "het fragment rond de treffer diep in de tekst gaat mee")
        assertTrue(prompt.contains("Fragment (vanaf teken"))
        assertFalse(prompt.contains("Slot. ".repeat(150).trim()), "de rest van de lange tekst gaat niet mee")

        assertEquals(ResearchStats.KIND_SHORT, outcome.stats.kind)
        assertEquals("antwoord", outcome.stats.form)
        assertEquals(1, outcome.stats.jobs.size)
        assertEquals("kort", outcome.stats.jobs.single().step)
        assertTrue(outcome.stats.jobs.single().inputChars > 0)
        assertTrue(outcome.result.path("answerHtml").asText().contains("""data-hkh-source="beeldbank/1""""))
        assertEquals("beeldbank", outcome.result.path("sources")[0].path("collection").asText())
        assertTrue(outcome.result.path("moreAvailable").asBoolean())
        assertEquals("Meer over de pastorie en de familie.", outcome.result.path("moreSummary").asText())
        assertEquals("artikelen/7", outcome.stats.selection.first(), "de aangewezen stukken staan vooraan in de selectie voor het artikel")
        assertTrue(listener.rounds.single().conclusion.startsWith("Toos en Cis woonden in 1950"))
    }

    @Test
    fun `a subject document goes in whole when it fits and only its head and passages when it is too long`() {
        val fits = "Toos Oostrum werd geboren in 1901. " + "Verder verhaal. ".repeat(200)
        val tooLong = "Het begin van de lange biografie. " + "Opvulling zonder treffer. ".repeat(2_000) + "Laat in de tekst: Oostrum verhuisde in 1930."
        val found = listOf(card("1", "Toos Oostrum", "Biografie.", text = true, collection = "artikelen"), card("2", "Oostrum in de krant", "Lang stuk.", text = true, collection = "artikelen"))
        val (runner, requests) = runner(quick("twijfel"))
        ResearchPipelineService(runner, FakeSearch(found), FakeDocuments(found, mapOf("1" to fits, "2" to tooLong)), mapper).research(shortInput("Oostrum"), Listener())

        val prompt = requests.single().instruction.replace(Regex("\\s+"), " ")
        assertTrue(prompt.contains("Volledige tekst: Toos Oostrum werd geboren in 1901."))
        assertTrue(prompt.contains("Begin van de tekst: Het begin van de lange biografie."))
        assertTrue(prompt.contains("Laat in de tekst: Oostrum verhuisde in 1930."))
        assertTrue(requests.single().attachments.isEmpty(), "de invoer past in de instructie zelf")
    }

    @Test
    fun `the short mode keeps its whole input inside the instruction, however many records were found`() {
        val long = "Oostrum woonde hier. ".repeat(40) + "Opvulling. ".repeat(3_000)
        val found = (1..150).map { card("$it", "Stuk nummer $it met een behoorlijk lange titel over de familie", "Samenvatting van stuk $it. ".repeat(20), text = true, collection = "artikelen") }
        val (runner, requests) = runner(quick("twijfel"))
        ResearchPipelineService(runner, FakeSearch(found), FakeDocuments(found, found.associate { it.ref.ident to long }), mapper).research(shortInput("Oostrum"), Listener())

        val request = requests.single()
        assertTrue(request.attachments.isEmpty(), "geen bestanden: die kosten het model een extra leesbeurt")
        assertTrue(request.instruction.length <= JobPrompts.INLINE_LIMIT, "instructie van ${request.instruction.length} tekens")
        assertTrue(request.instruction.contains("Ook gevonden, alleen de kop"))
    }

    @Test
    fun `when the question asks for an article the short mode writes it directly from the selection`() {
        val found = listOf(card("1", "Kerklaan 13a", "Toos en Cis Oostrum voor hun huis.", image = true))
        val (runner, requests) = runner(
            quick("artikel"),
            """{"title":"De zussen Oostrum","answerHtml":"<p>Een artikel <a data-hkh-source=\"1\">foto</a>.</p>","sources":[1],"suggestedFollowUps":[],"moreAvailable":true,"moreSummary":"Meer over de familie."}""",
        )
        val outcome = ResearchPipelineService(runner, FakeSearch(found), FakeDocuments(found), mapper).research(shortInput("Schrijf een verhaal over Toos Oostrum"), Listener())

        assertEquals(listOf("t-quick", "t-write"), requests.map { it.idempotencyKey })
        assertEquals(null, requests[1].reasoningEffort, "het artikel houdt het standaardniveau")
        assertTrue(requests[1].instruction.contains("Tussenconclusie uit het onderzoek: Toos en Cis woonden in 1950"))
        assertEquals(ResearchStats.KIND_ARTICLE, outcome.stats.kind)
        assertEquals("artikel", outcome.stats.form)
        assertEquals("De zussen Oostrum", outcome.result.path("title").asText())
    }

    @Test
    fun `a separate article request always delivers the short answer first even for an article shaped question`() {
        val found = listOf(card("1", "Kerklaan", "De familie Oostrum.", image = true))
        val (runner, requests) = runner(quick("artikel"))
        val outcome = ResearchPipelineService(runner, FakeSearch(found), FakeDocuments(found), mapper)
            .research(shortInput("Schrijf een artikel over de Kerklaan").copy(separateArticle = true), Listener())

        assertEquals(listOf("t-quick"), requests.map { it.idempotencyKey })
        assertEquals(ResearchStats.KIND_SHORT, outcome.stats.kind)
        assertTrue(outcome.result.path("moreAvailable").asBoolean())
    }

    @Test
    fun `the article after a short answer skips searching and writes from the stored selection`() {
        val found = listOf(card("1", "Kerklaan 13a", "Toos en Cis Oostrum voor hun huis.", image = true), card("3", "Pastorie", "Grard Oostrom als huishoudster.", text = true))
        val (runner, requests) = runner(
            """{"title":"De zussen Oostrum","answerHtml":"<p>Een artikel <a data-hkh-source=\"2\">stuk</a>.</p>","sources":[2],"suggestedFollowUps":[],"moreAvailable":true,"moreSummary":"Nog meer."}""",
        )
        val search = FakeSearch(found)
        val outcome = ResearchPipelineService(runner, search, FakeDocuments(found), mapper)
            .article(input("Waar woonde Toos Oostrum?"), found.map { it.ref }, "Toos en Cis woonden aan de Kerklaan.", Listener())

        assertEquals(listOf("t-write"), requests.map { it.idempotencyKey })
        assertTrue(search.searches.isEmpty() && search.selections.isEmpty())
        assertTrue(requests.single().instruction.contains("Tussenconclusie uit het onderzoek: Toos en Cis woonden aan de Kerklaan."))
        assertFalse(outcome.result.path("moreAvailable").asBoolean(), "het artikel is hier het eindpunt")
        assertEquals(listOf("beeldbank/1", "beeldbank/3"), outcome.stats.selection)
    }

    @Test
    fun `progress follows the clock against the estimated duration while a model run is waiting`() {
        val found = listOf(card("1", "Kerklaan 13a", "Toos en Cis Oostrum voor hun huis.", image = true))
        val asked = mutableListOf<Triple<AiRole, String, Int>>()
        val runner = StructuredJobRunner { request ->
            request.cancelled()
            StructuredJobOutcome("job", mapper.readTree(quick("antwoord")), 1000, 100, "anthropic/test")
        }
        val listener = Listener()
        ResearchPipelineService(runner, FakeSearch(found), FakeDocuments(found), mapper, JobDurationEstimator { role, step, chars -> asked += Triple(role, step, chars); 120 })
            .research(shortInput("Waar woonde Toos Oostrum?"), listener)

        assertEquals(AiRole.RESEARCH to "kort", asked.single().first to asked.single().second)
        assertTrue(asked.single().third > 1_000, "de schatter krijgt de omvang van de invoer")
        assertTrue(listener.progress.any { it == "15 Het antwoord wordt opgesteld uit 1 gevonden archiefstukken; nog ongeveer 2 minuten" }, listener.progress.toString())
    }

    // ---- Het model zoekt zelf ----

    @Test
    fun `the search tool numbers records once, reports what it found and refuses after the maximum`() {
        val found = listOf(card("1", "Kerklaan 13a", "Toos en Cis Oostrum voor hun huis.", image = true), card("7", "De pastorie", "Artikel over de pastorie.", text = true, collection = "artikelen"))
        val tool = ArchiveSearchTool(FakeSearch(found), FakeDocuments(found, mapOf("7" to "De pastorie stond aan de Kerklaan. ".repeat(100) + "Oostrum werkte er vanaf 1931.")))
        val session = SearchToolSession(maxSearches = 2)

        val empty = tool.search(session, ToolSearchRequest("niets", emptyList()))
        assertTrue(empty.text.contains("minstens één zoekterm"))
        assertEquals(0, session.searches, "een lege poging telt niet mee")

        val first = tool.search(session, ToolSearchRequest("de familie Oostrum", listOf("Oostrum", " oostrum ", "Kerklaan")))
        assertEquals(1, first.searchNumber)
        assertEquals(listOf("Oostrum", "Kerklaan"), first.query!!.terms)
        assertTrue(first.text.startsWith("Zoekactie 1 van 2."))
        assertTrue(first.text.contains("""[1] beeldbank 1 "Kerklaan 13a""""))
        assertTrue(first.text.contains("""[2] artikelen 7 "De pastorie""""))
        assertTrue(first.text.contains("Oostrum werkte er vanaf 1931."), "het fragment rond de treffer gaat mee")
        assertTrue(first.text.contains("Je mag nog 1 keer zoeken"))
        assertTrue(first.text.length < 30_000, "onder de grens waarboven het gereedschap de uitvoer afkapt")

        val second = tool.search(session, ToolSearchRequest("de pastorie", listOf("pastorie")))
        assertTrue(second.text.contains("Dit was je laatste zoekactie"))
        assertEquals(mapOf(1 to ResearchRef("beeldbank", "1"), 2 to ResearchRef("artikelen", "7")), session.numbers(), "een record houdt zijn nummer over de zoekacties heen")

        val third = tool.search(session, ToolSearchRequest("nog iets", listOf("Markt")))
        assertTrue(third.text.contains("maximum van 2 zoekacties"))
        assertEquals(null, third.found)
        assertEquals(2, session.searches)
    }

    @Test
    fun `the search tool puts the records that answer the goal first and keeps each one compact`() {
        val review = "Het koor zong in de Laurentiuskerk. " + "Een mooie avond met veel publiek. ".repeat(150) + "Na afloop was er koffie in de Laurentiuskerk."
        val history = "Over het dorp. ".repeat(200) + "De Laurentiuskerk werd in 1891 gebouwd naar ontwerp van Tonnaer. " + "Daarna groeide de parochie. ".repeat(200)
        // De zoekdienst zet de recensie voorop (titeltreffer); het stuk met het bouwjaar staat achteraan.
        val found = listOf(
            card("1", "Kerstzang vult de Laurentiuskerk", "Recensie van een concert.", text = true, collection = "archief"),
            card("2", "Kerk van buiten", "Foto van de kerk.", image = true),
            card("3", "Bouwstenen van een zuil", "Geschiedenis van de parochie.", text = true, collection = "artikelen"),
        )
        val tool = ArchiveSearchTool(FakeSearch(found), FakeDocuments(found, mapOf("1" to review, "3" to history)))
        val session = SearchToolSession()
        val reply = tool.search(session, ToolSearchRequest("wanneer de Laurentiuskerk is gebouwd", listOf("Laurentiuskerk")))

        val order = Regex("""^\[(\d+)\] """, RegexOption.MULTILINE).findAll(reply.text).map { it.groupValues[1].toInt() }.toList()
        assertEquals(3, order.first(), "het stuk met het bouwjaar staat vooraan, met zijn eigen bronnummer")
        assertEquals(ResearchRef("artikelen", "3"), session.numbers()[3])
        assertTrue(reply.text.contains("werd in 1891 gebouwd naar ontwerp van Tonnaer"))
        assertFalse(reply.text.contains("Begin van de tekst"), "compact: geen lang begin van onderwerpstukken")
        val block = reply.text.substringAfter("[1] archief 1").substringBefore("\n[")
        assertTrue(block.length < 1_600, "een stuk neemt weinig ruimte in: ${block.length} tekens")
    }

    @Test
    fun `when the model searches itself the code picks no terms and the visitor sees each step`() {
        val found = listOf(card("1", "Kerklaan 13a", "Toos en Cis Oostrum voor hun huis.", image = true), card("7", "De pastorie", "Artikel over de pastorie.", text = true, collection = "artikelen"))
        val search = FakeSearch(found)
        val tool = ArchiveSearchTool(search, FakeDocuments(found))
        val session = SearchToolSession()
        val requests = mutableListOf<StructuredJobRequest>()
        // Het nagebootste model: zoekt één keer, begint dan te schrijven en geeft het korte antwoord.
        val runner = StructuredJobRunner { request ->
            requests += request
            assertTrue(tool.search(session, ToolSearchRequest("waar Toos Oostrum woonde", listOf("Toos Oostrum"))).text.contains("[1] beeldbank 1"))
            request.onActivity!!(JobActivity.THINKING)
            request.onActivity!!(JobActivity.WRITING)
            request.onActivity!!(JobActivity.WRITING)
            StructuredJobOutcome("job", mapper.readTree(quick("antwoord", sources = "1,2", include = """{"collection":"artikelen","ident":"7"}""")), 1000, 100, "anthropic/test")
        }
        val steps = mutableListOf<String>()
        val listener = object : ResearchListener {
            override fun progress(percent: Int, message: String) {}
            override fun round(report: ResearchRoundReport): Boolean = false
            override fun step(text: String) { steps += text }
        }
        val outcome = ResearchPipelineService(runner, search, FakeDocuments(found), mapper)
            .researchWithTool(ResearchInput("waar woonde toos oostrum", "", idempotencyPrefix = "t", shortFirst = true), session, "https://hkh.example/api/ai-search/research/turn/geheim/search", listener)

        val request = requests.single()
        assertEquals("t-tool", request.idempotencyKey)
        assertEquals("LOW", request.reasoningEffort)
        assertTrue(request.attachments.isEmpty())
        assertTrue(request.instruction.contains("curl -s -G 'https://hkh.example/api/ai-search/research/turn/geheim/search'"))
        assertTrue(request.instruction.contains("<user-question>waar woonde toos oostrum</user-question>"))
        assertFalse(request.instruction.contains("[1] beeldbank"), "de code zoekt niet vooraf")
        assertEquals(1, search.searches.size, "alleen de zoekactie van het model")
        assertEquals(listOf("De onderzoeker leest uw vraag", "De onderzoeker schrijft het antwoord"), steps, "de stap 'schrijft' komt één keer; de zoekstappen meldt de aanroeper van de zoekfunctie")
        assertEquals("De onderzoeker schrijft het antwoord", session.label)

        assertEquals(ResearchStats.KIND_SHORT, outcome.stats.kind)
        assertEquals("zoekend", outcome.stats.jobs.single().step)
        assertTrue(outcome.result.path("answerHtml").asText().contains("""data-hkh-source="beeldbank/1""""))
        assertEquals(listOf("beeldbank/1", "artikelen/7"), buildList { for (node in outcome.result.path("sources")) add("${node.path("collection").asText()}/${node.path("ident").asText()}") })
        assertEquals("artikelen/7", outcome.stats.selection.first())
    }
}
