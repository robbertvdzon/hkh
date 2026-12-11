# Voorstel: de HKH-site in productie, zonder cluster

Status: voorstel ter bespreking, 11 december 2026. Er is nog niets van gebouwd.

Wat er nu in deze repository staat (statische site, redactie in Python, backend in Kotlin, alles op
OpenShift) is het proefmodel. De HKH heeft toestemming gegeven om het echt te doen. Dit stuk
beschrijft hoe dat technisch kan, met de middelen die de HKH heeft.

## 1. Uitgangspunten

- **Twee plekken, meer niet.** De webhosting van de HKH en een Windows-server binnen de HKH (daar
  kan alles op draaien, maar hij is van buiten niet bereikbaar). Het cluster thuis is na de overgang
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
- **Eén taal aan de serverkant: Kotlin.** Geen Python meer. Beheer zoals bij hkh-workflow: één
  programma als Windows-service, dat zichzelf bijwerkt.
- **De redactie werkt ook thuis.** Het beheer moet dus van buiten bereikbaar zijn.
- **Testen los van productie.** Een testomgeving met een kopie van de echte inhoud, waar je vrij in
  kunt proberen en die je kunt terugzetten.

## 2. Overzicht

![Overzicht: bezoeker en redactie, de webhosting met www, new, test en ZCBS, en de Windows-server met de verbinding naar buiten, hkh-server productie en test, en hkh-workflow](voorstel-productie-opzet-overzicht.svg)

## 3. De hosting

Op de hosting komen twee subdomeinen bij, elk met een eigen map:

| Adres | Map | Inhoud | Wie schrijft erin |
|---|---|---|---|
| `www` | hoofdmap | nu WordPress en ZCBS | niemand van ons, tot de wissel |
| `new` | eigen map | de nieuwe site, met de echte inhoud | hkh-server productie |
| `test` | eigen map | de testsite | hkh-server test |

Een subdomein en geen submap, omdat alle links in de site bij de hoofdmap beginnen (`/assets/…`,
`/nieuws/…`). `test` krijgt een wachtwoord via de hosting. Beide subdomeinen zeggen tegen
zoekmachines dat ze niet geïndexeerd mogen worden, tot de wissel.

### De wissel van `www`

De nieuwe site is geen los startbestand maar honderden bestanden in mappen. De wissel gaat daarom
met een regel in de serverinstelling van de hoofdmap (`.htaccess`):

- alles wat van ZCBS is (cgi-bin en zijn eigen mappen) blijft uit de hoofdmap komen;
- al het andere komt voortaan uit de map van de nieuwe site;
- oude adressen van WordPress worden doorgestuurd naar de nieuwe pagina (de tabel oud → nieuw
  staat al in `docs/website-vernieuwing/03-voorstel-nieuwe-structuur.md`).

Terugdraaien is de oude `.htaccess` terugzetten. WordPress en zijn database blijven onaangeroerd
staan.

**Vooraf uit te zoeken:** de nieuwe site heeft een onderdeel `/archief/`. Als ZCBS op de hosting een
map met dezelfde naam gebruikt, moet het onderdeel van de nieuwe site anders gaan heten. Hiervoor is
een maplijst van de hosting nodig.

## 4. De Windows-server

Op de server draaien als Windows-service:

| Service | Wat | Database |
|---|---|---|
| `hkh-server` (productie) | beheer, publiceren, formulieren, archief, logboek | `hkh_prod` |
| `hkh-server` (test) | hetzelfde programma, eventueel een nieuwere versie | `hkh_test` |
| `hkh-workflow` | bestaat al; scans verwerken en naar ZCBS sturen | geen |
| PostgreSQL 16 | één installatie, twee databases | |
| tunnel | de verbinding naar buiten (hoofdstuk 9) | |

Test en productie zijn twee keer hetzelfde programma, elk met een eigen instellingenbestand, poort,
database en map voor uploads. Dat is eenvoudiger en veiliger dan één programma dat twee omgevingen
kent: een fout in de testversie kan productie niet raken, en test kan een nieuwere versie draaien.

