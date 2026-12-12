# 15. Ontwerp van de API

Dit is het ontwerp van de nieuwe API van `hkh-server`. Het is nieuw opgezet en hoeft niet te passen
op het proefmodel. [Bijlage A](bijlage-a-adressen.md) is alleen gebruikt als lijst van wat de API
moet kunnen.

Het is een ontwerp: er is nog niets van gebouwd, en bij het bouwen kan een adres nog anders
uitvallen. De indeling in groepen en de regels per groep liggen wel vast.

## Klikbaar bekijken

**Openen:** [api/index.html](api/index.html) in een browser. Daar staat de hele API uitgewerkt:

- een overzicht van de zeven groepen, met wat elke groep doet en niet doet;
- per groep alle adressen met een omschrijving;
- per adres, na een klik: wat je meestuurt, wat je terugkrijgt, welke toegang nodig is en welke
  antwoordcodes er kunnen komen, met voorbeelden;
- alle 120 adressen op één bladzijde, en een zoekveld.

De klikbare versie is de uitgewerkte; de tabellen in dit hoofdstuk zijn de samenvatting. Waar ze
verschillen, geldt de klikbare versie. Bij het uitwerken zijn enkele adressen erbij gekomen, zoals
het aan- en uitzetten van de onderhoudsmelding.

## De hoofdregel: één groep, één soort aanroeper

De API is verdeeld in zeven groepen. Elke groep heeft een eigen begin van het adres, en bij elke
groep hoort precies één soort aanroeper met één regel voor toegang.

![De zeven groepen van de API en wie ze aanroept](afbeeldingen/api.svg)

| Groep | Adres begint met | Wie roept aan | Toegang |
|---|---|---|---|
| Inloggen | `/v1/auth` | de site en het beheer | geen; hier krijg je de inlog |
| Publiek | `/v1/public` | de site, voor elke bezoeker | geen inlog |
| Account | `/v1/account` | de site, voor een ingelogde bezoeker | inlog; alleen eigen gegevens |
| Redactie | `/v1/editorial` | het functionele beheer | inlog als redacteur, met rechten per onderdeel |
| Techniek | `/v1/technical` | het technische beheer | inlog als technisch beheerder |
| Workflow | `/v1/workflow` | het programma hkh-workflow | eigen sleutel van het programma |
| Intern | `/v1/internal` | de container van de AI | alleen binnen de server; van buiten niet bereikbaar |

Wat dit oplevert:

- **De toegang is aan het adres te zien.** De beveiliging is één regel per groep, niet een regel per
  adres. Een vergeten controle op één adres kan daardoor niet voorkomen.
- **Een groep kan niet buiten zijn gebied.** Wat `/v1/public` teruggeeft, bevat nooit
  persoonsgegevens en nooit iets dat niet gepubliceerd is, wat er ook wordt gevraagd.
- **De tunnel kan een groep afsluiten.** `/v1/internal` wordt door de tunnel niet doorgegeven.
- **Elk scherm gebruikt één groep.** De site gebruikt `public` en `account`, het functionele beheer
  `editorial`, het technische beheer `technical`. Alleen inloggen delen ze.

Dezelfde gegevens komen daardoor soms in twee groepen voor. Een activiteit is in `public` alleen
de vrije plaatsen, en in `editorial` het hele ding met de deelnemerslijst. Dat is zo bedoeld: elke
groep laat zien wat zijn aanroeper mag zien, en niets meer.

## Afspraken die voor alles gelden

| Onderwerp | Afspraak |
|---|---|
| Adres | `https://api.historischekringheemskerk.nl/v1/…`; een volgende, niet-passende versie wordt `/v2` |
| Taal van de adressen | Engels, zoals de code; de teksten voor mensen in antwoorden zijn Nederlands |
| Vorm | JSON, namen van velden in camelCase, tijden als ISO 8601 met tijdzone |
| Namen van dingen | meervoud, zelfstandige naamwoorden: `/activities`, `/activities/{id}` |
| Lezen, maken, wijzigen, weghalen | `GET`, `POST`, `PUT` of `PATCH`, `DELETE`; een `GET` verandert nooit iets |
| Lijsten | `{ "items": […], "next": "…" }`; `next` is de aanwijzer voor de volgende bladzijde, of ontbreekt |
| Iets dat even duurt | `POST` geeft meteen `202` met het adres waar de voortgang te volgen is |
| Tegelijk wijzigen | elk te bewerken ding heeft een `version`; opslaan met een oude versie geeft `409` |
| Dubbel insturen | bij formulieren stuurt de site een eenmalige sleutel mee; twee keer dezelfde telt één keer |
| Inlog | `Authorization: Bearer …`; geen cookies voor de inlog |
| Wie mag aanroepen vanuit een browser | `public` en `account` alleen vanaf de site; `editorial` en `technical` alleen vanaf het beheer; `workflow` en `internal` vanuit geen enkele browser |
| Grens aan het aantal aanroepen | op `auth` en `public`, per bezoeker; te veel geeft `429` |

