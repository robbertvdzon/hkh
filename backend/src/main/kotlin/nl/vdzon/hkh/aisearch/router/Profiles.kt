package nl.vdzon.hkh.aisearch.router

private const val MUSE = "meta/muse-ember"
private const val HAIKU = "anthropic/claude-haiku-5.5"

data class ModelSet(
    val label: String,
    val quick: String,
    val plan: String,
    val researcher: String,
    val writer: String,
    val audit: String,
    val verify: String,
    val batches: Int = 8,
    val plans: Int = 2,
)

val standard = ModelSet("Gebruikers", MUSE, MUSE, MUSE, HAIKU, "google/gemini-3.8-flash", HAIKU)
val profiles =
    linkedMapOf(
        "gebruikers" to standard,
        "budget" to ModelSet("Budget", MUSE, MUSE, MUSE, MUSE, HAIKU, MUSE, 3),
        "gratis" to ModelSet("Gratis", FREE, FREE, FREE, FREE, FREE, FREE, batches = 1, plans = 1),
    )

internal val mapper = tools.jackson.databind.json.JsonMapper.builder().build()
