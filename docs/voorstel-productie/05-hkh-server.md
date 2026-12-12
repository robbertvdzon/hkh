# 5. Het programma `hkh-server`

Eén Kotlin-programma (Spring Boot, Spring Modulith, zoals de `backend` van het proefmodel en
hkh-workflow) dat de `backend` en de Python-redactie van het proefmodel vervangt. Het wordt nieuw
opgezet in een eigen repository, `hkh-website`.

## Eén programma, ook voor het beheer

Twee namen lopen makkelijk door elkaar:

- **`hkh-server`** is het programma op de Windows-server. Het is de hele API: voor bezoekers van de
  site én voor het beheer.
- **Het beheer** is de schermen op `admin`, die op de hosting staan ([hoofdstuk 3](03-hosting.md)). Die gebruiken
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
([hoofdstuk 4](04-windows-server.md)).

## Wat erin zit

In de kolom Herkomst staan bestanden die eindigen op `.py`. Dat zijn de Python-programma's van het
proefmodel. Ze dienen alleen als voorbeeld van wat het nieuwe deel moet doen en worden niet meer
gebruikt: alles wordt Kotlin.

| Module | Doet | Herkomst |
|---|---|---|
| `content` | pagina's, nieuws, agenda: concept, publiceren, versies, wie wat mag | nieuw in Kotlin; vervangt `website/cms.py` uit het proefmodel |
| `render` | de site opbouwen uit sjablonen en inhoud, in een nieuwe editie | nieuw in Kotlin; vervangt `website/render.py` uit het proefmodel |
| `publish` | de editie naar de hosting sturen ([hoofdstuk 6](06-08-publiceren-en-omgevingen.md)) | nieuw |
| `media` | foto's en documenten uploaden en verkleinen | nieuw in Kotlin; vervangt `website/cms.py` uit het proefmodel |
| `forms` | inschrijven, wachtlijst, afmelden, vrije plaatsen | nieuw in Kotlin; vervangt `website/cms.py` uit het proefmodel |
| `auth` | inloggen met Google, sessies, rollen | overnemen uit het proefmodel na nalopen |
| `collection` | het archief: inlezen uit de bestanden van ZCBS, zoeken, en de regel voor niet-gepubliceerde stukken | het inlezen nieuw; het zoeken overnemen na nalopen |
| `aisearch` | zoeken met AI | de aanroep van de AI nieuw ([hoofdstuk 10](10-zoeken-met-ai.md)); de rest overnemen na nalopen |
| `workflowlog` | logboek van hkh-workflow, bestanden opvragen, opdrachten op afstand | overnemen uit het proefmodel na nalopen |
| `environment` | productie naar test kopiëren ([hoofdstuk 7](06-08-publiceren-en-omgevingen.md)) | nieuw |

De sjablonen zijn nu Jinja. Voor Kotlin bestaat Pebble, met bijna dezelfde schrijfwijze; de
sjablonen in `website/templates` van het proefmodel kunnen dan grotendeels worden overgenomen. Het
JavaScript en de CSS van de site (`website/assets`) en het beheerscherm (`website/admin`) gaan als
uitgangspunt mee naar de nieuwe repository.

De tests van de redactie uit het proefmodel (`website/test_editorial.py`: rollen, versieconflicten, publiceren,
wachtlijsten, afmelden) worden eerst als tests in Kotlin overgezet. Zij leggen vast wat het nieuwe
deel moet doen.

## Opnieuw beginnen, in een nieuwe repository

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
- **De adressen en de tabellen worden opnieuw ontworpen.** Bijlage A en B zijn een inventaris van
  het proefmodel, om niets te vergeten; de namen en de indeling daar hoeven niet terug te komen. Het
  ontwerp van de nieuwe API staat in [hoofdstuk 15](15-ontwerp-van-de-api.md); het nieuwe schema
  van de database volgt daaruit.
- **De tests van het proefmodel zijn de lijst van wat het moet kunnen.** In die tests liggen de
  uitzonderingen vast die onderweg zijn opgelost. Ze worden per module overgezet of vervangen, zodat
  er geen ongemerkt verdwijnt.
- **Eén overzetting van gegevens:** de uitkomsten van de AI over de ruim 5.000 lange stukken van het
  archief. Die hebben veel tijd en rekenwerk gekost en worden overgenomen in de nieuwe database,
  niet opnieuw gemaakt. De inhoud van de site wordt in stap 7 overgezet ([hoofdstuk 12](11-13-beveiliging-stappen-open-punten.md)).

Wat niet meekomt naar de nieuwe repository: de Python-redactie, de Flutter-beheerapp
(`frontend-admin`), alles onder `deploy/` (OpenShift, ArgoCD, sealed secrets), de previews per pull
request, de containerbuilds en de dossiers.

Het proefmodel gaat pas uit als de nieuwe site het heeft overgenomen ([hoofdstuk 12](11-13-beveiliging-stappen-open-punten.md)). Tot die tijd
meldt hkh-workflow zich nog bij het logboek van het proefmodel.

Nog te beslissen: de Flutter-onderzoeksapp (`frontend`), die nu onder `/onderzoek/` hangt. Die kan
als gebouwde bestanden mee naar de hosting, of vervallen als het zoekscherm van de nieuwe site
volstaat.

## Waar het beheerscherm staat

Het beheerscherm (`website/admin`) is HTML en JavaScript, zonder eigen programma erachter. Het logt
in met een code die het bij elke aanroep meestuurt, en werkt daardoor ook als het op een ander
adres staat dan de server.

Het komt op de hosting, op een eigen subdomein ([hoofdstuk 3](03-hosting.md)). De Windows-server is dan een zuivere
API: hij geeft alleen gegevens en levert geen schermen.

- **Bijwerken:** `hkh-server` stuurt het beheerscherm mee bij het publiceren, naar de map van het
  beheer. Scherm en server passen daardoor altijd bij elkaar.
- **Als de server uit staat:** het scherm opent en meldt dat de server niet bereikbaar is.
- **Bescherming:** inloggen met Google, rechten per redacteur, een grens aan het aantal pogingen,
  en naar keuze een wachtwoord van de hosting op het hele subdomein.

De API krijgt het adres `api.` van de HKH ([hoofdstuk 9](09-verbinding-naar-buiten.md)). De site en de API vallen dan onder
hetzelfde domein, zodat de browser ook cookies meestuurt.

## Het archief inlezen

**Nu:** het proefmodel leest het archief in door de pagina's van ZCBS één voor één op te vragen via
het web.

**Straks:** de gegevensbestanden van ZCBS staan op dezelfde hosting. `hkh-server` haalt die
bestanden met ftp op en leest ze rechtstreeks in. Dat is sneller, vollediger en belast de site van
ZCBS niet. Het inlezen blijft alleen-lezen: er wordt niets aan de bestanden van ZCBS veranderd.

Uit te zoeken: in welke mappen de gegevensbestanden staan, hoe ze zijn opgebouwd, en hoe
`hkh-server` merkt dat er iets is gewijzigd, zodat niet elke keer alles opnieuw hoeft.

## Stukken die nog niet gepubliceerd zijn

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

## Afbeeldingen en pdf's van het archief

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

Een bijkomend punt: in het proefmodel staat het adres van het cluster vast in de code. In de nieuwe
opzet is dat een instelling.

---

[Terug naar het overzicht](README.md)
