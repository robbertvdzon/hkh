// De gegevens van het API-ontwerp. bouw.py zet alle bestanden uit deze map samen tot ../index.html.
// Alles hier is ontwerp: er is nog niets gebouwd. Alle voorbeelden zijn verzonnen.
// In teksten betekent `zo` dat het als code wordt getoond.
const BASE = 'https://api.historischekringheemskerk.nl';
const SITE = 'https://www.historischekringheemskerk.nl';

// ---------- voorbeelden die op meer plekken terugkomen
const user = { id: 'usr_12', name: 'M. Jansen', email: 'm.jansen@example.nl', role: 'technical',
  permissions: ['pages', 'news', 'activities', 'registrations', 'messages', 'publish', 'editors'] };
const itemSummary = { collection: 'beeldbank', number: 10432, title: 'Dorpsgezicht met kerk', date: 'ca. 1930',
  snippet: '… gezien vanaf de <em>Kerkweg</em>, met links de pastorie …',
  thumbnailUrl: SITE + '/beeldbank/small/10432.jpg' };
const itemFull = { collection: 'beeldbank', number: 10432, title: 'Dorpsgezicht met kerk', date: 'ca. 1930',
  description: 'Gezicht op het dorp vanaf de Kerkweg.',
  fields: [{ label: 'Vervaardiger', value: 'onbekend' }, { label: 'Trefwoorden', value: 'kerk; dorpskern' }],
  images: [{ small: SITE + '/beeldbank/small/10432.jpg', large: SITE + '/beeldbank/large/10432.jpg' }],
  pdfUrl: null };
const answer = { id: 'ans_77', text: 'De veiling werd opgericht in **1911** …',
  sources: [{ collection: 'artikelen', number: 318, title: 'Honderd jaar veiling', date: '2011', public: true }], notPublicSources: 1 };
const question = { id: 'qst_2', text: 'Wanneer is de veiling opgericht?', askedAt: '2027-03-12T11:02:10+01:00',
  status: 'answered', progress: null, error: null, answer };
const queued = (id, text, at) => ({ id, text, askedAt: at, status: 'queued', progress: null, error: null, answer: null });
const conversation = { id: 'cnv_9f3k2b7d1m4x8q0z', createdAt: '2027-03-12T11:02:10+01:00', questions: [question] };
const pageContent = { intro: 'De geschiedenis van Heemskerk …', openingHours: 'Dinsdag 10.00 – 12.00 uur', address: 'Voorbeeldstraat 1, Heemskerk',
  phone: '0251 000 000', heroMediaId: 'med_88' };
const page = { id: 'home', title: 'Welkom bij de Historische Kring Heemskerk', path: '/', status: 'changed', readyToPublish: false, version: 7,
  updatedAt: '2027-03-12T11:05:00+01:00', updatedBy: 'M. Jansen', content: pageContent,
  contentFields: [{ name: 'intro', label: 'Inleiding', kind: 'markdown', required: true }, { name: 'openingHours', label: 'Openingstijden', kind: 'text', required: true },
    { name: 'address', label: 'Adres', kind: 'text', required: true }, { name: 'phone', label: 'Telefoon', kind: 'text', required: false },
    { name: 'heroMediaId', label: 'Grote foto bovenaan', kind: 'image', required: true }] };
const newsBody = { title: 'Nieuwe aanwinst: het kasboek van een tuinder', date: '2026-12-12', kind: 'news',
  intro: 'Een familie uit Heemskerk schonk ons een kasboek uit 1911.',
  body: 'In het kasboek hield de tuinder per week bij wat hij verkocht.\n\n![Een bladzijde uit het kasboek](media:med_92)\n\nHet kasboek is in te zien op dinsdagochtend.',
  mediaId: 'med_91', documentId: null, showOnHome: false, readyToPublish: true };
const news = Object.assign({ id: 'nws_31' }, newsBody, { status: 'draft', version: 3,
  updatedAt: '2026-12-12T10:20:00+01:00', updatedBy: 'M. Jansen', url: null });
const activityBody = { title: 'Lezing: de tuinbouw in Heemskerk', kind: 'activity', startsAt: '2027-01-14T20:00:00+01:00', endsAt: '2027-01-14T22:00:00+01:00',
  location: 'Zaal van het verenigingsgebouw', intro: 'Over de opkomst van de aardbeienteelt en de veiling.',
  body: 'De spreker vertelt aan de hand van foto\'s uit de beeldbank.\n\n![Aardbeienplukkers, ca. 1925](media:med_93)',
  mediaId: 'med_90', visibleFrom: '2026-12-01',
  registration: { enabled: true, capacity: 40, waitlist: true, maxPersons: 4, closesAt: '2027-01-13T23:59:00+01:00' }, readyToPublish: true };
