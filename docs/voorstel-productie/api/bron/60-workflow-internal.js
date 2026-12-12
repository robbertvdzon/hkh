APIS.push({ id: 'workflow', name: 'Workflow', base: '/v1/workflow', color: 'n',
  who: 'Het programma hkh-workflow, op de bestaande server van de HKH.',
  access: 'De eigen sleutel van het programma, als `Authorization: Bearer …`. Geen inlog van een persoon. Vanuit een browser niet aan te roepen.',
  does: 'Melden wat er gebeurt, en ophalen wat er voor hem klaarstaat.',
  doesnt: 'Iets teruglezen van wat het heeft gemeld; dat kan alleen de technisch beheerder, via de Techniek-API. Iets met de site, het archief of bezoekers.',
  how: [
    { h: 'hkh-workflow belt altijd zelf', p: [
      'hkh-workflow is het programma waarmee medewerkers van de HKH bestanden in ZCBS zetten. Het draait als Windows-service op de bestaande server van de HKH. Dit is de enige plek waar het met `hkh-server` praat.',
      'De verbinding gaat één kant op: hkh-workflow roept de server aan, nooit andersom. Op de server van de HKH hoeft daardoor geen poort open. Wil de beheerder iets van hkh-workflow, dan zet hij een opdracht klaar en wacht tot die wordt opgehaald.',
      'Is de server niet bereikbaar, dan gaat het werk op de werkplek gewoon door. hkh-workflow bewaart de meldingen en stuurt ze later alsnog.'
    ] },
    { h: 'Een ronde, ongeveer elke minuut', steps: [
      'Logregels insturen die er sinds de vorige ronde bij zijn gekomen (`POST /log-lines`).',
      'Kijken of er opdrachten klaarstaan (`GET /commands`). Zo ja: melden dat de opdracht is begonnen, hem uitvoeren, en de afloop melden (`PUT /commands/{id}/result`).',
      'Kijken of er bestanden zijn opgevraagd (`GET /file-requests`). Zo ja: elk bestand insturen en het verzoek afsluiten.'
    ], p: ['Daarnaast meldt hkh-workflow direct, buiten de ronde om: wie het is bij het starten, elke inlogpoging, en elke stap van een doorloop.'] },
    { h: 'Een melding mag twee keer aankomen', p: [
      'Een melding kan verloren gaan, of juist dubbel aankomen als hkh-workflow na een haperende verbinding opnieuw stuurt. Elke melding is daarom zo gemaakt dat nog een keer sturen hetzelfde oplevert: een doorloop wordt steeds in zijn geheel gestuurd onder zijn eigen nummer, en een inlogpoging en een pakket logregels dragen een nummer dat hkh-workflow zelf maakt.'
    ] },
    { h: 'De sleutel', p: [
      'hkh-workflow heeft één sleutel per omgeving. Hij staat in de instellingen van hkh-workflow en, als vingerafdruk, in de instellingen van de server. Met de sleutel kan alleen deze API worden aangeroepen; hij geeft geen toegang tot het beheer.',
      'Er gaan nooit wachtwoorden over deze verbinding: niet van gebruikers van hkh-workflow, niet van ZCBS, niet van ftp. hkh-workflow haalt ze uit de instellingen voordat het iets meldt.'
    ] }
  ],
  sections: [{ title: 'Melden', eps: [
    { m: 'PUT', p: '/installation', t: 'Zeggen wie ik ben', status: 204,
      f: ['hkh-workflow meldt bij het starten, en na elke wijziging van zijn instellingen, op welke computer het draait, welke build, en met welke instellingen. Het technische beheer toont dit op het scherm hkh-workflow.',
          'Ook het antwoord op de opdracht `SEND_SETTINGS`: hkh-workflow roept dan dit adres opnieuw aan.'],
      tech: ['Vervangt de ene rij in `workflow_installation`.', 'Elke aanroep van deze API, welke ook, zet daarnaast het tijdstip “laatst gezien”. Daaraan ziet de server of hkh-workflow nog leeft.',
             'De server haalt velden waarvan de naam op een wachtwoord of sleutel wijst alsnog weg, voor het geval hkh-workflow er een heeft laten staan.'],
      body: { computer: 'server-1', version: '214', startedAt: '2027-03-12T00:00:30+01:00', settings: { workFolder: '\\\\server-1\\werkmap', collections: ['archief'] } },
      bodyF: { computer: 'de naam van de computer waarop hkh-workflow draait', version: 'de build die draait', startedAt: 'sinds wanneer het programma draait',
               settings: 'de instellingen, zonder wachtwoorden; de server bewaart ze zoals ze komen en legt de velden niet vast', 'settings.workFolder': 'de werkmap', 'settings.collections': 'de collecties van ZCBS waarmee wordt gewerkt' },
      codes: [C.none, C.unauth, C.invalid] },
    { m: 'PUT', p: '/runs/{id}', t: 'De hele stand van een doorloop', pp: { id: 'runWf' }, types: ['run'], status: 204, no404: true,
      f: ['Een doorloop is één keer bestanden in ZCBS zetten. hkh-workflow stuurt bij het begin, na elke stap en aan het eind de volledige stand opnieuw, steeds onder hetzelfde nummer.',
          'Daardoor maakt het niet uit als een melding verloren gaat: de volgende bevat alles. De laatste melding heeft de status `succeeded` of `failed`.'],
      tech: ['Maakt of vervangt de rij in `workflow_runs` met dit nummer. De stappen worden als één geheel bewaard.', 'Een melding die ouder is dan wat er al staat (minder stappen, of een eerdere stap), wordt genegeerd. Zo kan een vertraagde melding een nieuwere niet overschrijven.',
             'De uitvoer per stap wordt afgekapt op 100.000 tekens.'],
      body: { startedAt: run.startedAt, finishedAt: null, user: 'gebruiker A', computer: 'werkplek-2', collection: 'archief', fileNames: ['scan-0412.pdf', 'scan-0413.pdf'], phase: 'records aanmaken', status: 'running', settings: { firstNumber: 1711 }, steps: runSteps },
      opt: ['finishedAt', 'settings'], codes: [C.none, C.unauth, C.invalid] },
    { m: 'POST', p: '/logins', t: 'Een inlogpoging melden', status: 204,
      f: ['Elke keer dat iemand in hkh-workflow inlogt of dat probeert. Zo is na te gaan wie wanneer met ZCBS werkte, en valt een reeks mislukte pogingen op.', 'Het wachtwoord gaat niet mee, ook niet bij een mislukte poging.'],
      tech: ['Schrijft een rij in `workflow_logins`.', 'Bestaat er al een rij met dit nummer, dan gebeurt er niets: de melding was dan dubbel.'],
      body: { id: '0b7e2c4a-91d3-4f8e-a6b5-3c2d1e0f9a87', at: '2027-03-12T11:00:00+01:00', user: 'gebruiker A', computer: 'werkplek-2', success: true },
      bodyF: { id: 'een nummer dat hkh-workflow zelf maakt (een UUID), zodat een dubbele melding wordt herkend', at: 'het tijdstip van de poging, op de werkplek', user: 'de gebruikersnaam in hkh-workflow', computer: 'de werkplek', success: 'of het inloggen lukte' },
      codes: [C.none, C.unauth, C.invalid] },
    { m: 'POST', p: '/log-lines', t: 'Logregels melden, een aantal tegelijk', status: 204,
      f: ['Bij elke ronde stuurt hkh-workflow de regels van zijn logboek die er sinds de vorige keer bij zijn gekomen. Ten hoogste duizend regels per keer; zijn het er meer, dan volgt de rest in de volgende aanroep.'],
      tech: ['Schrijft de regels in `workflow_log_lines`.', 'Een pakket met een nummer dat al is gezien, wordt in zijn geheel overgeslagen.', 'Een regel wordt afgekapt op 4.000 tekens.'],
      body: { batchId: '5d2f8a1c-7b3e-4c9d-8e6f-1a0b2c3d4e5f', lines: [{ at: '2027-03-12T11:18:04+01:00', level: 'info', message: 'images.exe gestart voor 24 bestanden' }] },
      bodyF: { batchId: 'een nummer dat hkh-workflow zelf maakt voor dit pakket (een UUID)', lines: 'de regels, in volgorde', 'lines[].at': 'het tijdstip op de werkplek', 'lines[].level': '`info`, `warning` of `error`', 'lines[].message': 'de regel' },
      codes: [C.none, C.unauth, C.invalid, [413, 'meer dan duizend regels in één keer']] }
  ] }, { title: 'Ophalen', eps: [
    { m: 'GET', p: '/commands', t: 'De opdrachten die klaarstaan', types: ['command'],
      f: ['De opdrachten die de technisch beheerder heeft klaargezet en die nog niet zijn begonnen, de oudste eerst. Meestal is de lijst leeg.', 'Ophalen verandert niets. Een opdracht staat hier tot hkh-workflow meldt dat hij is begonnen.'],
      tech: ['Leest `workflow_commands` met de status `pending`.'],
      res: { items: [{ id: 'cmd_19', command: 'UPDATE', arguments: { build: '216' }, createdAt: '2027-03-12T11:25:00+01:00' }] }, codes: [C.ok, C.unauth] },
    { m: 'PUT', p: '/commands/{id}/result', t: 'De stand of de afloop van een opdracht', pp: { id: 'commandWf' }, status: 204,
      f: ['hkh-workflow roept dit twee keer aan per opdracht: eerst met `started`, vlak voordat het de opdracht uitvoert, en daarna met `done` of `failed`.',
          'De eerste melding is er voor de opdracht `UPDATE`: daarbij herstart hkh-workflow. Zonder die melding zou het de opdracht na het herstarten opnieuw ophalen en opnieuw uitvoeren.'],
      tech: ['Werkt de rij in `workflow_commands` bij: `started` wordt de status `fetched`, met het tijdstip; `done` en `failed` sluiten de opdracht af met de toelichting.', 'Nog een keer dezelfde melding sturen verandert niets.'],
      body: { status: 'done', message: 'bijgewerkt naar build 216' }, opt: ['message'], bodyF: { status: '`started`, `done` of `failed`', message: 'een toelichting voor de beheerder; bij `failed` wat er misging' },
      codes: [C.none, C.unauth, C.invalid, C.notfound, [409, 'de opdracht was al afgesloten of ingetrokken']] },
    { m: 'GET', p: '/file-requests', t: 'Welke bestanden zijn opgevraagd', types: ['fileRequest'],
      f: ['De verzoeken van de technisch beheerder die nog niet zijn afgehandeld. Per verzoek óf een lijst bestanden, óf één map waarvan de lijst wordt gevraagd.'],
      tech: ['Leest `workflow_file_requests` met de status `pending`.'],
      res: { items: [{ id: 'frq_8', paths: ['werkmap/gebruiker-a/archief/sessie.json'], listing: null }] }, codes: [C.ok, C.unauth] },
    { m: 'PUT', p: '/file-requests/{id}/files/{name}', t: 'Een opgevraagd bestand insturen', pp: { id: 'fileRequestWf', name: 'fileNameWf' }, status: 204,
      f: ['Eén aanroep per bestand, met het bestand zelf als inhoud. Een maplijst komt als tekstbestand met de naam `listing.txt`.', 'hkh-workflow stuurt alleen bestanden binnen zijn eigen werkmap. Een verzoek om iets daarbuiten sluit het af als mislukt.'],
      tech: ['Bewaart het bestand in de map met ingestuurde bestanden op de server, onder het nummer van het verzoek, en zet de naam en de grootte bij het verzoek.', 'De naam mag geen map bevatten. Nog een keer hetzelfde bestand sturen vervangt het eerdere.'],
      bodyText: '(het bestand zelf, als application/octet-stream)', bodyRows: [['(inhoud)', 'bestand', 'ja', 'het bestand zelf; ten hoogste 50 MB']],
      codes: [C.none, C.unauth, C.notfound, [409, 'het verzoek is al afgesloten'], [413, 'het bestand is groter dan 50 MB']] },
    { m: 'PUT', p: '/file-requests/{id}/result', t: 'Een verzoek om bestanden afsluiten', pp: { id: 'fileRequestWf' }, status: 204,
      f: ['hkh-workflow meldt dat alle bestanden zijn ingestuurd, of dat het niet lukte en waarom: het bestand bestaat niet, of het ligt buiten de werkmap.'],
      tech: ['Zet het verzoek in `workflow_file_requests` op `arrived` of `failed`, met de toelichting.'],
      body: { success: true, message: null }, opt: ['message'], bodyF: { success: 'of alle bestanden zijn ingestuurd', message: 'bij mislukken: de reden' },
      codes: [C.none, C.unauth, C.invalid, C.notfound] }
  ] }] });

