# Bijlage B. Welke gegevens er zijn: de tabellen van het proefmodel

Ook dit is een inventaris van het proefmodel, geen ontwerp. Het laat zien welke gegevens de nieuwe
database moet kunnen bevatten. De tabellen zelf worden opnieuw ontworpen: het proefmodel heeft 44
opeenvolgende wijzigingen van de database, de nieuwe begint met één schema dat in één keer klopt.
De namen en de indeling hieronder hoeven dus niet terug te komen.

De kolom Onvervangbaar zegt of de gegevens verloren zijn als de tabel wegvalt. Dat bepaalt wat in
de back-up moet ([hoofdstuk 4](04-windows-server.md)).

## B1. De site en de redactie

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `web_page` | elke pagina, elk nieuwsbericht en elke activiteit: het concept, de gepubliceerde versie en een versienummer | ja | nee |
| `web_permission` | welke redacteur welke onderdelen mag bewerken | ja | e-mailadres |
| `web_submission` | wat via formulieren binnenkomt: inschrijvingen, wachtlijst, afmeldingen, aanvragen | ja | ja |
| `web_research` | onderzoeken van medewerkers door het hele archief | ja | e-mailadres |
| `web_research_text`, `web_research_hit`, `web_research_lead`, `web_research_pending` | de tussenstand en de vondsten van zo'n onderzoek | ja, zolang het onderzoek loopt | nee |

## B2. Accounts

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `app_user` | wie een account heeft, en met welke rol | ja | ja |
| `user_session` | wie nu is ingelogd | nee; iedereen logt opnieuw in | ja |

## B3. Het archief

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `collection_item` | alle archiefstukken zoals ingelezen uit ZCBS, met de zoekindex; krijgt een kenmerk gepubliceerd | nee; opnieuw in te lezen | ook stukken die nog niet openbaar zijn |
| `scrape_run` | wanneer het archief is ingelezen en hoe dat ging | nee | nee |
| `document_card`, `document_card_replaced` | per lang stuk een samenvatting, gemaakt door de AI | nee, maar opnieuw maken kost veel AI-tijd | zoals in het openbare archief |
| `keyword`, `keyword_mention`, `keyword_mention_replaced` | trefwoorden en waar ze voorkomen | nee, maar opnieuw maken kost veel AI-tijd | zoals in het openbare archief |

De samenvattingen en trefwoorden zijn in het proefmodel in twee lange AI-runs gemaakt. Ze zijn dus
wel opnieuw te maken, maar niet gratis. Ze horen daarom toch in de back-up.

## B4. Zoeken met AI

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `ai_search_session` | gesprekken van bezoekers | ja | de vragen zelf, en bij ingelogde bezoekers het account |
| `ai_search_turn` | elke vraag met het antwoord en het verloop | ja | zoals hierboven |
| `ai_search_found_source` | welke stukken bij een vraag zijn gevonden | ja | nee |
| `ai_answer_share` | gedeelde antwoorden en hun code | ja | nee |
| `ai_benchmark_question` | de vaste proefvragen | ja | nee |
| `ai_capacity_campaign`, `_run`, `_phase`, `_event`, `_checkpoint`, `_dataset`, `_limit` | proeven met veel vragen tegelijk | nee | nee |

## B5. Het logboek van hkh-workflow

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `workflow_session`, `workflow_session_event` | elke doorloop en de stappen daarin | ja | naam van de medewerker |
| `workflow_login` | wie wanneer inlogde in hkh-workflow | ja | ja |
| `workflow_app_log`, `workflow_app_log_chunk` | de logregels van de app | ja | mogelijk |
| `workflow_settings_change`, `workflow_version_change` | gewijzigde instellingen en nieuwe versies | ja | naam van de medewerker |
| `workflow_command` | opdrachten op afstand en hun uitkomst | ja | nee |
| `workflow_file_request`, `workflow_file_upload` | opgevraagde bestanden en de bestanden zelf | nee | mogelijk |

## B6. Algemeen

| Tabel | Wat erin staat | Onvervangbaar | Persoonsgegevens |
|---|---|---|---|
| `app_setting` | instellingen die in het beheer te wijzigen zijn | ja | nee |
| `application_metadata` | gegevens over de toepassing zelf | nee | nee |
| `request_log` | logboek van aanroepen van de server | nee | mogelijk |

## B7. Vervalt

| Tabel | Waarom |
|---|---|
| `dossier`, `dossier_member`, `article`, `article_version` | horen bij dossiers en artikelen ([bijlage A7](bijlage-a-adressen.md)) |
| `latest_news` | korte berichten voor de onderzoeksapp; het nieuws van de site staat in `web_page` |
| `preview_seed_history` | hoorde bij de proefomgevingen op het cluster |

## Wat nieuw is

Voor het publiceren naar de hosting en voor de back-up komt er een tabel bij met per keer: wanneer,
door wie, hoeveel bestanden en of het lukte. Bij het kopiëren van productie naar test gaan de
tabellen met persoonsgegevens niet mee of worden ze onherkenbaar gemaakt ([hoofdstuk 7](06-08-publiceren-en-omgevingen.md)).

---

[Terug naar het overzicht](README.md)
