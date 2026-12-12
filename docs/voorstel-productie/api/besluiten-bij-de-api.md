# Besluiten bij het ontwerp van de API

Het ontwerp in [index.html](index.html) is volledig uitgeschreven. Om dat te kunnen, is op een
aantal punten een keuze gemaakt. Dit document houdt bij welke daarvan zijn bevestigd en welke nog
niet.

**Stand: 12 december 2026, na de eerste ronde antwoorden. Nog open: de punten in deel 1.**

## 1. Nog open

Wie niets zegt, krijgt wat er onder "Zo staat het nu" staat.

| Nr | Vraag | Zo staat het nu | Toelichting |
|---|---|---|---|
| A1 | Engels of Nederlands in de adressen en veldnamen? | Engels, zoals de code. Alles wat een mens leest, is Nederlands. | Nog geen antwoord op gekregen. |
| B14 | Hoe ziet het adres van een bericht of activiteit op de site eruit? | Uit de titel gemaakt bij de eerste publicatie, en daarna vast: `/nieuws/open-monumentendag-2027/`. Verandert de titel later, dan blijft het adres zoals het was. | Het alternatief is het nummer in het adres: `/nieuws/204-open-monumentendag-2027/`. Dan telt alleen het nummer, en mag de rest meeveranderen met de titel. Een uuid kan ook, maar geeft een lang, onleesbaar adres; het korte nummer doet hetzelfde. |
| B18 | Hoe lang blijven inschrijvingen bewaard? | Tot drie maanden na de activiteit; de tellingen blijven. | De AVG noemt geen termijn. De regel is: niet langer dan nodig voor het doel. Drie maanden is een keuze; een jaar is ook te verdedigen als de HKH zegt waarvoor. "Voor altijd" is dat niet. |
| B19 | Hoe lang blijft een afgehandeld bericht bewaard? | Een jaar na het afhandelen. | Zelfde regel uit de AVG. Een aanmelding als lid hoort na het afhandelen in de ledenadministratie, niet hier. |
| B20 | Hoe lang blijft een gesprek met de AI zonder account bewaard? | Dertig dagen na de laatste vraag. De vragen zelf blijven in het technische overzicht (zie B21). | Zo'n gesprek is van niemand en alleen terug te vinden met het nummer in de browser. Na dertig dagen is dat nummer in de praktijk weg. Met een account blijft een gesprek tot de persoon het verwijdert. |
| B24 | Hoe lang blijft iemand ingelogd? | Zolang hij de site gebruikt. Pas na dertig dagen niet gebruiken verloopt de inlog. | "Voor altijd" is bewust niet gekozen: raakt een laptop of telefoon zoek, dan houdt de toegang zo vanzelf op. Wie de site maandelijks gebruikt, logt nooit opnieuw in. |
| B27 | Wat doen we tegen spam in formulieren? | Een onzichtbaar veld en een grens van vijf formulieren per uur per internetadres. | Het "plaatje dat zelf ziet dat je geen robot bent" bestaat: Cloudflare Turnstile. Het is gratis en vraagt de bezoeker meestal niets. Het voegt wel een dienst van buiten toe aan elke pagina met een formulier, en dat hoort dan in de privacyverklaring. Voorstel: beginnen zonder, en het aanzetten als er spam komt. |
| C4 | Op welke schijf van de HKH komt de back-up? | Een schijf buiten de server; welke is nog niet bekend. | Vraag aan de HKH. |

## 2. Besloten op 12 december 2026

Deze punten zijn in het ontwerp verwerkt.

