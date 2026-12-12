const CONVENTIONS = [
  ['Adres', '`' + BASE + '/v1/…`. Test heeft een eigen adres met dezelfde opbouw. Een volgende versie die niet meer past, wordt `/v2`; kleine uitbreidingen (een veld erbij) komen in `/v1`.'],
  ['Taal', 'De adressen en de namen van velden zijn Engels, zoals de code. Alles wat een mens te lezen krijgt, is Nederlands: de `message` van een fout, de voortgang van de AI, de teksten in het logboek.'],
  ['Vorm', 'JSON, in UTF-8. Namen van velden in camelCase. Een veld zonder waarde is `null` en wordt niet weggelaten: elk antwoord heeft altijd dezelfde velden.'],
  ['Tijd', 'Een tijdstip als ISO 8601 met tijdzone: `2027-01-14T20:00:00+01:00`. Een datum zonder tijd als `2027-01-14`. De server rekent in Nederlandse tijd.'],
  ['Nummers', 'Elk ding heeft een `id` met een voorvoegsel dat zegt wat het is: `act_` (activiteit), `nws_` (nieuws), `reg_` (inschrijving), `med_` (foto of document), `msg_` (bericht), `usr_` (account), `pub_` (publicatie), `cnv_` (gesprek), `qst_` (vraag), `ans_` (antwoord). Een `id` verandert nooit en wordt niet hergebruikt.'],
  ['Lezen en wijzigen', '`GET` leest en verandert nooit iets. `POST` maakt iets nieuws of start iets. `PUT` vervangt het geheel; nog een keer hetzelfde sturen geeft hetzelfde resultaat. `PATCH` wijzigt alleen de meegestuurde velden. `DELETE` haalt weg.'],
  ['Lijsten', '`{ "items": […], "next": "…" }`. `next` is de aanwijzer voor de volgende bladzijde; die gaat mee als `cursor`. Is `next` `null`, dan is dit de laatste bladzijde. Hoeveel er op een bladzijde staan, ligt per adres vast.'],
  ['Iets dat even duurt', '`POST` geeft meteen 202 met een ding dat een `status` heeft. Dat ding opvragen tot de status klaar is. Er is geen verbinding die open blijft staan.'],
  ['Tegelijk wijzigen', 'Elk ding dat de redactie bewerkt, heeft een `version`. Die gaat mee bij het opslaan. Is hij verouderd, dan volgt 409 en wordt er niets opgeslagen.'],
  ['Dubbel insturen', 'Bij de formulieren van de site gaat een eenmalige sleutel mee, in de kopregel `Idempotency-Key`. Twee keer dezelfde sleutel telt één keer; de tweede keer komt het antwoord van de eerste terug.'],
  ['Inlog', 'In de kopregel `Authorization: Bearer …`. Er zijn geen cookies voor de inlog; daardoor kan een andere website niet namens een ingelogde redacteur iets doen.'],
  ['Vanuit welke pagina', 'De browser mag de Publieke API en de Account-API alleen aanroepen vanaf de site, en de Redactie-API en de Techniek-API alleen vanaf het beheer. De Workflow-API en de Interne API zijn vanuit geen enkele browser aan te roepen.'],
  ['Grens', 'Op Inloggen en Publiek geldt een grens aan het aantal aanroepen per bezoeker. Te veel geeft 429, met in de kopregel `Retry-After` na hoeveel seconden het weer kan.'],
  ['Onbekende velden', 'Een veld in de payload dat de server niet kent, geeft 422. Zo valt een tikfout in een veldnaam meteen op, in plaats van stil te worden genegeerd.'],
  ['Tekst met opmaak', 'Waar een veld Markdown is, staat dat erbij. Toegestaan: koppen, vet, cursief, lijsten, citaten, links, en foto\'s als `![beschrijving](media:med_92)`. HTML in de tekst wordt als gewone tekst getoond.']
];
const ERROR_EXAMPLE = { code: 'activity_full', message: 'Deze activiteit is vol. U kunt zich op de wachtlijst zetten.', fields: { persons: 'Er zijn nog 2 plaatsen vrij.' } };
const ERROR_FIELDS = [['code', 'een vaste code, voor het programma dat aanroept; verandert niet'], ['message', 'de uitleg voor een mens, in het Nederlands; de site kan hem zo tonen'], ['fields', 'per veld van de payload wat er mis is; `null` als de fout niet over een veld gaat']];

