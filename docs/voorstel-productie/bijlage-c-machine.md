# Bijlage C. De keuze voor de machine

[Hoofdstuk 4](04-windows-server.md) beschrijft wat de opzet van de machine vraagt. Deze bijlage werkt de keuze uit: twee
uitvoeringen, twee soorten Windows, de geschatte kosten en wat de winkel moet weten.

## C1. Twee uitvoeringen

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

## C2. Welke Windows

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

## C3. Geschatte kosten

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

## C4. Wat de winkel moet weten

- Er komt Windows Server op (of Windows 11 Pro). De winkel moet nagaan dat alle onderdelen daarmee
  werken. Bij gewone moederborden weigert het stuurprogramma van de netwerkkaart soms te
  installeren op Windows Server.
- Windows Server met bureaublad installeren ("Desktop Experience"), niet de kale variant.
- De HKH levert de licentie zelf aan, als die via TechSoup komt.
- Virtualisatie aan, en vanzelf opstarten na een stroomstoring.
- Twee vrije plekken voor geheugen, en ruimte voor een tweede SSD.

---

[Terug naar het overzicht](README.md)
