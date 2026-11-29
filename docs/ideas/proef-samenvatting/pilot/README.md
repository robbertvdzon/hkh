# Tussenstap: honderd stukken, en zoeken met oude tegen nieuwe sleutelwoorden

28 november 2026. Honderd willekeurige stukken met lange tekst (45 transcripties, 30 archiefstukken,
25 artikelen; alleen deze drie collecties hebben lange tekst), verwerkt door Sonnet 5.5 met
[opdracht-samenvatting.md](opdracht-samenvatting.md) en [opdracht-sleutelwoorden.md](opdracht-sleutelwoorden.md).
Per stuk een map met `origineel.md`, `omschrijving.md`, `samenvatting.md` (met herkomstregel uit het
record), `sleutelwoorden.txt` (van het model) en `sleutelwoorden.md` (met telling).

## Omvang

| Collectie | Stukken | Tekst | Samenvatting | Deel van de tekst | Sleutelwoorden per stuk |
| --- | --- | --- | --- | --- | --- |
| transcripties | 45 | 99.147 | 40.835 | 41% | 40 |
| archief | 30 | 106.187 | 50.382 | 47% | 41 |
| artikelen | 25 | 413.740 | 95.577 | 23% | 170 |
| totaal | 100 | 619.074 | 186.794 | 30% | 73 |

Van de 7.251 sleutelwoorden vond het telscript er 103 niet in de tekst terug. Kosten: 1,55 miljoen
tokens en ruim twee minuten per batch van zeventien stukken.

## Zoektoets

Per stuk twee vragen van een bezoeker (één over een naam, één over het onderwerp; Sonnet, met alleen
het origineel). Haiku maakte bij elke vraag zoektermen zonder de stukken te zien, zoals op de site.
[_zoek.py](_zoek.py) bootst de zoekfunctie van de site na (zelfde SQL en scores als
`KeywordSearch.kt`) op een lokale kopie van het hele archief. Gemeten: op welke plaats staat het
stuk waar de vraag bij hoort.

In het hele archief (23.234 records; alleen de honderd proefstukken hebben nieuwe sleutelwoorden):

| | Oud | Nieuw |
| --- | --- | --- |
| Stuk op plaats 1 | 36% | 50% |
| Stuk in de eerste 10 | 68% | 78% |
| Stuk in de eerste 50 | 81% | 90% |
| Stuk niet gevonden | 13 | 6 |
| Andere proefstukken in de eerste 50 (gemiddeld) | 0,7 | 2,7 |

Onderwerpvragen winnen het meest (eerste 50: 73% naar 85%), naamvragen minder (89% naar 95%).

Deze vergelijking is te gunstig: de proefstukken hebben veel meer sleutelwoorden dan de rest van het
archief en winnen daardoor ook van stukken die nog de oude hebben. De laatste regel laat dat zien:
ze duiken bijna vier keer zo vaak op bij vragen waar ze niet bij horen. Eerlijker is de rangorde
binnen de honderd proefstukken zelf, waar oud tegen oud en nieuw tegen nieuw staat:

| Binnen de honderd proefstukken | Oud | Nieuw |
| --- | --- | --- |
| Stuk op plaats 1 | 80% | 74% |
| Stuk in de eerste 3 | 90% | 91% |
| Stuk niet gevonden | 13 | 6 |

## Wat dit zegt

- De nieuwe sleutelwoorden vinden meer: het aantal vragen waarbij het stuk helemaal niet gevonden
  wordt halveert.
- Ze geven ook meer ruis: het juiste stuk staat iets minder vaak op plaats 1, omdat algemene
  woorden ("aan de duin", "hooiland", "roeden") nu bij veel stukken als sleutelwoord staan.
- Per saldo is het zoeken met deze opdracht niet duidelijk beter, alleen ruimer. De onderwerpwoorden
  moeten strenger voordat alle 5.044 stukken gedraaid worden.

## Beperkingen