const GLOSSARY = [
  ['Afgelast', 'Een activiteit die niet doorgaat. Inschrijven stopt meteen; de deelnemers krijgen bericht; op de site staat het na publiceren.'],
  ['Bericht', 'Wat een bezoeker via het contactformulier of het formulier “lid worden” heeft gestuurd. Komt bij de redactie in het onderdeel Berichten.'],
  ['Bijwerker', 'De kleine container die als enige andere containers mag starten en stoppen. Voert uit wat het technische beheer vraagt.'],
  ['Bron', 'Een archiefstuk waarop een antwoord van de AI steunt.'],
  ['Collectie', 'Een onderdeel van het archief in ZCBS, zoals de beeldbank of de artikelen. Elk stuk heeft een nummer binnen zijn collectie.'],
  ['Doorloop', 'Eén keer bestanden in ZCBS zetten met hkh-workflow, van het kiezen van de bestanden tot het aanmaken van de records.'],
  ['Editie', 'Eén volledige opbouw van de site op de server, als bestanden. Elke publicatie maakt een nieuwe.'],
  ['Gepubliceerd (archief)', 'Het kenmerk in ZCBS dat zegt dat een stuk voor iedereen te zien is. De server neemt het over bij het inlezen.'],
  ['Gepubliceerde versie', 'De versie van een bericht of activiteit zoals die op de site staat.'],
  ['Gesprek', 'Een reeks vragen aan de AI met de antwoorden, waarbij de AI de eerdere vragen kent.'],
  ['Heemskring', 'Het tijdschrift van de HKH. Een nummer staat in het archief, maar is pas na vijf jaar gepubliceerd. Voor nummers die nog niet vrij zijn, geldt een eigen regel.'],
  ['hkh-server', 'Het programma op de Windows-server dat deze API\'s levert. Het draait twee keer: voor productie en voor test.'],
  ['hkh-workflow', 'Het programma op de bestaande server van de HKH waarmee medewerkers bestanden in ZCBS zetten.'],
  ['Hosting', 'De webhosting waar de site als bestanden staat, en waar ook ZCBS staat. Daar draait geen programma van de HKH.'],
  ['Inschrijving', 'Eén opgave voor een activiteit, door één persoon, voor één of meer personen.'],
  ['Klaarzetten', 'Aangeven dat een wijziging af is en gepubliceerd mag worden (`readyToPublish`). Klaarzetten zelf verandert de site niet.'],
  ['Publiceren', 'De klaargezette werkversies op de site zetten: de server bouwt de pagina\'s op en stuurt ze naar de hosting.'],
  ['Recht', 'Wat een redacteur mag in het beheer. Er zijn er zeven; een redacteur heeft er een of meer.'],
  ['Redacteur', 'Iemand die in het beheer de inhoud van de site bijhoudt.'],
  ['Technisch beheerder', 'Degene die de server en alles eromheen beheert. Heeft ook alle rechten van een redacteur.'],
  ['Vingerafdruk (hash)', 'Een code die uit een gegeven wordt berekend en waaruit het gegeven niet terug te halen is. De server bewaart van inlogs, geheime codes en internetadressen alleen de vingerafdruk.'],
  ['Wachtlijst', 'De inschrijvingen die geen plaats hebben omdat het vol is, in de volgorde van inschrijven.'],
  ['Werkversie', 'De versie van een bericht of activiteit zoals de redactie die in het beheer bewerkt. Bezoekers zien haar niet.'],
  ['ZCBS', 'Het systeem waarin de HKH het archief beheert. De server leest de gegevensbestanden ervan en verandert er niets aan.']
];

