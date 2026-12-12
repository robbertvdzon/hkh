# Voorstel: de HKH-site in productie, zonder cluster

Status: voorstel ter bespreking, 11 december 2026. Er is nog niets van gebouwd.

Wat er nu in deze repository staat (statische site, redactie in Python, backend in Kotlin, alles op
OpenShift) is het proefmodel. De HKH heeft toestemming gegeven om het echt te doen. Dit stuk
beschrijft hoe dat technisch kan, met de middelen die de HKH heeft.

De nieuwe site wordt opnieuw opgezet in een nieuwe repository, `hkh-website`. Het proefmodel in
deze repository blijft bestaan en blijft draaien, om na te lezen en om mee te vergelijken.

## Inhoud

Het voorstel is verdeeld over losse bestanden. Dit bestand bevat de uitgangspunten en het overzicht
(hoofdstuk 1 en 2). De nummers van de hoofdstukken staan in de bestandsnamen.

| Bestand | Waar het over gaat |
|---|---|
| [3. De hosting](03-hosting.md) | de subdomeinen voor de site en het beheer, de ftp-accounts, de wissel van `www` |
| [4. De Windows-server](04-windows-server.md) | de containers, Podman, de machine, bijwerken op afstand, hkh-workflow, de opslag |
| [5. Het programma `hkh-server`](05-hkh-server.md) | de modules, opnieuw beginnen in een nieuwe repository, het archief inlezen, niet-gepubliceerde stukken |
| [6 tot en met 8. Publiceren, omgevingen en uitrollen](06-08-publiceren-en-omgevingen.md) | publiceren naar de hosting; test, productie en ontwikkelen; uitrollen zonder pijplijn |
| [9. Verbinding naar buiten](09-verbinding-naar-buiten.md) | de tunnel van Cloudflare en het adres `api.` |
| [10. Zoeken met AI](10-zoeken-met-ai.md) | Claude op het abonnement, in een eigen container |
| [11 tot en met 13. Beveiliging, stappen en open punten](11-13-beveiliging-stappen-open-punten.md) | beveiliging en beheer, de volgorde van het werk, wat nog te beslissen is |
| [14. Ontwerp van het beheer](14-ontwerp-van-het-beheer.md) | de schermen van het functionele en het technische beheer, met een klikbaar voorbeeld |
| [15. Ontwerp van de API](15-ontwerp-van-de-api.md) | de zeven API's van `hkh-server`, elk met een eigen aanroeper en eigen regels; volledig uitgewerkt in [api/index.html](api/index.html), met de nog te nemen besluiten in [api/besluiten-bij-de-api.md](api/besluiten-bij-de-api.md) |
| [Bijlage A. Wat de server moet kunnen](bijlage-a-adressen.md) | inventaris van de REST-adressen van het proefmodel, per groep; geen ontwerp |
| [Bijlage B. Welke gegevens er zijn](bijlage-b-tabellen.md) | inventaris van de tabellen van het proefmodel; geen ontwerp |
| [Bijlage C. De keuze voor de machine](bijlage-c-machine.md) | twee uitvoeringen, welke Windows, geschatte kosten, het lijstje voor de winkel |
| [Bijlage D. De keuze voor de verbinding naar buiten](bijlage-d-verbinding.md) | waarom Cloudflare, NetBird als optie, wat is afgevallen |

De plaatjes staan in de map `afbeeldingen`.

## 1. Uitgangspunten

- **Twee plekken, meer niet.** De webhosting van de HKH en een Windows-server binnen de HKH (daar
  kan alles op draaien; van buiten is hij alleen via de verbinding uit [hoofdstuk 9](09-verbinding-naar-buiten.md) te bereiken). Het cluster thuis is na de overgang
  nergens meer voor nodig.
- **Op de hosting staan van ons alleen bestanden.** HTML, stijl, JavaScript en afbeeldingen, er
  met ftp neergezet. De hosting kan ook PHP, Perl en MySQL draaien; dat gebruiken WordPress en ZCBS,
  maar de nieuwe site niet. Er draait daar dus geen programma van ons.
- **De leesbare site blijft werken als de server uit staat.** Pagina's, nieuws, agenda en zoeken
  binnen de site zijn bestanden op de hosting. Alleen inschrijven, inloggen en zoeken in het archief
  hebben de Windows-server nodig.
- **ZCBS blijft precies zoals het is.** De cgi-bin-scripts en de statische pagina's van ZCBS worden
  niet verplaatst en niet aangeraakt.
- **WordPress blijft staan** tot ruim na de overgang, maar krijgt dan geen bezoekers meer.
- **Eén taal aan de serverkant: Kotlin.** Geen Python meer. Eén programma, dat zichzelf
  bijwerkt.
- **De server is Windows.** Bij de HKH is alleen daar ervaring mee, en Claude wordt er op Windows
  gebruikt. Er wordt een nieuwe machine voor gekocht.
- **Alles in containers.** De nieuwe opzet draait op de server in containers, met Podman. Op
  Windows zelf wordt alleen Podman geïnstalleerd.
- **Vanaf het begin op de echte hosting.** Tijdens het bouwen wordt de hosting van de HKH al
  gebruikt, in een eigen afgeschermde map.
- **De redactie werkt ook thuis.** Het beheer moet dus van buiten bereikbaar zijn.
- **Testen los van productie.** Een testomgeving met een kopie van de echte inhoud, waar je vrij in
  kunt proberen en die je kunt terugzetten.

## 2. Overzicht

![Overzicht: bezoeker en redactie halen pagina's van de webhosting (site, beheer, proefversies en ZCBS) en gegevens via Cloudflare bij de nieuwe Windows-server, waar de tunnel, hkh-server productie en test, de AI en de bijwerker in containers draaien; hkh-workflow blijft op de bestaande server van de HKH](afbeeldingen/overzicht.svg)

Er zijn drie plekken: de webhosting met alle bestanden, een nieuwe Windows-server bij de HKH waar
alles in containers draait, en de bestaande server van de HKH waar hkh-workflow blijft staan.

### Wat de browser waar ophaalt

De browser praat met twee plekken. De pagina zelf komt altijd van de hosting, voor de site en voor
het beheer. De site en het beheer staan elk op een eigen adres. Alleen waar gegevens
nodig zijn die niet vooraf in een bestand kunnen staan, vraagt het JavaScript van de pagina die op
bij de API op de Windows-server. Die API is één programma, `hkh-server`, voor de site en voor
het beheer ([hoofdstuk 5](05-hkh-server.md)).

![Wat de browser waar ophaalt: pagina's, nieuws, agenda en zoeken in de site komen als bestanden van de hosting; inschrijven, archief en zoeken met AI halen hun gegevens bij de API op de Windows-server](afbeeldingen/browser.svg)
