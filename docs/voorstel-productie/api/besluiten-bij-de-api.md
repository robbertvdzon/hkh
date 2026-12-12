# Besluiten bij het ontwerp van de API

Het ontwerp in [index.html](index.html) is volledig uitgeschreven. Om dat te kunnen, is op een
aantal punten een keuze gemaakt. Dit document houdt bij welke daarvan zijn bevestigd en welke nog
niet.

**Stand: 12 december 2026, na de tweede ronde antwoorden. Alle punten zijn besloten; er staat niets
meer open.**

## 1. Besloten in de tweede ronde

| Nr | Besluit |
|---|---|
| A1 | Engels in de adressen en veldnamen. |
| B14 | Het adres van een bericht of activiteit op de site wordt uit de titel gemaakt en blijft daarna vast. |
| B16 | Een voorbeeld van de site blijft staan. Het verdwijnt pas als dezelfde redacteur een nieuw voorbeeld maakt. |
| B18 | Inschrijvingen blijven een jaar na de activiteit bewaard; de tellingen blijven daarna. |
| B19 | Een afgehandeld bericht blijft een jaar bewaard. |
| B20 | Een gesprek met de AI blijft bewaard, ook zonder account. |
| B24 | Een inlog verloopt na drie maanden niet gebruiken. Wie de site tussendoor gebruikt, blijft ingelogd. |
| B27 | Tegen spam: een onzichtbaar veld en een grens per uur. Cloudflare Turnstile komt erbij als er spam komt. |
| C4 | De back-up gaat elke nacht naar een netwerkschijf van de andere server (waar ook hkh-workflow draait) en blijft daar een maand. Eén keer per week gaat hij ook versleuteld naar de hosting; daar blijven de laatste drie staan. |
| R1 | **Vier rechten:** Nieuws en nieuwsbrieven, Agenda en exposities, Berichten, en Meekijken. Een recht is het hele onderdeel: wie Agenda en exposities heeft, mag ook publiceren en de deelnemerslijsten en wachtlijsten zien. De losse rechten Publiceren, Inschrijvingen, Pagina's en Redacteuren zijn vervallen. |
| R5 | **Twee niveaus in het technische beheer.** De beheerder mag alles. Wie het recht Meekijken heeft, ziet de status, de statistieken, de logboeken en de back-ups, maar kan niets wijzigen of in gang zetten. |
| R2 | **Alleen de beheerder** (de rol `technical`) voegt redacteuren en medewerkers toe en kent rechten toe. |
| R3 | **In het beheer staan alleen nieuws, nieuwsbrieven, agenda en exposities.** Al het andere (homepage, vaste pagina's, menu, openingstijden, adres) staat in de sjablonen in de code. Het onderdeel Pagina's is uit de API gehaald. |
| R4 | Nieuwsbrieven en exposities krijgen op de site een eigen pagina in het menu en een plek op de homepage. Een nieuwsbrief is een bericht van de soort `newsletter`; een expositie is een activiteit van de soort `exhibition`. |

De punten D1 tot en met D10 hieronder zijn aanvaard ("gebruik het voorstel"), met één wijziging: D1
is vervangen door R2.

## 2. Besloten in de eerste ronde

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
| C1 | De server verstuurt zelf e-mail, via een gewone SMTP-server met een account. De gegevens daarvan komen in het instellingenbestand; ze worden nog opgezocht. |
| C2 | Het ontwerp gaat ervan uit dat het abonnement alle vragen toestaat. |
| C3 | Een stuk is van Heemskring als bij de bronvelden in ZCBS staat: Medium: Heemskring Magazine. |

Zoals het voorstel was: A2 (bezoekers kunnen inloggen met Google), A4 (welke
e-mail de server verstuurt), B1, B2, B5 tot en met B7, B9 tot en met B13, B15, B17, B23, B31 en B34.
Ze staan beschreven in de pagina zelf.

## 3. Wat bij het verwerken is ingevuld

Bij het uitwerken van de besluiten kwamen nieuwe kleine keuzes op. Ze zijn aanvaard.

| Nr | Zo staat het nu |
|---|---|
| D1 | Vervangen door R2. Een redacteur en de beheerder zijn vanzelf ook medewerker. |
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

Het ontwerp heeft 143 adressen: Inloggen 4, Publiek 20, Account 9, Redactie 42, Techniek 51,
Workflow 9, Intern 8.
