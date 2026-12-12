# Bijlage A. Wat de server moet kunnen: de adressen van het proefmodel

Dit is geen ontwerp van de nieuwe API. Het is een inventaris van het proefmodel: wat de
Kotlin-backend en de Python-redactie daar aanbieden. De lijst dient als controle dat er niets
vergeten wordt.

De nieuwe site wordt opnieuw opgezet ([hoofdstuk 5](05-hkh-server.md)). De adressen worden daarbij
opnieuw ontworpen: de namen en de indeling hieronder zijn die van het proefmodel en hoeven niet
terug te komen. De kolom "In de nieuwe opzet" zegt alleen of de functie nodig blijft. Het ontwerp
van de nieuwe API is een aparte stap, vóór het bouwen.

![De groepen van adressen van hkh-server en wie ze aanroept: de site in de browser, het beheer in de browser, hkh-workflow en de container van de AI](afbeeldingen/api.svg)

## A1. Voor bezoekers van de site

| Adres | Wat | In de nieuwe opzet |
|---|---|---|
| `GET /api/version` | welke versie draait er | nodig |
| `GET /api/collections` | de collecties van het archief | nodig |
| `GET /api/collections/search` | zoeken in het archief | nodig |
| `GET /api/collections/facets` | de filters bij het zoeken | nodig |
| `GET /api/collections/{collectie}/{nummer}` | één archiefstuk | nodig; weigert een stuk dat nog niet gepubliceerd is |
| `GET /api/collection-media/{code}` | afbeelding of pdf doorgeven (geen JSON) | vervalt, zie [hoofdstuk 5](05-hkh-server.md) |
| `GET /api/collection-thumbnail/{code}` | miniatuur van een pdf-scan (geen JSON) | vervalt, zie [hoofdstuk 5](05-hkh-server.md) |
| `GET /api/redactie/agenda/{activiteit}/plaatsen` | hoeveel plaatsen er nog vrij zijn | nodig |
| `POST /api/redactie/formulieren` | de formulieren van de site: inschrijven, afmelden, aanvragen | nodig |
| `GET /api/shared-answers/{code}` | een gedeeld antwoord van de AI lezen | nodig |
| `GET /api/news` | korte berichten voor de onderzoeksapp | vervalt als de onderzoeksapp vervalt |

## A2. Zoeken met AI

| Adres | Wat | In de nieuwe opzet |
|---|---|---|
| `GET /api/ai-search/options` | welke keuzes de bezoeker heeft | nodig |
| `GET` en `POST /api/ai-search/sessions` | eigen gesprekken tonen, een nieuw gesprek beginnen | nodig |
| `GET` en `DELETE /api/ai-search/sessions/{gesprek}` | een gesprek lezen of verwijderen | nodig |
| `POST /api/ai-search/sessions/{gesprek}/questions` | een vervolgvraag stellen | nodig |
| `POST /api/ai-search/sessions/{gesprek}/cancel` | een lopende vraag afbreken | nodig |
| `POST /api/ai-search/sessions/{gesprek}/turns/{vraag}/steer` | bijsturen terwijl de AI zoekt | nodig |
| `POST /api/ai-search/sessions/{gesprek}/turns/{vraag}/expand` | een antwoord laten uitbreiden | nodig |
| `POST /api/ai-search/sessions/{gesprek}/turns/{vraag}/article` | van een antwoord een artikel laten maken | nodig |
| `POST /api/ai-search/sessions/claim` | gesprekken van vóór het inloggen aan het account koppelen | nodig |
| `GET /api/ai-search/{antwoord}/export/pdf` | een antwoord als pdf (geen JSON) | nodig |
| `GET /api/ai-search/answers/{antwoord}/sources` | de bronnen bij een antwoord | nodig |
| `GET`, `POST` en `DELETE /api/ai-search/answers/{antwoord}/share` | een antwoord delen of het delen stoppen | nodig |

