package nl.vdzon.hkh.research

import kotlin.test.assertEquals
import kotlin.test.assertTrue
import nl.vdzon.hkh.collection.CollectionItemStore
import nl.vdzon.hkh.collection.ScrapedRecord
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.testcontainers.service.connection.ServiceConnection
import org.springframework.jdbc.core.JdbcTemplate
import org.testcontainers.junit.jupiter.Container
import org.testcontainers.junit.jupiter.Testcontainers
import org.testcontainers.postgresql.PostgreSQLContainer

@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest
class ReprocessedCardImporterIntegrationTest(
    @param:Autowired private val items: CollectionItemStore,
    @param:Autowired private val cards: DocumentCardStore,
    @param:Autowired private val importer: ReprocessedCardImporter,
    @param:Autowired private val startup: ReprocessedCardStartup,
    @param:Autowired private val search: KeywordSearchService,
    @param:Autowired private val jdbc: JdbcTemplate,
) {
    private val text = "Inleiding. " + "Tekst. ".repeat(300) + "In 1964 raakten kampbewoners in een handgemeen bij het woonwagencentrum, zei burgemeester H. Nielen."

    private fun article(ident: String) {
        items.upsert(ScrapedRecord(
            collection = "artikelen", ident = ident, title = "Woonwagencentrum", description = "Krantenbericht.", year = 1964,
            imageUrl = null, pdfUrl = null, detailUrl = "https://example.org/$ident", fields = mapOf("Straatnaam" to "Communicatieweg"),
        ))
        items.saveDocumentText("artikelen", ident, text, "pdf-$ident")
        val pending = cards.pending("artikelen", CARD_EXTRACTION_VERSION, false, 500).single { it.ident == ident }
        cards.save(DocumentCard("artikelen", ident, "Oude samenvatting van acht zinnen.", false, listOf(
            CardKeyword(KeywordType.PERSON, "Nielen", "Oudnaam $ident"),
            CardKeyword(KeywordType.STREET, "Communicatieweg", "Communicatieweg", source = KeywordSource.FIELD),
        ), CARD_EXTRACTION_VERSION, "test", pending.sourceHash))
    }

    private fun textHash(ident: String) = jdbc.queryForObject("SELECT md5(document_text) FROM collection_item WHERE collection = 'artikelen' AND ident = ?", String::class.java, ident)!!

    private fun reprocessed(ident: String, hash: String) = ReprocessedCard(
        "artikelen", ident, hash, "Krantenartikel over een handgemeen op het woonwagencentrum in 1964.",
        "Herkomst: Krantenartikel, 1964.\n\nHeemskerk, woonwagencentrum.\n\nHandgemeen: kampbewoners raakten slaags.\n\nBurgemeester H. Nielen: wil overleg.",
        listOf("burgemeester H. Nielen" to 1, "kampbewoners" to 3, "handgemeen" to 2, "1964" to 1, "kampbewoners" to 9),
    )

    @Test
    fun `import replaces the model keywords and summary, keeps the field keywords and what it replaced, and runs once`() {
        article("rp-1")
        val outcome = importer.import("bundel-a", sequenceOf(reprocessed("rp-1", textHash("rp-1")), reprocessed("rp-bestaat-niet", "x")))
        assertEquals(ReprocessedImportOutcome(imported = 1, alreadyImported = 0, textChanged = 0, missing = 1), outcome)

        val card = cards.find("artikelen", "rp-1")!!
        assertEquals("Krantenartikel over een handgemeen op het woonwagencentrum in 1964.", card.summary)
        assertEquals(CARD_EXTRACTION_VERSION, card.extractionVersion)
        val keywords = card.keywords.associateBy { it.normalized }
        assertEquals(setOf("burgemeester H. Nielen", "kampbewoners", "handgemeen", "1964", "Communicatieweg"), keywords.keys)
        assertEquals(KeywordSource.FIELD, keywords.getValue("Communicatieweg").source)
        assertEquals(KeywordType.YEAR, keywords.getValue("1964").type)
        assertEquals(1964, keywords.getValue("1964").yearFrom)
        assertEquals(KeywordType.OTHER, keywords.getValue("handgemeen").type)
        assertEquals(3, jdbc.queryForObject("SELECT m.occurrences FROM keyword_mention m JOIN keyword k ON k.id = m.keyword_id WHERE m.ident = 'rp-1' AND k.normalized = 'kampbewoners'", Int::class.java))
        // De kaart is niet "nog te doen" voor de nachtelijke extractie.
        assertTrue(cards.pending("artikelen", CARD_EXTRACTION_VERSION, false, 500).none { it.ident == "rp-1" })
        // Wat vervangen is blijft bewaard, en het oude trefwoord zonder stuk is opgeruimd.
        assertEquals("Oude samenvatting van acht zinnen.", jdbc.queryForObject("SELECT summary FROM document_card_replaced WHERE ident = 'rp-1' AND replaced_by = 'bundel-a'", String::class.java))
        assertEquals(listOf("Oudnaam rp-1"), jdbc.queryForList("SELECT normalized FROM keyword_mention_replaced WHERE ident = 'rp-1'", String::class.java))
        assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM keyword WHERE normalized = 'Oudnaam rp-1'", Int::class.java))

        // Zoeken vindt het stuk op een nieuw sleutelwoord; de kaart draagt de verkorte samenvatting, meest genoemde sleutelwoord eerst.
        val found = search.search(listOf(ResearchQuery(terms = listOf("kampbewoners"))), exclude = emptySet()).candidates.first { it.ref.ident == "rp-1" }
        assertTrue(found.strong)
        assertTrue(found.digest.contains("Handgemeen: kampbewoners raakten slaags."), found.digest)
        assertEquals("kampbewoners", found.keywords.first())

        // Nog een keer: niets te doen. Een andere tekst dan waarop de bundel gemaakt is: overslaan.
        assertEquals(1, importer.import("bundel-a", sequenceOf(reprocessed("rp-1", textHash("rp-1")))).alreadyImported)
        article("rp-2")
        assertEquals(1, importer.import("bundel-a", sequenceOf(reprocessed("rp-2", "andere-hash"))).textChanged)
        assertEquals("Oude samenvatting van acht zinnen.", cards.find("artikelen", "rp-2")!!.summary)

        // Maakt de nachtelijke extractie de kaart opnieuw, dan vervalt de verkorte samenvatting; de bundel leest zich daarna weer in.
        cards.save(card.copy(summary = "Opnieuw gemaakt."))
        assertEquals("", jdbc.queryForObject("SELECT digest FROM document_card WHERE ident = 'rp-1'", String::class.java))
        assertEquals(1, importer.import("bundel-a", sequenceOf(reprocessed("rp-1", textHash("rp-1")))).imported)
        assertEquals("Oude samenvatting van acht zinnen.", jdbc.queryForObject("SELECT summary FROM document_card_replaced WHERE ident = 'rp-1' AND replaced_by = 'bundel-a'", String::class.java))
    }

    @Test
    fun `a bundle line is parsed with its keywords and counts`() {
        val card = startup.parse("""{"collection":"archief","ident":"10452","textHash":"abc","description":"Kort.","digest":"Herkomst: x.\n\nLang.","keywords":[["Communicatieweg",3],["1964",1]]}""")
        assertEquals(ReprocessedCard("archief", "10452", "abc", "Kort.", "Herkomst: x.\n\nLang.", listOf("Communicatieweg" to 3, "1964" to 1)), card)
    }

    @Test
    fun `the answer gets the digest paragraphs that fit the question`() {
        val digest = "Herkomst: Krantenartikel, 1964.\n\nHeemskerk, scholen in de nieuwe wijk.\n\nKariboe (Rameaustraat): 158 leerlingen, klassen overvol.\n\n" +
            "Kleuterkaravaan: twee klassen, dreigt eenklassig te worden.\n\nGemeente: bouwt in 1965 een noodlokaal."
        // Kort genoeg: alles behalve de herkomstregel.
        assertEquals(4, QuickSources.digestParagraphs(digest, listOf("Kariboe"), emptyList(), false, 2_000, fill = false).size)
        // Te lang: alleen de alinea die de term raakt; zonder treffer niets, tenzij het stuk over het onderwerp zelf gaat.
        assertEquals(listOf("Kariboe (Rameaustraat): 158 leerlingen, klassen overvol."), QuickSources.digestParagraphs(digest, listOf("Kariboe"), emptyList(), false, 150, fill = false))
        assertTrue(QuickSources.digestParagraphs(digest, listOf("Laurentiuskerk"), emptyList(), false, 150, fill = false).isEmpty())
        assertEquals(listOf("Heemskerk, scholen in de nieuwe wijk."), QuickSources.digestParagraphs(digest, listOf("Laurentiuskerk"), emptyList(), false, 150, fill = true))
    }

    @Test
    fun `a digest paragraph about the term goes before an earlier one that only mentions it`() {
        val route = "Herkomst: Routeboekje.\n\nOpzet: wandeling langs het Huldtoneel, kasteel Marquette, het raadhuis, de St. Laurentiuskerk en de oude toren.\n\n" +
            "Slot Assumburg: adellijk verblijf.\n\nSt. Laurentiuskerk: gebouwd naar ontwerp van J.H. Tonnaer, ter vervanging van een waterstaatskerk."
        // Ook als het zoekdoel niet naar een jaartal vraagt en er maar ruimte is voor één alinea.
        assertEquals(
            listOf("St. Laurentiuskerk: gebouwd naar ontwerp van J.H. Tonnaer, ter vervanging van een waterstaatskerk."),
            QuickSources.digestParagraphs(route, listOf("Laurentiuskerk", "St. Laurentiuskerk"), listOf("bouwgeschiedenis"), false, 150, fill = false),
        )
    }

    companion object {
        @Container
        @ServiceConnection
        @JvmField
        val postgres = PostgreSQLContainer("postgres:16-alpine")
    }
}
