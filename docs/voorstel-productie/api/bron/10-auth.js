APIS.push({ id: 'auth', name: 'Inloggen', base: '/v1/auth', color: 'w',
  who: 'De site en het beheer. Dit is geen API met een eigen aanroeper, maar het gedeelde onderdeel dat de andere gebruiken.',
  access: 'Geen inlog nodig om in te loggen. Daarna gaat bij elke aanroep de inlog mee als `Authorization: Bearer …`.',
  does: 'Inloggen met Google, zeggen wie je bent en wat je mag, uitloggen.',
  doesnt: 'Accounts en rechten beheren. Dat gebeurt in de Redactie-API, onder Redacteuren.',
  how: [
    { h: 'Wie kan inloggen', p: [
      'Iedereen met een Google-account kan inloggen. De server kent zelf geen wachtwoorden: Google stelt vast wie iemand is, de server bepaalt daarna wat die persoon mag.',
      'Er zijn vier rollen. Een `visitor` is een bezoeker die inlogt om gesprekken met de AI te bewaren. Een `staff` is een medewerker van de HKH: die krijgt van de AI ook antwoorden uit nummers van Heemskring die nog niet vrij zijn, en kan die nummers openen. Een `editor` is een redacteur, met een of meer rechten in het beheer. Een `technical` is de technisch beheerder, die alles mag. Een redacteur en een technisch beheerder zijn ook medewerker.',
      'Wie medewerker of redacteur is, bepaalt een redacteur met het recht Redacteuren, door het Google-adres toe te voegen aan de lijst. Wie inlogt met een adres dat op geen van beide lijsten staat, is bezoeker.'
    ] },
    { h: 'De gang van zaken', steps: [
      'De pagina vraagt `GET /config` op en toont de knop “Inloggen met Google”.',
      'De bezoeker logt in bij Google, in een venster van Google. De browser krijgt van Google een bewijs terug.',
      'De pagina stuurt dat bewijs naar `POST /sessions` en krijgt een inlog (`token`) terug, met wie het is en wat die mag.',
      'De pagina bewaart de inlog in de browser en stuurt hem bij elke volgende aanroep mee.',
      'Een inlog blijft werken zolang hij wordt gebruikt. Pas na dertig dagen niet gebruiken is hij verlopen; een aanroep geeft dan 401 en de pagina toont de knop opnieuw.'
    ] },
    { h: 'Wat een inlog is', p: [
      'Een inlog is een lange willekeurige code die de server bij het inloggen maakt. De server bewaart er alleen een vingerafdruk van (een hash); wie de database leest, kan er dus niet mee inloggen.',
      'Een inlog die nooit verloopt, is er bewust niet: raakt een telefoon of laptop zoek, dan houdt de toegang vanzelf op, en uitloggen maakt er meteen een eind aan.',
      'De rol en de rechten zitten niet in de code zelf. De server zoekt ze bij elke aanroep op. Haalt iemand een redacteur weg, dan werkt dat bij diens eerstvolgende aanroep.',
      'Test en productie hebben elk hun eigen accounts en inlogs. Een inlog van test werkt niet op productie.'
    ] }
  ],
  sections: [{ title: 'Inloggen en uitloggen', eps: [
    { m: 'GET', p: '/config', t: 'Wat de browser nodig heeft om het inloggen te starten', auth: 'geen',
      f: ['De pagina vraagt dit op voordat de knop “Inloggen met Google” wordt getoond. Het antwoord is voor iedereen hetzelfde en bevat niets geheims.'],
      tech: ['Leest het nummer uit de instellingen van de omgeving. Er komt geen database aan te pas.', 'Test en productie hebben elk een eigen nummer bij Google, zodat een bewijs voor test niet op productie werkt.', 'Het antwoord mag een uur door de browser worden onthouden.'],
      res: { googleClientId: '0000000000-voorbeeld.apps.googleusercontent.com' },
      resF: { googleClientId: 'het nummer waarmee deze site bij Google bekend is; de knop van Google heeft het nodig' }, codes: [C.ok, C.many] },
    { m: 'POST', p: '/sessions', t: 'Inloggen met het bewijs van Google', auth: 'geen', types: ['user'],
      f: ['Wisselt het bewijs van Google om voor een inlog van de HKH.',
          'Staat het Google-adres bij de redacteuren of de medewerkers, dan krijgt de persoon de rol en de rechten die daar zijn ingesteld. Anders is het een bezoeker. Bij de eerste keer inloggen maakt de server voor een bezoeker vanzelf een account aan; er is geen apart aanmelden.',
          'Eerdere inlogs van dezelfde persoon blijven geldig. Iemand kan dus op de telefoon en op de computer tegelijk ingelogd zijn.'],
      tech: ['Controleert het bewijs zelf, zonder Google aan te roepen: de handtekening (met de openbare sleutels van Google, die de server een dag onthoudt), of het voor deze site is uitgegeven, of het niet is verlopen, en of Google het e-mailadres heeft bevestigd.',
             'Zoekt het account in `users` op het vaste nummer dat Google aan de persoon geeft. Staat dat er niet, dan op het e-mailadres: zo wordt een redacteur gevonden die is toegevoegd maar nog nooit inlogde, en het nummer van Google wordt dan bij het account gezet.',
             'Niet gevonden: maakt een rij in `users` met de rol `visitor`.',
             'Maakt een willekeurige code van 256 bits, zet de SHA-256 ervan met de verloopdatum in `sessions`, en zet `lastLoginAt`. De code zelf wordt niet bewaard.',
             'Een mislukte poging komt in `log_events`, zonder het bewijs. Na tien pogingen per minuut vanaf één adres volgt 429.'],
      body: { googleIdToken: 'eyJhbGciOi…' }, bodyF: { googleIdToken: 'het bewijs dat Google aan de browser gaf (een “ID token”); een paar minuten geldig' },
      status: 201, res: { token: 'hkh_s_4f9a2c…', expiresAt: '2027-03-19T11:00:00+01:00', user },
      resF: { token: 'de inlog; meesturen bij elke volgende aanroep als `Authorization: Bearer hkh_s_4f9a2c…`. Wordt alleen hier getoond', expiresAt: 'tot wanneer de inlog werkt als hij niet meer wordt gebruikt: dertig dagen na het laatste gebruik', user: 'wie er is ingelogd' },
      codes: [C.created, [401, 'het bewijs van Google klopt niet, is verlopen of is niet voor deze site'], [422, 'er is geen bewijs meegestuurd'], C.many] },
    { m: 'GET', p: '/session', t: 'Wie ben ik, en wat mag ik', auth: 'elke inlog', types: ['user'],
      f: ['Het beheer roept dit aan bij het openen, om te bepalen welke onderdelen in het menu komen. De site roept het aan om te tonen dat iemand is ingelogd.',
          'Het antwoord geeft de rechten zoals ze nu zijn, niet zoals ze bij het inloggen waren.'],
      tech: ['Zoekt de SHA-256 van de meegestuurde code op in `sessions` en controleert de verloopdatum.', 'Schuift de verloopdatum op naar dertig dagen vanaf nu. Dat gebeurt bij elke aanroep met een inlog, maar wordt ten hoogste één keer per dag weggeschreven.', 'Leest de rol en de rechten uit `users`. Deze opzoeking gebeurt op dezelfde manier bij elke aanroep van elke API met een inlog.'],
      res: { expiresAt: '2027-03-19T11:00:00+01:00', user }, resF: { expiresAt: 'tot wanneer de inlog werkt als hij niet meer wordt gebruikt', user: 'wie er is ingelogd' }, codes: [C.ok, C.unauth] },
    { m: 'DELETE', p: '/session', t: 'Uitloggen', auth: 'elke inlog', status: 204,
      f: ['De inlog waarmee de aanroep is gedaan, werkt daarna niet meer. Inlogs op andere apparaten blijven werken.'],
      tech: ['Verwijdert de rij uit `sessions`.', 'Verlopen inlogs die nooit zijn uitgelogd, ruimt de nachtelijke opruiming op.'],
      codes: [C.none, C.unauth] }
  ] }] });
