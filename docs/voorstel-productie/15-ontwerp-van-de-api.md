# 15. Ontwerp van de API

Dit is het ontwerp van de nieuwe API's van `hkh-server`. Het is nieuw opgezet en hoeft niet te
passen op het proefmodel. [Bijlage A](bijlage-a-adressen.md) is alleen gebruikt als lijst van wat
de server moet kunnen.

Het is een ontwerp: er is nog niets van gebouwd.

## Waar het ontwerp staat

**Openen:** [api/index.html](api/index.html) in een browser. Dat is het ontwerp zelf; dit hoofdstuk
is alleen de inleiding erop. De pagina staat op zichzelf: wie haar leest, hoeft de rest van het
voorstel er niet bij te hebben.

Wat erin staat:

- **Overzicht:** de zeven API's, met wat elke API doet en niet doet.
- **Per API "Hoe het werkt":** de begrippen en de gang van zaken, met de adressen als stappen.
  Bijvoorbeeld: opslaan, klaarzetten en publiceren; of inschrijven, de wachtlijst en afmelden.
- **Per adres:** wat het doet en welke regels gelden, de toegang, elke variabele in het adres (wat
  het is en waar je het vandaan haalt), elk veld van de payload en van het antwoord, en de
  antwoordcodes.
- **Per adres, ingeklapt:** wat er in de server gebeurt. Welke gegevens hij leest en schrijft, wat
  hij in gang zet, en wat er gebeurt als het misgaat.
- **Begrippen:** de woorden die steeds terugkomen.
- **Afspraken:** wat voor alle adressen geldt, zoals de vorm van een fout.
- **Gegevens en taken:** wat de server bewaart, wat vanzelf gaat, hoe lang iets bewaard blijft, en
  welke e-mail hij verstuurt. Dit is het uitgangspunt voor het schema van de database.
- **Alle adressen** op één bladzijde, en een zoekveld.

**Wat nog bevestigd moet worden** staat apart, in
[api/besluiten-bij-de-api.md](api/besluiten-bij-de-api.md). Om het ontwerp volledig te kunnen
uitschrijven, zijn daar keuzes gemaakt die nog niet zijn genomen.

## De hoofdregel: één API, één soort aanroeper

`hkh-server` heeft zeven API's. Elke API heeft een eigen begin van het adres, en bij elke API hoort
precies één soort aanroeper met één regel voor toegang.

![De zeven API's van hkh-server en wie ze aanroept](afbeeldingen/api.svg)

| API | Adres begint met | Wie roept aan | Toegang | Adressen |
|---|---|---|---|---|
| Inloggen | `/v1/auth` | de site en het beheer | geen; hier krijg je de inlog | 4 |
| Publiek | `/v1/public` | de site, voor elke bezoeker | geen inlog | 18 |
| Account | `/v1/account` | de site, voor een ingelogde bezoeker | inlog; alleen eigen gegevens | 6 |
| Redactie | `/v1/editorial` | het functionele beheer | inlog als redacteur, met rechten per onderdeel | 43 |
| Techniek | `/v1/technical` | het technische beheer | inlog als technisch beheerder | 51 |
| Workflow | `/v1/workflow` | het programma hkh-workflow | eigen sleutel van het programma | 9 |
| Intern | `/v1/internal` | de AI en de bijwerker, binnen de server | alleen binnen de server; van buiten niet bereikbaar | 8 |

Samen 139 adressen. Inloggen is geen API met een eigen aanroeper, maar het gedeelde onderdeel dat
de andere gebruiken.

Wat dit oplevert:

- **De toegang is aan het adres te zien.** De beveiliging is één regel per API, niet een regel per
  adres. Een vergeten controle op één adres kan daardoor niet voorkomen.
- **Een API kan niet buiten zijn gebied.** Wat `/v1/public` teruggeeft, bevat nooit
  persoonsgegevens van een ander en nooit iets dat niet gepubliceerd is, wat er ook wordt gevraagd.
- **De tunnel kan een API afsluiten.** `/v1/internal` wordt door de tunnel niet doorgegeven.
- **Elk scherm gebruikt één API.** De site gebruikt `public` en `account`, het functionele beheer
  `editorial`, het technische beheer `technical`. Alleen inloggen delen ze.

Dezelfde gegevens komen daardoor soms in twee API's voor. Een activiteit is in `public` alleen de
vrije plaatsen, en in `editorial` het hele ding met de deelnemerslijst. Dat is zo bedoeld: elke API
laat zien wat zijn aanroeper mag zien, en niets meer.

## Wat geen deel van deze API's is

- **Afbeeldingen en pdf's van het archief.** Die haalt de browser rechtstreeks van de hosting. De
  API geeft alleen het adres.
- **De site zelf.** Pagina's, nieuws en agenda zijn bestanden op de hosting.
- **De ingang van de bijwerker en van de container van de AI.** `hkh-server` roept die twee aan,
  binnen de server: "werk deze container bij", "beantwoord deze vraag". Dat zijn aanroepen de andere
  kant op. Ze worden bij het bouwen van die twee containers vastgelegd.

## Wat ten opzichte van het proefmodel is weggelaten

| Weggelaten | Waarom |
|---|---|
| Dossiers en artikelen | vervalt; staat geparkeerd |
| Proeven met veel vragen tegelijk | gemaakt voor de Agent Runtime op het cluster |
| Testgegevens voor proefomgevingen van het cluster | er is geen cluster meer |
| Bijsturen tijdens een vraag, een antwoord laten uitbreiden, er een artikel van maken | niet nodig voor een eerste versie |
| Onderzoeken van medewerkers door het hele archief | niet nodig voor een eerste versie |
| Een antwoord van de AI als pdf | kan met afdrukken in de browser |

De laatste drie zijn een keuze van dit ontwerp, geen besluit. Ze staan in het document met
besluiten.

## Hoe de pagina wordt gemaakt

De pagina is één bestand dat zonder server opent. Ze wordt samengesteld uit de bestanden in
`api/bron/`:

| Bestand | Wat erin staat |
|---|---|
| `00-basis.js` | de voorbeelden, de variabelen in adressen, en de uitleg per veld |
| `10-auth.js` tot en met `60-workflow-internal.js` | de zeven API's: per adres de uitleg, de payload, het antwoord en de codes |
| `70-algemeen.js` | afspraken, begrippen, tabellen, taken, bewaartermijnen, e-mail |
| `80-uitleg.js`, `weergave.js`, `stijl.css`, `pagina.html` | de code die het toont |

Na een wijziging:

```bash
node api/bron/controle.js
```

```bash
python3 api/bouw.py
```

De controle meldt wat ontbreekt: een adres zonder uitleg, een veld zonder omschrijving, een
variabele in een adres die niet is beschreven, een ontbrekende antwoordcode, of een tabel die wordt
genoemd maar niet in het overzicht staat.

---

[Terug naar het overzicht](README.md)
