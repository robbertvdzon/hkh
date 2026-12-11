# 4. De Windows-server

De server is een Windows-machine die nog gekocht wordt. Alles van de nieuwe opzet draait daarop in
containers, met Podman. Op Windows zelf wordt alleen Podman geïnstalleerd; de programma's, de
database en de AI zitten in containers.

| Container | Wat | Gegevens |
|---|---|---|
| `hkh-server` (productie) | de API: redactie, publiceren, formulieren, archief, logboek | eigen database en eigen map voor uploads |
| `hkh-server` (test) | hetzelfde programma, eventueel een nieuwere versie | eigen database en eigen map voor uploads |
| database (productie) | PostgreSQL voor productie | een vaste map op de schijf van de server |
| database (test) | PostgreSQL voor test, eventueel een nieuwere versie | een eigen vaste map op de schijf van de server |
| tunnel | de verbinding naar buiten ([hoofdstuk 9](09-verbinding-naar-buiten.md)); een kant-en-klare image van Cloudflare | geen |
| AI | het AI-programma dat vragen uitvoert ([hoofdstuk 10](10-zoeken-met-ai.md)) | alleen de inlog van het abonnement |
| bijwerker | start en vervangt de andere containers, in opdracht van het beheer (zie hieronder) | geen |

![De containers op de Windows-server en wie wie aanroept: de tunnel geeft aanroepen door aan hkh-server productie en test; die gebruiken elk hun eigen database, en samen de AI en de bijwerker; daarbuiten staan Cloudflare, hkh-workflow op de bestaande server, de webhosting, de images op GitHub en Claude](afbeeldingen/containers.svg)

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

## Podman, geïnstalleerd via Windows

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

## De machine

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
en het lijstje voor de winkel staan in [bijlage C](bijlage-c-machine.md).

### Bijwerken van Windows

Windows werkt zichzelf elke nacht bij, op een vast tijdstip: 03:00. Dat is één instelling in het
groepsbeleid. Ongeveer één keer per maand volgt daar een herstart op; de server is dan een paar
minuten weg. De containers komen daarna vanzelf terug.

Niet om 00:00, want dan werkt hkh-workflow zichzelf bij, en de back-up van de database moet niet
midden in een herstart vallen.

### Eerst proberen

Vóór de aankoop wordt de opzet op een willekeurige Windows-computer
geprobeerd: Podman installeren, een container met het AI-programma starten met de inlog van het
abonnement, en nagaan dat alles vanzelf terugkomt na een herstart. Lukt dat niet, dan wordt dan
bekeken hoe verder.

De documentatie van Podman is geschreven voor gewone Windows. Of het op Windows Server net zo
werkt, hoort daarom bij deze proef. Microsoft biedt een proefversie van Windows Server aan die een
half jaar werkt; daarmee kan het worden geprobeerd voordat de licentie is gekocht.

## Bijwerken op afstand

Bijwerken gebeurt vanuit het technische deel van het beheer. Dat is via de verbinding naar buiten
([hoofdstuk 9](09-verbinding-naar-buiten.md)) vanaf elke plek te bereiken.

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

### Terugzetten via de andere omgeving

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

## hkh-workflow blijft waar het is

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

## De opslag: alles in PostgreSQL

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

---

[Terug naar het overzicht](README.md)