const actCounts = { registrations: 24, persons: 38, waitlisted: 0, cancelled: 2 };
const activity = Object.assign({ id: 'act_41' }, activityBody, { cancelled: null, counts: actCounts, status: 'published', version: 5,
  updatedAt: '2026-12-02T09:10:00+01:00', updatedBy: 'M. Jansen', url: SITE + '/agenda/lezing-tuinbouw/' });
const media = { id: 'med_88', kind: 'image', fileName: 'dorpsgezicht-1930.jpg', alt: 'Dorpsgezicht met de kerk, ca. 1930', bytes: 1843200,
  width: 2400, height: 1600, focus: { x: 0.5, y: 0.4 }, uploadedAt: '2027-03-01T14:00:00+01:00', uploadedBy: 'M. Jansen',
  urls: { small: SITE + '/media/med_88-480.jpg', medium: SITE + '/media/med_88-960.jpg', large: SITE + '/media/med_88-1600.jpg', original: null },
  usedIn: [{ type: 'page', id: 'home', title: 'Homepage' }] };
const registration = { id: 'reg_501', activityId: 'act_41', status: 'registered', name: 'A. Voorbeeld', email: 'a.voorbeeld@example.nl',
  phone: '06 00000000', persons: 2, remark: null, source: 'site', createdAt: '2026-12-11T19:14:00+01:00',
  waitlistPosition: null, cancelledAt: null, cancelledBy: null };
const application = { name: 'J. Nieuw', address: 'Voorbeeldstraat 2', postalCode: '1960 AA', city: 'Heemskerk', email: 'j.nieuw@example.nl', phone: null, kind: 'family', remark: null };
const message = { id: 'msg_204', kind: 'contact', status: 'new', receivedAt: '2027-03-12T09:12:00+01:00',
  from: { name: 'H. Vraag', email: 'h.vraag@example.nl' }, subject: 'Foto van mijn grootvader in de beeldbank', text: 'Op foto 10432 staat …',
  application: null, handledBy: null, handledAt: null };
const editor = { id: 'usr_14', name: 'P. de Boer', email: 'p.deboer@example.nl', role: 'editor',
  permissions: ['news', 'activities'], notifyByEmail: true, lastLoginAt: '2027-03-11T16:02:00+01:00' };
const publication = { id: 'pub_120', status: 'done', startedAt: '2027-03-12T10:42:00+01:00', finishedAt: '2027-03-12T10:42:04+01:00',
  by: 'M. Jansen', trigger: 'editor', items: [{ type: 'activity', id: 'act_44', title: 'Excursie naar het streekarchief', change: 'new' }],
  upload: { id: 'upl_310', files: 3, seconds: 4 }, error: null };
const containerItem = { name: 'hkh-server-production', label: 'hkh-server productie', running: true, version: '2027.03.1',
  since: '2027-03-04T21:03:00+01:00', availableVersion: '2027.03.2', lastUpdate: { id: 'upd_52', status: 'succeeded' } };
const update = { id: 'upd_55', container: 'hkh-server-production', from: '2027.03.1', to: '2027.03.2', by: 'M. Jansen',
  startedAt: '2027-03-12T20:14:00+01:00', finishedAt: '2027-03-12T20:14:22+01:00', status: 'succeeded', downtimeSeconds: 22,
  log: ['back-up van de database gemaakt', 'image opgehaald', 'oude container gestopt', 'nieuwe container gestart', 'gezond na 14 seconden'] };
const upload = { id: 'upl_310', status: 'done', mode: 'changed', maintenancePage: false, scheduledAt: null,
  reason: 'publicatie pub_120', by: 'M. Jansen', startedAt: '2027-03-12T10:42:00+01:00', finishedAt: '2027-03-12T10:42:04+01:00',
  files: { uploaded: 3, deleted: 0, unchanged: 1839 }, error: null };
const archiveImport = { id: 'imp_88', status: 'running', mode: 'changes', collection: null, trigger: 'schedule', startedAt: '2027-03-12T01:00:00+01:00', finishedAt: null,
  progress: { collection: 'archief', done: 1200, total: 1710 }, result: null, error: null };
const command = { id: 'cmd_19', command: 'UPDATE', arguments: { build: '216' }, createdBy: 'M. Jansen',
  createdAt: '2027-03-12T11:25:00+01:00', status: 'pending', fetchedAt: null, finishedAt: null, result: null };
const fileRequest = { id: 'frq_7', status: 'arrived', requestedBy: 'M. Jansen', requestedAt: '2026-12-10T10:40:00+01:00',
  paths: ['werkmap/gebruiker-a/archief/sessie.json'], listing: null, files: [{ name: 'sessie.json', bytes: 4210 }], error: null };
const run = { id: '6f1c0b9e-2d4a-4c1e-9a53-0f6f2b1d7e10', startedAt: '2027-03-12T11:02:00+01:00', finishedAt: null, user: 'gebruiker A', computer: 'werkplek-2',
  collection: 'archief', files: 24, phase: 'records aanmaken', status: 'running' };
