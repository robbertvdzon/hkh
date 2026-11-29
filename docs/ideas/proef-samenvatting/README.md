# Experiment: de beste opzet voor de verkorte samenvatting

28 november 2026. Vervolg op [proef-verkorte-samenvatting.md](../proef-verkorte-samenvatting.md),
waar de samenvatting "zin voor zin" 54% van de tekst bleef. De vraag hier: welke opzet en welk model
geven een samenvatting die de grote lijn vasthoudt, zonder vaste lengtegrens, wetend dat een artikel
later uit de oorspronkelijke tekst wordt geschreven.

## Voorstel

**Opzet E met Sonnet 5.5: per onderwerp een alinea, in telegramstijl, waarbij elk onderwerp van het
stuk zijn eigen alinea krijgt.** Dat is de stijl van het Neksloot-voorbeeld.

- Houdt de grote lijn vast: 96% van de hoofdlijnvragen goed, op beide testsets.
- Houdt ook de meeste details vast: 81% en 91% van de detailvragen.
- Leidde in geen van de 180 getoetste vragen tot een fout antwoord.
- Wordt ongeveer een vijfde van de tekst (17% en 20%), zonder dat er een lengte is opgelegd, en is
  daarin stabiel tussen de twee sets.
- De huidige samenvatting in productie haalt 54% en 69% op de hoofdlijn en 17% en 32% op details.

