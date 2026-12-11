# Workflow-logboek

De Windows-app `hkh-workflow` (de wrapper rond ZCBS die Carla gebruikt) meldt aan de backend wat er gebeurt, zodat de beheerder
het in het beheerscherm kan terugkijken: elke inlogpoging, elke doorloop "nieuwe bestanden in ZCBS zetten" en elke doorloop
"records aanpassen", met alle instellingen, gekozen bestanden, stappen en de uitvoer van de programma's. Daarnaast stuurt de app
zijn eigen logregels (INFO en hoger) op, het **app-log**, en elke wijziging van zijn instellingen, het **instellingenlogboek** (zie hieronder).

Backend: module `workflowlog`. Beheerscherm: `frontend-admin/lib/workflow/admin_workflow_log.dart`, pagina `/workflow-logboek`
(tabbladen Aangemaakt, Aangepast, Inloggen, App-log, Instellingen, Versies en Bestanden) en `/workflow-logboek/{uuid}` voor de volledige log van één doorloop.

## Meldpunt (zonder inlog)

De endpoints vragen geen inlog, maar wel de kop `X-HKH-Workflow-Key` met een vaste sleutel. Die staat bewust in de broncode
(`WorkflowLogIngestController.INGEST_KEY`): de gegevens zijn niet gevoelig en de sleutel houdt alleen toevallig verkeer tegen.

| Verzoek | Doel |
|---|---|
| `POST /api/workflow-log/logins` | Een inlogpoging: `{user, success, method: PASSWORD\|COOKIE, detail?, appVersion?, computer?, source?}` |
| `PUT /api/workflow-log/sessions/{uuid}` | Maakt de sessie aan of vervangt haar momentopname |
| `POST /api/workflow-log/app-logs` | Een pakketje logregels van de app (zie "App-log") |
| `POST /api/workflow-log/settings-changes` | Een wijziging van de instellingen van de app (zie "Instellingen") |
| `POST /api/workflow-log/version-changes` | De app draait met een andere versie dan de vorige keer (zie "Versies") |

Een sessiebericht: `{kind: NEW_FILES\|EDIT, secret, user, collection, appVersion, computer, phase, phaseCount, phaseLabel,
status: RUNNING\|FINISHED\|FAILED, fileCount, event?, snapshot, source?}`.

- `snapshot` is een vrij JSON-object met alles wat de app weet; elk bericht **vervangt** de vorige (de app stuurt dus telkens
  alles opnieuw, een gemist bericht herstelt zich vanzelf). Het beheerscherm toont elke sleutel van het object als uitklapbaar blok.
