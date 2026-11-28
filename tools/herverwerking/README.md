# Herverwerking van de stukken met lange tekst

Eenmalige run (november 2026) die voor elk stuk met meer dan 1.500 tekens documenttekst drie dingen
maakt: een korte omschrijving, een verkorte samenvatting van de hele tekst (per onderwerp een
alinea) en sleutelwoorden over de hele tekst. De proef waarop de keuzes berusten staat in
`docs/ideas/proef-samenvatting`.

1. `exporteer.py werk` zet elk stuk klaar als `werk/stukken/<collectie>_<ident>/origineel.md` en
   verdeelt ze over batches. Leest alleen, uit een kopie van de database.
2. Per batch voeren twee agents (Sonnet) `opdracht-samenvatting.md` en `opdracht-sleutelwoorden.md`
   uit; ze schrijven `omschrijving.md`, `samenvatting.md` en `sleutelwoorden.txt` in de map van het stuk.
3. `bundel.py werk --uit ../../backend/src/main/resources/herverwerking/kaarten.jsonl.gz` controleert
   de uitvoer, telt per sleutelwoord hoe vaak het in de tekst staat, zet de herkomstregel boven de
   samenvatting en maakt de bundel. Wat niet door de controle komt staat in `werk/afgekeurd.json`.
4. De backend leest de bundel na het opstarten in (`ReprocessedCards.kt`). Een stuk waarvan de
   documenttekst sindsdien gewijzigd is wordt overgeslagen. Wat vervangen wordt staat in
   `document_card_replaced` en `keyword_mention_replaced`.

De werkmap staat niet in git.