Samen met de omschrijving en de sleutelwoorden in één opdracht wordt de samenvatting wat langer
(29% op vijf stukken), zie [Het voorbeeld](#het-voorbeeld-van-de-definitieve-opdracht).

## De uitslag

Elke variant kreeg dezelfde vragen. Een model (Haiku) beantwoordde ze met alleen de samenvatting
en de kop van het stuk; een ander model (Sonnet) beoordeelde de antwoorden zonder te weten welke
variant welke was.

### Set 1: tien stukken, 92 vragen

| Variant | Deel van de tekst | Hoofdlijn goed | Detail goed | Fout beantwoord |
| --- | --- | --- | --- | --- |
| K · huidige samenvatting in productie | 4% | 30/56 (54%) | 6/36 (17%) | 1 |
| A · alinea voor alinea, kort (Haiku) | 5% | 45/56 (80%) | 7/36 (19%) | 0 |
| B · kern en verloop (Sonnet) | 8% | 51/56 (91%) | 16/36 (44%) | 0 |
| A · alinea voor alinea, kort (Sonnet) | 12% | 55/56 (98%) | 25/36 (69%) | 1 |
| A · alinea voor alinea, kort (Opus) | 12% | 53/56 (95%) | 23/36 (64%) | 0 |
| C · per onderwerp, kort (Sonnet) | 13% | 53/56 (95%) | 28/36 (78%) | 0 |
| **E · elk onderwerp zijn eigen alinea (Sonnet)** | **17%** | **54/56 (96%)** | **29/36 (81%)** | **0** |
| D · elke alinea zijn eigen regel (Sonnet) | 26% | 55/56 (98%) | 32/36 (89%) | 0 |
| D · elke alinea zijn eigen regel (Opus) | 28% | 51/56 (91%) | 31/36 (86%) | 1 |
| Z · hele tekst ingekort, referentie (Sonnet) | 37% | 55/56 (98%) | 35/36 (97%) | 0 |

### Set 2: tien andere stukken, 88 vragen (controle van de twee kandidaten)

| Variant | Deel van de tekst | Hoofdlijn goed | Detail goed | Fout beantwoord |
| --- | --- | --- | --- | --- |
| K · huidige samenvatting in productie | 8% | 37/54 (69%) | 11/34 (32%) | 0 |
| A · alinea voor alinea, kort (Sonnet) | 11% | 50/54 (93%) | 18/34 (53%) | 3 |
| **E · elk onderwerp zijn eigen alinea (Sonnet)** | **20%** | **52/54 (96%)** | **31/34 (91%)** | **0** |

De uitslag per stuk staat in [set1/scores.md](set1/scores.md) en [set2/scores.md](set2/scores.md).

## Wat de uitslag zegt

- **De hoofdlijn is al bij 12% van de tekst vrijwel compleet.** Langer maken levert daarna alleen
  nog details op. Tussen 17% en 37% stijgt de hoofdlijn niet meer.
- **Opzet A (alinea voor alinea, kort) is het zuinigst maar niet stabiel.** Dezelfde opdracht gaf
  op set 2 kortere samenvattingen, miste daar bijna de helft van de details en leidde drie keer tot
  een fout antwoord. Zonder houvast kiest het model per keer een andere lengte.
- **Opzet E geeft dat houvast zonder lengtegrens:** elk onderwerp dat het stuk behandelt krijgt een
  eigen alinea. Een lang stuk met veel onderwerpen wordt daardoor vanzelf langer.
- **Opzet B (kern en verloop) wordt bij elk stuk ongeveer even lang** (1.100 tot 1.700 tekens, ook
  bij een artikel van 54.000 tekens) en mist daardoor de helft van de details.
- **Bij aktes werkt E beter dan A.** Opzet A liet in een akte partijen of percelen weg; E houdt ze
  als onderwerpen vast.
- **Een zwaarder model helpt niet.** Opus scoorde bij dezelfde opdracht niet beter dan Sonnet (95%
  tegen 98% op de hoofdlijn bij A, 91% tegen 98% bij D); de verschillen vallen binnen de ruis van
  een paar vragen. Haiku schrijft veel korter en mist een vijfde van de hoofdlijn.
- **De huidige samenvatting mist een derde tot de helft van de hoofdlijn.** Dat komt overeen met
  wat we wisten: hij is acht zinnen en van lange stukken is alleen het begin gelezen.

## De opzetten

| Code | Opzet | Kern van de opdracht |
| --- | --- | --- |
| K | huidig | de samenvatting van de kaart zoals die nu in de database staat |
| A | alinea voor alinea, kort | per alinea of onderwerp de kern in een of twee zinnen; zo kort als kan |
| B | kern en verloop | eerst "Kern:" in twee of drie zinnen, dan "Verloop:" in enkele alinea's |
| C | per onderwerp, kort | per onderwerp een alinea met naam en dubbele punt; zo kort als kan |
| D | elke alinea zijn eigen regel | als A, maar geen alinea's samenvoegen of overslaan |
| E | elk onderwerp zijn eigen alinea | als C, maar elk onderwerp van het stuk krijgt een alinea |
| Z | hele tekst ingekort | de opzet van de vorige proef: alle gegevens blijven staan |

De volledige opdrachten staan in [set1/opdrachten](set1/opdrachten). Voor alle opzetten gold: niets
toevoegen, niets omrekenen ("volgend jaar" blijft staan), een plan blijft een plan, geen vaste lengte.

## Het voorbeeld van de definitieve opdracht

[opdracht-definitief.md](opdracht-definitief.md) combineert de drie onderdelen in één aanroep:
omschrijving, samenvatting in opzet E en alle sleutelwoorden met hun schrijfwijzen. Die opdracht is
gedraaid op de vijf stukken van de vorige proef; het resultaat staat in
[voorbeeld-definitieve-opdracht.md](voorbeeld-definitieve-opdracht.md).

| Stuk | Tekst | Samenvatting | Verhouding | Sleutelwoorden |
| --- | --- | --- | --- | --- |
| Plan Neksloot (krant) | 5.394 | 2.279 | 42% | 16 |
| Opening station (krant, slechte OCR) | 9.153 | 3.953 | 43% | 27 |
| Sinterklaasintochten (artikel) | 54.455 | 12.396 | 23% | 190 |
| Kapper Bekker (artikel) | 23.153 | 7.427 | 32% | 122 |
| Akte uit 1669 | 2.631 | 1.660 | 63% | 25 |
| **Totaal** | 94.786 | 27.715 | **29%** | |

Twee dingen vallen op:

- **De samenvatting wordt langer als het model ook de sleutelwoorden maakt** (29% tegen 17 tot 20%
  met alleen de samenvatting). Wie alle namen heeft opgezocht, neemt er meer van mee. Wil je dichter
  bij een vijfde blijven, dan moeten samenvatting en sleutelwoorden in twee aparte aanroepen; dat
  kost ongeveer de helft meer.
- **Accenten vielen weg** ("Scandinavie", "geisoleerd"). Dat hoort in de opdracht: gewone
  Nederlandse spelling met trema's en accenten.

De sleutelwoorden zijn op drie na alle letterlijk in de tekst teruggevonden, dus de telling per
sleutelwoord werkt.

## Kosten van de hele run

De gecombineerde opdracht kostte 152.000 tokens en 4,6 minuten voor 95.000 tekens. De vorige opzet
(zin voor zin) kostte voor dezelfde stukken 237.000 tokens en 12,7 minuten.

Voor alle 5.044 stukken met lange tekst (20 miljoen tekens) is dat naar schatting 32 miljoen tokens
en, met zes agents tegelijk, ongeveer drie uur. Het is een schatting uit één run van vijf stukken.

## Beperkingen van deze test

- Twintig stukken en 180 vragen. Een verschil van een of twee vragen tussen varianten is ruis.
- Elke opzet is per set één keer gedraaid. Hoe sterk de lengte van run tot run verschilt is alleen
  bij A en E te zien, omdat die op beide sets liepen.
- De vragen zijn door een model gemaakt (Opus) en de antwoorden door een model beoordeeld (Sonnet).
  Bij elke vraag is gecontroleerd dat het bewijscitaat letterlijk in het stuk staat; de oordelen
  zelf zijn niet door een mens nagekeken.
- De toets meet of het antwoord in de samenvatting te vinden is. Hij meet niet of de samenvatting
  prettig leest of in het echte korte antwoord op de site beter werkt; dat is een volgende stap.
- De stukken komen uit de zoekresultaten rond een paar onderwerpen (Nielen, Bekker, Neksloot) en
  zijn geen willekeurige steekproef uit het archief.

## Waar alles staat

- [set1/stukken](set1/stukken) en [set2/stukken](set2/stukken): per stuk alle samenvattingen onder
  elkaar, en per vraag wat elke variant antwoordde met het oordeel (GOED, NIET of FOUT).
- [set1/opdrachten](set1/opdrachten): de opdrachten voor elke opzet, voor de toetsvragen, het
  beantwoorden en het beoordelen.
- [voorbeeld-definitieve-opdracht.md](voorbeeld-definitieve-opdracht.md): wat de echte run per stuk
  oplevert, met de telling per sleutelwoord.
