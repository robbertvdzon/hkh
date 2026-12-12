# Beveiliging, stappen en open punten

## 11. Beveiliging en beheer

- **Geheimen** (ftp-wachtwoord, databasewachtwoord, sleutels) staan in een instellingenbestand op de
  server, buiten de repository. Deze repository is openbaar.
- **Ftp-accounts.** Drie accounts, `new`, `test` en `dev`, die elk alleen in de map van hun eigen
  omgeving kunnen ([hoofdstuk 3](03-hosting.md)). Daarnaast het bestaande account voor ZCBS: hkh-workflow schrijft
  ermee, `hkh-server` productie leest er alleen mee. Een alleen-lezen ftp-account kan de hosting
  niet maken.
- **Alleen-lezen toegang voor onderzoek.** Het opvragen van bestanden in het logboek krijgt de
  hosting als extra bron: maplijst en download, via `hkh-server`, zonder dat het wachtwoord de
  server verlaat. Schrijven kan langs die weg niet.
- **Back-up.** De opslag op de Windows-server is de bron van alles ([hoofdstuk 4](04-windows-server.md)). Elke nacht een export van
  beide databases en de uploads naar een schijf van de HKH, en versleuteld naar een plek buiten het
  gebouw. Terugzetten wordt één keer echt geoefend.
- **Bewaking.** Een eenvoudige controle van buiten die meldt als de site of de server niet
  bereikbaar is.
- **Herstarten.** De containers starten vanzelf na een herstart van Windows en na een crash.

## 12. Stappen

1. **Proef en server.** Eerst op een willekeurige Windows-computer proberen: Podman, een container
   met Claude Code op het abonnement, en vanzelf starten na een herstart. Daarna de server kopen en
   inrichten: de nieuwe repository `hkh-website` met een leeg `hkh-server`, de containers, de
   bijwerker en de back-up. Tegelijk: de map
   `dev` op de hosting, en publiceren daarheen vanaf de eigen computer.
2. **Verbinding naar buiten:** het domein `historischekringheemskerk-api.nl` aanvragen en bij
   Cloudflare zetten, de tunnel inrichten, en `api.historischekringheemskerk.nl` ernaar laten
   verwijzen.
3. **Het ontwerp van de API en van de database.** Het ontwerp van de API staat in
   [hoofdstuk 15](15-ontwerp-van-de-api.md); het schema van de database volgt daaruit, met bijlage B
   als lijst van wat erin moet.
4. **De eerste modules** in `hkh-server`: inloggen, archief en logboek, overgenomen na nalopen of
   nieuw geschreven, met de tests van het proefmodel als lijst. De uitkomsten van de AI over het
   archief overzetten. hkh-workflow meldt zich daarna bij de nieuwe plek.
5. **Redactie in Kotlin:** inhoud, opbouwen, uploads, formulieren, met de overgezette tests.
6. **Publiceren naar de hosting**, eerst alleen naar `test`.
7. **Inhoud overzetten** van de proefomgeving op het cluster naar de database van productie, en publiceren naar
   `new`.
8. **Productie naar test kopiëren.**
9. **Proefperiode:** de redactie werkt in het nieuwe beheer, `new` is de site, `www` is nog
   WordPress.
10. **De wissel van `www`**, met de doorverwijzingen.
11. **Het proefmodel uit:** het cluster uit. De repository `hkh` blijft staan als naslag.

Stap 1 tot en met 4 leveren al iets bruikbaars op: het logboek en het opvragen op afstand draaien
dan bij de HKH en niet meer thuis.

## 13. Nog te beslissen of uit te zoeken

| Onderwerp | Vraag | Wie |
|---|---|---|
| Verbinding naar buiten | het domein `historischekringheemskerk-api.nl` aanvragen op naam van de HKH; een account bij Cloudflare op naam van de HKH; de verwijzing voor `api` in het beheer van de domeinnaam ([hoofdstuk 9](09-verbinding-naar-buiten.md)) | HKH en de beheerder van de hosting |
| Zoeken met AI | welke vorm van het Claude-abonnement; staan de voorwaarden gebruik via de website toe; hoeveel vragen per dag | HKH |
| Onderzoeksapp | mee naar de hosting of vervallen | HKH |
| Namen op de hosting | botst `/archief/` met een map van ZCBS | maplijst van de hosting |
| Subdomeinen en ftp-accounts | zes subdomeinen aanmaken (`new`, `test`, `dev` en hun beheer), wachtwoord op `test`, en drie ftp-accounts die elk alleen in hun eigen map kunnen; nagaan of een subdomein naar een zelfgekozen map kan wijzen | beheerder van de hosting |
| De nieuwe server | Windows Server of Windows 11 Pro; de minimale of de aangeraden uitvoering; aanmelden bij TechSoup; offerte bij een computerwinkel ([bijlage C](bijlage-c-machine.md)) | HKH |
| Beheer op afstand van de server | hoe wordt er ingelogd als de bijwerker niet werkt | HKH |
| Windows-updates | wie doet ze, en wanneer mag de server herstarten | HKH |
| Niet-gepubliceerde stukken en de AI | mag de AI stukken gebruiken die nog niet openbaar zijn, zoals recente nummers van Heemskring; keuze 1 tot en met 4 in [hoofdstuk 5](05-hkh-server.md). Andere niet-gepubliceerde stukken gebruikt de AI nooit | HKH |
| Bestanden van ZCBS | waar staan de gegevensbestanden, hoe zijn ze opgebouwd, waar staat het kenmerk gepubliceerd, en waaraan is een stuk van Heemskring te herkennen; staan pdf's van niet-gepubliceerde stukken in een openbare map | beheerder van ZCBS |
| Subdomeinen voor het beheer | `new-admin`, `test-admin` en `dev-admin` aanmaken; wel of geen wachtwoord van de hosting op het beheer | beheerder van de hosting en HKH |
| Dossiers en artikelen | de serverkant niet overzetten ([bijlage A7](bijlage-a-adressen.md)) | HKH |
| Afbeeldingen van het archief | rechtstreeks van de hosting in plaats van via de server ([hoofdstuk 5](05-hkh-server.md)); waar komen de miniaturen van pdf-scans te staan, en hoeveel ruimte kost dat | ontwikkelaar en de beheerder van de hosting |
| Back-up buiten het gebouw | de versleutelde kopie op de hosting ([hoofdstuk 4](04-windows-server.md)) of een andere plek | HKH |
| E-mail | het proefmodel verstuurt geen e-mail; moet een inschrijving een bevestiging per mail krijgen, en via welke server (test mag dan nooit naar echte adressen sturen) | HKH en de beheerder van de hosting |
| Het ontwerp van de API | de keuzes die bij het uitschrijven zijn gemaakt en nog bevestigd moeten worden: [api/besluiten-bij-de-api.md](api/besluiten-bij-de-api.md) | ontwikkelaar en HKH |

---

[Terug naar het overzicht](README.md)