const runSteps = [{ name: 'pdf\'s verwerken', status: 'succeeded', startedAt: '2027-03-12T11:03:00+01:00', finishedAt: '2027-03-12T11:17:50+01:00', output: 'pdf2zcbs: 24 bestanden verwerkt' },
  { name: 'records aanmaken', status: 'running', startedAt: '2027-03-12T11:18:00+01:00', finishedAt: null, output: null }];
const backup = { id: 'bck_20270312', status: 'done', trigger: 'schedule', startedAt: '2027-03-12T02:00:00+01:00', finishedAt: '2027-03-12T02:01:10+01:00', bytes: 50331648,
  contains: ['database-production', 'database-test', 'uploads'], onDisk: true, onHosting: true, error: null };
const restore = { id: 'rst_4', backupId: 'bck_20270312', target: 'test', status: 'done', by: 'M. Jansen', startedAt: '2027-03-12T20:00:00+01:00', finishedAt: '2027-03-12T20:03:00+01:00', error: null };
const refresh = { id: 'rfr_3', status: 'done', by: 'M. Jansen', startedAt: '2027-03-12T20:50:00+01:00', finishedAt: '2027-03-12T20:53:00+01:00', error: null };
const assistantSettings = { model: 'large', concurrent: 2, maxSeconds: 180, perAddressPerQuarter: 10, shortAnswerFirst: true, unpublishedHeemskring: 'find_only', enabledForVisitors: true };

// ---------- antwoordcodes die vaak terugkomen
const C = {
  ok: [200, 'gelukt'], created: [201, 'gemaakt'], accepted: [202, 'aangenomen; de afloop is op te vragen met het nummer in het antwoord'],
  none: [204, 'gelukt, zonder inhoud'], bad: [400, 'de aanroep klopt niet'], invalid: [422, 'de invoer klopt niet; in fields staat per veld wat er mis is'],
  unauth: [401, 'niet ingelogd, of de inlog is verlopen'], forbidden: [403, 'wel ingelogd, maar geen recht op dit onderdeel'],
  notfound: [404, 'bestaat niet'], conflict: [409, 'het is intussen door iemand anders gewijzigd; eerst opnieuw ophalen'],
  many: [429, 'te veel aanroepen; even wachten'], down: [503, 'tijdelijk niet beschikbaar']
};
const page2 = { name: 'cursor', desc: 'de waarde van `next` uit het vorige antwoord, voor de volgende bladzijde; weglaten voor de eerste' };
const list = (item, extra) => Object.assign({ items: [item], next: null }, extra || {});