Een fout heeft altijd dezelfde vorm:

```json
{
  "code": "activity_full",
  "message": "Deze activiteit is vol. U kunt zich op de wachtlijst zetten.",
  "fields": { "persons": "Er zijn nog 2 plaatsen vrij." }
}
```

`code` is vast en voor het programma; `message` is voor de mens; `fields` staat erbij als een
invoerveld niet klopt.

| Antwoord | Betekenis |
|---|---|
| `200`, `201`, `204` | gelukt; gemaakt; gelukt zonder inhoud |
| `202` | aangenomen, wordt uitgevoerd |
| `400`, `422` | de aanroep klopt niet; de invoer klopt niet |
| `401`, `403` | niet ingelogd; wel ingelogd maar geen recht |
| `404` | bestaat niet, of bestaat voor deze aanroeper niet |
| `409` | botst met de huidige stand |
| `429` | te veel aanroepen |
| `503` | tijdelijk niet beschikbaar, bijvoorbeeld de AI bij een volle limiet |

## 1. Inloggen: `/v1/auth`

**Voor wie:** de site en het beheer. **Doet:** inloggen met Google en zeggen wie je bent.
**Doet niet:** accounts beheren; dat is `editorial`.

| Adres | Wat |
|---|---|
| `GET /v1/auth/config` | wat de browser nodig heeft om het inloggen met Google te starten |
| `POST /v1/auth/sessions` | inloggen met het bewijs van Google; geeft de inlog terug |
| `GET /v1/auth/session` | wie ben ik: naam, rol, en welke onderdelen ik mag |
| `DELETE /v1/auth/session` | uitloggen |

## 2. Publiek: `/v1/public`

**Voor wie:** elke bezoeker van de site, zonder inlog.
**Doet:** het archief doorzoeken, zich inschrijven, een bericht sturen, een vraag stellen aan de AI.
**Doet niet:** iets teruggeven met persoonsgegevens, of iets dat niet gepubliceerd is. Een stuk dat
niet openbaar is, bestaat hier niet (`404`).

Het archief:

| Adres | Wat |
|---|---|
| `GET /v1/public/archive/collections` | de collecties, met het aantal stukken |
| `GET /v1/public/archive/items?q=…&collection=…` | zoeken, met filters en bladzijden |
| `GET /v1/public/archive/facets?q=…` | de filters die bij een zoekvraag horen, met aantallen |
| `GET /v1/public/archive/items/{collection}/{number}` | één stuk, met de adressen van de afbeeldingen en de pdf op de hosting |

Activiteiten en inschrijven:

| Adres | Wat |
|---|---|
| `GET /v1/public/activities/{id}/availability` | hoeveel plaatsen er vrij zijn, en of er een wachtlijst is |
| `POST /v1/public/activities/{id}/registrations` | inschrijven; geeft terug of het een plaats of de wachtlijst is |
| `DELETE /v1/public/registrations/{code}` | afmelden, met de code uit de bevestiging |

Berichten:

| Adres | Wat |
|---|---|
| `POST /v1/public/messages` | een bericht via het contactformulier |
| `POST /v1/public/membership-applications` | aanmelden als lid |

Vragen aan de AI. Een gesprek van een bezoeker die niet is ingelogd, hoort bij zijn browser:

| Adres | Wat |
|---|---|
| `GET /v1/public/assistant` | of de vraagbaak beschikbaar is, en welke keuzes er zijn |
| `POST /v1/public/assistant/conversations` | een gesprek beginnen met een eerste vraag |
| `GET /v1/public/assistant/conversations/{id}` | het gesprek lezen, met de stand van een lopende vraag |
| `POST /v1/public/assistant/conversations/{id}/questions` | een vervolgvraag stellen |
| `DELETE /v1/public/assistant/conversations/{id}/questions/{question}` | een lopende vraag afbreken |
| `GET /v1/public/assistant/answers/{id}/sources` | de bronnen bij een antwoord |
| `GET /v1/public/shared-answers/{code}` | een antwoord lezen dat iemand heeft gedeeld |

Algemeen:

| Adres | Wat |
|---|---|
| `GET /v1/public/status` | of de server werkt, en welke versie er draait |

