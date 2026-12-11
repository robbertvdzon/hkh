# Voorstel: de HKH-site in productie, zonder cluster

Status: voorstel ter bespreking, 11 december 2026. Er is nog niets van gebouwd.

Wat er nu in deze repository staat (statische site, redactie in Python, backend in Kotlin, alles op
OpenShift) is het proefmodel. De HKH heeft toestemming gegeven om het echt te doen. Dit stuk
beschrijft hoe dat technisch kan, met de middelen die de HKH heeft.

De nieuwe site wordt opnieuw opgezet in een nieuwe repository, `hkh-website`. Het proefmodel in
deze repository blijft bestaan en blijft draaien, om na te lezen en om mee te vergelijken.

## 1. Uitgangspunten

- **Twee plekken, meer niet.** De webhosting van de HKH en een Windows-server binnen de HKH (daar
  kan alles op draaien; van buiten is hij alleen via de verbinding uit hoofdstuk 9 te bereiken). Het cluster thuis is na de overgang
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

![Overzicht: bezoeker en redactie halen pagina's van de webhosting (site, beheer, proefversies en ZCBS) en gegevens via Cloudflare bij de nieuwe Windows-server, waar de tunnel, hkh-server productie en test, de AI en de bijwerker in containers draaien; hkh-workflow blijft op de bestaande server van de HKH](voorstel-productie-opzet-overzicht.svg)

Er zijn drie plekken: de webhosting met alle bestanden, een nieuwe Windows-server bij de HKH waar
alles in containers draait, en de bestaande server van de HKH waar hkh-workflow blijft staan.

### Wat de browser waar ophaalt

De browser praat met twee plekken. De pagina zelf komt altijd van de hosting, voor de site en voor
het beheer. De site en het beheer staan elk op een eigen adres. Alleen waar gegevens
nodig zijn die niet vooraf in een bestand kunnen staan, vraagt het JavaScript van de pagina die op
bij de API op de Windows-server. Die API is één programma, `hkh-server`, voor de site en voor
het beheer (hoofdstuk 5).

![Wat de browser waar ophaalt: pagina's, nieuws, agenda en zoeken in de site komen als bestanden van de hosting; inschrijven, archief en zoeken met AI halen hun gegevens bij de API op de Windows-server](voorstel-productie-opzet-browser.svg)

## 3. De hosting

Op de hosting komen zes subdomeinen bij, elk met een eigen map: drie voor de site en drie voor het
beheer.

| Adres | Map | Inhoud | Wie schrijft erin |
|---|---|---|---|
| `www` | hoofdmap | nu WordPress en ZCBS | niemand van ons, tot de wissel |
| `new` | eigen map | de nieuwe site, met de echte inhoud | hkh-server productie |
| `new-admin` | eigen map | het beheer van productie | hkh-server productie |
| `test` | eigen map | de testsite | hkh-server test |
| `test-admin` | eigen map | het beheer van test | hkh-server test |
| `dev` | eigen map | proefinhoud tijdens het bouwen | de ontwikkelaar, vanaf de eigen computer |
| `dev-admin` | eigen map | het beheer tijdens het bouwen | de ontwikkelaar, vanaf de eigen computer |

Een subdomein en geen submap, omdat alle links in de site bij de hoofdmap beginnen (`/assets/…`,
`/nieuws/…`). `test` krijgt een wachtwoord via de hosting. Alle subdomeinen zeggen tegen
zoekmachines dat ze niet geïndexeerd mogen worden; voor de site geldt dat tot de wissel, voor het
beheer altijd.

Bij de wissel wordt `new` de site op `www`, en krijgt `new-admin` de naam `admin`.

### Het beheer op een eigen adres

Het beheer staat los van de site, op een eigen subdomein. Dat heeft drie voordelen:

- **De site en het beheer zitten voor de browser in aparte hokjes.** De inlog van een redacteur
  wordt bewaard bij het adres van het beheer. Een fout in een pagina van de site kan daar niet bij.
- **Een extra slot is eenvoudig.** De hosting kan op het hele subdomein van het beheer een
  wachtwoord zetten, vóór het eigen inlogscherm. Dat is een goedkope tweede drempel.
- **Los bij te werken.** Een wijziging aan het beheer raakt de bestanden van de site niet, en
  omgekeerd.

Het beheer heeft twee delen, op hetzelfde adres:

| Deel | Voor wie | Wat |
|---|---|---|
| Functioneel | redacteuren | agenda, nieuws, pagina's, foto's, inschrijvingen en wachtlijsten, publiceren |
| Technisch | de technisch beheerder | het logboek, de containers bijwerken, de site opnieuw naar de hosting sturen, back-up, het archief inlezen, en alles van hkh-workflow: doorlopen, logregels, opdrachten op afstand, bestanden opvragen |

Wie alleen redacteur is, ziet het technische deel niet. Het deel voor hkh-workflow krijgt geen eigen
adres: het is één onderdeel van het technische beheer, voor dezelfde persoon, en een vierde reeks
subdomeinen zou meer beheer geven dan het oplevert.

### Drie ftp-accounts, elk met een eigen map

Elke omgeving krijgt een eigen ftp-account dat alleen in zijn eigen map kan:

| Account | Kan alleen in | Wie gebruikt het |
|---|---|---|
| `new` | de map van productie: `new` en `new-admin` | hkh-server productie |
| `test` | de map van test: `test` en `test-admin` | hkh-server test |
| `dev` | de map van ontwikkelen: `dev` en `dev-admin` | de ontwikkelaar, vanaf de eigen computer |

Zo kan geen omgeving een andere raken. Een fout op test of tijdens het bouwen kan de echte site
niet overschrijven, en geen van de drie accounts kan bij `www` of bij ZCBS.

De hosting zet een ftp-account vast op één map. Omdat elke omgeving twee subdomeinen heeft (de site
en het beheer), krijgt elke omgeving daarom één map met twee mappen erin:

```
new/
  site/      → subdomein new
  admin/     → subdomein new-admin
test/
  site/      → subdomein test
  admin/     → subdomein test-admin
dev/
  site/      → subdomein dev
  admin/     → subdomein dev-admin
```

Nog na te gaan bij de hosting: of een subdomein naar een zelfgekozen map kan wijzen. Kan dat niet,
dan worden het zes accounts, één per subdomein. Voor de opzet maakt dat geen verschil.

**De bestanden van ZCBS** vallen buiten deze drie accounts. Om het archief in te lezen moet
`hkh-server` productie die bestanden kunnen ophalen. Daarvoor gebruikt het een tweede account: het
bestaande account voor ZCBS, waarmee het alleen leest. Een alleen-lezen account kan de hosting niet
maken; dat het bij lezen blijft, zit dus in het programma. Test en ontwikkelen krijgen dit account
niet: zij werken met een kopie van de ingelezen gegevens.

### Een eigen map voor het ontwikkelen

Tijdens het bouwen wordt meteen de echte hosting van de HKH gebruikt, zodat er niets is dat pas bij
de overgang voor het eerst wordt geprobeerd. Daarvoor komt er een derde plek bij, naast `new` en
`test`: een subdomein `dev` met een eigen map.

- **Niemand ziet het zomaar.** Er is geen link naartoe en zoekmachines krijgen te horen dat ze het
  niet mogen opnemen. Een wachtwoord is niet nodig: er staat alleen proefinhoud, en wie het adres
  niet kent, komt er niet.
- **Het eigen ftp-account `dev`,** dat alleen in de map van ontwikkelen kan. De computer van de
  ontwikkelaar krijgt alleen dat account. Een fout tijdens het bouwen
  kan dan `www`, `new`, `test` en ZCBS niet raken.
- **Het archief inlezen** gebeurt uit de bestanden van ZCBS, en daar kan dit account niet bij. Voor
  het ontwikkelen wordt daarom één keer een kopie van die bestanden in de eigen map gezet, of
  lokaal bewaard.

Het wachtwoord van dit account staat alleen in een instellingenbestand op de computer van de
ontwikkelaar, niet in de repository.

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

De server is een Windows-machine die nog gekocht wordt. Alles van de nieuwe opzet draait daarop in
containers, met Podman. Op Windows zelf wordt alleen Podman geïnstalleerd; de programma's, de
database en de AI zitten in containers.

| Container | Wat | Gegevens |
|---|---|---|
| `hkh-server` (productie) | de API: redactie, publiceren, formulieren, archief, logboek | eigen database en eigen map voor uploads |
| `hkh-server` (test) | hetzelfde programma, eventueel een nieuwere versie | eigen database en eigen map voor uploads |
| database (productie) | PostgreSQL voor productie | een vaste map op de schijf van de server |
| database (test) | PostgreSQL voor test, eventueel een nieuwere versie | een eigen vaste map op de schijf van de server |
| tunnel | de verbinding naar buiten (hoofdstuk 9); een kant-en-klare image van Cloudflare | geen |
| AI | het AI-programma dat vragen uitvoert (hoofdstuk 10) | alleen de inlog van het abonnement |
| bijwerker | start en vervangt de andere containers, in opdracht van het beheer (zie hieronder) | geen |

![De containers op de Windows-server en wie wie aanroept: de tunnel geeft aanroepen door aan hkh-server productie en test; die gebruiken elk hun eigen database, en samen de AI en de bijwerker; daarbuiten staan Cloudflare, hkh-workflow op de bestaande server, de webhosting, de images op GitHub en Claude](voorstel-productie-opzet-containers.svg)

Alle zeven zijn losse containers; ze worden elk apart gestart en bijgewerkt.

Test en productie hebben elk een eigen container voor de database. Zo kan een nieuwe versie van
PostgreSQL eerst op test worden geprobeerd, en kan test productie ook via de database niet raken.

De pijlen wijzen van wie aanroept naar wie wordt aangeroepen. Tussen `hkh-server` en de AI loopt
het twee kanten op: `hkh-server` geeft een vraag door, en de AI zoekt tijdens het werk zelf in het
archief via `hkh-server`.

Waarom containers:

- **Windows blijft schoon.** Geen Java, geen database en geen AI-programma op Windows zelf. Wie de
  server beheert, ziet een gewone Windows-machine met één programma erop.
- **Overal hetzelfde.** Dezelfde containers draaien op de computer van de ontwikkelaar en op de
  server. "Bij mij werkt het wel" komt dan niet voor.
- **De AI zit opgesloten.** Een AI-programma kan bestanden lezen en opdrachten uitvoeren. In een
  eigen container kan het alleen bij wat die container bevat: niet bij de rest van de server en
  niet bij de database of de wachtwoorden van `hkh-server`.
- **Terugdraaien is eenvoudig.** Elke versie is een image met een nummer. Terug naar de vorige
  versie is de vorige image starten.

Test en productie zijn twee keer dezelfde image, elk met eigen instellingen, een eigen database en
een eigen map voor uploads. Een fout in de testversie kan productie niet raken, en test kan een
nieuwere versie draaien.

### Podman, geïnstalleerd via Windows

Podman doet hetzelfde als Docker en gebruikt dezelfde images. Het is open source en gratis, zonder
licentievoorwaarden om op te letten.

De containers zijn Linux-containers, en Windows kan die niet zelf draaien. Podman regelt daarvoor
zelf een kleine Linux-laag (WSL 2) en beheert die ook. Alles wordt vanuit Windows bediend; in die
Linux-laag hoeft niemand in te loggen. Er is dus geen tweede besturingssysteem om te onderhouden.

Wat er eenmalig wordt ingericht:

- **Een vast Windows-account** waaronder Podman draait. Niet het persoonlijke account van een
  vrijwilliger.
- **Een geplande taak in Windows** die Podman start als de server opstart, ook als er niemand
  inlogt.
- **Per container de instelling "altijd opnieuw starten"**, zodat een container na een crash
  vanzelf terugkomt.

### De machine

De server wordt nog gekocht. Het idee is hem door een lokale computerwinkel te laten bouwen: een
gewone torenkast, geen rekmodel. Een kant-en-klare torenserver van een merk is nagekeken en valt
af: die beginnen ruim boven de tweeduizend euro.

Wat de opzet van de machine vraagt:

- een echte machine, geen virtuele, zodat de Linux-laag van Podman zonder meer werkt;
- virtualisatie aan in de instellingen van het moederbord, voor WSL 2;
- vanzelf opstarten als de stroom terugkomt;
- ten hoogste 16 kernen, omdat de licentie van Windows Server per kern gaat;
- bekabeld netwerk.

**De keuze in het kort.** Er zijn twee uitvoeringen uitgewerkt, een minimale en een aangeraden, en
twee soorten Windows. Het advies is Windows Server Standard, met de licentie via TechSoup, op de
minimale uitvoering met een tweede SSD in spiegeling: naar schatting ongeveer 1.730 euro met btw.
Windows 11 Pro is het goedkopere alternatief. De uitvoeringen, de vergelijking, de geschatte kosten
en het lijstje voor de winkel staan in bijlage C.

#### Bijwerken van Windows

Windows werkt zichzelf elke nacht bij, op een vast tijdstip: 03:00. Dat is één instelling in het
groepsbeleid. Ongeveer één keer per maand volgt daar een herstart op; de server is dan een paar
minuten weg. De containers komen daarna vanzelf terug.

Niet om 00:00, want dan werkt hkh-workflow zichzelf bij, en de back-up van de database moet niet
midden in een herstart vallen.

#### Eerst proberen

Vóór de aankoop wordt de opzet op een willekeurige Windows-computer
geprobeerd: Podman installeren, een container met het AI-programma starten met de inlog van het
abonnement, en nagaan dat alles vanzelf terugkomt na een herstart. Lukt dat niet, dan wordt dan
bekeken hoe verder.

De documentatie van Podman is geschreven voor gewone Windows. Of het op Windows Server net zo
werkt, hoort daarom bij deze proef. Microsoft biedt een proefversie van Windows Server aan die een
half jaar werkt; daarmee kan het worden geprobeerd voordat de licentie is gekocht.

### Bijwerken op afstand

Bijwerken gebeurt vanuit het technische deel van het beheer. Dat is via de verbinding naar buiten
(hoofdstuk 9) vanaf elke plek te bereiken.

**Wat het scherm toont.** Per container:

| Container | Draait nu | Sinds | Beschikbaar | Laatste keer bijwerken |
|---|---|---|---|---|
| `hkh-server` productie | `2027.03.1` | 4 maart | `2027.03.2` | gelukt |
| `hkh-server` test | `2027.03.2` | 9 maart | | gelukt |
| AI | … | | | |
| tunnel | … | | | |
| database productie | … | | | |
| database test | … | | | |
| bijwerker | … | | | |

Bij elke container staat een knop om een andere versie te kiezen uit de versies die klaarstaan, en
een knop om terug te gaan naar de vorige.

**Wie het uitvoert.** `hkh-server` mag Podman niet zelf bedienen. Het is het enige programma dat
via internet te bereiken is; als daar een lek in zit, zou een aanvaller anders alle containers in
handen hebben. Daarom is er een aparte kleine container, de bijwerker. Die is de enige die Podman
mag bedienen, en hij is alleen binnen de server te bereiken, niet van buiten.

Zo loopt een opdracht:

1. de beheerder kiest in het scherm een versie;
2. `hkh-server` geeft de opdracht door aan de bijwerker;
3. de bijwerker haalt de image op en start die;
4. hij controleert of de nieuwe versie gezond is, en zet anders de vorige terug;
5. de uitkomst komt in het scherm en in het logboek.

**`hkh-server` zelf bijwerken** kan ook vanuit dit scherm, al valt het scherm tijdens het wisselen
even weg. De bijwerker maakt het af en zet de vorige versie terug als de nieuwe niet gezond wordt.

#### Terugzetten via de andere omgeving

Productie en test zijn twee losse programma's, elk met een eigen beheer. Beide kunnen de bijwerker
opdrachten geven, voor alle containers. Daardoor is er altijd een tweede ingang als één van de twee
vastloopt:

| Wat loopt vast | Hoe het wordt teruggezet |
|---|---|
| Test start niet meer na een nieuwe versie | in het beheer van productie (`admin`) test terugzetten naar de vorige versie |
| Productie start niet meer na een nieuwe versie | in het beheer van test (`test-admin`) productie terugzetten naar de vorige versie |

De gewone volgorde is daarom: eerst test bijwerken en daar kijken of alles werkt, daarna
productie. Gaat het bij test mis, dan heeft geen bezoeker er last van en staat het met een paar
klikken terug.

Waar dit op rust:

- **De twee worden nooit tegelijk bijgewerkt.** Er moet er altijd één draaien om de ander terug te
  kunnen zetten.
- **Test moet dus blijven draaien,** ook in weken dat er niets te testen valt. Het is de tweede
  ingang voor productie.
- **Alleen de technisch beheerder** kan dit, in beide omgevingen. Test heeft eigen accounts; de
  technisch beheerder heeft er in allebei een.
- **Een oudere versie moet met de database van nu kunnen werken.** Een nieuwe versie past bij het
  starten soms de tabellen aan. Die aanpassingen worden zo gemaakt dat de vorige versie er nog mee
  werkt: wel een kolom of tabel erbij, niet in dezelfde versie iets weghalen. Kan dat een keer niet,
  dan staat dat bij de versie en gaat er eerst een back-up van de database aan vooraf.

Dit is de enige plek waar test iets aan productie kan doen. De gegevens, de database en de bestanden
op de hosting van productie blijven voor test onbereikbaar.

Wat hierbij hoort:

- **De images** staan in de opslag voor images van GitHub. Die is voor een openbare repository
  gratis, en de server kan ze zonder wachtwoord ophalen. In een image staan geen geheimen.
- **Alleen eigen images.** De bijwerker accepteert alleen versies uit de eigen opslag, en voor de
  tunnel en de database de vaste images van hun makers. Wie het beheer zou binnendringen, kan dus
  geen willekeurig programma laten starten.
- **Alleen de technisch beheerder** mag bijwerken, en elke opdracht komt in het logboek met wie hem
  gaf.
- **Instellingen en geheimen** (wachtwoorden, de inlog van het abonnement) staan niet in de images.
  Die staan op de server en worden één keer met de hand neergezet.
- **Een nieuwe versie van PostgreSQL** gaat eerst naar de database van test. Werkt alles daar, dan
  volgt productie. Een nieuwe hoofdversie vraagt een overzetting van de gegevens; dat gebeurt met de
  hand, na een back-up.
- **Geen rolling updates.** Bijwerken is stoppen en starten; `hkh-server` is dan ongeveer twintig
  seconden weg. De site zelf blijft bereikbaar, want die staat op de hosting.
- **De noodweg:** als ook de bijwerker niet meer werkt, wordt er op de server ingelogd zoals de HKH
  dat voor beheer op afstand regelt.

Op Windows is hiervoor geen gewoon programma nodig. Daar staan alleen Podman en de geplande taak
die Podman start.

### hkh-workflow blijft waar het is

hkh-workflow komt niet op de nieuwe server. Het blijft als Windows-service draaien op de bestaande
server van de HKH, waar ook de netwerkschijven op staan. Daar zijn drie redenen voor:

- **Het start Windows-programma's.** hkh-workflow roept de programma's van ZCBS aan (`images.exe` en
  `pdf2zcbs.exe`). Die draaien niet in een container van Podman, want dat zijn Linux-containers.
- **De schijven staan op die server.** hkh-workflow werkt daar met lokale mappen, zonder omweg over
  het netwerk en zonder extra rechten.
- **Het werkt al.** De vrijwilligers openen het vanaf de pc's in het gebouw, via de naam van die
  server. Van buiten is het niet bereikbaar, en dat blijft zo.

De regel wordt daarmee eenvoudig: op de nieuwe server draait alles in containers; hkh-workflow
staat ernaast op de bestaande server.

Het hoort wel bij de rest in het technisch beheer:

- **Volgen.** hkh-workflow meldt elke inlog en elke doorloop bij het logboek van `hkh-server`. Het
  adres waar het zich meldt, staat nu vast op het cluster; dat wordt
  `api.historischekringheemskerk.nl`.
- **Bijwerken op afstand.** hkh-workflow haalt zelf zijn opdrachten op bij `hkh-server`. De nieuwe
  server hoeft daarvoor niet bij de bestaande server te kunnen. In het technisch beheer staat een
  opdracht klaar, hkh-workflow haalt hem op en werkt zichzelf bij vanaf GitHub. Dat mechanisme
  bestaat al.

### De opslag: alles in PostgreSQL

Alle gegevens staan in PostgreSQL: de inhoud van de site, de inschrijvingen en wachtlijsten, de
gebruikers, het archief en de zoekindex. Elke omgeving heeft zijn eigen database in een eigen
container. De bestaande code en het zoeken in het archief blijven daarmee zoals ze zijn, en op
Windows zelf hoeft er niets voor te worden geïnstalleerd.

Er zijn twee soorten gegevens:

- **Wat niet opnieuw te maken is:** de inhoud van de site (pagina's, nieuws, agenda), de
  inschrijvingen en wachtlijsten, en de gebruikers met hun rechten. Dit is weinig, maar het mag niet
  verloren gaan.
- **Wat opnieuw op te bouwen is:** het archief met ruim 5.000 stukken en de zoekindex. Dit is veel,
  maar het kan altijd opnieuw worden ingelezen.

Van het eerste soort gaat er een kopie naar de hosting, zodat een nieuwe of herstelde
Windows-server zichzelf kan vullen:

- de inhoud van de site, bij elke publicatie, als bestand naast de site;
- alles met persoonsgegevens (inschrijvingen, gebruikers) versleuteld, elke nacht of na elke
  wijziging. De sleutel staat niet op de hosting. Op hetzelfde hostingaccount draait de oude
  WordPress, en een lek daarin kan alle bestanden van het account lezen.

## 5. Het programma `hkh-server`

Eén Kotlin-programma (Spring Boot, Spring Modulith, zoals de `backend` van het proefmodel en
hkh-workflow) dat de `backend` en de Python-redactie van het proefmodel vervangt. Het wordt nieuw
opgezet in een eigen repository, `hkh-website`.

### Eén programma, ook voor het beheer

Twee namen lopen makkelijk door elkaar:

- **`hkh-server`** is het programma op de Windows-server. Het is de hele API: voor bezoekers van de
  site én voor het beheer.
- **Het beheer** is de schermen op `admin`, die op de hosting staan (hoofdstuk 3). Die gebruiken
  een deel van de API, na inloggen.

Er is dus geen apart programma voor het beheer. Binnen `hkh-server` is het een eigen groep modules.
Daar is voor gekozen omdat:

- het beheer en de site met dezelfde gegevens werken: een redacteur maakt een activiteit aan, een
  bezoeker schrijft zich in, de redacteur ziet de lijst. Twee programma's zouden dezelfde database
  delen of elkaar steeds moeten aanroepen;
- twee programma's bij elke wijziging aan de gegevens tegelijk moeten worden bijgewerkt, en één
  programma niet uit de pas kan lopen;
- het klein is: een paar redacteuren en een bescheiden aantal bezoekers;
- de grenzen er toch zijn: modules mogen elkaar alleen via afgesproken ingangen gebruiken, en dat
  wordt bij het bouwen gecontroleerd. Later splitsen blijft mogelijk.

Een apart programma zou het beheer niet veiliger maken: de redactie werkt ook thuis, dus het moet
hoe dan ook van buiten bereikbaar zijn. Het ene echte risico, dat een vastgelopen `hkh-server` ook
het bijwerken blokkeert, is opgevangen doordat test en productie elkaar kunnen terugzetten
(hoofdstuk 4).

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
| `auth` | inloggen met Google, sessies, rollen | overnemen uit het proefmodel na nalopen |
| `collection` | het archief: inlezen uit de bestanden van ZCBS, zoeken, en de regel voor niet-gepubliceerde stukken | het inlezen nieuw; het zoeken overnemen na nalopen |
| `aisearch` | zoeken met AI | de aanroep van de AI nieuw (hoofdstuk 10); de rest overnemen na nalopen |
| `workflowlog` | logboek van hkh-workflow, bestanden opvragen, opdrachten op afstand | overnemen uit het proefmodel na nalopen |
| `environment` | productie naar test kopiëren (hoofdstuk 7) | nieuw |

De sjablonen zijn nu Jinja. Voor Kotlin bestaat Pebble, met bijna dezelfde schrijfwijze; de
sjablonen in `website/templates` van het proefmodel kunnen dan grotendeels worden overgenomen. Het
JavaScript en de CSS van de site (`website/assets`) en het beheerscherm (`website/admin`) gaan als
uitgangspunt mee naar de nieuwe repository.

De tests van de redactie uit het proefmodel (`website/test_editorial.py`: rollen, versieconflicten, publiceren,
wachtlijsten, afmelden) worden eerst als tests in Kotlin overgezet. Zij leggen vast wat het nieuwe
deel moet doen.

### Opnieuw beginnen, in een nieuwe repository

De nieuwe site wordt opnieuw opgezet, in een nieuwe repository: `hkh-website`. Het proefmodel in de
repository `hkh` blijft bestaan en blijft draaien op het cluster.

Dat geeft twee dingen:

- **De oude code blijft na te lezen.** Niets wordt weggegooid of omgebouwd; bij elke vraag hoe iets
  in het proefmodel werkte, is het antwoord op te zoeken.
- **De twee versies zijn in de browser naast elkaar te leggen.** Het proefmodel draait door, zodat
  de nieuwe site scherm voor scherm met de oude te vergelijken is.

Waarom opnieuw en niet verder bouwen op de bestaande backend:

- **De kern verandert toch.** Het archief wordt ingelezen uit bestanden in plaats van via het web,
  het zoeken met AI krijgt een eigen container in plaats van de Agent Runtime, en het beheer wordt
  hoe dan ook nieuw.
- **Er zit veel in wat vervalt:** dossiers, de proefomgevingen van het cluster, de proeven met veel
  vragen tegelijk. Verder bouwen zou betekenen dat eerst allemaal weghalen.
- **De database kan in één keer goed.** Het proefmodel heeft 44 opeenvolgende aanpassingen van de
  tabellen, waarin de hele zoektocht zit. De nieuwe begint met één schema.

Het kost meer werk dan verder bouwen. Dat is een bewuste keuze: liever in één keer goed.

Zo gaat het in zijn werk:

- **Een leeg project** met de opbouw zoals die nu bedoeld is.
- **Per module bewust beslissen:** nieuw schrijven, of overnemen uit het proefmodel na nalopen.
  Niets komt er ongezien in. De kolom Herkomst in de tabel hierboven zegt per module wat het
  uitgangspunt is.
- **De tests van het proefmodel zijn de lijst van wat het moet kunnen.** In die tests liggen de
  uitzonderingen vast die onderweg zijn opgelost. Ze worden per module overgezet of vervangen, zodat
  er geen ongemerkt verdwijnt.
- **Eén overzetting van gegevens:** de uitkomsten van de AI over de ruim 5.000 lange stukken van het
  archief. Die hebben veel tijd en rekenwerk gekost en worden overgenomen in de nieuwe database,
  niet opnieuw gemaakt. De inhoud van de site wordt in stap 6 overgezet (hoofdstuk 12).

Wat niet meekomt naar de nieuwe repository: de Python-redactie, de Flutter-beheerapp
(`frontend-admin`), alles onder `deploy/` (OpenShift, ArgoCD, sealed secrets), de previews per pull
request, de containerbuilds en de dossiers.

Het proefmodel gaat pas uit als de nieuwe site het heeft overgenomen (hoofdstuk 12). Tot die tijd
meldt hkh-workflow zich nog bij het logboek van het proefmodel.

Nog te beslissen: de Flutter-onderzoeksapp (`frontend`), die nu onder `/onderzoek/` hangt. Die kan
als gebouwde bestanden mee naar de hosting, of vervallen als het zoekscherm van de nieuwe site
volstaat.

### Waar het beheerscherm staat

Het beheerscherm (`website/admin`) is HTML en JavaScript, zonder eigen programma erachter. Het logt
in met een code die het bij elke aanroep meestuurt, en werkt daardoor ook als het op een ander
adres staat dan de server.

Het komt op de hosting, op een eigen subdomein (hoofdstuk 3). De Windows-server is dan een zuivere
API: hij geeft alleen gegevens en levert geen schermen.

- **Bijwerken:** `hkh-server` stuurt het beheerscherm mee bij het publiceren, naar de map van het
  beheer. Scherm en server passen daardoor altijd bij elkaar.
- **Als de server uit staat:** het scherm opent en meldt dat de server niet bereikbaar is.
- **Bescherming:** inloggen met Google, rechten per redacteur, een grens aan het aantal pogingen,
  en naar keuze een wachtwoord van de hosting op het hele subdomein.

De API krijgt het adres `api.` van de HKH (hoofdstuk 9). De site en de API vallen dan onder
hetzelfde domein, zodat de browser ook cookies meestuurt.

### Het archief inlezen

**Nu:** het proefmodel leest het archief in door de pagina's van ZCBS één voor één op te vragen via
het web.

**Straks:** de gegevensbestanden van ZCBS staan op dezelfde hosting. `hkh-server` haalt die
bestanden met ftp op en leest ze rechtstreeks in. Dat is sneller, vollediger en belast de site van
ZCBS niet. Het inlezen blijft alleen-lezen: er wordt niets aan de bestanden van ZCBS veranderd.

Uit te zoeken: in welke mappen de gegevensbestanden staan, hoe ze zijn opgebouwd, en hoe
`hkh-server` merkt dat er iets is gewijzigd, zodat niet elke keer alles opnieuw hoeft.

### Stukken die nog niet gepubliceerd zijn

Met het rechtstreeks inlezen komt er een nieuwe regel bij. In ZCBS heeft een stuk een kenmerk
"gepubliceerd". Staat dat uit, dan toont ZCBS het stuk niet. In de bestanden staat het wel, en dus
straks ook in de database van `hkh-server`.

De aanleiding is het tijdschrift Heemskring. Daar betalen leden voor. De nummers staan in het
archief, maar worden pas na vijf jaar op gepubliceerd gezet.

Er zijn dus twee soorten niet-gepubliceerde stukken, en ze worden verschillend behandeld:

- **Heemskring:** het stuk is af en gecontroleerd, maar nog niet vrij. De AI mag het gebruiken.
- **Alle andere stukken:** het stuk is mogelijk nog niet goed gecontroleerd. Het bestaat voor
  bezoekers en voor de AI niet.

| Onderdeel | Heemskring, niet gepubliceerd | Ander stuk, niet gepubliceerd |
|---|---|---|
| Gewoon zoeken in het archief | komt niet in de resultaten | komt niet in de resultaten |
| Een stuk opvragen op nummer | geweigerd, met de melding dat het stuk nog niet openbaar is | geweigerd, alsof het stuk niet bestaat |
| Afbeelding, pdf en miniatuur | niet getoond; er gaat geen miniatuur naar de hosting | niet getoond; er gaat geen miniatuur naar de hosting |
| Zoeken met AI | de AI mag het stuk lezen en gebruiken, onder voorbehoud (zie hieronder) | de AI krijgt het stuk niet te zien |
| Samenvatting en trefwoorden door de AI | worden gemaakt | worden pas gemaakt als het stuk gepubliceerd is |
| Bronnen bij een antwoord van de AI | het stuk wordt genoemd (titel, jaar), maar openen kan niet: "dit stuk is nog niet openbaar" | komt niet voor |
| Gedeelde antwoorden en de pdf van een antwoord | dezelfde regel als bij de bronnen | komt niet voor |

De server moet een stuk van Heemskring dus kunnen herkennen. Uit te zoeken: of dat aan de collectie
in ZCBS te zien is, of aan een ander kenmerk. Bij twijfel geldt de strenge regel.

Dit wordt op één plek in de server afgedwongen, niet in het JavaScript van de site. Het kenmerk
wordt bij elke keer inlezen bijgewerkt, zodat een nummer vanzelf zichtbaar wordt zodra de HKH het
publiceert.

**Voorbehoud bij de AI en Heemskring.** Als de AI een stuk mag lezen, kan de inhoud in het antwoord terechtkomen:
samengevat, of letterlijk als iemand erom vraagt. Wie gericht doorvraagt, kan zo een artikel uit een
recent nummer grotendeels te lezen krijgen zonder te betalen. De HKH moet dus kiezen:

1. de AI mag niet-gepubliceerde stukken vrij gebruiken;
2. de AI mag ze gebruiken om iets te vinden en kort te noemen, maar niet uitgebreid weergeven of
   citeren. Dat is een opdracht aan de AI en houdt de meeste gevallen tegen, maar het is geen slot;
3. alleen ingelogde leden krijgen antwoorden waarin deze stukken zijn gebruikt;
4. de AI mag ze niet gebruiken.

Dezelfde vraag geldt voor de samenvattingen en trefwoorden die de AI van een nummer van Heemskring
heeft gemaakt: ook die mogen bij een niet-gepubliceerd nummer niet zomaar getoond worden.

Een tweede punt om na te gaan: als de pdf's van recente nummers op de hosting in een openbare map
staan, zijn ze voor iemand die het adres kent toch op te vragen, ook al toont ZCBS ze niet. Dat
staat los van de nieuwe site, maar het is goed om te weten.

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
vanaf een laptop. De enige uitzondering is de map `dev` tijdens het ontwikkelen (hoofdstuk 3).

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

Er wordt dus gewoon geüpload, in de map waar de site staat. Een aparte map die na afloop wordt
omgewisseld, is overwogen en afgevallen: ftp kan op de hosting niets kopiëren, dus dan zou bij elke
wijziging de hele site met alle foto's opnieuw omhoog moeten.

### Een grote update

Een gewone publicatie raakt een paar bestanden en is in seconden klaar. Bij een nieuwe versie van
de site verandert er veel tegelijk, en kan een bezoeker halverwege een pagina zien die niet bij de
rest past. Daarvoor zijn er twee mogelijkheden, die de technisch beheerder per keer kiest:

- **"De site is in onderhoud."** Tijdens het uploaden krijgt elke bezoeker één eenvoudige pagina
  te zien met die mededeling. Dat gaat met een regel in `.htaccess`, die als eerste wordt
  neergezet en als laatste weer wordt weggehaald. Zoekmachines krijgen te horen dat het tijdelijk
  is. Mislukt de upload, dan blijft de mededeling staan tot het is opgelost of teruggezet; dat staat
  dan in het beheer.
- **Inplannen.** De publicatie wordt klaargezet voor een tijdstip, bijvoorbeeld 's nachts.
  `hkh-server` voert hem dan uit en zet de afloop in het beheer.

De twee zijn te combineren: 's nachts, met de mededeling erbij. Voor test en ontwikkelen is geen
van beide nodig.

### Snel tijdens het ontwikkelen

Bij het ontwikkelen moet een wijziging vrijwel meteen te zien zijn. Daarom:

- **Alleen wat veranderd is, gaat omhoog.** De vergelijking gebeurt op de eigen computer, tegen
  de lijst van de vorige keer. De hosting wordt niet eerst afgelopen.
- **De verbinding blijft open** zolang er gewerkt wordt, zodat niet bij elke wijziging opnieuw
  wordt ingelogd.
- **Het gaat vanzelf:** een wijziging in een sjabloon, de opmaak of de inhoud wordt opgemerkt,
  de betrokken pagina's worden opnieuw opgebouwd en geüpload.

Het doel is dat een wijziging binnen een paar seconden op `dev` staat. Wat sneller moet, gebeurt
op de nagemaakte hosting thuis (hoofdstuk 8); daar is het direct.

**Regel:** wat op de hosting komt, komt altijd uit `hkh-server` en nooit rechtstreeks uit git of
van een laptop. Dat geldt voor `new`, `test` en `www`; de map `dev` is er juist voor het
ontwikkelen. Een lokale opbouw bevat de inhoud van de eerste import en niet wat de redactie
sindsdien heeft ingevoerd.

Per omgeving staat in de instellingen naar welke map er gepubliceerd wordt. Test kan alleen naar de
map van `test`.

## 7. Test, productie en ontwikkelen

| | Productie | Test | Ontwikkelen |
|---|---|---|---|
| Draait op | de Windows-server | de Windows-server | de computer van de ontwikkelaar |
| Database | eigen container | eigen container | eigen, lokaal |
| Publiceert naar | `new` (later `www`) | `test` | `dev` |
| Ftp-account | `new`: alleen de map van productie | `test`: alleen de map van test | `dev`: alleen de map van ontwikkelen |
| Beheer op | `new-admin` (later `admin`) | `test-admin` | `dev-admin` |
| Versie | de versie die op test is goedgekeurd | de versie die de ontwikkelaar daar neerzet | wat er op dat moment wordt gebouwd |
| Balk in het beheer | geen | "testomgeving" | "ontwikkelomgeving" |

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

### Twee plekken om te proberen

| | Nagemaakte hosting op de eigen computer | `dev` op de echte hosting |
|---|---|---|
| Wat het is | één extra container: een webserver met een ftp-server ervoor | het subdomein `dev` (hoofdstuk 3) |
| Waarvoor | het dagelijkse bouwen en de automatische tests | controleren wat thuis niet na te maken is |
| Hoe vaak | bij elke wijziging | af en toe, en altijd vóór iets naar `test` gaat |
| Snelheid | publiceren duurt een seconde, werkt ook zonder internet | zoals het straks echt is |

De nagemaakte hosting is geen aparte server om te onderhouden. Het is een container in dezelfde
opzet met Podman en start met dezelfde opdracht als de rest. De automatische tests gebruiken dezelfde
container; ze hangen nooit af van de echte hosting.

Op `dev` wordt gecontroleerd wat alleen de echte hosting kan laten zien:

- of de ftp-server van de hoster doet wat het programma verwacht (hernoemen, tijdstempels,
  afgebroken verbindingen);
- of de regels in `.htaccess` daar werken, want dat hangt af van wat de hoster toestaat;
- hoe lang het publiceren van de hele site echt duurt;
- of de site vanaf dat adres goed met de API praat.

### De dagelijkse gang

- **Bouwen:** `hkh-server` draait uit de IDE tegen de database in een container. Sjablonen en CSS worden
  bij elke aanroep opnieuw gelezen, dus een wijziging is direct te zien zonder publiceren.
- **Laten zien:** een versie wordt een image. De testcontainer op de server haalt die op, bouwt de
  site op en publiceert naar `test`.
- **Naar productie:** de productiecontainer krijgt dezelfde image die op test is goedgekeurd en
  bouwt de site opnieuw op met de nieuwe sjablonen en de bestaande inhoud.

### Uitrollen met de hand, zonder pijplijn

Nu rolt een pijplijn op GitHub elke wijziging uit naar het cluster. Dat vervalt met het cluster.
Uitrollen wordt een handeling van de ontwikkelaar, vanuit het beheer.

Twee stappen:

1. **Versie maken.** Draait alle tests, bouwt de image en zet hem klaar met het nummer van de
   wijziging in git. Het script weigert als er wijzigingen zijn die nog niet in git staan, zodat
   altijd na te gaan is welke code er draait.
2. **Versie uitrollen.** Gebeurt niet met een script maar in het technische deel van het beheer
   (hoofdstuk 4): de nieuwe versie kiezen, eerst voor test, na goedkeuring voor productie. De
   bijwerker op de server start hem, controleert of hij gezond is en gaat anders terug naar de
   vorige.

De image staat in de opslag voor images van GitHub. Die is voor een openbare repository gratis en
vraagt geen pijplijn.

**Wat er zonder pijplijn wegvalt, en hoe dat wordt opgevangen.** De pijplijn deed behalve uitrollen
nog één ding: bij elke wijziging de tests draaien op een schone computer. Dat vangt het script op
door de tests te draaien vóór het een versie maakt. Het verschil is dat het script op de computer
van de ontwikkelaar draait en dus afhangt van wat daar is geïnstalleerd. Omdat het bouwen in een
container gebeurt, is dat verschil klein.

Een tussenweg, als dat later gewenst is: een kleine pijplijn die alleen de tests draait en niets
uitrolt. Dat kost niets en is geen onderdeel van het uitrollen.

De huidige pijplijnen in `.github/workflows` (images bouwen voor het cluster, de proefomgeving, de
app) worden bij het opruimen verwijderd.

"Klaar" blijft: de volledige build met tests is groen. De integratietests draaien tegen een echte
PostgreSQL en de nagemaakte hosting.

## 9. Verbinding naar buiten

De API op de Windows-server moet van buiten te bereiken zijn, voor bezoekers en voor de redactie
thuis. Het adres wordt `api.historischekringheemskerk.nl`.

### Gekozen: een tunnel van Cloudflare

Op de server draait de tunnel als container. Die belt zelf naar Cloudflare; er gaat bij de HKH geen
poort open. Cloudflare neemt de aanroepen van buiten aan en geeft ze door de tunnel door.

De domeinnaam van de HKH blijft waar hij is. Zo wordt het ingericht:

1. **Een nieuw domein: `historischekringheemskerk-api.nl`.** De HKH vraagt dit aan en zet het bij
   Cloudflare. De tunnel hangt aan dit domein. Het kost ongeveer tien euro per jaar.
2. **`api.historischekringheemskerk.nl` verwijst daarnaartoe.** In het beheer van de domeinnaam van
   de HKH (DirectAdmin) komt een verwijzing voor `api` bij, met een controleregel waarmee wordt
   aangetoond dat het domein van de HKH is.
3. **Cloudflare neemt het adres `api.historischekringheemskerk.nl` aan** en stuurt het verkeer door
   de tunnel naar `hkh-server`.

De site en het beheer gebruiken alleen `api.historischekringheemskerk.nl`. Het nieuwe domein is de
kapstok waar de tunnel aan hangt; bezoekers krijgen het niet te zien. De website, de mail en alle
bestaande regels van de domeinnaam blijven zoals ze zijn.

Waarom Cloudflare, waar rekening mee te houden is, en welke andere mogelijkheden zijn bekeken
(waaronder het Duitse NetBird), staat in bijlage D.

### Wat dit voor de site betekent

De site (`www`) en de API (`api`) zijn voor de browser twee adressen. De server moet daarom
toestaan dat pagina's van de site hem aanroepen (CORS). Dat is één instelling, en de site is er al
op gebouwd: `assets/api-config.js` zegt waar de API staat, en de server heeft een instelling voor
de adressen die hem mogen aanroepen. Inloggen gaat met een code die bij elke aanroep meegaat.

Omdat beide adressen onder hetzelfde domein vallen, stuurt de browser ook cookies mee. Het herkennen
van een bezoeker die niet is ingelogd, blijft daardoor werken.

## 10. Zoeken met AI

Het zoeken met AI loopt nu via de Agent Runtime op het cluster thuis, op een persoonlijk
abonnement. Die Agent Runtime vervalt hier, net als de rest van het cluster.

Besloten (11 december 2026): de HKH neemt een abonnement op Claude. Dat wordt op de Windows-server
gewoon gebruikt, en `hkh-server` roept de AI aan via Claude Code, in een eigen container op
dezelfde server.

### Eén account voor Windows en de container

De container van de AI gebruikt hetzelfde account als Claude op Windows. Zo werkt het:

1. Op Windows logt iemand met de browser in bij Claude, met het abonnement van de HKH.
2. Daar wordt één keer een langlopende code aangemaakt (`claude setup-token`). Dat is een inlog van
   het abonnement zelf, geen sleutel waarbij per vraag wordt betaald.
3. De container van de AI krijgt die code als instelling. In de container hoeft niemand in te
   loggen.

Dit is dezelfde werkwijze als in de Agent Runtime, waar elke vraag ook in een container op een
abonnement draait.

Wat daarbij hoort:

- **De code staat alleen in de container van de AI**, als geheim op de server. Niet in de
  repository en niet in de container van `hkh-server`.
- **De code verloopt.** Hij moet af en toe worden vernieuwd. Het beheer toont een waarschuwing als
  de AI niet meer kan inloggen.
- **Eén account is ook één limiet.** Vragen van bezoekers van de site tellen mee voor wat de mensen
  bij de HKH zelf met Claude kunnen doen, en omgekeerd. De grens aan het aantal vragen per dag
  (hieronder) is daarvoor de rem.

Dit wordt eerst geprobeerd op een willekeurige Windows-computer (hoofdstuk 4).

### Hoe het in elkaar zit

- **De AI krijgt een eigen container.** Daarin draait het AI-programma met een klein
  uitvoerprogramma eromheen, dat opdrachten van `hkh-server` aanneemt. Zo kan de AI niet bij de
  database of de wachtwoorden van `hkh-server`. De Agent Runtime houdt die scheiding ook aan.
- **`hkh-server` start zelf geen containers.** Dat zou toegang tot Podman zelf vragen, en daarmee
  tot alle andere containers.
- **De module `aisearch`** praat nu met de Agent Runtime: een opdracht aanmaken, de voortgang
  volgen, het resultaat ophalen, bijlagen meesturen, afbreken (`AgentRuntimeClient`). Die ene klasse
  gaat praten met de container van de AI. De rest van de module (vragen, antwoorden, delen,
  exporteren) verandert niet.
- **Wat de Agent Runtime nu regelt**, doet `hkh-server` straks zelf: een wachtrij met een grens aan
  het aantal vragen tegelijk, een tijdslimiet per vraag, afbreken, en de voortgang die de bezoeker
  te zien krijgt.
- **De AI mag alleen zoeken in het archief via `hkh-server`** (bijlage A2). De container van de AI
  kan verder alleen bij de aanbieder van de AI.
- **Test en productie delen het abonnement** en dezelfde container van de AI. Test krijgt een lagere
  grens, zodat proberen op test het zoeken op productie niet stillegt.

Het gewone zoeken in het archief heeft geen AI nodig en blijft ook werken als de AI niet
beschikbaar is.

Uit te zoeken: welke vorm van het abonnement, of de voorwaarden gebruik door bezoekers van een
website toestaan, hoe lang de code geldig blijft, en hoeveel vragen per dag ermee kunnen.

## 11. Beveiliging en beheer

- **Geheimen** (ftp-wachtwoord, databasewachtwoord, sleutels) staan in een instellingenbestand op de
  server, buiten de repository. Deze repository is openbaar.
- **Ftp-accounts.** Drie accounts, `new`, `test` en `dev`, die elk alleen in de map van hun eigen
  omgeving kunnen (hoofdstuk 3). Daarnaast het bestaande account voor ZCBS: hkh-workflow schrijft
  ermee, `hkh-server` productie leest er alleen mee. Een alleen-lezen ftp-account kan de hosting
  niet maken.
- **Alleen-lezen toegang voor onderzoek.** Het opvragen van bestanden in het logboek krijgt de
  hosting als extra bron: maplijst en download, via `hkh-server`, zonder dat het wachtwoord de
  server verlaat. Schrijven kan langs die weg niet.
- **Back-up.** De opslag op de Windows-server is de bron van alles (hoofdstuk 4). Elke nacht een export van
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
3. **De eerste modules** in `hkh-server`: inloggen, archief en logboek, overgenomen na nalopen of
   nieuw geschreven, met de tests van het proefmodel als lijst. De uitkomsten van de AI over het
   archief overzetten. hkh-workflow meldt zich daarna bij de nieuwe plek.
4. **Redactie in Kotlin:** inhoud, opbouwen, uploads, formulieren, met de overgezette tests.
5. **Publiceren naar de hosting**, eerst alleen naar `test`.
6. **Inhoud overzetten** van de proefomgeving op het cluster naar de database van productie, en publiceren naar
   `new`.
7. **Productie naar test kopiëren.**
8. **Proefperiode:** de redactie werkt in het nieuwe beheer, `new` is de site, `www` is nog
   WordPress.
9. **De wissel van `www`**, met de doorverwijzingen.
10. **Het proefmodel uit:** het cluster uit. De repository `hkh` blijft staan als naslag.

Stap 1 tot en met 3 leveren al iets bruikbaars op: het logboek en het opvragen op afstand draaien
dan bij de HKH en niet meer thuis.

## 13. Nog te beslissen of uit te zoeken

| Onderwerp | Vraag | Wie |
|---|---|---|
| Verbinding naar buiten | het domein `historischekringheemskerk-api.nl` aanvragen op naam van de HKH; een account bij Cloudflare op naam van de HKH; de verwijzing voor `api` in het beheer van de domeinnaam (hoofdstuk 9) | HKH en de beheerder van de hosting |
| Zoeken met AI | welke vorm van het Claude-abonnement; staan de voorwaarden gebruik via de website toe; hoeveel vragen per dag | HKH |
| Onderzoeksapp | mee naar de hosting of vervallen | HKH |
| Namen op de hosting | botst `/archief/` met een map van ZCBS | maplijst van de hosting |
| Subdomeinen en ftp-accounts | zes subdomeinen aanmaken (`new`, `test`, `dev` en hun beheer), wachtwoord op `test`, en drie ftp-accounts die elk alleen in hun eigen map kunnen; nagaan of een subdomein naar een zelfgekozen map kan wijzen | beheerder van de hosting |
| De nieuwe server | Windows Server of Windows 11 Pro; de minimale of de aangeraden uitvoering; aanmelden bij TechSoup; offerte bij een computerwinkel (bijlage C) | HKH |
| Beheer op afstand van de server | hoe wordt er ingelogd als de bijwerker niet werkt | HKH |
| Windows-updates | wie doet ze, en wanneer mag de server herstarten | HKH |
| Niet-gepubliceerde stukken en de AI | mag de AI stukken gebruiken die nog niet openbaar zijn, zoals recente nummers van Heemskring; keuze 1 tot en met 4 in hoofdstuk 5. Andere niet-gepubliceerde stukken gebruikt de AI nooit | HKH |
| Bestanden van ZCBS | waar staan de gegevensbestanden, hoe zijn ze opgebouwd, waar staat het kenmerk gepubliceerd, en waaraan is een stuk van Heemskring te herkennen; staan pdf's van niet-gepubliceerde stukken in een openbare map | beheerder van ZCBS |
| Subdomeinen voor het beheer | `new-admin`, `test-admin` en `dev-admin` aanmaken; wel of geen wachtwoord van de hosting op het beheer | beheerder van de hosting en HKH |
| Dossiers en artikelen | de serverkant niet overzetten (bijlage A7) | HKH |
| Afbeeldingen van het archief | rechtstreeks van de hosting in plaats van via de server (hoofdstuk 5); waar komen de miniaturen van pdf-scans te staan, en hoeveel ruimte kost dat | ontwikkelaar en de beheerder van de hosting |
| Back-up buiten het gebouw | de versleutelde kopie op de hosting (hoofdstuk 4) of een andere plek | HKH |
| E-mail | het proefmodel verstuurt geen e-mail; moet een inschrijving een bevestiging per mail krijgen, en via welke server (test mag dan nooit naar echte adressen sturen) | HKH en de beheerder van de hosting |

## Bijlage A. De adressen van de server (REST)

Dit is de stand van het proefmodel: wat de Kotlin-backend en de Python-redactie nu aanbieden. De
kolom Straks zegt wat ermee gebeurt in `hkh-server`. Alles geeft JSON terug, tenzij anders vermeld.
Bij het overzetten worden de adressen niet hernoemd, zodat de site en het beheerscherm blijven
werken.

![De groepen van adressen van hkh-server en wie ze aanroept: de site in de browser, het beheer in de browser, hkh-workflow en de container van de AI](voorstel-productie-opzet-api.svg)

### A1. Voor bezoekers van de site

| Adres | Wat | Straks |
|---|---|---|
| `GET /api/version` | welke versie draait er | blijft |
| `GET /api/collections` | de collecties van het archief | blijft |
| `GET /api/collections/search` | zoeken in het archief | blijft |
| `GET /api/collections/facets` | de filters bij het zoeken | blijft |
| `GET /api/collections/{collectie}/{nummer}` | één archiefstuk | blijft; weigert een stuk dat nog niet gepubliceerd is |
| `GET /api/collection-media/{code}` | afbeelding of pdf doorgeven (geen JSON) | vervalt, zie hoofdstuk 5 |
| `GET /api/collection-thumbnail/{code}` | miniatuur van een pdf-scan (geen JSON) | vervalt, zie hoofdstuk 5 |
| `GET /api/redactie/agenda/{activiteit}/plaatsen` | hoeveel plaatsen er nog vrij zijn | blijft |
| `POST /api/redactie/formulieren` | de formulieren van de site: inschrijven, afmelden, aanvragen | blijft |
| `GET /api/shared-answers/{code}` | een gedeeld antwoord van de AI lezen | blijft |
| `GET /api/news` | korte berichten voor de onderzoeksapp | vervalt als de onderzoeksapp vervalt |

### A2. Zoeken met AI

| Adres | Wat | Straks |
|---|---|---|
| `GET /api/ai-search/options` | welke keuzes de bezoeker heeft | blijft |
| `GET` en `POST /api/ai-search/sessions` | eigen gesprekken tonen, een nieuw gesprek beginnen | blijft |
| `GET` en `DELETE /api/ai-search/sessions/{gesprek}` | een gesprek lezen of verwijderen | blijft |
| `POST /api/ai-search/sessions/{gesprek}/questions` | een vervolgvraag stellen | blijft |
| `POST /api/ai-search/sessions/{gesprek}/cancel` | een lopende vraag afbreken | blijft |
| `POST /api/ai-search/sessions/{gesprek}/turns/{vraag}/steer` | bijsturen terwijl de AI zoekt | blijft |
| `POST /api/ai-search/sessions/{gesprek}/turns/{vraag}/expand` | een antwoord laten uitbreiden | blijft |
| `POST /api/ai-search/sessions/{gesprek}/turns/{vraag}/article` | van een antwoord een artikel laten maken | blijft |
| `POST /api/ai-search/sessions/claim` | gesprekken van vóór het inloggen aan het account koppelen | blijft |
| `GET /api/ai-search/{antwoord}/export/pdf` | een antwoord als pdf (geen JSON) | blijft |
| `GET /api/ai-search/answers/{antwoord}/sources` | de bronnen bij een antwoord | blijft |
| `GET`, `POST` en `DELETE /api/ai-search/answers/{antwoord}/share` | een antwoord delen of het delen stoppen | blijft |

Twee adressen zijn niet voor mensen maar voor de AI zelf, terwijl hij aan een vraag werkt. Het adres
bevat een geheime code die alleen voor die ene vraag geldt.

| Adres | Wat | Straks |
|---|---|---|
| `GET /api/ai-search/research/{vraag}/{code}/search` | de AI zoekt in het archief (platte tekst) | blijft; dit is de enige weg waarlangs de AI bij het archief mag |
| `POST /api/ai-search/research/{vraag}/{code}/rounds` | de AI meldt zijn voortgang en krijgt bijsturing terug | blijft |

### A3. Inloggen

| Adres | Wat | Straks |
|---|---|---|
| `GET /api/auth/config` | gegevens die het inlogscherm nodig heeft | blijft |
| `POST /api/auth/google` | inloggen met een Google-account | blijft |
| `GET /api/auth/me` | wie ben ik | blijft |
| `POST /api/auth/logout` en `/logout-all` | uitloggen, hier of overal | blijft |
| `DELETE /api/auth/account` | het eigen account verwijderen | blijft |
| `POST /api/auth/beheerrol` | de beheerrol gebruiken | blijft |
| `GET /api/auth/agent-login` en `POST /api/auth/agent-session` | aparte login voor hulp van AI bij onderzoek en testen (de eerste geeft een pagina) | nog te beslissen; op productie alleen na toestemming |

### A4. Functioneel beheer: de redactie (na inloggen, met rechten per onderdeel)

Dit deel is nu Python en wordt opnieuw geschreven in Kotlin.

| Adres | Wat | Straks |
|---|---|---|
| `GET /api/redactie/account` | wat mag deze redacteur | blijft |
| `GET` en `POST /api/redactie/toegang` | wie mag wat: bekijken en wijzigen | blijft |
| `GET` en `POST /api/redactie/items/{onderdeel}` | pagina's, nieuws en agenda: lezen, opslaan als concept, publiceren | blijft |
| `GET` en `DELETE /api/redactie/items/agenda/{activiteit}` | één activiteit lezen of verwijderen | blijft |
| `POST /api/redactie/upload/{onderdeel}` | een foto of document uploaden | blijft |
| `GET /api/redactie/{onderdeel}/{pagina}/foto/{bestand}` | een foto bij een concept tonen (geen JSON) | blijft |
| `GET /api/redactie/agenda/inschrijflijsten` | per activiteit de inschrijvingen en de wachtlijst | blijft |
| `GET /api/redactie/aanvragen/{onderdeel}` | binnengekomen formulieren | blijft |
| `PUT /api/redactie/aanvragen/inschrijvingen/{nummer}` | een inschrijving wijzigen | blijft |
| `POST /api/redactie/aanvragen/{onderdeel}/{nummer}` | een aanvraag afhandelen | blijft |
| `GET /api/redactie/collectiestand` | hoeveel stukken er in het archief staan | blijft |
| `GET /api/redactie/onderzoek/toegang` | mag deze medewerker het onderzoek voor medewerkers gebruiken | blijft |
| `GET` en `POST /api/redactie/onderzoek` | onderzoeken door het hele archief: lijst en nieuw | blijft; gebruikt dezelfde AI als hoofdstuk 10 |
| `GET /api/redactie/onderzoek/{onderzoek}` | de stand van één onderzoek | blijft |
| `POST /api/redactie/onderzoek/{onderzoek}/{actie}` | een onderzoek pauzeren, hervatten of stoppen | blijft |
| `GET /api/redactie/website.zip` | de hele site als zip-bestand downloaden | vervalt; publiceren naar de hosting komt ervoor in de plaats |

### A5. Technisch beheer (alleen voor de beheerder)

| Adres | Wat | Straks |
|---|---|---|
| `GET /api/admin/me` | controle van de beheerrol | blijft |
| `GET /api/admin/dashboard` | de stand van alles voor de startpagina | blijft |
| `GET /api/admin/requests` | logboek van aanroepen van de server | blijft |
| `POST /api/admin/collections/scrape`, `GET .../status`, `POST .../stop` | het archief opnieuw inlezen uit ZCBS | blijft; leest straks de bestanden in plaats van de webpagina's |
| `GET`, `PUT` en `DELETE /api/admin/ai-search/model` | welk AI-model wordt gebruikt | blijft; hangt af van de keuze in hoofdstuk 10 |
| `PUT /api/admin/ai-search/method`, `/model-searches`, `/short-first` | hoe de AI zoekt | blijft |
| `PUT` en `DELETE /api/admin/ai-search/write-budget` | hoe lang een antwoord mag worden | blijft |
| `GET` en `PUT /api/admin/ai-search/mock-request` | de AI nadoen bij het testen | blijft, alleen op test |
| `GET /api/admin/ai-search/turns` | gestelde vragen en hoe ze verliepen | blijft |
| `GET`, `POST` en `DELETE /api/admin/ai-search/benchmark`, `POST .../run` | vaste proefvragen om de kwaliteit te meten | blijft |
| `/api/admin/ai-search/capacity/...` (7 adressen) | proeven met veel vragen tegelijk | herzien; gemaakt voor de Agent Runtime |
| `GET /api/admin/workflow-log/sessions`, `/sessions/{nummer}`, `/logins`, `/app-logs`, `/app-logs/overview`, `/app-logs/versions`, `/settings-changes`, `/settings-changes/{nummer}`, `/version-changes`, `/sources` | het logboek van hkh-workflow lezen | blijft |
| `GET`, `POST` en `DELETE /api/admin/workflow-log/commands` | opdrachten op afstand voor hkh-workflow | blijft |
| `GET`, `POST` en `DELETE /api/admin/workflow-log/file-requests`, `GET .../{nummer}`, `GET .../{nummer}/files/{bestand}` | bestanden opvragen van de werkplek en ze bekijken | blijft; krijgt de hosting als extra bron |
| `POST /api/admin/preview/test-data/ensure` | testgegevens maken op een proefomgeving van het cluster | vervalt |

### A6. Voor hkh-workflow (met een eigen sleutel)

| Adres | Wat | Straks |
|---|---|---|
| `PUT /api/workflow-log/sessions/{nummer}` | een doorloop melden en bijwerken | blijft |
| `POST /api/workflow-log/logins`, `/app-logs`, `/settings-changes`, `/version-changes` | inlogs, logregels en wijzigingen melden | blijft |
| `GET /api/workflow-log/commands`, `POST .../{nummer}/result` | opdrachten ophalen en de uitkomst melden | blijft |
| `GET /api/workflow-log/file-requests`, `PUT .../{nummer}/files`, `POST .../{nummer}/result` | verzoeken om bestanden ophalen, bestanden insturen, uitkomst melden | blijft |

### A7. Dossiers en artikelen

`/api/dossiers/...` en `/api/articles/...`, samen 34 adressen. De schermen hiervoor zijn uit de site
gehaald; alleen de serverkant bestaat nog. Voorstel: niet overzetten naar `hkh-server`. De code
blijft in de geschiedenis van de repository als het later terug moet komen.

### A8. Nieuw in `hkh-server`

Deze bestaan nog niet. De namen worden bij het bouwen gekozen.

| Wat | Voor wie |
|---|---|
| de site naar de hosting sturen, en de stand en het verslag daarvan | technisch beheer |
| productie naar test kopiëren | technisch beheer op test |
| de hosting bekijken: maplijst en een bestand downloaden, zonder te kunnen schrijven | technisch beheer |
| de back-up starten en de laatste back-up tonen | technisch beheer |
| per container tonen welke versie draait en welke klaarstaan; een container naar een andere versie brengen of terugzetten | technisch beheer |

## Bijlage B. De tabellen in de database

Ook dit is de stand van het proefmodel. De Kotlin-backend heeft 44 opeenvolgende wijzigingen van de
database; voor `hkh-server` worden die samengevoegd tot één beginstand. De kolom Onvervangbaar zegt
of de gegevens verloren zijn als de tabel wegvalt. Dat bepaalt wat in de back-up moet (hoofdstuk 4).

### B1. De site en de redactie

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `web_page` | elke pagina, elk nieuwsbericht en elke activiteit: het concept, de gepubliceerde versie en een versienummer | ja | nee |
| `web_permission` | welke redacteur welke onderdelen mag bewerken | ja | e-mailadres |
| `web_submission` | wat via formulieren binnenkomt: inschrijvingen, wachtlijst, afmeldingen, aanvragen | ja | ja |
| `web_research` | onderzoeken van medewerkers door het hele archief | ja | e-mailadres |
| `web_research_text`, `web_research_hit`, `web_research_lead`, `web_research_pending` | de tussenstand en de vondsten van zo'n onderzoek | ja, zolang het onderzoek loopt | nee |

### B2. Accounts

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `app_user` | wie een account heeft, en met welke rol | ja | ja |
| `user_session` | wie nu is ingelogd | nee; iedereen logt opnieuw in | ja |

### B3. Het archief

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `collection_item` | alle archiefstukken zoals ingelezen uit ZCBS, met de zoekindex; krijgt een kenmerk gepubliceerd | nee; opnieuw in te lezen | ook stukken die nog niet openbaar zijn |
| `scrape_run` | wanneer het archief is ingelezen en hoe dat ging | nee | nee |
| `document_card`, `document_card_replaced` | per lang stuk een samenvatting, gemaakt door de AI | nee, maar opnieuw maken kost veel AI-tijd | zoals in het openbare archief |
| `keyword`, `keyword_mention`, `keyword_mention_replaced` | trefwoorden en waar ze voorkomen | nee, maar opnieuw maken kost veel AI-tijd | zoals in het openbare archief |

De samenvattingen en trefwoorden zijn in het proefmodel in twee lange AI-runs gemaakt. Ze zijn dus
wel opnieuw te maken, maar niet gratis. Ze horen daarom toch in de back-up.

### B4. Zoeken met AI

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `ai_search_session` | gesprekken van bezoekers | ja | de vragen zelf, en bij ingelogde bezoekers het account |
| `ai_search_turn` | elke vraag met het antwoord en het verloop | ja | zoals hierboven |
| `ai_search_found_source` | welke stukken bij een vraag zijn gevonden | ja | nee |
| `ai_answer_share` | gedeelde antwoorden en hun code | ja | nee |
| `ai_benchmark_question` | de vaste proefvragen | ja | nee |
| `ai_capacity_campaign`, `_run`, `_phase`, `_event`, `_checkpoint`, `_dataset`, `_limit` | proeven met veel vragen tegelijk | nee | nee |

### B5. Het logboek van hkh-workflow

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `workflow_session`, `workflow_session_event` | elke doorloop en de stappen daarin | ja | naam van de medewerker |
| `workflow_login` | wie wanneer inlogde in hkh-workflow | ja | ja |
| `workflow_app_log`, `workflow_app_log_chunk` | de logregels van de app | ja | mogelijk |
| `workflow_settings_change`, `workflow_version_change` | gewijzigde instellingen en nieuwe versies | ja | naam van de medewerker |
| `workflow_command` | opdrachten op afstand en hun uitkomst | ja | nee |
| `workflow_file_request`, `workflow_file_upload` | opgevraagde bestanden en de bestanden zelf | nee | mogelijk |

### B6. Algemeen

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `app_setting` | instellingen die in het beheer te wijzigen zijn | ja | nee |
| `application_metadata` | gegevens over de toepassing zelf | nee | nee |
| `request_log` | logboek van aanroepen van de server | nee | mogelijk |

### B7. Vervalt

| Tabel | Waarom |
|---|---|
| `dossier`, `dossier_member`, `article`, `article_version` | horen bij dossiers en artikelen (bijlage A7) |
| `latest_news` | korte berichten voor de onderzoeksapp; het nieuws van de site staat in `web_page` |
| `preview_seed_history` | hoorde bij de proefomgevingen op het cluster |

### Wat nieuw is

Voor het publiceren naar de hosting en voor de back-up komt er een tabel bij met per keer: wanneer,
door wie, hoeveel bestanden en of het lukte. Bij het kopiëren van productie naar test gaan de
tabellen met persoonsgegevens niet mee of worden ze onherkenbaar gemaakt (hoofdstuk 7).

## Bijlage C. De keuze voor de machine

Hoofdstuk 4 beschrijft wat de opzet van de machine vraagt. Deze bijlage werkt de keuze uit: twee
uitvoeringen, twee soorten Windows, de geschatte kosten en wat de winkel moet weten.

### C1. Twee uitvoeringen

| Onderdeel | Minimaal | Aangeraden |
|---|---|---|
| Processor | 6 kernen (Ryzen 5 of Core i5) | hetzelfde |
| Geheugen | 16 GB, met twee vrije plekken | 32 GB |
| Opslag | één SSD van 1 TB | twee SSD's van 1 TB in spiegeling |
| Voeding en kast | eenvoudig, van een goed merk | hetzelfde, met een stillere koeler |
| Noodstroom | geen | een kleine noodvoeding (UPS) |

Het verschil zit in drie dingen:

- **Geheugen.** Er draaien zeven containers, waaronder twee keer het programma, twee keer de
  database en de AI. 16 GB is naar schatting genoeg om te beginnen; 32 GB geeft ruimte. Dit is een
  schatting, geen meting. Geheugen is nu duur, en uitbreiden kan later.
- **Twee SSD's in spiegeling.** Gaat er één stuk, dan draait de server door en gaat er niets
  verloren. Met één SSD is de back-up naar een andere plek het enige vangnet, en ligt de server
  stil tot er een nieuwe in zit.
- **Noodstroom.** Vangt korte stroomstoringen op en sluit de server netjes af bij een lange.

### C2. Welke Windows

Beide kunnen wat hier nodig is: Podman draaien, en elke nacht vanzelf bijwerken op een vast
tijdstip. Er draait geen Active Directory op en er logt niemand op in.

| | Windows 11 Pro | Windows Server Standard |
|---|---|---|
| Elke nacht vanzelf bijwerken | ja | ja |
| Grote vernieuwing | elk jaar of twee verplicht; duurt lang en kan instellingen terugzetten | niet; ongeveer tien jaar dezelfde versie |
| Bedoeld voor | een werkplek | een machine die zonder toezicht draait |
| Prijs via TechSoup, met btw | ongeveer 65 euro | ongeveer 620 euro |
| Prijs zonder TechSoup | ongeveer 150 euro | ongeveer 1.100 euro |

**Advies: Windows Server.** De reden is de grote vernieuwing. Bij Windows 11 Pro komt die om de
zoveel tijd vanzelf, ook als er niemand oplet. Een server die tien jaar dezelfde blijft en alleen
elke maand een kleine update krijgt, past beter bij een vereniging waar niemand hem dagelijks in de
gaten houdt. Windows 11 Pro is het goedkopere alternatief en werkt technisch ook.

TechSoup Nederland levert software met korting aan organisaties zonder winstoogmerk. Windows
Server Standard voor 16 kernen staat daar voor 513 euro zonder btw. De HKH moet zich daar eerst
aanmelden en wordt dan beoordeeld. Of de HKH in aanmerking komt, is nog niet nagevraagd.

Toegangslicenties (per gebruiker of apparaat) zijn naar verwachting niet nodig, omdat niemand op de
server zelf inlogt. Dat is een inschatting; de regels van Microsoft hierover zijn niet eenvoudig.

### C3. Geschatte kosten

Bedragen in euro's, met btw. Het zijn schattingen van december 2026, geen offerte. Geheugen en
SSD's zijn in 2026 ongeveer twee keer zo duur geworden; die prijzen kunnen snel veranderen.

| Onderdeel | Minimaal | Aangeraden |
|---|---|---|
| Processor, 6 kernen | 190 | 200 |
| Moederbord | 120 | 140 |
| Geheugen | 220 (16 GB) | 430 (32 GB) |
| SSD | 175 (één) | 350 (twee) |
| Kast, voeding en koeler | 130 | 185 |
| Noodvoeding | geen | 120 |
| Bouwen en Windows installeren | 100 | 120 |
| **De computer** | **ongeveer 935** | **ongeveer 1.545** |

Met de licentie erbij, via TechSoup:

| | Minimaal | Aangeraden |
|---|---|---|
| Met Windows 11 Pro | ongeveer 1.000 | ongeveer 1.610 |
| Met Windows Server Standard | ongeveer 1.555 | ongeveer 2.165 |

Zonder TechSoup komt er bij Windows Server ongeveer 480 euro bij, en bij Windows 11 Pro ongeveer
85 euro.

Wat hieruit volgt:

- **Windows Server past niet binnen 1.500 euro.** De minimale uitvoering komt er net boven.
- **Een tussenweg** is de minimale uitvoering met een tweede SSD: ongeveer 1.730 euro met Windows
  Server. De spiegeling is het onderdeel dat het meeste oplevert; geheugen kan later bij.
- **Kan de HKH de btw terugvragen,** dan wordt alles ongeveer een zesde goedkoper.

### C4. Wat de winkel moet weten

- Er komt Windows Server op (of Windows 11 Pro). De winkel moet nagaan dat alle onderdelen daarmee
  werken. Bij gewone moederborden weigert het stuurprogramma van de netwerkkaart soms te
  installeren op Windows Server.
- Windows Server met bureaublad installeren ("Desktop Experience"), niet de kale variant.
- De HKH levert de licentie zelf aan, als die via TechSoup komt.
- Virtualisatie aan, en vanzelf opstarten na een stroomstoring.
- Twee vrije plekken voor geheugen, en ruimte voor een tweede SSD.

## Bijlage D. De keuze voor de verbinding naar buiten

Hoofdstuk 9 beschrijft de gekozen opzet: een tunnel van Cloudflare, met een eigen domein voor de
tunnel. Deze bijlage geeft de afweging.

### D1. Cloudflare: waarom, en waar op te letten

Waar rekening mee te houden is:

- **Cloudflare is een Amerikaans bedrijf.** Alle aanroepen van de API lopen erdoorheen. De site zelf
  (de bestanden op de hosting) niet.
- **Het nieuwe domein moet elk jaar verlengd worden.** Verloopt het, dan werkt `api` niet meer. Het
  staat daarom op naam van de HKH, niet van de ontwikkelaar.
- **Nog niet geprobeerd.** Volgens de documentatie van Cloudflare zit het aannemen van een adres van
  een ander domein in het gratis pakket, tot honderd adressen, en kan er een tunnel achter hangen.
  Of het samen zo werkt, moet een proef uitwijzen.

Waarom Cloudflare: de tunnel is daar een product dat al jaren door veel sites wordt gebruikt, het
is gratis en het vraagt geen onderhoud. Europese diensten die hetzelfde doen, zijn er nauwelijks.

### D2. Een Europese optie: NetBird

NetBird is een Duits bedrijf met een dienst die hetzelfde doet. Er is geen extra domein voor nodig:
alleen de verwijzing voor `api`.

De functie is nog in beta. Hij bestaat sinds februari 2026, en er zijn nog weinig ervaringen van
anderen te vinden. Daarom is het nu niet de keuze. Het blijft een optie om later te proberen:
overstappen is de regel `api` aanpassen en een andere tunnel starten, zonder dat de site of
`hkh-server` verandert.

### D3. Andere Europese diensten

Er is gezocht naar andere Europese diensten die hetzelfde doen. Een volwassen dienst is niet
gevonden. Wat er is, is gemaakt voor ontwikkelaars die tijdelijk iets willen laten zien, niet voor
een site die dag en nacht bereikbaar moet zijn. De reden: weinig organisaties hebben een tunnel
nodig, en Cloudflare geeft hem gratis weg. Wie het zonder Amerikaans bedrijf wil, huurt meestal zelf
een kleine server in Europa als doorgeefluik; dat is hier afgevallen vanwege het onderhoud.

### D4. Afgevallen

| Mogelijkheid | Waarom niet |
|---|---|
| De hele domeinnaam bij Cloudflare onderbrengen | de HKH houdt het beheer van de domeinnaam liever waar het is |
| De API op een heel ander domein | bezoekers zouden een vreemd adres zien, en cookies gaan dan niet mee |
| Een domein van de ontwikkelaar onder de tunnel | de HKH moet niet van de ontwikkelaar afhangen |
| Een huurserver als doorgeefluik | een tweede server om te onderhouden en te beveiligen |
| Een poort openzetten bij de HKH | het netwerk van de HKH komt dan aan internet te hangen |
| Alles onder `www`, met `/api` naar de server | al het verkeer van de site zou dan via Cloudflare moeten |