// ---------- de variabelen in een adres: [wat het is, voorbeeld, waar je het vandaan haalt]
const PP = {
  activityPub: ['het nummer van de activiteit', 'act_41', 'Het staat in de pagina van de activiteit op de site. De server zet het daar bij het publiceren in, als kenmerk van het inschrijfformulier.'],
  activity: ['het nummer van de activiteit', 'act_41', 'Uit `GET /v1/editorial/activities`, of uit het antwoord op het aanmaken.'],
  regCode: ['de geheime code van één inschrijving', 'r7Kq2mZx9LpA4vTn', 'Uit de link in de bevestigingsmail. Alleen de inschrijver heeft hem.'],
  registration: ['het nummer van de inschrijving', 'reg_501', 'Uit de deelnemerslijst, `GET /v1/editorial/activities/{id}/registrations`.'],
  conversation: ['het nummer van het gesprek', 'cnv_9f3k2b7d1m4x8q0z', 'Uit het antwoord op het beginnen van het gesprek. De browser onthoudt het.'],
  questionPub: ['het nummer van de vraag binnen het gesprek', 'qst_2', 'Uit het gesprek: `questions[].id`.'],
  answer: ['het nummer van het antwoord', 'ans_77', 'Uit het gesprek: `questions[].answer.id`.'],
  shareCode: ['de code van een gedeeld antwoord', 'k3x9p2w8', 'Uit de gedeelde link: het deel na `?c=`.'],
  collection: ['de naam van de collectie', 'beeldbank', 'Uit `GET /v1/public/archive/collections`, of uit een zoekresultaat.'],
  number: ['het nummer van het stuk binnen de collectie, zoals in ZCBS', '10432', 'Uit een zoekresultaat, of uit het adres van de pagina van het stuk.'],
  pageId: ['de vaste naam van de pagina', 'home', 'Uit `GET /v1/editorial/pages`. De namen liggen vast in de site.'],
  news: ['het nummer van het bericht', 'nws_31', 'Uit `GET /v1/editorial/news`, of uit het antwoord op het aanmaken.'],
  media: ['het nummer van de foto of het document', 'med_88', 'Uit `GET /v1/editorial/media`, of uit het antwoord op het uploaden.'],
  message: ['het nummer van het bericht', 'msg_204', 'Uit `GET /v1/editorial/messages`.'],
  publication: ['het nummer van de publicatie', 'pub_120', 'Uit het antwoord op `POST /v1/editorial/publications`, of uit de lijst.'],
  editor: ['het nummer van de persoon', 'usr_14', 'Uit `GET /v1/editorial/editors`.'],
  staff: ['het nummer van de medewerker', 'usr_21', 'Uit `GET /v1/editorial/staff`.'],
  questionTech: ['het nummer van de vraag', 'qst_2', 'Uit `GET /v1/technical/assistant/questions`.'],
  container: ['de naam van de container', 'hkh-server-production', 'Uit `GET /v1/technical/containers`. Er zijn er zeven, met vaste namen.'],
  update: ['het nummer van de update', 'upd_55', 'Uit het antwoord op het starten van de update, of uit `GET /v1/technical/updates`.'],
  upload: ['het nummer van de keer sturen', 'upl_310', 'Uit het antwoord op `POST /v1/technical/hosting/uploads`, of uit de lijst.'],
  imp: ['het nummer van de keer inlezen', 'imp_88', 'Uit het antwoord op `POST /v1/technical/archive/imports`, of uit de lijst.'],
  benchRun: ['het nummer van de reeks', 'bnr_10', 'Uit het antwoord op `POST /v1/technical/assistant/benchmarks/runs`.'],
  run: ['het nummer van de doorloop', '6f1c0b9e-2d4a-4c1e-9a53-0f6f2b1d7e10', 'Uit `GET /v1/technical/workflow/runs`.'],
  runWf: ['het nummer van de doorloop', '6f1c0b9e-2d4a-4c1e-9a53-0f6f2b1d7e10', 'hkh-workflow maakt het zelf, als willekeurig nummer (UUID), bij het begin van de doorloop.'],
  command: ['het nummer van de opdracht', 'cmd_19', 'Uit `GET /v1/technical/workflow/commands`.'],
  commandWf: ['het nummer van de opdracht', 'cmd_19', 'Uit `GET /v1/workflow/commands`.'],
  fileRequest: ['het nummer van het verzoek', 'frq_7', 'Uit `GET /v1/technical/workflow/file-requests`.'],
  fileRequestWf: ['het nummer van het verzoek', 'frq_8', 'Uit `GET /v1/workflow/file-requests`.'],
  fileName: ['de naam van het bestand, zonder map', 'sessie.json', 'Uit het verzoek: `files[].name`.'],
  fileNameWf: ['de naam van het bestand, zonder map', 'sessie.json', 'Het laatste deel van het pad uit het verzoek. Bij een maplijst: `listing.txt`.'],
  backup: ['het nummer van de back-up', 'bck_20270312', 'Uit `GET /v1/technical/backups`.'],
  restore: ['het nummer van de keer terugzetten', 'rst_4', 'Uit het antwoord op het starten van het terugzetten.'],
  refresh: ['het nummer van de keer vullen', 'rfr_3', 'Uit het antwoord op het starten, of uit de lijst.'],
  questionInt: ['het nummer van de vraag', 'qst_2', 'hkh-server geeft het mee in de opdracht aan de container van de AI.']
};