APIS.push({ id: 'internal', name: 'Intern', base: '/v1/internal', color: 'n',
  who: 'De andere containers op de Windows-server: de AI en de bijwerker.',
  access: 'Alleen binnen de server, met een sleutel per container. De tunnel geeft deze API niet door; van buiten bestaat hij niet.',
  does: 'De AI in het archief laten zoeken en lezen, en de voortgang en het antwoord aannemen. Logregels van de andere containers aannemen.',
  doesnt: 'Van buiten bereikbaar zijn. Iets anders tonen dan het archief: geen inschrijvingen, geen accounts, geen berichten.',
  how: [
    { h: 'Waarom de AI een eigen API heeft', p: [
      'De AI draait in een eigen container en kan niet bij de database. Alles wat hij van het archief weet, vraagt hij hier op. Wat deze API niet teruggeeft, kan dus ook niet in een antwoord terechtkomen. Dat is de plek waar de regel voor niet-gepubliceerde stukken wordt afgedwongen.',
      'De container van de AI kan verder alleen bij de aanbieder van de AI. Hij kan niet het internet op en niet bij de andere containers.'
    ] },
    { h: 'Een vraag, van de kant van de AI', steps: [
      '`hkh-server` geeft de container van de AI een opdracht: het nummer van de vraag, de vraag, het eerdere gesprek en de regels. Dat is een aanroep van de server naar de AI, en hoort dus niet bij deze API.',
      'De AI zoekt in het archief (`GET /archive/items`), leest de stukken die ertoe doen (`GET …/text`), en meldt tussendoor wat hij doet (`PUT …/progress`).',
      'De AI levert het antwoord in, met de bronnen (`PUT …/answer`), of meldt dat het niet lukte (`PUT …/failure`).',
      'Krijgt de AI op een van zijn aanroepen 409, dan is de vraag afgebroken en stopt hij.'
    ] },
    { h: 'Wat de AI van een niet-gepubliceerd stuk ziet', p: [
      'Een niet-gepubliceerd stuk dat geen Heemskring is, bestaat hier niet: zoeken vindt het niet en opvragen geeft 404.',
      'Voor een nummer van Heemskring dat nog niet vrij is, hangt het af van wie de vraag stelde. Kwam de vraag van een medewerker, dan krijgt de AI het hele stuk, met de tekst, en mag hij eruit citeren. Kwam de vraag van een gewone bezoeker, dan bepaalt de instelling van de technisch beheerder wat de AI krijgt. Bij `off`: niets, zoals elk ander niet-gepubliceerd stuk. Bij `find_only`: de AI vindt het stuk en krijgt de titel, de datering en een korte samenvatting, maar niet de tekst. Bij `free`: ook de tekst.',
      'Bij `find_only` kan de AI de tekst dus niet citeren, ook niet als een bezoeker daar gericht om vraagt: hij heeft hem nooit gekregen.',
      'De AI stuurt bij elke aanroep het nummer mee van de vraag waar hij aan werkt. De server kijkt daarmee zelf na of de vraag van een medewerker kwam; de AI kan dat niet opgeven of veranderen.'
    ] },
    { h: 'Sleutels', p: [
      'De AI en de bijwerker hebben elk een eigen sleutel. Met de sleutel van de AI zijn alleen de adressen voor het archief, de vragen en de logregels te gebruiken; met die van de bijwerker alleen de logregels.',
      'Test en productie delen de container van de AI. In de opdracht staat bij welke omgeving de vraag hoort; de AI roept daarna de Interne API van die omgeving aan.'
    ] }
  ],
  sections: [{ title: 'Het archief, voor de AI', eps: [
    { m: 'GET', p: '/archive/items', t: 'Zoeken in het archief', types: ['archiveItem'],
      f: ['Dezelfde zoekmachine als voor bezoekers, met de ruimere regel: nummers van Heemskring die nog niet vrij zijn, doen mee als de instelling dat toelaat. Ze krijgen `public` = `false` mee.', 'Anders dan bij bezoekers hoeven niet alle woorden voor te komen; de best passende stukken staan bovenaan.'],
      tech: ['Zoekt in `archive_items` met de zoekindex van PostgreSQL.', 'De voorwaarde is hier: gepubliceerd, of Heemskring terwijl de vraag van een medewerker kwam of de instelling niet `off` is. Of de vraag van een medewerker kwam, leest de server uit `questions` bij het meegestuurde nummer. Die voorwaarde staat in de code van deze API en is niet met een parameter te veranderen.', 'Het fragment bij een Heemskring-stuk komt bij `find_only` uit de samenvatting, niet uit de tekst.'],
      q: [{ name: 'question', desc: 'het nummer van de vraag of de taak waar de AI aan werkt; verplicht' }, { name: 'q', desc: 'de zoekwoorden; verplicht' }, { name: 'collection', desc: 'beperken tot één collectie' }, { name: 'from', desc: 'vanaf dit jaar' }, { name: 'to', desc: 'tot en met dit jaar' }, { name: 'limit', desc: 'het aantal uitkomsten; standaard 20, ten hoogste 50' }],
      res: { items: [{ collection: 'artikelen', number: 318, title: 'Honderd jaar veiling', date: '2011', snippet: '… werd in 1911 opgericht …', public: true, parts: 4 }] }, codes: [C.ok, C.unauth, C.bad] },
    { m: 'GET', p: '/archive/items/{collection}/{number}', t: 'Eén stuk, zonder de tekst', pp: { collection: 'collection', number: 'number' }, types: ['archiveItem'],
      f: ['De gegevens van het stuk, met de samenvatting en de trefwoorden als die er zijn. De tekst komt apart, in delen, zodat de AI alleen leest wat nodig is.'],
      tech: ['Leest één rij uit `archive_items`.', 'Dezelfde voorwaarde als bij zoeken; wat de AI niet mag zien, geeft 404.'],
      q: [{ name: 'question', desc: 'het nummer van de vraag of de taak waar de AI aan werkt; verplicht' }],
      res: Object.assign({}, itemFull, { summary: null, keywords: [], public: true, parts: 1 }),
      resF: { summary: 'de samenvatting die de AI eerder van dit stuk maakte; `null` bij korte stukken en als hij er nog niet is', keywords: 'de trefwoorden die de AI eerder bij dit stuk maakte' },
      codes: [C.ok, C.unauth, [404, 'bestaat niet, of bestaat voor de AI niet']] },
    { m: 'GET', p: '/archive/items/{collection}/{number}/text', t: 'De tekst van een stuk, in delen', pp: { collection: 'collection', number: 'number' },
      f: ['Lange stukken zijn in delen van ongeveer drie bladzijden geknipt. De AI vraagt de delen op die hij nodig heeft.', 'Voor een nummer van Heemskring dat nog niet vrij is, geeft dit adres een gewone bezoeker bij de instelling `find_only` geen tekst. Bij een vraag van een medewerker, en bij het maken van een samenvatting, wel.'],
      tech: ['Leest één rij uit `archive_text_parts`.', 'De delen worden bij het inlezen van het archief gemaakt, op de grens van een alinea.'],
      q: [{ name: 'question', desc: 'het nummer van de vraag of de taak waar de AI aan werkt; verplicht' }, { name: 'part', desc: 'het deel, vanaf 1; standaard 1' }],
      res: { collection: 'artikelen', number: 318, part: 1, parts: 4, text: 'De veiling van Heemskerk werd in 1911 opgericht door …' },
      resF: { collection: 'de collectie', number: 'het nummer van het stuk', part: 'het deel dat dit is', parts: 'hoeveel delen er zijn', text: 'de tekst van dit deel, zonder opmaak' },
      codes: [C.ok, C.unauth, [403, 'een nummer van Heemskring dat nog niet vrij is, bij een vraag van een gewone bezoeker en de instelling `find_only` (code `not_public_yet`)'], [404, 'het stuk of het deel bestaat niet, of bestaat voor de AI niet']] },
    { m: 'PUT', p: '/archive/items/{collection}/{number}/summary', t: 'De samenvatting en trefwoorden van een lang stuk inleveren', pp: { collection: 'collection', number: 'number' }, status: 204,
      f: ['Los van vragen van bezoekers maakt de AI \'s nachts van nieuwe lange stukken een samenvatting en trefwoorden. Daarmee worden die stukken beter gevonden. Hier levert hij het resultaat in.',
          'De uitkomsten over de ruim vijfduizend lange stukken uit het proefmodel worden bij de overgang één keer overgenomen; dit adres is voor wat er daarna bij komt.'],
      tech: ['De server geeft de opdracht zelf, \'s nachts, voor alle stukken die wachten. Er is geen grens aan het aantal; het verbruik is te volgen in het technische beheer.', 'Zet de samenvatting en de trefwoorden in `archive_items` en werkt de zoekindex bij.',
             'Voor een niet-gepubliceerd stuk dat geen Heemskring is, wordt geen opdracht gegeven; inleveren geeft dan 404.'],
      body: { summary: 'Het artikel beschrijft de oprichting van de veiling in 1911 en de eerste jaren …', keywords: ['veiling', 'tuinbouw', 'aardbeien'] },
      bodyF: { summary: 'de samenvatting; ten hoogste 2.000 tekens', keywords: 'ten hoogste twintig trefwoorden' }, codes: [C.none, C.unauth, C.invalid, C.notfound] }
  ] }, { title: 'Voortgang en antwoord', eps: [
    { m: 'PUT', p: '/assistant/questions/{id}/progress', t: 'Wat de AI nu doet', pp: { id: 'questionInt' }, status: 204,
      f: ['De bezoeker die wacht, ziet deze tekst. De AI meldt het bij elke nieuwe stap, bijvoorbeeld bij het begin van een zoekopdracht.', 'Is de vraag intussen afgebroken, dan is het antwoord 409 en stopt de AI.'],
      tech: ['Zet de tekst in `questions`. Alleen de laatste wordt bewaard.', 'De tekst wordt als gewone tekst behandeld en afgekapt op 200 tekens.'],
      body: { text: 'Zoekt in de beeldbank…' }, bodyF: { text: 'één korte zin, in het Nederlands' },
      codes: [C.none, C.unauth, C.invalid, [409, 'de vraag is afgebroken of al klaar; de AI moet stoppen'], C.notfound] },
    { m: 'PUT', p: '/assistant/questions/{id}/answer', t: 'Het antwoord, met de bronnen', pp: { id: 'questionInt' }, status: 204,
      f: ['De AI levert het antwoord in. De vraag krijgt de status `answered`.', 'Elke bron moet een stuk zijn dat de AI via deze API heeft kunnen zien. De server controleert dat opnieuw en vertrouwt niet op wat de AI opgeeft.'],
      tech: ['Schrijft in één transactie een rij in `answers`, de bronnen in `answer_sources`, en zet de vraag op `answered`.', 'Per bron zoekt de server het stuk op en bepaalt zelf of het openbaar is. Een bron die niet bestaat of die de AI niet had mogen zien, wordt weggelaten en in `log_events` gemeld.',
             'Het antwoord wordt als Markdown bewaard; bij het tonen staat de site alleen opmaak toe, geen HTML.'],
      body: { text: 'De veiling werd opgericht in **1911** …', sources: [{ collection: 'artikelen', number: 318, quote: '… werd in 1911 opgericht door …' }] },
      bodyF: { text: 'het antwoord, als Markdown; ten hoogste 20.000 tekens', sources: 'de stukken waarop het antwoord steunt; mag leeg zijn', 'sources[].collection': 'de collectie van het stuk', 'sources[].number': 'het nummer van het stuk', 'sources[].quote': 'de passage waarop het antwoord steunt; ten hoogste 500 tekens' },
      codes: [C.none, C.unauth, C.invalid, [409, 'de vraag is afgebroken of al beantwoord'], C.notfound] },
    { m: 'PUT', p: '/assistant/questions/{id}/failure', t: 'Melden dat een vraag niet is gelukt', pp: { id: 'questionInt' }, status: 204,
      f: ['Voor als de AI de vraag niet kan afmaken: de limiet van het abonnement is bereikt, de inlog is verlopen, of er ging iets mis. De vraag krijgt de status `failed` en de bezoeker ziet een uitleg in gewone woorden.'],
      tech: ['Zet de vraag in `questions` op `failed`. De uitleg voor de bezoeker kiest de server bij de reden; de technische melding gaat naar `log_events`.', 'Bij `limit_reached` of `login_expired` zet de server de vraagbaak op niet beschikbaar tot de AI weer werkt, zodat nieuwe vragen meteen een duidelijk antwoord krijgen.'],
      body: { reason: 'limit_reached', detail: 'weeklimiet bereikt; herstelt op 15 maart' }, opt: ['detail'],
      bodyF: { reason: '`limit_reached` (de limiet van het abonnement), `login_expired` (de inlog werkt niet meer) of `error` (iets anders)', detail: 'de technische melding, voor het logboek' },
      codes: [C.none, C.unauth, C.invalid, [409, 'de vraag is al afgesloten'], C.notfound] }
  ] }, { title: 'Logregels', eps: [
    { m: 'POST', p: '/log-events', t: 'Gebeurtenissen melden voor het logboek', status: 204,
      f: ['De AI en de bijwerker hebben geen eigen database. Wat zij te melden hebben, sturen ze hierheen, zodat alles in één logboek staat dat het technische beheer kan lezen.', 'De bijwerker geeft langs deze weg ook door wat Windows meldt, zoals een herstart na updates.'],
      tech: ['Schrijft de regels in `log_events`. Het onderdeel wordt bepaald door de sleutel waarmee is aangeroepen, niet door wat er in de aanroep staat.', 'Is de server niet bereikbaar, dan bewaren de containers hun regels en sturen ze later.'],
      body: { events: [{ at: '2027-03-12T03:02:00+01:00', level: 'info', text: 'updates geïnstalleerd, herstart; alle containers terug om 03:04', source: 'windows' }] }, opt: ['events[].source'],
      bodyF: { events: 'de gebeurtenissen; ten hoogste vijfhonderd per aanroep', 'events[].at': 'wanneer', 'events[].level': '`info`, `warning` of `error`', 'events[].text': 'de melding', 'events[].source': 'alleen voor de bijwerker: `windows` als de melding van Windows komt' },
      codes: [C.none, C.unauth, C.invalid] }
  ] }] });
