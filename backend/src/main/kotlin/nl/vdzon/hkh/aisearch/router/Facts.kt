package nl.vdzon.hkh.aisearch.router

import kotlin.math.min

data class Fact(val worker: Int, val number: Int, val text: String, val quote: String, val at: Long)

internal const val factPrompt =
    """Zoek als archiefonderzoeker naar concrete feiten die de vraag helpen beantwoorden. Lever direct per vondst één regel in deze vorm:
bronnummer | korte zelfstandige Nederlandse zin | letterlijk aaneengesloten bewijs uit tekst of beschrijving
Gebruik het gehele getal nr zonder haken. Kopieer 5 tot 24 woorden letterlijk als bewijs, zonder weglatingstekens, aanhalingstekens of regeleinden. Gebruik geen koppen of opsommingstekens. Noem de betrokken persoon of plaats in de zin. Houd getuigenissen, vermoedens en harde feiten uit elkaar. Een foto of winkel bewijst geen bewoning. Zoek diverse bronnen en ook tegenstrijdige gegevens. Geen herhaling. Maximaal 16 regels. Als er niets relevants is, schrijf alleen GEEN."""

internal const val factWriter =
    """ Je krijgt voorlopige vondsten van verschillende onderzoekers met letterlijke bewijsfragmenten, en een lijst fotobeschrijvingen. Gebruik de originele bronnummers, ook in de openingsalinea. Geef geen fragmenten zonder bronverwijzing. Toets elke bewering aan de letterlijke passage en laat details zonder steun weg. Verwar verschillende personen, gebeurtenissen, plaatsen en jaartallen niet. Geef een korter artikel als er te weinig materiaal is. Begin iedere nieuwe sectie met een eigen regel ## gevolgd door een informatieve tussenkop. Gebruik uitsluitend de opgegeven fotonummers."""

// Process only complete lines. Chunks may end anywhere in a field or contain many rows.
internal class FactStream(docs: List<Document>, private val accept: (Int, String, String) -> Unit) {
    private val evidence =
        docs
            .groupBy { it.nr }
            .mapValues { (_, parts) ->
                parts.flatMap { listOf(it.beschrijving, it.tekst) }.map { compact(it) }
            }
    private var offset = 0
    var rejected = 0
        private set

    private fun compact(s: String) = s.trim().replace(Regex("\\s+"), " ")

    private fun line(value: String) {
        val fields = value.trim().split('|', limit = 3).map { it.trim() }
        if (fields.size != 3) return
        val nr = fields[0].trim('[', ']').toIntOrNull()
        val sentence = fields[1]
        val quote = compact(fields[2].trim('"', '“', '”', '«', '»'))
        if (
            nr == null ||
                sentence.length !in 8..400 ||
                quote.length !in 12..350 ||
                evidence[nr]?.any { it.contains(quote, ignoreCase = true) } != true
        ) {
            rejected++
            return
        }
        accept(nr, sentence, quote)
    }

    fun feed(text: StringBuilder) {
        while (true) {
            val end = text.indexOf("\n", offset)
            if (end < 0) return
            line(text.substring(offset, end))
            offset = end + 1
        }
    }

    fun finish(text: String) {
        if (offset < text.length) line(text.substring(offset))
    }
}

internal const val batchSize = 65000

internal fun batchDocs(
    items: List<Item>,
    numbers: Map<Item, Int>,
    terms: List<String>,
    maxBatches: Int = 8,
): List<List<Document>> {
    // At most eight bounded requests. First cover as many distinct sources as possible.
    val estimated =
        items.sumOf { it.text.length.toLong() + it.description.length.coerceAtMost(1250) + 200 }
    val spread = if (estimated > batchSize * 5) maxBatches else min(min(4, maxBatches), items.size)
    val batches = List(maxBatches) { mutableListOf<Document>() }
    val space = IntArray(maxBatches) { batchSize }
    fun add(d: Document): Boolean {
        val bytes = mapper.writeValueAsBytes(d).size + 1
        val i =
            (0 until spread).filter { space[it] >= bytes }.maxByOrNull { space[it] }
                ?: space.indices.firstOrNull { space[it] >= bytes }
                ?: return false
        batches[i].add(d)
        space[i] -= bytes
        return true
    }
    val extra = mutableListOf<Pair<Int, Document>>()
    for (d in items) {
        val doc =
            Document(
                numbers.getValue(d),
                d.id.substringBefore('/'),
                d.title.take(350),
                d.year,
                d.description.ifBlank { d.summary }.take(1250),
                "",
            )
        val chunks = d.text.chunked(10000)
        if (chunks.isEmpty()) {
            add(doc)
            continue
        }
        val ordered =
            chunks.withIndex().sortedByDescending { (i, chunk) ->
                val t = normalize(chunk)
                terms.count { it in t } * 2 + if (i == 0) 1 else 0
            }
        val top = ordered.first().value
        if (!add(doc.copy(tekst = top))) {
            if (!add(doc.copy(tekst = top.take(min(1500, top.length))))) add(doc)
        }
        for ((rank, part) in ordered.drop(1).withIndex()) extra.add(
            rank to doc.copy(tekst = part.value)
        )
    }
    for ((_, part) in extra.sortedBy { it.first }) if (!add(part) && space.max() < 1000) break
    return batches.filter { it.isNotEmpty() }
}