Twee adressen zijn niet voor mensen maar voor de AI zelf, terwijl hij aan een vraag werkt. Het adres
bevat een geheime code die alleen voor die ene vraag geldt.

| Adres | Wat | In de nieuwe opzet |
|---|---|---|
| `GET /api/ai-search/research/{vraag}/{code}/search` | de AI zoekt in het archief (platte tekst) | nodig; dit is de enige weg waarlangs de AI bij het archief mag |
| `POST /api/ai-search/research/{vraag}/{code}/rounds` | de AI meldt zijn voortgang en krijgt bijsturing terug | nodig |

## A3. Inloggen

| Adres | Wat | In de nieuwe opzet |
|---|---|---|
| `GET /api/auth/config` | gegevens die het inlogscherm nodig heeft | nodig |
| `POST /api/auth/google` | inloggen met een Google-account | nodig |
| `GET /api/auth/me` | wie ben ik | nodig |
| `POST /api/auth/logout` en `/logout-all` | uitloggen, hier of overal | nodig |
| `DELETE /api/auth/account` | het eigen account verwijderen | nodig |
| `POST /api/auth/beheerrol` | de beheerrol gebruiken | nodig |
| `GET /api/auth/agent-login` en `POST /api/auth/agent-session` | aparte login voor hulp van AI bij onderzoek en testen (de eerste geeft een pagina) | nog te beslissen; op productie alleen na toestemming |

## A4. Functioneel beheer: de redactie (na inloggen, met rechten per onderdeel)

Dit deel is nu Python en wordt opnieuw geschreven in Kotlin.

| Adres | Wat | In de nieuwe opzet |
|---|---|---|
| `GET /api/redactie/account` | wat mag deze redacteur | nodig |
| `GET` en `POST /api/redactie/toegang` | wie mag wat: bekijken en wijzigen | nodig |
| `GET` en `POST /api/redactie/items/{onderdeel}` | pagina's, nieuws en agenda: lezen, opslaan als concept, publiceren | nodig |
| `GET` en `DELETE /api/redactie/items/agenda/{activiteit}` | één activiteit lezen of verwijderen | nodig |
| `POST /api/redactie/upload/{onderdeel}` | een foto of document uploaden | nodig |
| `GET /api/redactie/{onderdeel}/{pagina}/foto/{bestand}` | een foto bij een concept tonen (geen JSON) | nodig |
| `GET /api/redactie/agenda/inschrijflijsten` | per activiteit de inschrijvingen en de wachtlijst | nodig |
| `GET /api/redactie/aanvragen/{onderdeel}` | binnengekomen formulieren | nodig |
| `PUT /api/redactie/aanvragen/inschrijvingen/{nummer}` | een inschrijving wijzigen | nodig |
| `POST /api/redactie/aanvragen/{onderdeel}/{nummer}` | een aanvraag afhandelen | nodig |
| `GET /api/redactie/collectiestand` | hoeveel stukken er in het archief staan | nodig |
| `GET /api/redactie/onderzoek/toegang` | mag deze medewerker het onderzoek voor medewerkers gebruiken | nodig |
| `GET` en `POST /api/redactie/onderzoek` | onderzoeken door het hele archief: lijst en nieuw | nodig; gebruikt dezelfde AI als [hoofdstuk 10](10-zoeken-met-ai.md) |
| `GET /api/redactie/onderzoek/{onderzoek}` | de stand van één onderzoek | nodig |
| `POST /api/redactie/onderzoek/{onderzoek}/{actie}` | een onderzoek pauzeren, hervatten of stoppen | nodig |
| `GET /api/redactie/website.zip` | de hele site als zip-bestand downloaden | vervalt; publiceren naar de hosting komt ervoor in de plaats |

## A5. Technisch beheer (alleen voor de beheerder)