## 3. Account: `/v1/account`

**Voor wie:** een bezoeker die is ingelogd. **Doet:** de eigen gesprekken met de AI bewaren en delen.
**Doet niet:** iets van een ander tonen. Elk adres werkt alleen op wat van de ingelogde bezoeker is.

| Adres | Wat |
|---|---|
| `GET /v1/account/conversations` | mijn gesprekken |
| `POST /v1/account/conversations/claims` | gesprekken van vóór het inloggen aan mijn account hangen |
| `DELETE /v1/account/conversations/{id}` | een gesprek verwijderen |
| `PUT /v1/account/answers/{id}/share` | een antwoord delen; geeft de code voor de link |
| `DELETE /v1/account/answers/{id}/share` | het delen stoppen |
| `GET /v1/account/answers/{id}/pdf` | een antwoord als pdf (geen JSON) |

Het gesprek zelf voeren gaat ook voor een ingelogde bezoeker via `public`. `account` gaat alleen
over bewaren en delen.

## 4. Redactie: `/v1/editorial`

**Voor wie:** het functionele beheer, voor een ingelogde redacteur.
**Doet:** de inhoud van de site, de inschrijvingen, de berichten en het publiceren.
**Doet niet:** iets technisch. **Rechten:** per onderdeel; zonder recht geeft het onderdeel `403`.

Inhoud. Opslaan maakt of wijzigt een concept; de site verandert pas bij publiceren:

| Adres | Wat | Recht |
|---|---|---|
| `GET /v1/editorial/overview` | wat er open staat, voor het startscherm | elk |
| `GET /v1/editorial/pages`, `GET` en `PUT /v1/editorial/pages/{id}` | de vaste pagina's, waaronder de homepage | pagina's |
| `GET` en `POST /v1/editorial/news` | de nieuwsberichten; een nieuw bericht | nieuws |
| `GET`, `PUT` en `DELETE /v1/editorial/news/{id}` | één bericht | nieuws |
| `GET` en `POST /v1/editorial/activities` | de activiteiten; een nieuwe activiteit | agenda |
| `GET`, `PUT` en `DELETE /v1/editorial/activities/{id}` | één activiteit, met de instellingen voor inschrijven | agenda |
| `GET` en `POST /v1/editorial/media` | foto's en documenten; uploaden | bij elk inhoudsrecht |
| `GET`, `PATCH` en `DELETE /v1/editorial/media/{id}` | één foto: beschrijving, uitsnede; verwijderen kan alleen als hij nergens wordt gebruikt | bij elk inhoudsrecht |

Inschrijvingen:

| Adres | Wat | Recht |
|---|---|---|
| `GET /v1/editorial/activities/{id}/registrations?status=…` | ingeschreven, wachtlijst of afgemeld | inschrijvingen |
| `POST /v1/editorial/activities/{id}/registrations` | iemand met de hand toevoegen | inschrijvingen |
| `PATCH /v1/editorial/registrations/{id}` | een inschrijving wijzigen, of van de wachtlijst toch plaatsen | inschrijvingen |
| `DELETE /v1/editorial/registrations/{id}` | iemand afmelden; de wachtlijst schuift door | inschrijvingen |
| `GET /v1/editorial/activities/{id}/registrations.csv` | de lijst voor Excel (geen JSON) | inschrijvingen |

Berichten:

| Adres | Wat | Recht |
|---|---|---|
| `GET /v1/editorial/messages?kind=…&status=…` | contactberichten en aanmeldingen als lid | berichten |
| `GET` en `PATCH /v1/editorial/messages/{id}` | één bericht; de status wijzigen | berichten |

Publiceren:

| Adres | Wat | Recht |
|---|---|---|
| `GET /v1/editorial/changes` | wat is gewijzigd en nog niet op de site staat | publiceren |
| `POST /v1/editorial/previews` | een voorbeeld opbouwen van de site met de concepten erin | elk inhoudsrecht |
| `POST /v1/editorial/publications` | de gekozen wijzigingen op de site zetten; geeft `202` | publiceren |
| `GET /v1/editorial/publications`, `GET /v1/editorial/publications/{id}` | wat eerder is gepubliceerd, en de afloop | publiceren |

Redacteuren:

| Adres | Wat | Recht |
|---|---|---|
| `GET` en `POST /v1/editorial/editors` | wie mag inloggen; iemand toevoegen | redacteuren |
| `PUT` en `DELETE /v1/editorial/editors/{id}` | de rechten van iemand; iemand weghalen | redacteuren |

## 5. Techniek: `/v1/technical`