Installeren en bijwerken gaat zoals bij hkh-workflow (WinSW, een startscript dat een klaargezette
jar plaatst, controleert en terugdraait als de nieuwe niet gezond wordt). Dat mechanisme wordt
overgenomen, niet opnieuw bedacht.

hkh-workflow meldt zich nu bij het logboek op een vast adres op het cluster. Dat adres wordt het
lokale adres van `hkh-server` productie.

### Varianten voor de opslag (nog te kiezen)

De tabel hierboven gaat uit van PostgreSQL. Dat is niet de enige mogelijkheid. Er zijn twee soorten
gegevens, en die stellen verschillende eisen:

- **Wat niet opnieuw te maken is:** de inhoud van de site (pagina's, nieuws, agenda), de
  inschrijvingen en wachtlijsten, en de gebruikers met hun rechten. Dit is weinig, maar het mag niet
  verloren gaan.
- **Wat opnieuw op te bouwen is:** het archief met ruim 5.000 stukken en de zoekindex. Dit is veel,
  maar het kan altijd opnieuw worden ingelezen. Het zoeken heeft wel een database nodig.

| Variant | Hoe | Voordeel | Nadeel |
|---|---|---|---|
| 1. PostgreSQL voor alles | zoals in de tabel hierboven | de bestaande code werkt zonder aanpassing; het zoeken in het archief blijft zoals het is | een databaseserver op Windows om te installeren, bij te werken en te bewaken |
| 2. Een database als bestand (SQLite) voor alles | geen databaseserver; het programma leest en schrijft zelf één bestand per omgeving | niets te beheren op Windows; een back-up is één bestand kopiëren; inschrijvingen blijven veilig geteld | het zoeken in het archief moet worden omgebouwd; uit te zoeken of zoeken op Nederlandse woordvormen dan even goed werkt |
| 3. Gemengd: bestanden en een database | inhoud en inschrijvingen als JSON-bestanden in mappen; het archief in een database (PostgreSQL of SQLite) | het onvervangbare deel is leesbaar met een teksteditor en eenvoudig te kopiëren; de database bevat alleen wat opnieuw op te bouwen is en hoeft dus niet in de back-up | versies, botsende wijzigingen van twee redacteuren en het tellen van de wachtlijst moet het programma zelf regelen; twee soorten opslag |

**In elke variant** gaat er een kopie naar de hosting, zodat een nieuwe of herstelde Windows-server
zichzelf kan vullen:

- de inhoud van de site, bij elke publicatie, als bestand naast de site;
- alles met persoonsgegevens (inschrijvingen, gebruikers) versleuteld, elke nacht of na elke
  wijziging. De sleutel staat niet op de hosting. Op hetzelfde hostingaccount draait de oude
  WordPress, en een lek daarin kan alle bestanden van het account lezen.

**Afgevallen: de hosting als werkopslag.** Het beheer zou dan rechtstreeks via ftp lezen en
schrijven en zelf niets bewaren. Dat valt af omdat inschrijven dan van twee systemen afhangt, een
afgebroken upload een half bestand achterlaat, het tellen van een wachtlijst via ftp niet
betrouwbaar is, en persoonsgegevens dan onversleuteld naast WordPress staan. De kopie hierboven
geeft hetzelfde voordeel (de server is vervangbaar) zonder die nadelen.

Voorlopige voorkeur: variant 2, als het zoeken in het archief daarmee goed genoeg blijkt. Anders
variant 1.

## 5. Het programma `hkh-server`

Eén Kotlin-programma (Spring Boot, Spring Modulith, zoals de huidige `backend` en hkh-workflow) dat
de huidige `backend` en de Python-redactie vervangt.

### Wat erin zit

In de kolom Herkomst staan bestanden die eindigen op `.py`. Dat zijn de Python-programma's van het
proefmodel. Ze dienen alleen als voorbeeld van wat het nieuwe deel moet doen en worden niet meer
gebruikt: alles wordt Kotlin.

| Module | Doet | Herkomst |
|---|---|---|
| `content` | pagina's, nieuws, agenda: concept, publiceren, versies, wie wat mag | nieuw in Kotlin; vervangt `website/cms.py` uit het proefmodel |
| `render` | de site opbouwen uit sjablonen en inhoud, in een nieuwe editie | nieuw in Kotlin; vervangt `website/render.py` uit het proefmodel |
| `publish` | de editie naar de hosting sturen (hoofdstuk 6) | nieuw |
| `media` | foto's en documenten uploaden en verkleinen | nieuw in Kotlin; vervangt `website/cms.py` uit het proefmodel |
| `forms` | inschrijven, wachtlijst, afmelden, vrije plaatsen | nieuw in Kotlin; vervangt `website/cms.py` uit het proefmodel |
| `auth` | inloggen met Google, sessies, rollen | bestaat |
| `collection` | het archief: inlezen uit ZCBS, zoeken | bestaat |
| `aisearch` | zoeken met AI | bestaat; de koppeling met de Agent Runtime wordt een lokale aanroep, zie hoofdstuk 10 |
| `workflowlog` | logboek van hkh-workflow, bestanden opvragen, opdrachten op afstand | bestaat |
| `environment` | productie naar test kopiëren (hoofdstuk 7) | nieuw |

De sjablonen zijn nu Jinja. Voor Kotlin bestaat Pebble, met bijna dezelfde schrijfwijze; de
sjablonen in `website/templates` kunnen dan grotendeels blijven. Het JavaScript en de CSS van de
site (`website/assets`) en het beheerscherm (`website/admin`) blijven zoals ze zijn.

De tests van de redactie uit het proefmodel (`website/test_editorial.py`: rollen, versieconflicten, publiceren,
wachtlijsten, afmelden) worden eerst als tests in Kotlin overgezet. Zij leggen vast wat het nieuwe
deel moet doen.

### Opnieuw beginnen of verder bouwen

De bestaande Kotlin-backend is ongeveer 14.600 regels met tests, en de modules die blijven
(`auth`, `collection`, `aisearch`, `workflowlog`) doen wat ze moeten doen. Voorstel: die als basis
nemen en opruimen, en alleen het Python-deel (ongeveer 2.500 regels met sjablonen) nieuw schrijven.
Helemaal opnieuw beginnen kost meer en levert hetzelfde op.

Wat vervalt: de Python-redactie, de Flutter-beheerapp (`frontend-admin`), alles onder `deploy/`
(OpenShift, ArgoCD, sealed secrets), de previews per pull request en de containerbuilds.

Nog te beslissen: de Flutter-onderzoeksapp (`frontend`), die nu onder `/onderzoek/` hangt. Die kan
als gebouwde bestanden mee naar de hosting, of vervallen als het zoekscherm van de nieuwe site
volstaat.

### Afbeeldingen en pdf's van het archief

De opmaak van het archief staat op de hosting: de pagina, de stijl en het JavaScript zijn gewone
bestanden. Het JavaScript vraagt gegevens op bij `hkh-server` en bouwt daar zelf de pagina van. De
server geeft dus JSON terug, met één uitzondering.

**Nu:** de afbeeldingen en pdf's van archiefstukken lopen ook via de server
(`/api/collection-media/...` en `/api/collection-thumbnail/...`). De server haalt het bestand op bij
ZCBS en geeft het door. Dat had in het proefmodel twee redenen:

- de site stond op een ander adres dan ZCBS, en dat adres moest niet zichtbaar zijn;
- van een pdf-scan maakt de server een kleine afbeelding van de eerste bladzijde, als miniatuur.

**In de nieuwe opzet** staan de site en ZCBS op dezelfde hosting. De eerste reden vervalt dus, en
het doorgeven wordt een omweg: elke foto reist van de hosting naar de Windows-server en via de
tunnel weer naar de bezoeker. Dat kost bandbreedte van de HKH en maakt het archief trager.

Voorstel:

- **Afbeeldingen en pdf's:** de JSON wijst rechtstreeks naar het bestand op de hosting. De server
  geeft ze niet meer door. Het herstellen van oude adressen (sommige stukken verwijzen naar een
  viewer in plaats van naar de pdf zelf) blijft, maar gebeurt bij het maken van de JSON.
- **Miniaturen van pdf-scans:** niet meer maken op het moment dat een bezoeker erom vraagt, maar
  één keer bij het inlezen van het archief, en dan als bestand naar de hosting sturen. Daarna zijn
  ook de miniaturen gewone bestanden.

Het resultaat: de server geeft bij zoeken alleen nog JSON terug, en een bezoeker die door
zoekresultaten bladert, belast de Windows-server nauwelijks.

Een bijkomend punt: in de code staat het adres van het proefmodel op het cluster vast, ook in
eerder opgeslagen antwoorden van de AI. Dat moet een instelling worden, en de opgeslagen antwoorden
moeten bij het overzetten worden omgezet.

## 6. Publiceren naar de hosting

Dit is de functie "upload ftp". Hij zit in `hkh-server` en wordt gestart door het beheer, niet
vanaf een laptop.

**Wanneer:** na elke publicatie in het beheer, na de nachtelijke opbouw van de agenda, en met een
knop in het technische deel van het beheer ("opnieuw naar de hosting sturen").

**Hoe:**

1. De site wordt opgebouwd in een nieuwe editie op de server, zoals nu.
2. Van elk bestand wordt de grootte en de sha256 bepaald.
3. Op de hosting staat in de map van de site een lijst van wat `hkh-server` daar zelf heeft
   neergezet (`.hkh-publicatie.json`). Alleen wat nieuw of veranderd is wordt geüpload.
4. Volgorde: eerst media en assets, dan de HTML, dan de lijst. Zo verwijst een pagina nooit naar
   iets dat er nog niet is.
5. Verwijderd wordt alleen wat in de vorige lijst stond en nu niet meer bestaat. Een bestand dat
   niet van ons is, wordt nooit verwijderd of overschreven.
6. Na afloop wordt van een steekproef de grootte op de hosting gecontroleerd, en staat de afloop in
   het beheer: hoeveel bestanden, hoe lang, en wat er misging.

Mislukt het halverwege, dan staat de oude lijst er nog en begint de volgende poging gewoon opnieuw.
Er loopt altijd maar één publicatie tegelijk.

**Regel:** wat op de hosting komt, komt altijd uit `hkh-server` en nooit rechtstreeks uit git of
van een laptop. Een lokale opbouw bevat de inhoud van de eerste import en niet wat de redactie
sindsdien heeft ingevoerd.

Per omgeving staat in de instellingen naar welke map er gepubliceerd wordt. Test kan alleen naar de
map van `test`.

## 7. Test en productie

| | Productie | Test |
|---|---|---|
| Database | `hkh_prod` | `hkh_test` |
| Uploads | eigen map | eigen map |
| Publiceert naar | `new` (later `www`) | `test` |
| Versie | de laatste release van `main` | de laatste build, ook van een branch |
| Balk in het beheer | geen | "testomgeving" |

**Productie naar test kopiëren.** Een knop in het technische deel van het beheer van de
testomgeving, alleen voor de hoofdbeheerder:

- kopieert de inhoud (pagina's, nieuws, agenda, foto-instellingen) en de map met uploads;
- kopieert geen inschrijvingen, accounts, sessies of persoonlijke AI-vragen;
- laat de rechten op test staan, zodat de ontwikkelaar daar beheerder blijft;
- bouwt de testsite daarna opnieuw op en publiceert hem naar `test`.

De richting ligt vast in de code: de testomgeving leest productie, nooit andersom. Er is geen
automatische nachtelijke verversing; die zou testwerk weggooien.

Een testbericht kan niet op productie komen: inhoud staat in de database, en naar productie gaat
alleen code (sjablonen, opmaak, programma).

## 8. Ontwikkelen en uitrollen

- **Op de eigen computer:** PostgreSQL in Docker, `hkh-server` uit de IDE. Sjablonen en CSS worden
  bij elke aanroep opnieuw gelezen, dus een wijziging is direct te zien zonder publiceren.
- **Laten zien:** een build van een branch wordt een voorlopige release. De testservice haalt die
  op (knop of automatisch), bouwt op en publiceert naar `test`.
- **Naar productie:** merge naar `main`, de build maakt een release, de productieservice werkt
  zich bij (elke nacht, of met de knop) en bouwt de site opnieuw op met de nieuwe sjablonen en de
  bestaande inhoud.

"Klaar" blijft: de volledige build met tests is groen. De integratietests draaien tegen een echte
PostgreSQL en een nagemaakte ftp-server.

## 9. Verbinding naar buiten

Het beheer en de interactieve delen moeten van buiten bij de Windows-server kunnen.

| Optie | Vraagt | Voor | Tegen |
|---|---|---|---|
| A. Cloudflare Tunnel met een apart domein | een nieuw domein bij Cloudflare | niets veranderen aan het domein van de HKH; snel | bezoekers zien bij inloggen een ander adres; CORS-instellingen |
| B. Cloudflare Tunnel met het domein van de HKH | de DNS van het domein naar Cloudflare | alles onder één adres, geen CORS | akkoord van de beheerder van de hosting; mailinstellingen moeten zorgvuldig mee |
| C. Tailscale Funnel | een Tailscale-account | geen domein nodig | adres met de naam van Tailscale; minder mogelijkheden voor een extra inlog |
| D. Poort openzetten bij de HKH | vast adres of dynamische DNS, eigen certificaat | geen derde partij | de server hangt direct aan internet; afgeraden |
| E. Huurserver als doorgeefluik | een kleine server en eigen beheer | volledig in eigen hand | weer een server om te onderhouden |

Voorstel: beginnen met A om te bouwen en te testen, en bij de wissel van `www` overgaan op B.

Bij A en B kan Cloudflare vóór het beheer een extra inlogstap zetten (Cloudflare Access). Dat is
een sterke bescherming, omdat het inlogscherm van het beheer dan niet eens bereikbaar is zonder die
stap.

De site is al voorbereid op een API op een ander adres: `assets/api-config.js` en de instelling
voor toegestane herkomst. Inloggen gaat met een token en niet met een cookie, dus browsers
blokkeren het niet.

Prijzen en wat gratis is, moeten bij het aanvragen worden nagekeken.

## 10. Zoeken met AI

Het zoeken met AI loopt nu via de Agent Runtime op het cluster thuis, op een persoonlijk
abonnement. Die Agent Runtime vervalt hier, net als de rest van het cluster.

Besloten (11 december 2026): er komt een AI-abonnement op de Windows-server zelf, en `hkh-server`
roept de AI daar lokaal aan.

Wat dat voor het programma betekent:

- De module `aisearch` praat nu met de Agent Runtime: een opdracht aanmaken, de voortgang volgen,
  het resultaat ophalen, bijlagen meesturen, afbreken (`AgentRuntimeClient`). Die ene klasse wordt
  vervangen door een uitvoerder die het AI-programma op de server zelf start en hetzelfde
  teruggeeft. De rest van de module (vragen, antwoorden, delen, exporteren) verandert niet.
- De uitvoerder krijgt wat de Agent Runtime nu regelt en dus zelf moet doen: een wachtrij met een
  grens aan het aantal vragen tegelijk, een tijdslimiet per vraag, afbreken, en de voortgang die de
  bezoeker te zien krijgt.
- De AI mag alleen zoeken in het archief via `hkh-server`. Hij krijgt geen toegang tot bestanden of
  opdrachten op de server.
- Het abonnement is ingelogd bij de Windows-gebruiker waaronder de service draait. Die inlog staat
  op de server en nergens anders.
- Test en productie delen hetzelfde abonnement. Test krijgt een lagere grens, zodat proberen op
  test het zoeken op productie niet stillegt.

Het gewone zoeken in het archief heeft geen AI nodig en blijft ook werken als de AI niet
beschikbaar is.

Uit te zoeken: welk abonnement, of de voorwaarden gebruik door bezoekers van een website toestaan,
en hoeveel vragen per dag ermee kunnen.

## 11. Beveiliging en beheer

- **Geheimen** (ftp-wachtwoord, databasewachtwoord, sleutels) staan in een instellingenbestand op de
  server, buiten de repository. Deze repository is openbaar.
- **Ftp-accounts.** Een apart account voor de site, beperkt tot de mappen van `new` en `test`, en
  het bestaande account van hkh-workflow voor ZCBS. Een alleen-lezen ftp-account kan de hosting niet
  maken.
- **Alleen-lezen toegang voor onderzoek.** Het opvragen van bestanden in het logboek krijgt de
  hosting als extra bron: maplijst en download, via `hkh-server`, zonder dat het wachtwoord de
  server verlaat. Schrijven kan langs die weg niet.
- **Back-up.** De opslag op de Windows-server is de bron van alles (varianten in hoofdstuk 4). Elke nacht een export van
  beide databases en de uploads naar een schijf van de HKH, en versleuteld naar een plek buiten het
  gebouw. Terugzetten wordt één keer echt geoefend.
- **Bewaking.** Een eenvoudige controle van buiten die meldt als de site of de server niet
  bereikbaar is.
- **Herstarten.** De services starten vanzelf na een herstart van Windows en na een crash.

## 12. Stappen

1. **Server klaarzetten.** PostgreSQL en de twee services met een leeg `hkh-server`; update
   werkt; back-up loopt.
2. **Verbinding naar buiten** (optie A) en de extra inlogstap voor het beheer.
3. **Bestaande modules overzetten** naar `hkh-server`: inloggen, archief, logboek. hkh-workflow
   meldt zich bij de nieuwe plek.
4. **Redactie in Kotlin:** inhoud, opbouwen, uploads, formulieren, met de overgezette tests.
5. **Publiceren naar de hosting**, eerst alleen naar `test`.
6. **Inhoud overzetten** van de proefomgeving op het cluster naar `hkh_prod`, en publiceren naar
   `new`.
7. **Productie naar test kopiëren.**
8. **Proefperiode:** de redactie werkt in het nieuwe beheer, `new` is de site, `www` is nog
   WordPress.
9. **De wissel van `www`**, met de doorverwijzingen.
10. **Opruimen:** cluster uit, Python en `deploy/` uit de repository.

Stap 1 tot en met 3 leveren al iets bruikbaars op: het logboek en het opvragen op afstand draaien
dan bij de HKH en niet meer thuis.

## 13. Nog te beslissen of uit te zoeken

| Onderwerp | Vraag | Wie |
|---|---|---|
| Verbinding naar buiten | optie A, B of C; welk domein | HKH en de beheerder van de hosting |
| Zoeken met AI | welk abonnement op de server; staan de voorwaarden gebruik via de website toe; hoeveel vragen per dag | HKH |
| Onderzoeksapp | mee naar de hosting of vervallen | HKH |
| Namen op de hosting | botst `/archief/` met een map van ZCBS | maplijst van de hosting |
| Subdomeinen | `new` en `test` aanmaken, wachtwoord op `test` | beheerder van de hosting |
| Windows-server | genoeg geheugen en schijf voor PostgreSQL en twee services; wie doet Windows-updates | HKH |
| Afbeeldingen van het archief | rechtstreeks van de hosting in plaats van via de server (hoofdstuk 5); waar komen de miniaturen van pdf-scans te staan, en hoeveel ruimte kost dat | ontwikkelaar en de beheerder van de hosting |
| Opslag op de Windows-server | variant 1, 2 of 3 uit hoofdstuk 4; eerst uitzoeken hoe het zoeken in het archief zonder PostgreSQL werkt | ontwikkelaar |
| Back-up buiten het gebouw | de versleutelde kopie op de hosting (hoofdstuk 4) of een andere plek | HKH |
| E-mail | het proefmodel verstuurt geen e-mail; moet een inschrijving een bevestiging per mail krijgen, en via welke server (test mag dan nooit naar echte adressen sturen) | HKH en de beheerder van de hosting |
