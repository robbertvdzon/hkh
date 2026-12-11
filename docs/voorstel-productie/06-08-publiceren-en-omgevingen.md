# Publiceren, omgevingen en uitrollen

## 6. Publiceren naar de hosting

Dit is de functie "upload ftp". Hij zit in `hkh-server` en wordt gestart door het beheer, niet
vanaf een laptop. De enige uitzondering is de map `dev` tijdens het ontwikkelen ([hoofdstuk 3](03-hosting.md)).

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
| Wat het is | één extra container: een webserver met een ftp-server ervoor | het subdomein `dev` ([hoofdstuk 3](03-hosting.md)) |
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
   ([hoofdstuk 4](04-windows-server.md)): de nieuwe versie kiezen, eerst voor test, na goedkeuring voor productie. De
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

---

[Terug naar het overzicht](README.md)