**Voor wie:** het technische beheer, voor de technisch beheerder.
**Doet:** de server en alles eromheen volgen en bedienen.
**Doet niet:** de inhoud van de site wijzigen, en geen persoonsgegevens van bezoekers tonen.
Elke handeling komt in het logboek met wie hem deed.

| Adres | Wat |
|---|---|
| `GET /v1/technical/overview` | de stand van alles, en wat aandacht vraagt |

Bijwerken ([hoofdstuk 4](04-windows-server.md)):

| Adres | Wat |
|---|---|
| `GET /v1/technical/containers` | per container: draait hij, welke versie, welke staat klaar |
| `GET /v1/technical/containers/{name}/versions` | de versies die gekozen kunnen worden |
| `POST /v1/technical/containers/{name}/updates` | naar een versie brengen, of terug naar de vorige; geeft `202` |
| `GET /v1/technical/updates`, `GET /v1/technical/updates/{id}` | wat er is bijgewerkt, en de afloop |

Naar de hosting ([hoofdstuk 6](06-08-publiceren-en-omgevingen.md)):

| Adres | Wat |
|---|---|
| `GET /v1/technical/hosting` | wat er staat, de laatste keer, of de onderhoudsmelding aan staat |
| `POST /v1/technical/hosting/uploads` | sturen: alleen wat verschilt of alles, met of zonder onderhoudsmelding, nu of op een tijdstip |
| `GET /v1/technical/hosting/uploads`, `GET …/uploads/{id}` | de keren dat er is gestuurd, en de afloop |
| `DELETE /v1/technical/hosting/uploads/{id}` | een ingeplande keer intrekken |
| `GET /v1/technical/hosting/files?path=…` | meekijken op de hosting: een maplijst; alleen lezen |

Het archief ([hoofdstuk 5](05-hkh-server.md)):

| Adres | Wat |
|---|---|
| `GET /v1/technical/archive` | per collectie: aantallen, niet gepubliceerd, laatst ingelezen |
| `POST /v1/technical/archive/imports` | inlezen uit de bestanden van ZCBS: alleen wijzigingen of alles; geeft `202` |
| `GET /v1/technical/archive/imports`, `GET …/imports/{id}` | de keren dat er is ingelezen, en de voortgang |
| `DELETE /v1/technical/archive/imports/{id}` | een lopende keer stoppen |
| `GET /v1/technical/archive/unpublished` | de stukken die niet gepubliceerd zijn, en hoe ze behandeld worden |

Zoeken met AI ([hoofdstuk 10](10-zoeken-met-ai.md)):

| Adres | Wat |
|---|---|
| `GET /v1/technical/assistant` | de inlog van het abonnement, het gebruik van de limiet, wat er nu loopt |
| `GET` en `PUT /v1/technical/assistant/settings` | model, aantal tegelijk, grenzen, aan of uit voor bezoekers |
| `GET /v1/technical/assistant/questions` | gestelde vragen met duur en afloop; zonder wie ze stelde |
| `GET /v1/technical/assistant/benchmarks`, `POST …/benchmarks/runs` | de vaste proefvragen, en ze opnieuw draaien |

hkh-workflow volgen:

| Adres | Wat |
|---|---|
| `GET /v1/technical/workflow` | laatste melding, versie, wat er nu loopt |
| `GET /v1/technical/workflow/runs`, `GET …/runs/{id}` | de doorlopen, en één doorloop met alle stappen |
| `GET /v1/technical/workflow/logins` | de inlogpogingen |
| `GET /v1/technical/workflow/log-lines` | de logregels, met filters |
| `GET` en `POST /v1/technical/workflow/commands` | de opdrachten op afstand; een opdracht klaarzetten |
| `DELETE /v1/technical/workflow/commands/{id}` | een opdracht intrekken die nog niet is opgehaald |
| `GET` en `POST /v1/technical/workflow/file-requests` | bestanden van de werkplek opvragen |
| `GET /v1/technical/workflow/file-requests/{id}/files/{name}` | een aangekomen bestand ophalen |

Logboek en back-up:

| Adres | Wat |
|---|---|
| `GET /v1/technical/log/events` | gebeurtenissen op de server |
| `GET /v1/technical/log/requests` | aanroepen van de server, met tellingen |
| `GET /v1/technical/log/actions` | handelingen in het beheer: wie deed wat |
| `GET` en `POST /v1/technical/backups` | de back-ups; nu een back-up maken |
| `POST /v1/technical/backups/{id}/restores` | een back-up terugzetten; geeft `202` |

Alleen op test ([hoofdstuk 7](06-08-publiceren-en-omgevingen.md)):

