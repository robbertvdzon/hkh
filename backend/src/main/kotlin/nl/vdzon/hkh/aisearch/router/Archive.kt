package nl.vdzon.hkh.aisearch.router

import java.text.Normalizer
import nl.vdzon.hkh.research.*

private val punctuation = Regex("[^a-z0-9]+")
private val marks = Regex("\\p{M}+")

internal fun normalize(input: String) =
    Normalizer.normalize(input.lowercase(), Normalizer.Form.NFD)
        .replace(marks, "")
        .replace(Regex("['’]"), "")
        .replace(punctuation, " ")
        .trim()

private val stop =
    "wat wie waar wanneer hoe welke waarom weet je over van de een het en er op in door aan tijdens dat niet veel mensen zijn leuke feitjes woonden kan wil ik mij met voor uit is te om vertel kun meer heemskerk"
        .split(" ")
        .toSet()

internal fun literalTerms(question: String): List<String> {
    val words = normalize(question).split(" ").filter { it.length >= 2 && it !in stop }
    return words.ifEmpty { listOf(normalize(question)) }.distinct().take(8)
}

data class Item(
    val id: String,
    val title: String,
    val year: String,
    val description: String,
    val text: String,
    val summary: String = "",
)

data class Source(
    val number: Int,
    val id: String,
    val title: String,
    val year: String,
    val excerpt: String,
)

internal class Archive(
    private val keywords: KeywordSearchService,
    private val documents: ResearchDocumentStore,
) {
    private val collections =
        listOf(
            "archief",
            "beeldbank",
            "artikelen",
            "library",
            "objecten",
            "transcripties",
            "bidprent",
        )
    private val cache = mutableMapOf<ResearchRef, Item>()

    fun search(terms: List<String>, limit: Int): List<Item> {
        val hits =
            keywords.search(
                listOf(ResearchQuery(terms, collections = collections)),
                emptySet(),
                limit,
            )
        return load(hits.candidates.map { it.ref })
    }

    fun previous(ids: Set<String>) =
        load(ids.map { ResearchRef(it.substringBefore('/'), it.substringAfter('/')) })

    private fun load(refs: List<ResearchRef>): List<Item> {
        val safe = refs.distinct().filter { it.collection in collections }
        documents.load(safe.filterNot(cache::containsKey)).forEach { d ->
            cache[d.ref] =
                Item(
                    d.ref.toString(),
                    d.title.take(350),
                    d.year?.toString().orEmpty(),
                    d.description,
                    d.documentText.orEmpty(),
                    d.summary.orEmpty(),
                )
        }
        return safe.mapNotNull(cache::get)
    }
}
