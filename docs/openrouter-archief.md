# OpenRouter voor het HKH-archief

De [installatie](../deploy/README.md#archiefvragen-met-openrouter) beschrijft de
sleutel en de schakelaar. Laat de methode uit totdat de gekozen werkruimte,
de betaalgrenzen en het gebruik van archiefmateriaal met de leverancier zijn afgestemd.

## Van vraag tot artikel

De Kotlin-backend legt de gekozen methode vast bij de vraag. Ook de HTML-site die
`quickFirst` en `includeArticle` meestuurt krijgt in de stand OpenRouter één beurt
met een kort antwoord en een artikel. De server zoekt zelf in PostgreSQL met de
bestaande trefwoordzoeker. De modellen krijgen JSON met de vraag en geselecteerde
passages. De server geeft ze geen databaseverbinding, tools of opdrachtregel.

De selectie volgt de collecties van het Zoeklab (archief, beeldbank, artikelen,
library, objecten, transcripties en bidprent). Beoordeel vóór ingebruikname of de
tekst en beschrijvingen in die collecties extern verwerkt mogen worden. De server
stuurt de inhoud van de foto's niet mee. De archiefrenderer koppelt de beelden en
links aan bestaande records. Het lopende antwoord is voorlopig. De schrijver krijgt
vondsten met controleerbare passages. De controleur vergelijkt het concept met
de bronnen en levert ook suggesties. Een aparte controle toetst feitelijke correcties.

Een vervolgvraag telt als nieuwe vraag. Het snelle model gebruikt de vorige vraag
en maximaal 24.000 tekens van het gekozen artikel om de vraag zelfstandig te maken.
De HTML-site stuurt het nummer van de eerdere beurt mee als `followUpTo`. Ontbreekt
dat nummer, dan geldt de laatste geslaagde beurt. Het archief wordt opnieuw
doorzocht. Een verdieping via `expand` gebruikt een eigen teller en verwerkt ook de
eerder aangehaalde stukken. Beide versies blijven in het gesprek bewaard.

## Instellingen en verbruik

In het beheer zijn de modellen per taak voor gewone vragen, Budget en Verdieping
instelbaar. Gratis gebruikt uitsluitend het vaste gratis model. De server begrenst
de prijs per model via `priceLimit` in `ModelCall.kt`. Een ander model kan uitvallen
als er binnen dat tarief geen aanbieder is. De sleutel is alleen beschikbaar op de
server. De bestaande instellingen voor Agent Runtime blijven afzonderlijk bewaard.

| Standaardgrens | Gewoon | Budget | Gratis | Verdieping |
|---|---:|---:|---:|---:|
| Per account of bezoekerscookie per dag | 3 | 5 | 10 | 3 |
| Gezamenlijk per week | 175 | 350 | binnen totaal | 10 |

Na 70 gewone en goedkopere vragen samen op een dag vervalt het gewone profiel.
Er zijn maximaal 125 gratis vragen per dag en 1.000 aanvragen per week inclusief
verdiepingen. De datum volgt Europe/Amsterdam. De week begint op maandag.
De provider kan eigen beperkingen toepassen. Eén onderzoek bestaat uit meerdere
modelaanroepen. Een vraag die na acceptatie mislukt of wordt gestopt blijft meetellen.

PostgreSQL bewaart de aantallen in `ai_router_question` en de kosten in
`ai_router_charge`. De server reserveert vóór elke betaalde aanroep een ruime
schatting onder een transactieslot. Bij een bekende prijs vervangt deze de
reservering. Zonder prijs blijft die reservering staan, ook na een herstart.
Een aanroep die niet meer binnen de grens past gebruikt het gratis model.
De standaardgrenzen zijn $25 per week inclusief 5,5% toeslag en $100 per maand
aan modelverbruik. De berekening betreft alleen deze zoekmethode. Andere gebruikers
van dezelfde sleutel, wisselkoersen en automatische kaartopwaarderingen vallen
erbuiten. Stel ook het budget in de OpenRouter-werkruimte in.

## Lokale controle

Met JDK 21 en Maven vanuit `backend` voert `mvn -Dtest=OpenRouterTest test`
de test van de HTML-opbouw uit. Voor de ketentest zet je daarnaast
`HKH_ROUTER_TEST_PORT` op de poort van een tijdelijke PostgreSQL 16-server op
127.0.0.1 met database `postgres` en gebruiker `localtest`. De test maakt een eigen
schema aan, past de migraties toe en verwijdert dat schema na afloop. De lokale
HTTP-server simuleert streaming en kosten. Er is geen OpenRouter-sleutel nodig.