// ---------- uitleg bij de velden. Eerst wat overal hetzelfde betekent, daarna per soort ding.
const G = {
  id: 'het nummer van dit ding; het voorvoegsel zegt wat het is',
  items: 'de lijst zelf',
  next: 'de aanwijzer voor de volgende bladzijde, of `null` als dit de laatste is',
  version: 'telt op bij elke keer opslaan; meesturen bij het opslaan, zodat twee mensen elkaar niet overschrijven',
  updatedAt: 'wanneer het voor het laatst is opgeslagen',
  updatedBy: 'de naam van wie het voor het laatst opsloeg',
  createdAt: 'wanneer het is gemaakt',
  startedAt: 'wanneer het begon; `null` als het nog niet is begonnen',
  finishedAt: 'wanneer het klaar was; `null` zolang het loopt',
  error: 'als het mislukte: wat er misging, in gewone woorden; anders `null`',
  by: 'de naam van wie het deed; `null` als het vanzelf ging',
  at: 'het tijdstip',
  trigger: 'hoe het is gestart: `editor` of `admin` (door een mens, in het beheer) of `schedule` (vanzelf, op het vaste tijdstip)'
};
const T = {
  user: {
    id: 'het nummer van het account', name: 'de naam, zoals Google die geeft; voor redacteuren zoals ingevuld in Redacteuren', email: 'het Google-adres waarmee wordt ingelogd',
    role: '`visitor` (bezoeker), `staff` (medewerker van de HKH), `editor` (redacteur) of `technical` (technisch beheerder)',
    permissions: 'de rechten in het beheer: `news`, `activities`, `messages`, `monitor`. Leeg bij een bezoeker; een technisch beheerder heeft ze altijd alle zeven',
    notifyByEmail: 'of deze persoon een e-mail krijgt bij een nieuw bericht of een nieuwe aanmelding als lid; werkt alleen met het recht `messages`',
    lastLoginAt: 'de laatste keer inloggen; `null` als de persoon nog nooit heeft ingelogd'
  },
  archiveItem: {
    collection: 'de naam van de collectie, bijvoorbeeld `beeldbank`', number: 'het nummer van het stuk binnen de collectie, zoals in ZCBS',
    title: 'de titel van het stuk', date: 'de datering zoals die in ZCBS staat, als tekst; kan ook “ca. 1930” zijn', description: 'de beschrijving uit ZCBS',
    snippet: 'een fragment uit het stuk, met `<em>` om de gevonden woorden; verder zonder opmaak',
    thumbnailUrl: 'het adres van de miniatuur op de hosting, of `null` als het stuk geen afbeelding heeft',
    fields: 'de overige gegevens van het stuk, in de volgorde waarin ze getoond worden', 'fields[].label': 'de naam van het gegeven, zoals in ZCBS', 'fields[].value': 'de inhoud',
    images: 'de afbeeldingen bij het stuk; leeg als er geen zijn', 'images[].small': 'het adres van de kleine afbeelding op de hosting', 'images[].large': 'het adres van de grote afbeelding op de hosting',
    pdfUrl: 'het adres van de pdf op de hosting, of `null`',
    public: '`false` bij een nummer van Heemskring dat nog niet vrij is; de AI mag het lezen, een bezoeker kan het niet openen',
    parts: 'in hoeveel delen de tekst is op te vragen; 0 als het stuk geen tekst heeft'
  },
  question: {
    id: 'het nummer van de vraag', text: 'de vraag, zoals gesteld', askedAt: 'wanneer de vraag is gesteld',
    status: '`queued` (wacht op zijn beurt), `running` (de AI is bezig), `answered`, `cancelled` (afgebroken) of `failed` (mislukt)',
    progress: 'alleen bij `running`: in gewone woorden wat de AI nu doet, bijvoorbeeld “Zoekt in de beeldbank…”; anders `null`',
    error: 'alleen bij `failed`: wat er misging, in gewone woorden; anders `null`',
    answer: 'het antwoord; `null` zolang de vraag niet is beantwoord',
    'answer.id': 'het nummer van het antwoord; nodig om de bronnen op te vragen of het antwoord te delen', 'answer.text': 'het antwoord, als Markdown',
    'answer.sources': 'de stukken waarop het antwoord steunt, voor zover ze openbaar zijn of genoemd mogen worden',
    'sources[].collection': 'de collectie van het stuk', 'sources[].number': 'het nummer van het stuk', 'sources[].title': 'de titel van het stuk', 'sources[].date': 'de datering van het stuk',
    'sources[].public': '`true` als iedereen het stuk kan openen; `false` bij een nummer van Heemskring dat nog niet vrij is: openen kan dan alleen een medewerker',
    'answer.notPublicSources': 'het aantal gebruikte bronnen dat niet getoond wordt'
  },
  conversation: { id: 'het nummer van het gesprek; lang en niet te raden, want wie het kent kan het gesprek lezen', createdAt: 'wanneer het gesprek begon', questions: 'de vragen van het gesprek, oudste eerst' },
  page: {
    id: 'de vaste naam van de pagina', title: 'de titel van de pagina', path: 'het adres van de pagina op de site',
    status: '`published` (gelijk aan de site), `changed` (opgeslagen, maar nog niet op de site) of `draft` (nog nooit gepubliceerd)',
    readyToPublish: 'of de redacteur de wijziging heeft klaargezet om te publiceren',
    content: 'de inhoud van de pagina; welke velden erin staan, verschilt per pagina en staat in `contentFields`',
    'content.intro': 'de inleiding, als Markdown', 'content.openingHours': 'de openingstijden, als gewone tekst', 'content.address': 'het bezoekadres', 'content.phone': 'het telefoonnummer',
    'content.heroMediaId': 'het nummer van de grote foto bovenaan; de beschrijving van de foto staat bij de foto zelf',
    contentFields: 'welke velden deze pagina heeft; het beheer bouwt hiermee het formulier op',
    'contentFields[].name': 'de naam van het veld in `content`', 'contentFields[].label': 'wat er in het beheer boven het veld staat',
    'contentFields[].kind': '`text` (één regel), `markdown` (tekst met opmaak en foto\'s), `image` (het nummer van een foto) of `document` (het nummer van een pdf)',
    'contentFields[].required': 'of het veld ingevuld moet zijn'
  },
  news: {
    id: 'het nummer van het bericht', title: 'de kop', date: 'de datum die bij het bericht staat; bepaalt ook de volgorde',
    kind: '`news` (een gewoon bericht) of `newsletter` (een nieuwsbrief, met een pdf)', intro: 'de inleiding: één alinea, gewone tekst; staat ook in de lijst met berichten',
    body: 'de tekst, als Markdown. Een foto in de tekst is `![beschrijving](media:med_92)`, met het nummer van een geüploade foto',
    mediaId: 'het nummer van de foto bovenaan het bericht en in de lijst, of `null`', documentId: 'bij een nieuwsbrief: het nummer van de pdf; anders `null`',
    showOnHome: 'of het bericht ook op de homepage staat', readyToPublish: 'of het bericht klaarstaat om te publiceren',
    status: '`draft` (nog nooit gepubliceerd), `changed` (staat op de site, maar is daarna gewijzigd), `published` (gelijk aan de site) of `deleted` (verwijderd; verdwijnt van de site bij de volgende publicatie)',
    url: 'het adres van het bericht op de site; `null` zolang het nooit is gepubliceerd'
  },
  activity: {
    id: 'het nummer van de activiteit', title: 'de naam van de activiteit', startsAt: 'het begin', endsAt: 'het einde, of `null`', location: 'waar het is, als gewone tekst',
    intro: 'de korte omschrijving: één alinea, gewone tekst; staat ook in de agenda', body: 'de uitgebreide tekst, als Markdown; foto\'s in de tekst zoals bij nieuws; mag leeg zijn',
    mediaId: 'het nummer van de foto bij de activiteit, of `null`', visibleFrom: 'vanaf welke dag de activiteit op de site staat; `null` voor meteen na publiceren',
    registration: 'de instellingen voor inschrijven', 'registration.enabled': 'of bezoekers zich kunnen inschrijven',
    kind: '`activity` (een gewone activiteit in de agenda) of `exhibition` (een expositie; staat op de pagina Exposities)', 'registration.capacity': 'het aantal plaatsen, geteld in personen; `null` voor geen maximum', 'registration.waitlist': 'of er een wachtlijst is als het vol is',
    'registration.maxPersons': 'voor hoeveel personen één inschrijving ten hoogste mag zijn', 'registration.closesAt': 'tot wanneer inschrijven kan; `null` voor tot het begin',
    readyToPublish: 'of de activiteit klaarstaat om te publiceren',
    cancelled: '`null`, of als de activiteit is afgelast: wanneer, door wie en met welke mededeling',
    counts: 'de tellingen van de inschrijvingen', 'counts.registrations': 'het aantal inschrijvingen met een plaats', 'counts.persons': 'het aantal personen met een plaats; dit telt voor het maximum',
    'counts.waitlisted': 'het aantal inschrijvingen op de wachtlijst', 'counts.cancelled': 'het aantal afgemelde inschrijvingen',
    status: '`draft`, `changed`, `published` of `deleted`; zoals bij nieuws', url: 'het adres van de activiteit op de site; `null` zolang hij nooit is gepubliceerd'
  },
  media: {
    id: 'het nummer van het bestand', kind: '`image` (jpg of png) of `document` (pdf)', fileName: 'de naam waarmee het is geüpload', alt: 'de beschrijving van de foto, voor wie de foto niet kan zien; bij een document de titel',
    bytes: 'de grootte van het geüploade bestand', width: 'de breedte van de foto in beeldpunten; `null` bij een document', height: 'de hoogte in beeldpunten; `null` bij een document',
    focus: 'het punt dat in beeld blijft als de foto wordt bijgesneden; `null` bij een document', 'focus.x': 'van links (0) naar rechts (1)', 'focus.y': 'van boven (0) naar beneden (1)',
    uploadedAt: 'wanneer het is geüpload', uploadedBy: 'de naam van wie het uploadde',
    urls: 'de adressen op de hosting. Ze werken pas nadat het bestand met een publicatie is meegegaan; in het beheer is het bestand te bekijken via `GET /media/{id}/file`',
    'urls.small': 'de foto op 480 beeldpunten breed; `null` bij een document', 'urls.medium': 'de foto op 960 beeldpunten breed; `null` bij een document', 'urls.large': 'de foto op 1600 beeldpunten breed; `null` bij een document',
    'urls.original': 'bij een document: het adres van de pdf; bij een foto `null`, want het origineel gaat niet naar de hosting',
    usedIn: 'waar het bestand wordt gebruikt; leeg als het nergens staat', 'usedIn[].type': '`news` of `activity`', 'usedIn[].id': 'het nummer van het bericht of de activiteit', 'usedIn[].title': 'de titel daarvan'
  },
  registration: {
    id: 'het nummer van de inschrijving', activityId: 'de activiteit waar de inschrijving bij hoort', status: '`registered` (heeft een plaats), `waitlisted` (staat op de wachtlijst) of `cancelled` (afgemeld)',
    name: 'de naam van de inschrijver', email: 'het e-mailadres; hier gaat de bevestiging heen', phone: 'het telefoonnummer, of `null`', persons: 'het aantal personen, de inschrijver meegeteld',
    remark: 'de opmerking van de inschrijver of van de redactie, of `null`', source: '`site` (zelf ingeschreven) of `manual` (door de redactie toegevoegd)', createdAt: 'wanneer de inschrijving is gedaan; bepaalt de volgorde op de wachtlijst',
    waitlistPosition: 'de plaats op de wachtlijst, vanaf 1; `null` als de inschrijving daar niet op staat', cancelledAt: 'wanneer er is afgemeld, of `null`', cancelledBy: '`visitor` (zelf, via de link), `replaced` (vervallen omdat dezelfde persoon met een nieuwe inschrijving een plaats kreeg), de naam van de redacteur, of `null`'
  },
  message: {
    id: 'het nummer van het bericht', kind: '`contact` (het contactformulier) of `membership` (een aanmelding als lid)', status: '`new` (nog niet opgepakt), `in_progress` (iemand is ermee bezig) of `done` (afgehandeld)',
    receivedAt: 'wanneer het is binnengekomen', from: 'de afzender', 'from.name': 'de naam van de afzender', 'from.email': 'het e-mailadres van de afzender',
    subject: 'het onderwerp; bij een aanmelding als lid vult de server “Aanmelding als lid” in', text: 'de tekst van het bericht; bij een aanmelding de opmerking, of `null`',
    application: 'bij een aanmelding als lid: de ingevulde gegevens; bij een contactbericht `null`', handledBy: 'de naam van wie de status het laatst wijzigde, of `null`', handledAt: 'wanneer de status het laatst is gewijzigd, of `null`'
  },
  application: {
    name: 'de naam', address: 'straat en huisnummer', postalCode: 'de postcode', city: 'de woonplaats', email: 'het e-mailadres', phone: 'het telefoonnummer, of `null`',
    kind: '`single` (één persoon) of `family` (gezin)', remark: 'een opmerking, of `null`'
  },
  publication: {
    id: 'het nummer van de publicatie', status: '`running` (bezig), `done` (staat op de site) of `failed` (mislukt; de site is niet of maar deels bijgewerkt)',
    by: 'de naam van wie publiceerde; `null` bij een publicatie die vanzelf ging', trigger: '`editor` (door een mens) of `schedule` (de nachtelijke opbouw van de agenda)',
    items: 'wat er in deze publicatie zat', 'items[].type': '`news` of `activity`', 'items[].id': 'het nummer van het bericht of de activiteit', 'items[].title': 'de titel op het moment van publiceren',
    'items[].change': '`new` (stond nog niet op de site), `changed` of `deleted` (van de site gehaald)',
    upload: 'het sturen naar de hosting dat bij deze publicatie hoorde; `null` zolang het niet is begonnen', 'upload.id': 'het nummer, voor het technische beheer', 'upload.files': 'hoeveel bestanden er zijn gestuurd', 'upload.seconds': 'hoe lang het sturen duurde'
  },
  container: {
    name: 'de vaste naam: `hkh-server-production`, `hkh-server-test`, `database-production`, `database-test`, `tunnel`, `assistant` of `updater`', label: 'de naam in gewone woorden',
    running: 'of de container nu draait', version: 'de versie die nu draait', since: 'sinds wanneer deze versie draait', availableVersion: 'de nieuwste versie die klaarstaat, of `null` als de container bij is',
    lastUpdate: 'de laatste keer bijwerken, of `null`', 'lastUpdate.id': 'het nummer van die update', 'lastUpdate.status': '`running`, `succeeded`, `rolled_back` of `failed`'
  },
  update: {
    id: 'het nummer van de update', container: 'de container die is bijgewerkt', from: 'de versie ervoor', to: 'de gevraagde versie', by: 'de naam van wie de update startte',
    status: '`running`, `succeeded`, `rolled_back` (de nieuwe versie werd niet gezond; de vorige draait weer) of `failed` (ook terugzetten lukte niet)',
    downtimeSeconds: 'hoe lang de container weg was; `null` zolang de update loopt', log: 'de stappen tot nu toe, in gewone woorden'
  },
  upload: {
    id: 'het nummer van deze keer sturen', status: '`scheduled` (ingepland), `running`, `done` of `failed`', mode: '`changed` (alleen wat verschilt van de vorige keer) of `all` (alles opnieuw)',
    maintenancePage: 'of bezoekers tijdens het sturen “De site is in onderhoud” zien', scheduledAt: 'het ingeplande tijdstip; `null` als het meteen ging',
    reason: 'waarom er is gestuurd: een publicatie, of een handeling in het technische beheer', by: 'de naam van wie het startte; `null` als het vanzelf ging',
    files: 'de tellingen; `null` zolang het niet is begonnen', 'files.uploaded': 'het aantal gestuurde bestanden', 'files.deleted': 'het aantal bestanden dat van de hosting is gehaald', 'files.unchanged': 'het aantal dat gelijk was en dus niet is gestuurd'
  },
  archiveImport: {
    id: 'het nummer van deze keer inlezen', status: '`running`, `done`, `stopped` (door de beheerder gestopt) of `failed`', mode: '`changes` (alleen de bestanden die zijn gewijzigd) of `full` (alles opnieuw)',
    collection: 'de collectie die is ingelezen; `null` voor alle', progress: 'alleen bij `running`: hoever het is; anders `null`', 'progress.collection': 'de collectie die nu wordt ingelezen',
    'progress.done': 'het aantal verwerkte stukken van die collectie', 'progress.total': 'het aantal stukken van die collectie',
    result: 'na afloop: de tellingen; `null` zolang het loopt', 'result.added': 'het aantal nieuwe stukken', 'result.changed': 'het aantal gewijzigde stukken', 'result.removed': 'het aantal stukken dat in ZCBS niet meer bestaat'
  },
  command: {
    id: 'het nummer van de opdracht', command: '`UPDATE` (bijwerken naar een build), `SEND_LOGS` (de logbestanden insturen) of `SEND_SETTINGS` (de instellingen opnieuw melden)',
    arguments: 'wat de opdracht nodig heeft; bij `UPDATE` de build, bij de andere twee leeg', 'arguments.build': 'het nummer van de build waarnaar hkh-workflow moet bijwerken',
    createdBy: 'de naam van wie de opdracht klaarzette', createdAt: 'wanneer de opdracht is klaargezet',
    status: '`pending` (wacht op ophalen), `fetched` (opgehaald, wordt uitgevoerd), `done` of `failed`', fetchedAt: 'wanneer hkh-workflow de opdracht ophaalde, of `null`',
    result: 'na afloop: wat hkh-workflow meldde; `null` zolang die melding er niet is', 'result.success': 'of het is gelukt', 'result.message': 'de toelichting van hkh-workflow'
  },
  fileRequest: {
    id: 'het nummer van het verzoek', status: '`pending` (wacht op hkh-workflow), `arrived` (alles is binnen) of `failed`', requestedBy: 'de naam van wie het vroeg', requestedAt: 'wanneer het is gevraagd',
    paths: 'de gevraagde bestanden, als pad binnen de werkmap van hkh-workflow; leeg bij een maplijst', listing: 'de map waarvan de lijst is gevraagd, of `null`',
    files: 'wat er is binnengekomen', 'files[].name': 'de naam van het bestand', 'files[].bytes': 'de grootte'
  },
  run: {
    id: 'het nummer van de doorloop, gemaakt door hkh-workflow', user: 'de gebruiker van hkh-workflow die de doorloop deed', computer: 'de werkplek waar het gebeurde', collection: 'de collectie in ZCBS',
    files: 'het aantal bestanden in de doorloop', phase: 'de stap waarin de doorloop nu is, in gewone woorden', status: '`running`, `succeeded` of `failed`',
    fileNames: 'de namen van de bestanden', settings: 'de instellingen van de doorloop, zonder wachtwoorden', 'settings.firstNumber': 'het eerste nummer dat in ZCBS is uitgegeven',
    steps: 'de stappen, in volgorde', 'steps[].name': 'de naam van de stap', 'steps[].status': '`running`, `succeeded` of `failed`', 'steps[].startedAt': 'het begin van de stap', 'steps[].finishedAt': 'het einde van de stap, of `null`',
    'steps[].output': 'de uitvoer van het programma van ZCBS, of `null` zolang de stap loopt'
  },
  backup: {
    id: 'het nummer van de back-up; de datum zit erin', status: '`running`, `done` of `failed`', bytes: 'de grootte; `null` zolang hij loopt',
    contains: 'wat erin zit: de database van productie, de database van test, en de map met geüploade foto\'s en documenten',
    onDisk: 'of de back-up op de netwerkschijf van de andere server staat', onHosting: 'of er ook een versleutelde kopie op de hosting staat; dat is één keer per week zo'
  },
  restore: {
    id: 'het nummer van deze keer terugzetten', backupId: 'de back-up die wordt teruggezet', target: '`test` of `production`: de omgeving die wordt overschreven',
    status: '`running`, `done` of `failed`', by: 'de naam van wie het startte'
  },
  refresh: {
    id: 'het nummer van deze keer vullen', status: '`running`, `done` of `failed`', by: 'de naam van wie het startte',
    
  },
  assistantSettings: {
    model: '`large` (het beste model) of `small` (sneller en zuiniger)', concurrent: 'hoeveel vragen er tegelijk mogen lopen; de rest wacht', maxSeconds: 'na hoeveel seconden een vraag wordt afgebroken',
    perAddressPerQuarter: 'hoeveel vragen er per kwartier van één internetadres mogen komen; bedoeld tegen robots, niet als grens voor gewone bezoekers',
    shortAnswerFirst: 'of de AI eerst een kort antwoord geeft en daarna de toelichting',
    unpublishedHeemskring: 'wat de AI voor een gewone bezoeker mag met nummers van Heemskring die nog niet vrij zijn (voor een medewerker mag de AI ze altijd vrij gebruiken): `off` (niet gebruiken), `find_only` (gebruiken om iets te vinden en kort te noemen, niet citeren) of `free` (vrij gebruiken)',
    enabledForVisitors: '`false` zet de vraagbaak uit voor bezoekers'
  }
};

const APIS = [];
