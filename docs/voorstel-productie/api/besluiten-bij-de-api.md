# Besluiten bij het ontwerp van de API

Het ontwerp in [index.html](index.html) is volledig uitgeschreven. Om dat te kunnen, is op een
aantal punten een keuze gemaakt die nog niet door jou of door de HKH is genomen. Die keuzes staan
hier, zodat ze niet ongemerkt vast komen te liggen.

Bij elk punt staat wat er nu in het ontwerp staat en wat er verandert bij een andere keuze. Wie
niets zegt, krijgt wat er nu staat.

**Stand: 12 december 2026. Nog geen enkel punt is bevestigd.**

## A. Keuzes die de opzet bepalen

Deze zes raken veel adressen tegelijk. Ze zijn het eerst nodig.

| Nr | Vraag | Zo staat het nu in het ontwerp | Bij een andere keuze |
|---|---|---|---|
| A1 | Engels of Nederlands in de adressen en veldnamen? | Engels, zoals de code (`/v1/editorial/activities`, `readyToPublish`). Alles wat een mens leest, is Nederlands. | Nederlands kan (`/v1/redactie/activiteiten`). Dan worden alle adressen en velden hernoemd; de opzet blijft gelijk. |
| A2 | Kunnen bezoekers inloggen? | Ja, met Google, alleen om gesprekken met de AI te bewaren en antwoorden te delen. Nooit verplicht. | Zonder inlog vervalt de hele Account-API. Gesprekken staan dan alleen in de browser en verdwijnen na dertig dagen. Delen moet dan anders: zonder inlog, en dus zonder iemand die het delen kan stoppen. |
| A3 | Wat mag de AI met nummers van Heemskring die nog niet vrij zijn? | Een instelling met drie standen. De voorkeursstand is `find_only`: de AI vindt het nummer en krijgt de titel, het jaar en een korte samenvatting, maar niet de tekst. Citeren kan dan niet, ook niet als iemand erom vraagt. | `off`: de AI ziet deze nummers niet. `free`: de AI krijgt ook de tekst. "Alleen voor leden" kan niet, want de server weet niet wie lid is. Dit is een besluit van de HKH. |
| A4 | Verstuurt de server e-mail? | Ja: de bevestiging van een inschrijving (met de link om af te melden), afmelden, een plaats van de wachtlijst, afgelasten, en een melding aan redacteuren bij een nieuw bericht. Via de mailserver van de hosting. | Zonder e-mail vervalt het zelf afmelden via een link; afmelden gaat dan via de HKH. De wachtlijst kan dan niemand inlichten. Nodig van de HKH: een afzenderadres, en nagaan of de hosting dit toelaat. |
| A5 | Hoe schrijft de redactie tekst met opmaak en foto's? | Als Markdown. Een foto in de tekst is `![beschrijving](media:med_92)`, met het nummer van een geüploade foto. Het beheer kan daar knoppen voor geven, zodat niemand de tekens hoeft te kennen. | Een tekstverwerker die HTML bewaart. Dat geeft meer vrijheid in de opmaak, maar ook meer kans op een rommelige site, en de server moet de HTML dan streng schoonmaken. |
| A6 | Wat komt niet terug uit het proefmodel? | Vier dingen: het bijsturen en uitbreiden van een antwoord van de AI, het onderzoeken door medewerkers door het hele archief, een antwoord als pdf (dat kan met afdrukken in de browser), en de dossiers. | Elk van de vier kan terugkomen als een eigen onderdeel. Dat is dan nieuw ontwerpwerk. |

## B. Regels die zijn ingevuld

Dit zijn regels waar het proefmodel geen of een ander antwoord op had. Ze zijn zo gekozen dat het
geheel klopt. Kijk of ze passen bij hoe de HKH werkt.

### Inschrijven

| Nr | Zo staat het nu in het ontwerp |
|---|---|
| B1 | Het aantal plaatsen telt in personen. Een inschrijving voor drie personen neemt drie plaatsen. |
| B2 | Een inschrijving wordt nooit gesplitst: past ze niet in haar geheel, dan gaat ze in haar geheel naar de wachtlijst. |
| B3 | De wachtlijst schuift vanzelf door, in de volgorde van inschrijven. Wie niet past, wordt overgeslagen en houdt zijn plek; de volgende die wel past, krijgt de plaats. |
| B4 | Eén e-mailadres kan voor één activiteit maar één inschrijving hebben. Het adres wordt niet eerst bevestigd met een link. |
| B5 | Zelf afmelden kan tot het begin van de activiteit, en alleen de hele inschrijving. Minder personen doorgeven gaat via de redactie. |
| B6 | Per inschrijving ten hoogste een aantal personen dat per activiteit wordt ingesteld (`maxPersons`). |
| B7 | De redactie kan iemand toevoegen boven het maximum (`force`), en iemand zonder e-mailadres. |
| B8 | Afgelasten is een eigen handeling: inschrijven stopt meteen, de deelnemers krijgen een e-mail, en na publiceren staat het op de site. |
| B9 | Er is geen "stuur een bericht aan alle deelnemers". Wel de deelnemerslijst als bestand voor Excel. |
| B10 | Een voorbije activiteit verdwijnt 's nachts vanzelf van de site. In het beheer blijft ze staan. |

### Inhoud en publiceren

