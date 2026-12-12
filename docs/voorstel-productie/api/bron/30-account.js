APIS.push({ id: 'account', name: 'Account', base: '/v1/account', color: 'g',
  who: 'De site, voor een bezoeker die is ingelogd.',
  access: 'Inlog nodig; elke rol is goed. Elk adres werkt alleen op wat van de ingelogde persoon zelf is.',
  does: 'De eigen gesprekken met de AI bewaren, terugvinden, verwijderen en delen, en het eigen account verwijderen.',
  doesnt: 'Iets van een ander tonen. Het gesprek zelf voeren: dat gaat via de Publieke API. Inschrijvingen tonen: die hangen niet aan een account.',
  how: [
    { h: 'Waarom inloggen als bezoeker', p: [
      'Zonder inlog onthoudt alleen de browser welke gesprekken iemand heeft gevoerd. Op een ander apparaat, of na het wissen van de browser, zijn ze weg; na dertig dagen verwijdert de server ze.',
      'Met een inlog hangen de gesprekken aan het account. Ze blijven bewaard tot de persoon ze verwijdert, en zijn op elk apparaat terug te vinden. Ook delen kan alleen met een inlog, zodat er iemand is die het delen weer kan stoppen.',
      'Inloggen is voor een bezoeker nooit verplicht. Inschrijven, een bericht sturen en vragen stellen kan allemaal zonder.'
    ] },
    { h: 'Een gesprek van jou maken', steps: [
      'De bezoeker stelt vragen via de Publieke API. De browser onthoudt de nummers van de gesprekken.',
      'Na het inloggen stuurt de site die nummers naar `POST /conversations/claims`. Elk gesprek dat nog van niemand is, hangt daarna aan het account.',
      'Voert iemand die al is ingelogd een nieuw gesprek, dan doet de site hetzelfde direct na de eerste vraag.',
      'Het gesprek lezen blijft gaan via `GET /v1/public/assistant/conversations/{id}`.'
    ] },
    { h: 'Eén regel voor alles', p: [
      'Elk adres hier zoekt eerst uit van wie het ding is. Is het van een ander, of bestaat het niet, dan is het antwoord in beide gevallen 404. Zo is niet af te leiden of een nummer bestaat.'
    ] }
  ],
  sections: [{ title: 'Eigen gesprekken', eps: [
    { m: 'GET', p: '/conversations', t: 'Mijn gesprekken',
      f: ['De gesprekken die aan dit account hangen, het nieuwste eerst, twintig per bladzijde. Voor de lijst “Mijn vragen” op de site.', 'Per gesprek staat alleen de eerste vraag erbij. Het gesprek zelf haalt de site op via de Publieke API.'],
      tech: ['Leest `conversations` waar de eigenaar het ingelogde account is, met de eerste vraag uit `questions`.'],
      q: [page2],
      res: list({ id: 'cnv_9f3k2b7d1m4x8q0z', firstQuestion: 'Wanneer is de veiling opgericht?', createdAt: '2027-03-12T11:02:10+01:00', lastQuestionAt: '2027-03-12T11:05:00+01:00', questions: 2 }),
      resF: { 'items[].id': 'het nummer van het gesprek', 'items[].firstQuestion': 'de eerste vraag van het gesprek, als titel in de lijst', 'items[].createdAt': 'wanneer het gesprek begon', 'items[].lastQuestionAt': 'wanneer de laatste vraag is gesteld', 'items[].questions': 'het aantal vragen in het gesprek' },
      codes: [C.ok, C.unauth] },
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
  ] }, { title: 'Het account', eps: [
    { m: 'DELETE', p: '', t: 'Mijn account verwijderen', status: 204,
      f: ['Verwijdert het account van de ingelogde bezoeker, met alle gesprekken en gedeelde links die eraan hangen. Daarna is de persoon uitgelogd op alle apparaten.',
          'Dit is er omdat iemand zijn gegevens moet kunnen laten weghalen zonder de HKH te hoeven vragen. Opnieuw inloggen met hetzelfde Google-account maakt een nieuw, leeg account.',
          'Een redacteur of technisch beheerder kan dit niet zelf: die wordt weggehaald via Redacteuren, zodat het beheer nooit zonder beheerder komt te zitten.'],
      tech: ['Verwijdert de rij uit `users`; de inlogs en de gesprekken gaan mee.', 'Inschrijvingen en berichten hangen niet aan een account en blijven dus staan; die volgen hun eigen bewaartermijn.'],
      codes: [C.none, C.unauth, [409, 'dit account is redacteur of technisch beheerder (code `is_editor`)']] }
  ] }] });