| Adres | Wat | In de nieuwe opzet |
|---|---|---|
| `GET /api/admin/me` | controle van de beheerrol | nodig |
| `GET /api/admin/dashboard` | de stand van alles voor de startpagina | nodig |
| `GET /api/admin/requests` | logboek van aanroepen van de server | nodig |
| `POST /api/admin/collections/scrape`, `GET .../status`, `POST .../stop` | het archief opnieuw inlezen uit ZCBS | nodig; leest straks de bestanden in plaats van de webpagina's |
| `GET`, `PUT` en `DELETE /api/admin/ai-search/model` | welk AI-model wordt gebruikt | nodig; hangt af van de keuze in [hoofdstuk 10](10-zoeken-met-ai.md) |
| `PUT /api/admin/ai-search/method`, `/model-searches`, `/short-first` | hoe de AI zoekt | nodig |
| `PUT` en `DELETE /api/admin/ai-search/write-budget` | hoe lang een antwoord mag worden | nodig |
| `GET` en `PUT /api/admin/ai-search/mock-request` | de AI nadoen bij het testen | nodig, alleen op test |
| `GET /api/admin/ai-search/turns` | gestelde vragen en hoe ze verliepen | nodig |
| `GET`, `POST` en `DELETE /api/admin/ai-search/benchmark`, `POST .../run` | vaste proefvragen om de kwaliteit te meten | nodig |
| `/api/admin/ai-search/capacity/...` (7 adressen) | proeven met veel vragen tegelijk | herzien; gemaakt voor de Agent Runtime |
| `GET /api/admin/workflow-log/sessions`, `/sessions/{nummer}`, `/logins`, `/app-logs`, `/app-logs/overview`, `/app-logs/versions`, `/settings-changes`, `/settings-changes/{nummer}`, `/version-changes`, `/sources` | het logboek van hkh-workflow lezen | nodig |
| `GET`, `POST` en `DELETE /api/admin/workflow-log/commands` | opdrachten op afstand voor hkh-workflow | nodig |
| `GET`, `POST` en `DELETE /api/admin/workflow-log/file-requests`, `GET .../{nummer}`, `GET .../{nummer}/files/{bestand}` | bestanden opvragen van de werkplek en ze bekijken | nodig; krijgt de hosting als extra bron |
| `POST /api/admin/preview/test-data/ensure` | testgegevens maken op een proefomgeving van het cluster | vervalt |

## A6. Voor hkh-workflow (met een eigen sleutel)

| Adres | Wat | In de nieuwe opzet |
|---|---|---|
| `PUT /api/workflow-log/sessions/{nummer}` | een doorloop melden en bijwerken | nodig |
| `POST /api/workflow-log/logins`, `/app-logs`, `/settings-changes`, `/version-changes` | inlogs, logregels en wijzigingen melden | nodig |
| `GET /api/workflow-log/commands`, `POST .../{nummer}/result` | opdrachten ophalen en de uitkomst melden | nodig |
| `GET /api/workflow-log/file-requests`, `PUT .../{nummer}/files`, `POST .../{nummer}/result` | verzoeken om bestanden ophalen, bestanden insturen, uitkomst melden | nodig |

## A7. Dossiers en artikelen

`/api/dossiers/...` en `/api/articles/...`, samen 34 adressen. De schermen hiervoor zijn uit de site
gehaald; alleen de serverkant bestaat nog. Voorstel: niet overzetten naar `hkh-server`. De code
blijft in de geschiedenis van de repository als het later terug moet komen.

## A8. Nieuw in `hkh-server`

Deze functies heeft het proefmodel niet.

| Wat | Voor wie |
|---|---|
| de site naar de hosting sturen, en de stand en het verslag daarvan | technisch beheer |
| productie naar test kopiëren | technisch beheer op test |
| de hosting bekijken: maplijst en een bestand downloaden, zonder te kunnen schrijven | technisch beheer |
| de back-up starten en de laatste back-up tonen | technisch beheer |
| per container tonen welke versie draait en welke klaarstaan; een container naar een andere versie brengen of terugzetten | technisch beheer |

---

[Terug naar het overzicht](README.md)
