# 10. Zoeken met AI

Het zoeken met AI loopt nu via de Agent Runtime op het cluster thuis, op een persoonlijk
abonnement. Die Agent Runtime vervalt hier, net als de rest van het cluster.

Besloten (11 december 2026): de HKH neemt een abonnement op Claude. Dat wordt op de Windows-server
gewoon gebruikt, en `hkh-server` roept de AI aan via Claude Code, in een eigen container op
dezelfde server.

## Eén account voor Windows en de container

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

Dit wordt eerst geprobeerd op een willekeurige Windows-computer ([hoofdstuk 4](04-windows-server.md)).

## Hoe het in elkaar zit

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
- **De AI mag alleen zoeken in het archief via `hkh-server`** ([bijlage A2](bijlage-a-adressen.md)). De container van de AI
  kan verder alleen bij de aanbieder van de AI.
- **Test en productie delen het abonnement** en dezelfde container van de AI. Test krijgt een lagere
  grens, zodat proberen op test het zoeken op productie niet stillegt.

Het gewone zoeken in het archief heeft geen AI nodig en blijft ook werken als de AI niet
beschikbaar is.

Uit te zoeken: welke vorm van het abonnement, of de voorwaarden gebruik door bezoekers van een
website toestaan, hoe lang de code geldig blijft, en hoeveel vragen per dag ermee kunnen.

---

[Terug naar het overzicht](README.md)
