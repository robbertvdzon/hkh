APIS.push({ id: 'account', name: 'Account', base: '/v1/account', color: 'g',
  who: 'De site, voor een bezoeker die is ingelogd.',
  access: 'Inlog nodig; elke rol is goed. Elk adres werkt alleen op wat van de ingelogde persoon zelf is.',
  does: 'Vragen stellen aan de AI als ingelogde persoon, de eigen gesprekken terugvinden, verwijderen en delen, en het eigen account verwijderen. Voor een medewerker ook: een nummer van Heemskring openen dat nog niet vrij is.',
  doesnt: 'Iets van een ander tonen. Inschrijvingen tonen: die hangen niet aan een account.',
  how: [
    { h: 'Waarom inloggen als bezoeker', p: [
      'Zonder inlog onthoudt alleen de browser welke gesprekken iemand heeft gevoerd. Op een ander apparaat, of na het wissen van de browser, zijn ze weg; na dertig dagen verwijdert de server ze.',
      'Met een inlog hangen de gesprekken aan het account. Ze blijven bewaard tot de persoon ze verwijdert, en zijn op elk apparaat terug te vinden. Ook delen kan alleen met een inlog, zodat er iemand is die het delen weer kan stoppen.',
      'Inloggen is voor een bezoeker nooit verplicht. Inschrijven, een bericht sturen en vragen stellen kan allemaal zonder.'
    ] },
    { h: 'Vragen stellen als je bent ingelogd', steps: [
      'Wie is ingelogd, stelt een vraag met `POST /conversations`. Het gesprek is meteen van het account.',
      'Een vervolgvraag gaat met `POST /conversations/{id}/questions`.',
      'De voortgang volgen, het gesprek lezen, de bronnen en de pdf gaan via de Publieke API, met het nummer van het gesprek. Dat is voor iedereen hetzelfde.',
      'Gesprekken van vóór het inloggen hangt de site aan het account met `POST /conversations/claims`.'
    ] },
    { h: 'Medewerkers en Heemskring', p: [
      'Een medewerker is iemand die de redactie op de lijst van medewerkers heeft gezet. Redacteuren en de technisch beheerder zijn dat vanzelf ook.',
      'Stelt een medewerker een vraag, dan mag de AI ook de nummers van Heemskring gebruiken die nog niet vrij zijn: lezen, eruit citeren en ze als bron noemen. Voor een gewone bezoeker geldt de instelling van de technisch beheerder.',
      'Opent een medewerker zo\'n bron, dan krijgt hij het stuk te zien met de melding dat het nog niet openbaar is. Dat gaat via `GET /archive/items/{collection}/{number}` in deze API.',
      'Een medewerker kan een antwoord delen met iemand die geen medewerker is. Die ziet het antwoord met de geciteerde passages. Klikt hij op de bron, dan krijgt hij de melding dat het stuk alleen voor medewerkers beschikbaar is.',
      'Een gesprek dat van een account is, kan alleen via deze API worden voortgezet. Zo kan niemand zonder inlog doorvragen in een gesprek van een medewerker.'
    ] },
    { h: 'Eén regel voor alles', p: [
      'Elk adres hier zoekt eerst uit van wie het ding is. Is het van een ander, of bestaat het niet, dan is het antwoord in beide gevallen 404. Zo is niet af te leiden of een nummer bestaat.'
    ] }
  ],
  sections: [{ title: 'Eigen gesprekken', eps: [
    { m: 'GET', p: '/conversations', t: 'Mijn gesprekken',
      f: ['De gesprekken die aan dit account hangen, het nieuwste eerst, twintig per bladzijde. Voor de lijst “Mijn vragen” op de site.', 'Per gesprek staat alleen de eerste vraag erbij. Het gesprek zelf haalt de site op via `GET /v1/public/assistant/conversations/{id}`.'],
      tech: ['Leest `conversations` waar de eigenaar het ingelogde account is, met de eerste vraag uit `questions`.'],
      q: [page2],
      res: list({ id: 'cnv_9f3k2b7d1m4x8q0z', firstQuestion: 'Wanneer is de veiling opgericht?', createdAt: '2027-03-12T11:02:10+01:00', lastQuestionAt: '2027-03-12T11:05:00+01:00', questions: 2 }),
      resF: { 'items[].id': 'het nummer van het gesprek', 'items[].firstQuestion': 'de eerste vraag van het gesprek, als titel in de lijst', 'items[].createdAt': 'wanneer het gesprek begon', 'items[].lastQuestionAt': 'wanneer de laatste vraag is gesteld', 'items[].questions': 'het aantal vragen in het gesprek' },
      codes: [C.ok, C.unauth] },
    { m: 'POST', p: '/conversations', t: 'Een vraag stellen: begin van een gesprek', types: ['conversation', 'question'], status: 202,
      f: ['Hetzelfde als een vraag stellen via de Publieke API, met twee verschillen: het gesprek is meteen van het ingelogde account, en voor een medewerker mag de AI ook nummers van Heemskring gebruiken die nog niet vrij zijn.',
          'Het antwoord komt meteen terug met het nummer van het gesprek en van de vraag. De voortgang volgt de site via `GET /v1/public/assistant/conversations/{id}/questions/{question}`.'],
      tech: ['Schrijft een rij in `conversations` met het account als eigenaar, en een rij in `questions`.', 'Legt bij de vraag vast of de vrager op dat moment medewerker was. De Interne API gebruikt dat om te bepalen wat de AI mag lezen; het wordt dus niet opnieuw bekeken als iemand later van de lijst gaat.', 'Verder zoals bij de Publieke API: de wachtrij, de grens per kwartier en de opdracht aan de container van de AI.'],
      body: { question: 'Wat schreef Heemskring over de veiling?' }, bodyF: { question: 'de vraag, in gewone taal; ten hoogste 500 tekens' },
      res: { id: 'cnv_9f3k2b7d1m4x8q0z', createdAt: '2027-03-12T11:02:10+01:00', questions: [queued('qst_1', 'Wat schreef Heemskring over de veiling?', '2027-03-12T11:02:10+01:00')] },
      codes: [C.accepted, C.invalid, C.unauth, [429, 'te veel vragen in korte tijd'], [503, 'de vraagbaak is niet beschikbaar']] },
    { m: 'POST', p: '/conversations/{id}/questions', t: 'Een vervolgvraag stellen', pp: { id: 'conversation' }, types: ['question'], status: 202,
      f: ['Stelt een vraag in een eigen gesprek. De AI kent de eerdere vragen en antwoorden van het gesprek.', 'Een gesprek heeft ten hoogste twintig vragen.'],
      tech: ['Controleert dat het gesprek van het ingelogde account is.', 'Schrijft een rij in `questions`, met of de vrager nu medewerker is.'],
      body: { question: 'En in welk nummer stond dat?' }, bodyF: { question: 'de vraag; ten hoogste 500 tekens' },
      res: queued('qst_2', 'En in welk nummer stond dat?', '2027-03-12T11:05:00+01:00'),
      codes: [C.accepted, C.invalid, C.unauth, [404, 'bestaat niet, of is niet van mij'], [409, 'er loopt nog een vraag in dit gesprek, of het gesprek is vol'], [429, 'te veel vragen in korte tijd'], [503, 'de vraagbaak is niet beschikbaar']] },
    { m: 'POST', p: '/conversations/claims', t: 'Gesprekken aan mijn account hangen',
      f: ['Maakt gesprekken die nog van niemand zijn, van de ingelogde persoon. De browser stuurt de nummers die hij heeft onthouden.',
          'Een gesprek dat al van een ander is, of niet bestaat, wordt stil overgeslagen. Een gesprek dat al van de persoon zelf is, telt mee als gelukt. Daardoor mag de site dit zo vaak aanroepen als hij wil.'],
      tech: ['Zet in `conversations` de eigenaar, alleen op rijen waar die nog leeg is.', 'Wie een nummer kent, kan het gesprek al lezen. Het aan een account hangen geeft dus geen toegang tot iets dat de persoon niet al kon zien.', 'Een gesprek met een eigenaar valt niet meer onder het verwijderen na dertig dagen.'],
      body: { conversationIds: ['cnv_9f3k2b7d1m4x8q0z', 'cnv_1a8d0c5e2f7g9h3j'] }, bodyF: { conversationIds: 'de nummers van de gesprekken; ten hoogste 50 per aanroep' },
      res: { claimed: 2 }, resF: { claimed: 'hoeveel van de gesprekken nu van dit account zijn' }, codes: [C.ok, C.unauth, C.invalid] },
    { m: 'DELETE', p: '/conversations/{id}', t: 'Een gesprek verwijderen', pp: { id: 'conversation' }, status: 204,
      f: ['Verwijdert het gesprek met alle vragen en antwoorden. Het is daarna ook niet meer te lezen via het nummer, en gedeelde antwoorden uit dit gesprek werken niet meer.', 'Verwijderen is definitief; er is geen prullenbak.'],
      tech: ['Verwijdert de rij uit `conversations`; de vragen, antwoorden, bronnen en gedeelde links gaan mee.', 'Loopt er nog een vraag in het gesprek, dan wordt die eerst afgebroken.',
             'In het overzicht van gestelde vragen van het technische beheer blijft alleen een telling over, niet de tekst.'],
      codes: [C.none, C.unauth, [404, 'bestaat niet, of is niet van mij']] }
  ] }, { title: 'Delen', eps: [
    { m: 'PUT', p: '/answers/{id}/share', t: 'Een antwoord delen', pp: { id: 'answer' },
      f: ['Geeft een link die iedereen kan openen, zonder inlog. Achter de link staat alleen deze ene vraag met het antwoord en de bronnen, niet de rest van het gesprek en niet wie het deelde.',
          'Nog een keer aanroepen geeft dezelfde link. Een link verloopt niet vanzelf.'],
      tech: ['Controleert dat het antwoord bij een gesprek van de ingelogde persoon hoort.', 'Maakt een willekeurige code van acht tekens en schrijft een rij in `answer_shares`. Bestaat die rij al, dan komt de bestaande terug.',
             'De pagina achter de link is een vast bestand op de hosting, dat het antwoord ophaalt via `GET /v1/public/shared-answers/{code}`.'],
      res: { code: 'k3x9p2w8', url: SITE + '/gedeeld/?c=k3x9p2w8', sharedAt: '2027-03-12T12:00:00+01:00' },
      resF: { code: 'de code van de gedeelde link', url: 'de link om door te geven', sharedAt: 'wanneer het antwoord is gedeeld' }, codes: [C.ok, C.unauth, [404, 'bestaat niet, of is niet van mij']] },
    { m: 'DELETE', p: '/answers/{id}/share', t: 'Het delen stoppen', pp: { id: 'answer' }, status: 204,
      f: ['De link werkt daarna niet meer. Wie hem opent, krijgt te zien dat het antwoord niet meer gedeeld wordt. Opnieuw delen geeft een nieuwe link; de oude komt niet terug.'],
      tech: ['Verwijdert de rij uit `answer_shares`.'], codes: [C.none, C.unauth, [404, 'bestaat niet, is niet van mij, of werd niet gedeeld']] }
  ] }, { title: 'Voor medewerkers', intro: 'Alleen voor wie de rol medewerker, redacteur of technisch beheerder heeft. Een gewone bezoeker krijgt 403.', eps: [
    { m: 'GET', p: '/archive/items/{collection}/{number}', t: 'Een nummer van Heemskring openen dat nog niet vrij is', pp: { collection: 'collection', number: 'number' }, types: ['archiveItem'],
      f: ['Geeft een stuk terug zoals `GET /v1/public/archive/items/{collection}/{number}` dat doet, ook als het een nummer van Heemskring is dat nog niet vrij is. In het antwoord staat dan `public` = `false`; de site toont daarbij de melding dat het stuk nog niet openbaar is.',
          'Voor de bronnen onder een antwoord van de AI. Zoeken in deze nummers kan niet: het adres werkt alleen voor wie het nummer van het stuk al heeft.',
          'Elk ander niet-gepubliceerd stuk geeft ook hier 404.'],
      tech: ['Controleert de rol in `users`: `staff`, `editor` of `technical`.', 'Leest één rij uit `archive_items`. De voorwaarde is: gepubliceerd, of Heemskring.',
             'De pdf van zo\'n nummer staat niet op de hosting. Het veld `pdfUrl` wijst dan naar een adres van de server dat de pdf alleen met een geldige inlog van een medewerker doorgeeft.', 'Schrijft een regel in `action_log`: wie welk afgeschermd stuk opende.'],
      res: Object.assign({}, itemFull, { public: false }),
      codes: [C.ok, C.unauth, [403, 'geen medewerker (code `staff_only`)'], [404, 'bestaat niet, of is een ander niet-gepubliceerd stuk']] }
  ] }, { title: 'Het account', eps: [
    { m: 'DELETE', p: '', t: 'Mijn account verwijderen', status: 204,
      f: ['Verwijdert het account van de ingelogde bezoeker, met alle gesprekken en gedeelde links die eraan hangen. Daarna is de persoon uitgelogd op alle apparaten.',
          'Dit is het recht om gegevens te laten wissen uit de privacywet (AVG). Wat weggaat:',
          ['het account zelf: het nummer van Google, het e-mailadres en de naam;', 'alle inlogs;', 'alle gesprekken met de AI, met de vragen, de antwoorden en de gedeelde links;', 'de tekst van die vragen in het overzicht van het technische beheer; daar blijft alleen een telling over.'],
          'Wat niet vanzelf weggaat: inschrijvingen en berichten. Die hangen niet aan een account maar aan een e-mailadres, en de server kan niet zeker weten dat ze van dezelfde persoon zijn. Wie die ook weg wil hebben, vraagt het de HKH; de redactie verwijdert ze dan. Zonder verzoek verdwijnen ze volgens de bewaartermijn.',
          'Wat blijft: back-ups van vóór het verwijderen, tot ze na dertig dagen vanzelf verdwijnen. Dat is gebruikelijk en toegestaan, zolang een teruggezette back-up niet wordt gebruikt om de gegevens weer in gebruik te nemen.',
          'Opnieuw inloggen met hetzelfde Google-account maakt een nieuw, leeg account. Een medewerker, redacteur of technisch beheerder kan dit niet zelf: die wordt eerst van de lijst gehaald.'],
      tech: ['Verwijdert de rij uit `users`; de inlogs en de gesprekken gaan mee.', 'In `action_log` blijft staan dát er een account is verwijderd, zonder naam of adres.', 'Inschrijvingen en berichten hangen niet aan een account en blijven dus staan; die volgen hun eigen bewaartermijn.'],
      codes: [C.none, C.unauth, [409, 'dit account is medewerker, redacteur of technisch beheerder (code `is_staff`)']] }
  ] }] });