| Nr | Besluit |
|---|---|
| A3 | **Medewerkers en Heemskring.** De redactie houdt in het beheer een lijst van medewerkers bij. Stelt een medewerker een vraag, dan mag de AI nummers van Heemskring gebruiken die nog niet vrij zijn: lezen, citeren en als bron noemen. Opent hij de bron, dan ziet hij het stuk met de melding dat het nog niet openbaar is. Stuurt hij het antwoord door aan iemand die geen medewerker is, dan ziet die de geciteerde passages, maar krijgt hij bij het openen van de bron de melding dat het stuk alleen voor medewerkers is. Voor gewone bezoekers blijft de instelling met drie standen gelden. |
| A5 | In de server is tekst Markdown. In het beheer werkt de redacteur in een gewone tekstverwerker (wysiwyg), zoals nu. |
| A6 | Een antwoord van de AI is als pdf te downloaden. De server maakt de pdf zelf. Niet terug uit het proefmodel: bijsturen van een antwoord, onderzoeken van medewerkers, en de dossiers. |
| B3 | **De wachtlijst schuift niet door.** Komt er plaats vrij, dan krijgt iedereen op de wachtlijst een e-mail. Wie het eerst opnieuw inschrijft, heeft de plaats. Stond hetzelfde e-mailadres op de wachtlijst met hetzelfde aantal personen, dan vervalt die inschrijving; bij een ander aantal blijft ze staan. |
| B4 | Hetzelfde e-mailadres mag zich vaker inschrijven, bijvoorbeeld eerst met twee personen en later nog één. In de bevestiging staat wat er al stond en wat erbij kwam. |
| B8 | Een afgelaste activiteit blijft op de site staan met een balk "Afgelast" en de mededeling, tot de datum voorbij is. Iedereen met een plaats of op de wachtlijst krijgt een e-mail. |
| B21 | Het technische beheer ziet alle gestelde vragen, zonder einddatum en zonder wie ze stelde. Eén uitzondering uit de AVG: verwijdert iemand zijn gesprek of account, dan gaat de tekst van zijn vragen ook daar weg. |
| B22 | Het eigen account verwijderen volgt de AVG. Bij het adres staat precies wat weggaat, wat niet vanzelf weggaat (inschrijvingen en berichten: op verzoek door de redactie) en wat tijdelijk in back-ups blijft. |
| B26 | Geen grens aan het aantal vragen per dag. Alleen een grens tegen robots: een aantal vragen per kwartier per internetadres, in te stellen (nu 10). |
| B28 | Een foto tot 50 MB, een pdf tot 150 MB. Alleen redacteuren kunnen uploaden. |
| B29 | Productie bijwerken hoeft niet eerst op test. Het beheer laat wel zien of een versie op test draait. |
| B30 | Een back-up terugzetten op productie hoeft niet eerst op test. Het beheer vraagt één keer om bevestiging. |
| B32 | Geen grens aan het aantal samenvattingen per nacht. Het verbruik is te volgen in het technische beheer. |
| B33 | Test vullen neemt alles mee, ook inschrijvingen, berichten, accounts en gesprekken. Alleen de inlogs en de nog te versturen e-mails niet (zie deel 3). |
| C1 | De server verstuurt zelf e-mail. Via welke mailserver staat in het instellingenbestand. |
| C2 | Het ontwerp gaat ervan uit dat het abonnement alle vragen toestaat. |
| C3 | Een stuk is van Heemskring als bij de bronvelden in ZCBS staat: Medium: Heemskring Magazine. |

Niet op gereageerd, en dus zoals het stond: A2 (bezoekers kunnen inloggen met Google), A4 (welke
e-mail de server verstuurt), B1, B2, B5 tot en met B7, B9 tot en met B13, B15, B17, B23, B31 en B34.
Ze staan beschreven in de pagina zelf.

## 3. Wat ik bij het verwerken heb ingevuld

Bij het uitwerken van de besluiten kwamen nieuwe kleine keuzes op. Zeg het als een ervan niet past.

| Nr | Zo staat het nu |
|---|---|
| D1 | De lijst van medewerkers wordt bijgehouden door wie het recht Redacteuren heeft. Een redacteur en de technisch beheerder zijn vanzelf ook medewerker. |
| D2 | Een medewerker moet zijn ingelogd om als medewerker te tellen. Wie niet is ingelogd, is een gewone bezoeker. |
| D3 | Een medewerker kan een nummer van Heemskring dat nog niet vrij is alleen openen vanuit een bron. Zoeken in die nummers kan hij niet. |
| D4 | Elke keer dat een medewerker zo'n nummer opent, komt in het logboek. |
| D5 | Of een vraag van een medewerker kwam, wordt bij de vraag vastgelegd. Gaat iemand later van de lijst, dan blijven zijn oude antwoorden zoals ze waren. |
| D6 | Een gesprek van een account kan alleen ingelogd worden voortgezet. Anders zou iemand zonder inlog kunnen doorvragen in een gesprek van een medewerker. |
| D7 | Bij test vullen gaan de inlogs niet mee: anders is iedereen die op productie is ingelogd, ongemerkt ook op test ingelogd. De nog te versturen e-mails gaan niet mee: anders verstuurt test ze nog een keer. |
| D8 | Na test vullen staan er echte persoonsgegevens op test. E-mail van test gaat daarom altijd naar één vast testadres. |
| D9 | In het antwoord op een inschrijving staat niet of het adres al was ingeschreven; dat staat alleen in de e-mail. Anders kan iedereen nagaan of een ander zich heeft opgegeven. |
| D10 | Direct mailen vanaf een eigen server komt vaak in de spam terecht. Het ontwerp gaat daarom uit van versturen via een bestaande mailserver met een account (bijvoorbeeld die van de hosting); welke, is een instelling. |

## Aantallen

Na deze ronde zijn het 147 adressen: Inloggen 4, Publiek 20, Account 9, Redactie 46, Techniek 51,
Workflow 9, Intern 8. Erbij gekomen: twee adressen voor de pdf, twee om ingelogd een vraag te
stellen, één om als medewerker een nummer van Heemskring te openen, en drie voor de lijst van
medewerkers.
