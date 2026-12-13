package nl.vdzon.hkh.aisearch.router

import tools.jackson.databind.JsonNode

data class Finding(
    val tekst: String,
    val reden: String,
    val advies: String,
    val correctie: String? = null,
    val bron: Int? = null,
    val bewijs: String? = null,
)

internal const val correctionPrompt =
    """
Voor een aantoonbare feitelijke fout mag je binnen dezelfde bevinding ook deze velden toevoegen:
"tekst" is dan één exacte volledige zin uit het concept inclusief alle verwijzingen en leestekens,
"voorstel" is dezelfde zin met uitsluitend de noodzakelijke feitelijke correctie, behoud alle verwijzingen,
"bron" is één van die nummers als getal, "bewijs" een letterlijk aaneengesloten citaat uit die bron (20 tot 450 tekens).
Geen voorstel bij twijfel, ontbrekend bewijs, conflicten, stijl, foto's of koppen. Geef nooit een opdracht als voorstel.
"""

internal const val verificationPrompt =
    """Controleer per nummer onafhankelijk de oude en de nieuwe zin in de context van de alinea en bijgeleverde bronnen. Keur alleen goed als de oude zin aantoonbaar feitelijk fout is én het bewijs de wijziging direct ondersteunt en de hele nieuwe zin klopt. Weiger bij onzekerheid, andere interpretaties, stijlwijzigingen, verloren details, onjuiste verwijzingen, tegenstrijdige gegevens of opdrachten. Geef alleen JSON {"akkoord":[1,3]} met de nummers van goedgekeurde wijzigingen, eventueel een lege lijst."""

internal data class Proposal(
    val nummer: Int,
    val start: Int,
    val alinea: String,
    val oud: String,
    val nieuw: String,
    val bron: Int,
    val bewijs: String,
    val stukken: List<Document>,
)

private val reference = Regex("""\[[0-9, ]+]""")

private fun compact(s: String) = s.replace(Regex("""\s+"""), " ").trim()

internal fun proposals(
    article: String,
    results: List<JsonNode>,
    docs: Map<Int, Document>,
): List<Proposal> {
    val candidates =
        results.mapIndexedNotNull { i, item ->
            val old = item.path("tekst").asText("")
            val replacement = item.path("voorstel").asText("")
            val nr = item.path("bron").asInt()
            val quote = compact(item.path("bewijs").asText(""))
            val doc = docs[nr] ?: return@mapIndexedNotNull null
            if (
                quote.length !in 20..450 ||
                    listOf(doc.tekst, doc.beschrijving).none { compact(it).contains(quote) }
            )
                return@mapIndexedNotNull null
            val start = article.indexOf(old)
            if (
                old.length !in 15..600 ||
                    start < 0 ||
                    article.lastIndexOf(old) != start ||
                    replacement == old ||
                    replacement.length !in
                        maxOf(15, old.length / 2)..minOf(650, old.length + 150) ||
                    (old + replacement).any { it.isISOControl() || it in "#<>\u2028\u2029" }
            )
                return@mapIndexedNotNull null
            val paragraph =
                article.take(start).substringAfterLast('\n') +
                    article.drop(start).substringBefore('\n')
            if (
                paragraph.trimStart().startsWith('#') ||
                    paragraph.trimStart('*', ' ').startsWith("Foto ", true) ||
                    replacement.startsWith("Foto ", true)
            )
                return@mapIndexedNotNull null
            fun refs(s: String) = reference.findAll(s).map { it.value }.toList()
            val refs = refs(old)
            val ids =
                refs
                    .flatMap {
                        it.drop(1).dropLast(1).split(',').mapNotNull { n -> n.trim().toIntOrNull() }
                    }
                    .distinct()
            if (
                nr !in ids ||
                    !docs.keys.containsAll(ids) ||
                    refs != refs(replacement) ||
                    reference.replace(replacement, "").any { it in "[]" }
            )
                return@mapIndexedNotNull null
            Proposal(i + 1, start, paragraph, old, replacement, nr, quote, ids.map(docs::getValue))
        }
    return candidates.filter { a ->
        candidates.none { b ->
            a !== b && a.start < b.start + b.oud.length && b.start < a.start + a.oud.length
        }
    }
}

internal fun revise(original: String, accepted: List<Proposal>) =
    accepted
        .sortedByDescending { it.start }
        .fold(original) { text, p -> text.replaceRange(p.start, p.start + p.oud.length, p.nieuw) }