| Nr | Zo staat het nu in het ontwerp |
|---|---|
| B11 | Alleen wat een redacteur heeft klaargezet, kan worden gepubliceerd. Wie publiceert, kiest uit wat klaarstaat. |
| B12 | De vaste pagina's en hun velden liggen vast in de sjablonen van de site. De redactie vult de velden, maar maakt geen pagina's aan. |
| B13 | Een nieuwsbrief is een bericht met een pdf erbij. |
| B14 | Het adres van een bericht of activiteit op de site wordt bij de eerste publicatie uit de titel gemaakt en verandert daarna niet meer. |
| B15 | Een foto kan niet worden verwijderd zolang ze ergens wordt gebruikt. Het origineel van een foto gaat niet naar de hosting; alleen de verkleiningen. |
| B16 | Een voorbeeld van de site staat een uur op een niet te raden adres onder het beheer. |
| B17 | Redacteuren krijgen een e-mail bij een nieuw bericht als ze dat zelf aanzetten. De afzender krijgt geen kopie. |

### Privacy en bewaren

| Nr | Zo staat het nu in het ontwerp |
|---|---|
| B18 | Inschrijvingen worden drie maanden na de activiteit verwijderd; de tellingen blijven. |
| B19 | Een bericht wordt een jaar na het afhandelen verwijderd. |
| B20 | Een gesprek met de AI zonder account wordt dertig dagen na de laatste vraag verwijderd; met een account blijft het tot de persoon het verwijdert. |
| B21 | Het technische beheer ziet welke vragen aan de AI zijn gesteld, negentig dagen lang, zonder wie ze stelde. |
| B22 | Een bezoeker kan zijn eigen account verwijderen. |
| B23 | De overige termijnen (logboeken, e-mail, bestanden van hkh-workflow) staan in de pagina onder "Gegevens en taken". |

### Grenzen

| Nr | Zo staat het nu in het ontwerp |
|---|---|
| B24 | Een inlog is zeven dagen geldig. Inloggen kan alleen met Google. |
| B25 | Per bezoeker: 120 aanroepen per minuut, 5 formulieren per uur. Een bezoeker is hier een internetadres. |
| B26 | Vragen aan de AI: 10 per bezoeker per dag en 150 in totaal per dag; een vraag is ten hoogste 500 tekens; een gesprek ten hoogste 20 vragen. De eerste twee zijn in te stellen. |
| B27 | Tegen spam: een onzichtbaar veld in elk formulier en de grenzen hierboven. Geen puzzel (captcha). |
| B28 | Een foto is ten hoogste 20 MB, een pdf 50 MB. |

### Techniek

| Nr | Zo staat het nu in het ontwerp |
|---|---|
| B29 | Productie kan alleen naar een versie die eerst op test heeft gedraaid. |
| B30 | Een back-up terugzetten op productie kan alleen nadat dezelfde back-up op test is teruggezet. Op test staan dan tijdelijk de echte gegevens van productie, ook van inschrijvers. |
| B31 | Back-ups blijven dertig dagen op de schijf van de HKH en zeven dagen versleuteld op de hosting. |
| B32 | Van nieuwe lange archiefstukken maakt de AI 's nachts een samenvatting, ten hoogste twintig per nacht. Dat gebruikt het abonnement. |
| B33 | Test vullen neemt de inhoud altijd mee, het archief naar keuze, en de inschrijvingen alleen met verzonnen namen. Accounts, berichten en gesprekken gaan nooit mee. |
| B34 | De technisch beheerder kan op de hosting meekijken, ook in de bestanden van ZCBS, alleen-lezen. |

## C. Wat van anderen afhangt

Deze punten kan het ontwerp niet zelf beslissen. Ze staan ook in
[hoofdstuk 13](../11-13-beveiliging-stappen-open-punten.md).

| Nr | Vraag | Wie |
|---|---|---|
| C1 | Mag er via de mailserver van de hosting e-mail worden verstuurd, en vanaf welk adres? | HKH en de beheerder van de hosting |
| C2 | Staan de voorwaarden van het Claude-abonnement gebruik door bezoekers van de site toe, en hoeveel vragen per dag kan het aan? | HKH |
| C3 | Waaraan is een nummer van Heemskring te herkennen in de bestanden van ZCBS? Zonder dat geldt voor elk niet-gepubliceerd stuk de strenge regel. | beheerder van ZCBS |
| C4 | Op welke schijf van de HKH komt de back-up? | HKH |

## Wat er sinds de vorige versie is bijgekomen

De vorige versie had 120 adressen; deze heeft er 139. De toevoegingen:

- **Publiek:** een inschrijving bekijken met de code uit de e-mail, vóór het afmelden.
- **Account:** het eigen account verwijderen. Vervallen: een antwoord als pdf.
- **Redactie:** wijzigingen weggooien (pagina, bericht, activiteit), afgelasten en dat terugdraaien,
  een foto bekijken in het beheer, een bericht verwijderen.
- **Techniek:** een bestand van de hosting ophalen, de afloop van een reeks proefvragen, van een
  back-up, van het terugzetten en van het vullen van test, en twee adressen voor e-mail.
- **Workflow:** een verzoek om bestanden afsluiten.
- **Intern:** melden dat een vraag niet lukte, een samenvatting inleveren, en logregels melden.

Gewijzigd: het ophalen van opdrachten door hkh-workflow verandert niets meer aan de opdracht
(lezen mag nooit iets wijzigen); de bronnen van een antwoord hangen onder het gesprek; in het
startscherm van de redactie zijn `serverReachable` en `newRegistrations` vervangen.