- De sleutel `tijdmetingen` (sinds 25 november 2026) is een lijst regels met tijdstip, handeling, duur en waar de tijd in zat (de controles van fase 1 per
  onderdeel, het lezen van de mappen met scans, het kopiëren met MB/s, de programma's, de upload en de back-up). Dezelfde regels staan als "Tijdmeting ..." in het app-log.
- `secret` is een willekeurig geheim (minimaal 16 tekens) dat de app bij de start van de sessie verzint. Alleen een bericht met
  hetzelfde geheim mag een bestaande sessie bijwerken; de backend bewaart alleen de hash.
- `source` is de bron die de beheerder in de workflow-app heeft ingesteld (bijvoorbeeld `macbook`, `windows-laptop` of `hkh`); het
  beheerscherm toont hem als kolom en kan erop filteren (`?source=` op de lijsten, `GET /api/admin/workflow-log/sources` voor de keuzelijst).
- `event` is een korte regel voor de tijdlijn. Zonder `event` komt er alleen een regel bij als fase of status verandert.
- Een sessie die `RUNNING` is en 30 minuten niets meer meldt, toont het beheerscherm als **verlaten**.

Antwoorden: `204` bij succes, `400` ongeldig bericht (of groter dan 1 MB), `401` sleutel ontbreekt of klopt niet, `403`
sessiegeheim klopt niet, `429` met `Retry-After: 60` bij te veel meldingen, `507` als het logboek vol zit (20.000 sessies).

## Bescherming tegen misbruik

- Limieten in het geheugen (`IngestRateLimiter`, token-bucket), per adres 60 verzoeken per minuut, 30 nieuwe sessies per uur en
  20 inlogmeldingen per minuut; per sessie 20 per minuut; voor alles samen 600 verzoeken per minuut en 200 nieuwe sessies per uur.
  De backend draait met één pod; bij meer pods geldt de limiet per pod.
- Het adres voor de limieten is het adres dat onze eigen router aan `X-Forwarded-For` toevoegde, geteld vanaf het eind
  (`hkh.workflow-log.forwarded-hops`, standaard 1 omdat de nginx van het beheerscherm er nog één bijzet). Wat links daarvan staat
  en `CF-Connecting-IP` kan een afzender zelf verzinnen.
- Maximaal 1 MB per bericht; de lengte van alle tekstvelden wordt afgekapt.
- Uitzondering, tijdelijk: het veld `ftpPassword` blijft leesbaar (`hkh.workflow-log.keep-ftp-password`, standaard aan), zodat de
  beheerder in het begin kan controleren wat er in de workflow-app is ingesteld. Zet `HKH_WORKFLOW_LOG_KEEP_FTP_PASSWORD=false` op de
  backend (of het vinkje uit in de instellingen van de app) zodra dat niet meer nodig is; reeds bewaarde sessies houden dan nog wel het
  wachtwoord in hun momentopname.
- Velden die op een geheim lijken (`password`, `wachtwoord`, `secret`, `token`, `...key`) worden vóór het bewaren vervangen. De
  app filtert ze ook zelf.
- Alles wat binnenkomt is ongecontroleerd: het beheerscherm toont het als platte tekst en zegt dat het indicatief is.

De sessies en inlogpogingen worden niet opgeruimd; alles blijft bewaard (besluit van Robbert). Alleen het app-log (hieronder) heeft een
bewaartermijn.

## App-log

De app schrijft zijn logregels van INFO en hoger weg en stuurt ze in pakketjes op, hooguit eens per kwartier en alleen als er iets nieuws
is. Wat er gebeurt:

`POST /api/workflow-log/app-logs`, zelfde kop `X-HKH-Workflow-Key` als hierboven:

```
{ "source": "hkh", "computer": "FILESERVER", "appVersion": "0.0.1-SNAPSHOT+20261031.1405",
  "chunkId": "…",
  "lines": [ {"time": "2026-10-31T14:05:11.123Z", "level": "INFO|WARN|ERROR", "logger": "nl.vdzon…", "message": "…"} ] }
```

- `source`, `computer` en `chunkId` zijn verplicht. `chunkId` is uniek per bron en computer: een pakketje met een chunkId dat al eerder
  kwam (de app herhaalt het na een time-out) geeft opnieuw `204` maar wordt niet nog eens bewaard.
- Maximaal 5000 regels per pakketje en 1 MB per bericht. Een `message` kan meerdere regels bevatten (een stacktrace), maximaal 8000
  tekens. `level` moet `INFO`, `WARN` of `ERROR` zijn; `time` een ISO-8601-tijdstip (UTC).
- Een pakketje zonder regels geeft `204` en wordt niet bewaard. Regels met een tijd van meer dan 2 dagen in de toekomst of van ouder dan de
  bewaartermijn worden weggegooid (niet geweigerd).
- Geheimen in `message` en `logger` worden vóór het bewaren vervangen door `***` (`AppLogMasker`): `password=…`, `wachtwoord: …`,
  `"ftpPassword":"…"`, `secret`, `token`, `api-key`, `Authorization: Bearer …` en `gebruiker:wachtwoord@` in een adres. De app maskeert zelf
  ook al; dit is de tweede controle.
- Antwoorden: `204`, `400` (geen geldig bericht, onbekend niveau, ongeldige tijd, te veel regels, ontbrekend veld), `401` (sleutel) en `429`
  met `Retry-After: 60`.
- Limieten (`IngestLimits`, bovenop de gewone limieten per adres en voor alles samen): per adres 10 pakketjes achter elkaar en daarna 30 per
  uur, voor alle adressen samen 100 achter elkaar en daarna 200 per uur. De app stuurt er normaal maar vier per uur; een inhaalslag na een
  storing mag in één keer.

Opslag: tabellen `workflow_app_log` (de regels, met bron, computer en appversie erbij) en `workflow_app_log_chunk` (welke pakketjes al zijn
ontvangen, voor de herhaling).

**Bewaartermijn: 30 dagen** (`hkh.workflow-log.app-log-retention-days`, environment `HKH_WORKFLOW_LOG_APP_LOG_RETENTION_DAYS`). Elke nacht om
03:45 (Amsterdam) verwijdert `WorkflowAppLogRetention` de regels op hun logtijd en de pakketnamen op hun ontvangsttijd.

### Beheer-API

Zelfde authenticatie als de rest van `/api/admin/workflow-log`:

| Verzoek | Doel |
|---|---|
| `GET /app-logs?source=&computer=&level=&version=&q=&before=&limit=` | `{items: [{id, time, level, logger, message, source, computer, appVersion}], next}`, nieuwste eerst. `level` is een minimumniveau (`WARN` geeft ook `ERROR`); `q` zoekt zonder hoofdletters in bericht en logger (`%` en `_` zijn gewone tekens); `before` is de `next` van de vorige pagina; `limit` standaard 200, maximaal 1000 |
| `GET /app-logs/overview` | Per bron en computer: `{source, computer, appVersion (van de nieuwste regel), lastSeen (laatste ontvangen pakketje), lines24h, warnings24h, errors24h}`, nieuwste eerst |
| `GET /app-logs/versions` | De appversies waarvan er regels zijn, nieuwste eerst, voor het filter |
| `GET /sources` | Bevat ook de bronnen uit het app-log |

### Het tabblad App-log

Bovenaan een overzicht per computer (bron, computer, versie, laatst gezien, regels, waarschuwingen en fouten in de laatste 24 uur; een
computer zonder pakketje in 24 uur is grijs, een klik op een rij filtert op die computer). Daaronder de filters (bron, computer, niveau,
versie en zoektekst) en de regels in een monospace-lijst met tijd, niveau, versie, ingekorte logger en bericht; een stacktrace is
uitklapbaar. "Meer laden" haalt de volgende, oudere pagina. Alles is platte tekst en selecteerbaar. Omdat de app alleen stuurt als er
nieuwe regels zijn, betekent een grijze regel niet per se dat de app uit staat.

## Instellingen

Elke keer dat iemand de instellingen van de app opslaat (de pagina Instellingen, of de app zelf, bijvoorbeeld als hij het ftp-wachtwoord
overneemt van handmatig uitvoeren van images.exe) meldt de app dat. Een opslag waarbij niets verandert, wordt niet gemeld.

`POST /api/workflow-log/settings-changes`, zelfde kop `X-HKH-Workflow-Key` als hierboven:

```
{ "source": "hkh", "computer": "FILESERVER", "appVersion": "0.0.1-SNAPSHOT+20261031.1405",
  "user": "carla", "address": "10.0.0.5", "reason": "Instellingen opgeslagen",
  "changes": [ {"field": "collections.beeldbank.imagesResolution", "old": "6", "new": "2"} ],
  "settings": { …de volledige nieuwe instellingen… } }
```

- `source`, `computer` en `reason` zijn verplicht. `user` (de ZCBS-naam van wie het deed) en `address` (het adres van de browser) mogen
  ontbreken of leeg zijn. `changes` moet een lijst met minstens één en hooguit 300 wijzigingen zijn; elke wijziging heeft een `field` (geneste
  velden met punten, bijvoorbeeld `collections.archief.imagesResolution`) en een `old` en `new` die tekst of `null` zijn. `settings` moet een
  JSON-object zijn. Een bericht dat daar niet aan voldoet, geeft `400` en wordt niet bewaard.
- De ontvanger maakt `settings` schoon met dezelfde `WorkflowLogSanitizer` als de momentopnames van de sessies: velden die op een geheim lijken
  (`password`, `wachtwoord`, `secret`, `token`, `…key`) worden vervangen door `(weggelaten)`, behalve `ftpPassword` zolang
  `hkh.workflow-log.keep-ftp-password` aan staat. Dezelfde regel geldt voor de `old` en `new` van een gewijzigd veld (op de laatste naam van
  `field`), en daarnaast wordt elke waarde gemaskeerd zoals bij het app-log (`AppLogMasker`) en op 2000 tekens afgekapt. Dat een wachtwoord
  veranderde, blijft dus zichtbaar als een wijziging van `ftpPassword` zonder dat de waarde erbij staat.
- Antwoorden: `204`, `400`, `401` (sleutel), `429` met `Retry-After: 60` en `507` als het logboek vol zit (5.000 wijzigingen).
- Limieten (`IngestLimits`, bovenop de gewone limieten): per adres 10 meldingen achter elkaar en daarna 30 per uur, voor alle adressen samen
  100 achter elkaar en daarna 200 per uur.

Opslag: tabel `workflow_settings_change` (migratie V34), met bron, computer, appversie, gebruiker, adres, reden, de gewijzigde velden en de
nieuwe instellingen. **Er is geen opruiming**: instellingen veranderen zelden en de bovengrens van 5.000 wijzigingen begrenst de tabel.

### Beheer-API

Zelfde authenticatie als de rest van `/api/admin/workflow-log`:

| Verzoek | Doel |
|---|---|
| `GET /settings-changes?source=&limit=` | Lijst, nieuwste eerst: `{id, createdAt, source, computer, appVersion, user, address, reason, changeCount, changes: [{field, old, new}]}`; `limit` standaard 100, maximaal 500 |
| `GET /settings-changes/{id}` | Dezelfde velden plus `settings` (de volledige nieuwe instellingen); `404` als de wijziging niet bestaat |
| `GET /sources` | Bevat ook de bronnen uit het instellingenlogboek |

### Het tabblad Instellingen

Een kaart per wijziging, nieuwste eerst: tijd en reden, daaronder bron, computer, versie en wie het deed (met het adres van de browser), en per
gewijzigd veld één regel `veld: oud → nieuw`. Lange waarden zijn ingekort en klappen uit ("volledige waarden"). Onder "Nieuwe instellingen"
haalt het scherm pas bij het openen de volledige instellingen op (`GET /settings-changes/{id}`) en toont ze als ingesprongen tekst met
gesorteerde sleutels, zodat twee wijzigingen goed te vergelijken zijn. Het bronfilter werkt zoals bij de andere tabbladen. Alles is platte
tekst en selecteerbaar.

## Versies

Bij het opstarten vergelijkt de workflow-app zijn versie met die van de vorige start. Is die anders (het startscript van de service heeft een nieuwe jar
geplaatst, of de vorige teruggezet), dan meldt hij dat. Zo is te zien wanneer een server is bijgewerkt.

`POST /api/workflow-log/version-changes`, zelfde kop `X-HKH-Workflow-Key` als hierboven:

```
{ "source": "hkh", "computer": "FILESERVER",
  "previous": "build 18 (0.0.1-SNAPSHOT+20261124.1000)", "current": "build 19 (0.0.1-SNAPSHOT+20261125.0900)",
  "reason": "Nieuwe versie geïnstalleerd" }
```

- Alle vijf de velden zijn verplicht; `previous` en `current` hooguit 120 tekens, `reason` hooguit 200 ("Nieuwe versie geïnstalleerd" of "Vorige versie
  teruggezet"). Een bericht dat daar niet aan voldoet, geeft `400` en wordt niet bewaard.
- Antwoorden: `204`, `400`, `401` (sleutel), `429` met `Retry-After: 60` en `507` als het logboek vol zit (5.000 versiewissels).
- Limieten (`IngestLimits`, bovenop de gewone limieten): per adres 5 meldingen achter elkaar en daarna 10 per uur, voor alle adressen samen 30 achter
  elkaar en daarna 60 per uur.

Opslag: tabel `workflow_version_change` (migratie V35). **Er is geen opruiming.**

Beheer-API: `GET /api/admin/workflow-log/version-changes?source=&limit=` geeft `[{id, createdAt, source, computer, previous, current, reason}]`, nieuwste
eerst; `limit` standaard 200, maximaal 500. `GET /sources` bevat ook de bronnen van de versiewissels.

Het tabblad **Versies** toont een tabel: wanneer, bron, computer, wat er gebeurde, de nieuwe en de vorige versie. Het bronfilter werkt zoals bij de andere
tabbladen. De eerste start van een app die dit nog niet bijhield meldt niets: er is dan geen vorige versie bekend.

## Bestanden opvragen

Voor onderzoek op afstand (de beheerder kan niet bij de server van de HKH) kan hij bij een computer met de workflow-app de inhoud van een
map of een aantal bestanden opvragen. Het werkt als een wachtrij: de beheerder zet een verzoek klaar, de app vraagt ongeveer elke minuut of
er iets klaarstaat voor zijn bron (de computernaam), voert het uit en levert het af. De app belt altijd zelf naar buiten.

Beheer (ingelogde beheerder): in het beheer van de website onder Technisch beheer, Workflow-logboek, onderdeel **Bestanden opvragen**
(`website/admin/technical.js`, `techFiles`; kies eerst een bron). Hetzelfde staat als tabblad Bestanden in `frontend-admin/lib/workflow/admin_workflow_files.dart`.

| Verzoek | Doel |
|---|---|
| `GET /api/admin/workflow-log/file-requests?source=` | De verzoeken, nieuwste eerst, zonder de regels van de maplijsten |
| `GET /api/admin/workflow-log/file-requests/{id}` | Eén verzoek met de maplijst en per bestand de stand |
| `POST /api/admin/workflow-log/file-requests` | `{source, kind: LIST\|FILES, paths, recursive?, reason?}`. LIST: één map, of geen pad voor de mappen waar de app bij mag. FILES: hooguit 200 volledige paden |
| `DELETE /api/admin/workflow-log/file-requests/{id}` | Verwijdert het verzoek en wat ervoor is aangekomen |
| `GET /api/admin/workflow-log/file-requests/{id}/files/{fileId}` | Download. `410` als het bestand na een herstart niet meer bewaard is |

Meldpunt (zonder inlog, zelfde kop `X-HKH-Workflow-Key`), alleen ophalen en afleveren:

| Verzoek | Doel |
|---|---|
| `GET /api/workflow-log/file-requests?source=&computer=` | De openstaande verzoeken van deze bron (hooguit 5, niet ouder dan 7 dagen) |
| `PUT /api/workflow-log/file-requests/{id}/files?source=&path=&offset=&total=&sha256=` | Een stuk van een bestand als ruwe bytes (hooguit 1 MB), op volgorde; `offset=0` begint opnieuw. Bij het laatste stuk wordt de sha256 gecontroleerd |
| `POST /api/workflow-log/file-requests/{id}/result` | Klaar: `{source, computer?, failed?, message?, truncated?, entries?: [{path, directory, size?, modified?}], files?: [{path, status: MISSING\|REFUSED\|TOO_LARGE\|FAILED, message?}]}` |

- **Wat de app stuurt, bepaalt de app.** Hij leest alleen uit zijn eigen mappen (werkmap, back-up, scans, resten, logboek) en stuurt nooit een
  bestand dat een wachtwoord kan bevatten; al het andere komt terug als `REFUSED`. De beheerder van de app kan het hele opvragen uitzetten.
- **Opslag.** Maplijsten (hooguit 5000 regels) staan in `workflow_file_request`. De bestanden staan in een map van de pod
  (`hkh.workflow-log.files-dir`, in de uitrol een `emptyDir` van 1 GB op `/var/hkh-workflow-files`): **na een herstart van de backend zijn ze
  weg**, bewust (besluit van Robbert, 10 december 2026: het is voor nood). Het verzoek blijft dan staan met "niet meer bewaard"; vraag het opnieuw op.
  Download dus eerst, en rol daarna pas een nieuwe backend uit.
- **Grenzen.** 50 MB per bestand, 800 MB voor alles samen (`507` als het vol is), 200 bestanden per verzoek. Een bestand wordt alleen aangenomen
  voor een openstaand verzoek van die bron en alleen voor een pad dat in dat verzoek staat. Limiet voor de stukken: 120 in één keer, daarna 600 per
  uur per adres.
- **Wie kan wat.** De sleutel van het meldpunt is openbaar. Wie hem heeft, kan zien welke paden er voor een bron zijn opgevraagd en voor een
  openstaand verzoek iets afleveren, maar geen verzoek plaatsen en niets downloaden: dat kan alleen een ingelogde beheerder. Wie een verzoek
  plaatst en wie downloadt, staat in het log van de backend.
- Verzoeken ouder dan 30 dagen worden 's nachts verwijderd, met hun bestanden.

## Opdrachten op afstand

De beheerder kan de workflow-app op afstand iets laten doen, via dezelfde weg als het opvragen van bestanden: hij zet een opdracht klaar, de app haalt
hem binnen ongeveer een minuut op, voert hem uit en meldt de afloop. Het is een vaste lijst; de app weigert alles wat hij niet kent.

| Opdracht | Wat de app doet |
|---|---|
| `UPDATE` | Nu bijwerken naar de nieuwste build, zoals de knop in de app. Niet zolang er een programma of upload loopt |
| `FINISH_FLOW` | Een doorloop afmaken die bij de upload of de back-up is blijven staan. Argumenten: `user`, `collection` (leeg = archief), `skipFailedUpload` (`true`: een upload die weigert overslaan). De upload overschrijft nooit; opruimen gebeurt pas na de back-up |

Een opdracht die de app niet binnen een uur uitvoert vervalt, zodat er nooit iets onverwacht alsnog gebeurt. Dezelfde opdracht kan niet twee keer
tegelijk klaarstaan voor één bron. De app kan dit uitzetten met de instelling "Opdrachten op afstand toestaan". Opdrachten blijven 90 dagen staan.

In het beheer: Techniek, Workflow-logboek, onderdeel **Opdrachten op afstand** (kies eerst de bron).

### Beheer-API (ingelogde beheerder)

| Aanroep | Wat |
|---|---|
| `GET /api/admin/workflow-log/commands?source=` | De opdrachten, nieuwste eerst, met stand (`OPEN`, `DONE`, `FAILED`, `CANCELLED`) en afloop |
| `POST /api/admin/workflow-log/commands` | `{source, command, arguments}` |
| `DELETE /api/admin/workflow-log/commands/{id}` | Trekt een opdracht in die nog openstaat (`409` als hij al is afgehandeld) |

### Meldpunt (de app, met de sleutel in de kop)

| Aanroep | Wat |
|---|---|
| `GET /api/workflow-log/commands?source=&computer=` | De openstaande opdrachten van deze bron (hooguit 3) |
| `POST /api/workflow-log/commands/{id}/result` | De afloop: `{source, computer?, ok, message?}` |

Het meldpunt is open (de sleutel staat in de publieke broncode van de app), maar een opdracht klaarzetten kan er niet: dat kan alleen een ingelogde
beheerder. Wie de sleutel kent kan hooguit zien dat er een opdracht klaarstaat of een afloop melden.