- Vragen en zoektermen komen van modellen. De vragen bij transcripties zijn erg specifiek ("welke
  akte uit 1682..."), specifieker dan een bezoeker zou typen.
- Bij een derde van de stukken zijn de vragen op het begin van de tekst gebaseerd; dat is in het
  voordeel van de oude sleutelwoorden, die alleen het begin lazen.
- De site sorteert de eerste 50 treffers daarna nog op relevantie voor de vraag; die stap zit niet
  in deze toets.
- De samenvattingen zijn in deze stap niet getoetst (dat deed het experiment in de bovenliggende map).

Alle vragen met termen en rangorde staan in [_zoekresultaat.json](_zoekresultaat.json).

## Vervolg: strengere opdracht, twee modellen en de scoreberekening

De sleutelwoordenopdracht is aangescherpt (onderwerpwoorden alleen als los, onderscheidend woord;
geen archiefcodes; geen maximum) en op dezelfde honderd stukken gedraaid met Sonnet 5.5 en Opus 5.5.
Per stuk: `sleutelwoorden-v1.txt` (eerste opdracht), `sleutelwoorden-s2.txt` (streng, Sonnet),
`sleutelwoorden-o2.txt` (streng, Opus); `sleutelwoorden.txt` en `sleutelwoorden.md` zijn de
Sonnet-versie met telling.

Bij het nalopen van de missers bleek de scoreberekening van de site zelf een oorzaak: een trefwoord
dat maar een deel van de zoekterm dekt ("Velsen" bij "Joop van Velsen") telt nu volledig mee,
waardoor lange stukken met veel trefwoorden gelijk eindigen met het juiste stuk. In `_zoek.py` is
dat als optie gecorrigeerd (`richting`): zo'n treffer telt naar verhouding van zijn lengte.

| Sleutelwoorden | Score | Hele archief: plaats 1 | eerste 10 | eerste 50 | Binnen proef: plaats 1 | eerste 3 | Niet gevonden | Ruis |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| oud | huidig | 36% | 68% | 81% | 80% | 90% | 13 | 0,7 |
| eerste opdracht, Sonnet | huidig | 50% | 78% | 90% | 74% | 91% | 6 | 2,7 |
| streng, Sonnet | huidig | 46% | 76% | 89% | 73% | 92% | 6 | 1,9 |
| streng, Opus | huidig | 48% | 76% | 88% | 76% | 91% | 8 | 1,7 |
| oud | gecorrigeerd | 44% | 71% | 84% | 82% | 90% | 13 | 0,7 |
| eerste opdracht, Sonnet | gecorrigeerd | 58% | 84% | 90% | 81% | 93% | 6 | 2,4 |
| streng, Sonnet | gecorrigeerd | 56% | 82% | 90% | 80% | 93% | 6 | 1,6 |
| streng, Opus | gecorrigeerd | 56% | 82% | 90% | 82% | 92% | 9 | 1,6 |

Ook geprobeerd:
- Woorden weglaten die in meer dan 300 records van het archief voorkomen: minder ruis (1,2), maar
  het stuk wordt weer vaker niet gevonden (12 tot 13 keer). Niet doen.
- De telling per sleutelwoord meewegen in de score: binnen de proefstukken geen verschil (82%
  tegen 82% op plaats 1). In het hele archief lijkt het veel te helpen (plaats 1: 69%), maar dat
  komt doordat alleen de proefstukken een telling hebben en dus een voorsprong krijgen.

## Conclusie

- De correctie in de scoreberekening helpt altijd, ook met de oude sleutelwoorden, en kan los van
  de rest worden ingevoerd.
- Met die correctie zijn de nieuwe sleutelwoorden op de eerlijke maat (binnen de proefstukken) even
  goed op plaats 1 als de oude en beter op de eerste 3 en op het aantal niet gevonden stukken
  (6 tegen 13). In het hele archief staat het juiste stuk vaker in de eerste 10 (82% tegen 71%),
  maar een deel van die winst is de voorsprong van de proefstukken.
- Opus is niet aantoonbaar beter dan Sonnet.
- Streng of ruim maakt voor het vinden weinig uit; streng geeft een derde minder sleutelwoorden
  (4.717 tegen 7.251) en minder ruis.
- De negen vragen die niemand vindt zijn bijna allemaal aktes waarbij de zoektermen algemene
  woorden zijn ("hooiland", "aan de duin"); daar helpt geen sleutelwoord tegen.

## Vervolg 28 en 29 november: gebouwd, hele run gedraaid, ingelezen

**Scorecorrectie.** De correctie uit deze proef zit in `KeywordSearch.kt`: een trefwoord dat maar een
deel van de zoekterm dekt telt naar verhouding van zijn lengte.

**Controle met de echte zoekcode.** De honderd proefstukken zijn lokaal ingelezen met de
inleesfunctie van hkh (`ReprocessedCards.kt`) en de 200 zoekvragen zijn op de echte zoekfunctie
losgelaten. Dat gaf dezelfde cijfers als de nagebouwde versie: juiste stuk in de eerste tien 71%
vóór en 81% na.

**Het korte antwoord.** Zestig inhoudsvragen over details uit het midden of eind van dertig
proefstukken, beantwoord door Haiku met de uitvoer van de zoekfunctie, blind beoordeeld door Sonnet:

| Wat het model krijgt | Goed | Deels | Niet gevonden | Fout |
| --- | --- | --- | --- | --- |
| Vóór inlezen: omschrijving en twee fragmenten | 37 | 6 | 16 | 1 |
| Na inlezen: alinea's uit de verkorte samenvatting en één fragment | 39 | 4 | 17 | 0 |
| Na inlezen: alleen de alinea's uit de verkorte samenvatting | 28 | 11 | 20 | 1 |

De verkorte samenvatting maakt het korte antwoord op detailvragen niet beter en niet slechter; zonder
fragmenten wordt het slechter. Gebouwd is daarom: de passende alinea's uit de samenvatting erbij en
beide fragmenten blijven staan. Die laatste opzet is niet opnieuw door modellen beantwoord.

**De hele run.** 5.044 stukken, 556 agents (Sonnet), tien uur, 63 miljoen tokens. Samenvatting 37%
van de tekst (archief 47%, artikelen 28%, transcripties 43%), 169.748 sleutelwoorden waarvan 2.681
niet letterlijk in de tekst staan. Veertien stukken kwamen niet door de automatische controle; ze
zijn bekeken en goedgekeurd (zwaar verminkte OCR, waar het model de woorden terecht herstelde).

**De zoektoets met alle stukken ingelezen.** Nu elk stuk nieuwe sleutelwoorden heeft valt de
vertekening uit de proef weg, en de winst blijkt kleiner dan met alleen de honderd proefstukken:

| Sleutelwoorden | Plaats 1 | Eerste 10 | Eerste 50 | Niet gevonden |
| --- | --- | --- | --- | --- |
| 200 zoekvragen, vóór | 43% | 71% | 84% | 23 |
| 200 zoekvragen, alleen de proefstukken ingelezen | 55% | 81% | 90% | 14 |
| 200 zoekvragen, alle stukken ingelezen | 47% | 73% | 86% | 18 |
| 60 inhoudsvragen, vóór | 61% | 83% | 90% | 1 |
| 60 inhoudsvragen, alle stukken ingelezen | 65% | 91% | 96% | 1 |

De scripts en opdrachten van de run staan in `tools/herverwerking`.