// Wat de server bewaart. De namen komen terug in “Wat er in de server gebeurt” bij de adressen.
const TABLES = [
  { title: 'Accounts', rows: [['users', 'elk account: het nummer van Google, het e-mailadres, de naam, de rol en de rechten'], ['sessions', 'de inlogs: de vingerafdruk van de code, van wie, en tot wanneer']] },
  { title: 'Inhoud van de site', rows: [['news_items', 'de werkversie van elk bericht en elke nieuwsbrief'], ['activities', 'de werkversie van elke activiteit en elke expositie, en de instellingen voor inschrijven'],
    ['published_versions', 'per pagina, bericht en activiteit de versie die op de site staat'], ['media', 'de geüploade foto\'s en documenten; de bestanden zelf staan in een map op de server'], ['media_usages', 'welke foto in welke werkversie en welke gepubliceerde versie wordt gebruikt'],
    ['publications, publication_items', 'elke publicatie, en wat erin zat'], ['previews', 'per redacteur het laatste voorbeeld van de site']] },
  { title: 'Formulieren', rows: [['registrations', 'de inschrijvingen, met de vingerafdruk van de code om af te melden'], ['messages', 'contactberichten en aanmeldingen als lid'], ['idempotency_keys', 'de eenmalige sleutels van de afgelopen dag, met het antwoord dat erbij hoorde'],
    ['outbox_mails', 'de e-mails die verstuurd moeten worden of zijn']] },
  { title: 'Archief', rows: [['archive_items', 'elk stuk uit ZCBS: de gegevens, de tekst, de zoekindex, en de kenmerken gepubliceerd en Heemskring (in ZCBS: Medium: Heemskring Magazine)'], ['archive_text_parts', 'de tekst van lange stukken, in delen voor de AI'], ['archive_files', 'van elk gegevensbestand van ZCBS de grootte en de datum, om te zien wat is gewijzigd'],
    ['archive_imports', 'elke keer inlezen, met de voortgang en de uitkomst']] },
  { title: 'Zoeken met AI', rows: [['conversations', 'de gesprekken, met de eigenaar als die er is'], ['questions', 'de vragen, met de status en de voortgang; dit is ook de wachtrij'], ['answers, answer_sources', 'de antwoorden en hun bronnen'], ['answer_shares', 'de gedeelde antwoorden, met hun code'],
    ['assistant_settings', 'de instellingen van de vraagbaak'], ['benchmark_runs', 'de reeksen proefvragen, met de uitkomst per vraag']] },
  { title: 'hkh-workflow', rows: [['workflow_installation', 'wat hkh-workflow het laatst over zichzelf meldde'], ['workflow_runs', 'de doorlopen, met hun stappen'], ['workflow_logins', 'de inlogpogingen'], ['workflow_log_lines', 'de logregels'],
    ['workflow_commands', 'de opdrachten op afstand'], ['workflow_file_requests', 'de verzoeken om bestanden; de bestanden zelf staan in een map op de server']] },
  { title: 'Hosting', rows: [['hosting_files', 'van elk bestand dat de server op de hosting heeft gezet: het pad, de grootte en de sha256'], ['hosting_uploads', 'elke keer sturen, met de tellingen']] },
  { title: 'Logboek', rows: [['log_events', 'gebeurtenissen op de server'], ['request_log', 'elke aanroep van de API: adres, code, duur'], ['action_log', 'handelingen in het beheer: wie deed wat'], ['environment_refreshes', 'alleen op test: de keren dat test is gevuld']] },
  { title: 'Bij de bijwerker, niet in de database', rows: [['container_updates', 'elke update van een container'], ['backups', 'de back-ups en waar ze staan'], ['restores', 'elke keer terugzetten']],
    note: 'Deze drie gaan over de hele machine en moeten een teruggezette database overleven. De bijwerker bewaart ze in een eigen kleine opslag; `hkh-server` leest en schrijft ze via de bijwerker.' }
];
const JOBS = [
  ['elke minuut', 'e-mail versturen die klaarstaat in `outbox_mails`; mislukte opnieuw proberen'],
  ['doorlopend', 'de oudste wachtende vraag aan de AI starten zodra er plaats is; een vraag afbreken die te lang duurt'],
  ['elk kwartier', 'opdrachten voor hkh-workflow die een uur niet zijn opgehaald op mislukt zetten'],
  ['op het ingeplande tijdstip', 'een ingeplande keer sturen naar de hosting uitvoeren'],
  ['01:00', 'het archief inlezen uit de bestanden van ZCBS (alleen wat is gewijzigd); alleen op productie'],
  ['01:30', 'van alle nieuwe lange stukken een samenvatting laten maken door de AI'],
  ['02:00', 'de back-up maken en naar de netwerkschijf van de andere server sturen; in de nacht van zondag op maandag ook versleuteld naar de hosting'],
  ['02:30', 'de agenda opnieuw opbouwen en publiceren: voorbije activiteiten eraf, activiteiten met een ingangsdatum erop'],
  ['02:45', 'opruimen volgens de bewaartermijnen hieronder'],
  ['03:00', 'niets van de server: dit is het tijdstip waarop Windows zichzelf bijwerkt en soms herstart']
];
const RETENTION = [
  ['Inlogs', 'drie maanden na het laatste gebruik'], ['Eenmalige sleutels van formulieren', 'één dag'], ['Voorbeelden van de site', 'tot dezelfde redacteur een nieuw voorbeeld maakt'],
  ['Inschrijvingen', 'één jaar na de activiteit; de tellingen blijven'], ['Berichten', 'één jaar nadat ze op afgehandeld zijn gezet'],
  ['Gesprekken met de AI zonder account', 'zonder einddatum'], ['Gesprekken met de AI met een account', 'tot de persoon ze verwijdert'],
  ['Vragen aan de AI in het technische overzicht', 'zonder einddatum, zonder wie ze stelde; de tekst gaat weg als de vrager zijn gesprek of account verwijdert'], ['Verstuurde e-mail', 'dertig dagen, zonder de inhoud'],
  ['Ingestuurde bestanden van hkh-workflow', 'zeven dagen'], ['Logregels en inlogpogingen van hkh-workflow', 'negentig dagen'], ['Doorlopen van hkh-workflow', 'één jaar'],
  ['Gebeurtenissen op de server', 'negentig dagen'], ['Aanroepen van de API', 'dertig dagen'], ['Handelingen in het beheer', 'twee jaar'],
  ['Back-ups', 'een maand op de netwerkschijf van de andere server; op de hosting de laatste drie wekelijkse']
];
const MAILS = [
  ['Bevestiging van een inschrijving', 'na inschrijven, via de site of door de redactie', 'de inschrijver', 'de activiteit, het aantal personen, een plaats of de wachtlijst, de link om af te melden, en wat hetzelfde adres al eerder had ingeschreven'],
  ['Bevestiging van afmelden', 'na afmelden, zelf of door de redactie', 'de inschrijver', 'dat de inschrijving is vervallen'],
  ['Er is plaats vrijgekomen', 'als er door afmelden of meer plaatsen ruimte komt', 'iedereen op de wachtlijst', 'dat er plaats is, hoeveel, en een link om opnieuw in te schrijven; wie het eerst is, heeft de plaats'],
  ['Activiteit afgelast', 'bij afgelasten met bericht', 'iedereen met een plaats of op de wachtlijst', 'de mededeling van de redactie'],
  ['Nieuw bericht', 'bij een contactbericht of een aanmelding als lid', 'redacteuren die dat hebben aangezet', 'het onderwerp en een link naar het beheer; niet de tekst'],
  ['Proefbericht', 'op verzoek in het technische beheer', 'de technisch beheerder zelf', 'een vaste tekst']
];