| Adres | Wat |
|---|---|
| `POST /v1/technical/environment/refreshes` | test vullen met een kopie van productie; bestaat op productie niet |
| `GET /v1/technical/environment/refreshes` | de keren dat dit is gedaan |

## 6. Workflow: `/v1/workflow`

**Voor wie:** het programma hkh-workflow op de bestaande server, met een eigen sleutel.
**Doet:** melden wat er gebeurt, en opdrachten ophalen.
**Doet niet:** iets lezen dat het niet zelf heeft gemeld, behalve de opdrachten die voor hem klaarstaan.

hkh-workflow belt altijd zelf; de server stuurt nooit iets naar de werkplek. Wat de beheerder van
deze meldingen ziet, staat onder `technical`.

| Adres | Wat |
|---|---|
| `PUT /v1/workflow/installation` | zeggen wie ik ben: computer, versie, instellingen zonder wachtwoorden |
| `PUT /v1/workflow/runs/{id}` | de hele stand van een doorloop, bij elke stap opnieuw |
| `POST /v1/workflow/logins` | een inlogpoging melden |
| `POST /v1/workflow/log-lines` | logregels melden, een aantal tegelijk |
| `GET /v1/workflow/commands?status=pending` | de opdrachten die klaarstaan |
| `PUT /v1/workflow/commands/{id}/result` | de afloop van een opdracht |
| `GET /v1/workflow/file-requests?status=pending` | welke bestanden zijn opgevraagd |
| `PUT /v1/workflow/file-requests/{id}/files/{name}` | een opgevraagd bestand insturen |

## 7. Intern: `/v1/internal`

**Voor wie:** de container van de AI, tijdens het beantwoorden van een vraag.
**Doet:** de AI in het archief laten zoeken, en de voortgang aannemen.
**Doet niet:** van buiten bereikbaar zijn. De tunnel geeft deze groep niet door.

Hier wordt de regel voor niet-gepubliceerde stukken toegepast
([hoofdstuk 5](05-hkh-server.md)): een nummer van Heemskring dat nog niet vrij is, mag de AI lezen;
elk ander niet-gepubliceerd stuk bestaat hier niet.

| Adres | Wat |
|---|---|
| `GET /v1/internal/archive/items?q=…` | zoeken in het archief |
| `GET /v1/internal/archive/items/{collection}/{number}` | één stuk, met of het openbaar getoond mag worden |
| `GET /v1/internal/archive/items/{collection}/{number}/text?part=…` | de tekst van een stuk, in delen |
| `PUT /v1/internal/assistant/questions/{id}/progress` | wat de AI nu doet, voor de bezoeker die wacht |
| `PUT /v1/internal/assistant/questions/{id}/answer` | het antwoord, met de bronnen |

## Wat geen deel van deze API is

- **Afbeeldingen en pdf's van het archief.** Die haalt de browser rechtstreeks van de hosting. De
  API geeft alleen het adres.
- **De site zelf.** Pagina's, nieuws en agenda zijn bestanden op de hosting.
- **De bijwerker en de container van de AI.** Die hebben elk een eigen, kleine ingang die alleen
  `hkh-server` gebruikt, binnen de server. Die worden bij het bouwen ontworpen.

## Wat ten opzichte van het proefmodel is weggelaten

| Weggelaten | Waarom |
|---|---|
| Dossiers en artikelen | vervalt; staat geparkeerd |
| Proeven met veel vragen tegelijk | gemaakt voor de Agent Runtime op het cluster |
| Testgegevens voor proefomgevingen van het cluster | er is geen cluster meer |
| Bijsturen tijdens een vraag, een antwoord laten uitbreiden, er een artikel van maken | niet nodig voor een eerste versie; kan later onder `public/assistant` bij |
| Onderzoeken van medewerkers door het hele archief | nog te beslissen of dit terugkomt; zo ja, dan als eigen onderdeel onder `editorial` |

De laatste twee zijn een keuze van dit ontwerp, geen besluit. Ze staan hier zodat ze niet ongemerkt
verdwijnen.

## Nog te beslissen

- **Engels of Nederlands in de adressen.** Het ontwerp gebruikt Engels, zoals de code. Nederlands
  kan ook; het moet alleen overal hetzelfde zijn.
- **Inloggen voor bezoekers.** De groep `account` bestaat alleen als bezoekers kunnen inloggen om
  gesprekken te bewaren. Zonder dat vervalt de hele groep.
- **De twee weggelaten onderdelen** uit de tabel hierboven.

---

[Terug naar het overzicht](README.md)
