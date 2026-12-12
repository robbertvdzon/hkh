// De code die de gegevens toont. Geen gegevens van het ontwerp hier.
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const md = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');   // `zo` wordt code

// ---- wat een adres nodig heeft aan toegang
function auth(e) {
  const g = e.g;
  if (g.id === 'auth') return e.auth === 'geen' ? { c: 'open', short: 'geen inlog', long: 'Geen inlog nodig. Wel een grens aan het aantal aanroepen per bezoeker.' } : { c: 'login', short: 'elke inlog', long: 'Inlog nodig; elke rol is goed (bezoeker, redacteur of technisch beheerder).' };
  if (g.id === 'public') return { c: 'open', short: 'geen inlog', long: 'Geen inlog nodig. Wel een grens aan het aantal aanroepen per bezoeker.' };
  if (g.id === 'account') return { c: 'login', short: 'inlog · eigen gegevens', long: 'Inlog nodig; elke rol is goed. Werkt alleen op wat van de ingelogde persoon zelf is.' };
  if (g.id === 'editorial') {
    const r = (g.rights.find(x => x[0] === e.right) || [])[1];
    if (r) return { c: 'login', short: 'redacteur · ' + r, long: 'Inlog als redacteur, met het recht “' + r + '” (`' + e.right + '`). Een beheerder heeft alle rechten.' };
    if (e.right === 'beheerder') return { c: 'login', short: 'beheerder', long: 'Inlog als beheerder (de rol `technical`). Een redacteur kan dit niet, welke rechten hij ook heeft.' };
    if (e.right === 'elk') return { c: 'login', short: 'redacteur', long: 'Inlog als redacteur; elk recht is genoeg.' };
    return { c: 'login', short: 'redacteur · inhoud', long: 'Inlog als redacteur, met het recht Nieuws en nieuwsbrieven of Agenda en exposities. Het adres werkt alleen op de onderdelen waar de redacteur recht op heeft.' };
  }
  if (g.id === 'technical') return e.m === 'GET' ? { c: 'login', short: 'beheerder of meekijken', long: 'Inlog als beheerder (de rol `technical`), of met het recht Meekijken (`monitor`).' } : { c: 'login', short: 'beheerder', long: 'Inlog als beheerder (de rol `technical`). Het recht Meekijken is hier niet genoeg: dit adres verandert iets of zet iets in gang.' };
  if (g.id === 'workflow') return { c: 'key', short: 'sleutel hkh-workflow', long: 'De eigen sleutel van het programma hkh-workflow. Geen inlog van een persoon.' };
  return { c: 'key', short: 'alleen binnen de server', long: 'De sleutel van de container van de AI of van de bijwerker. Van buiten niet bereikbaar.' };
}

// ---- JSON met kleur
function json(v, ind) {
  ind = ind || '';
  const nx = ind + '  ';
  if (v === null) return '<span class="b">null</span>';
  if (typeof v === 'string') return '<span class="s">"' + esc(v).replace(/\\/g, '\\\\').replace(/\n/g, '\\n') + '"</span>';
  if (typeof v === 'number') return '<span class="n">' + v + '</span>';
  if (typeof v === 'boolean') return '<span class="b">' + v + '</span>';
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    if (v.every(x => typeof x !== 'object' || x === null) && JSON.stringify(v).length < 70) return '[' + v.map(x => json(x)).join(', ') + ']';
    return '[\n' + v.map(x => nx + json(x, nx)).join(',\n') + '\n' + ind + ']';
  }
  const ks = Object.keys(v);
  if (!ks.length) return '{}';
  const flat = ks.every(k => typeof v[k] !== 'object' || v[k] === null) && JSON.stringify(v).length < 64;
  if (flat) return '{ ' + ks.map(k => '<span class="k">"' + esc(k) + '"</span>: ' + json(v[k])).join(', ') + ' }';
  return '{\n' + ks.map(k => nx + '<span class="k">"' + esc(k) + '"</span>: ' + json(v[k], nx)).join(',\n') + '\n' + ind + '}';
}
const pathHtml = (e, full) => (full ? '<span class="pre">' + esc(e.g.base) + '</span>' : '') + e.p.split('/').map(x => x.replace(/\{[^}]+\}/g, m => '\u0001' + m + '\u0002')).map(esc).join('<wbr>/').replace(/\u0001/g, '<span class="var">').replace(/\u0002/g, '</span>');
const tbl = (head, rows, cls) => '<table class="kv ' + (cls || '') + '">' + (head ? '<tr>' + head.map(h => '<th>' + h + '</th>').join('') + '</tr>' : '') + rows.map(r => '<tr>' + r.map((c, i) => '<td>' + (i === 0 ? esc(c) : md(c)) + '</td>').join('') + '</tr>').join('') + '</table>';
const okStatus = e => e.status || 200;
const codesTbl = codes => '<table class="kv codes">' + codes.map(c => '<tr><td class="code' + String(c[0])[0] + '">' + c[0] + '</td><td>' + md(c[1]) + '</td></tr>').join('') + '</table>';
// tekst: een regel is een alinea, een lijst in de lijst zijn opsommingstekens
const prose = arr => arr.map(x => Array.isArray(x) ? '<ul>' + x.map(y => '<li>' + md(y) + '</li>').join('') + '</ul>' : '<p>' + md(x) + '</p>').join('');

function fieldTable(e, side, v) {
  const rows = walk(v, '', []);
  if (!rows.length) return '';
  const depth = p => p.split('.').length - 1;
  const cell = p => '<span style="padding-left:' + depth(p) * 14 + 'px">' + esc(p.split('.').pop()) + '</span>';
  const body = side === 'body';
  return '<table class="kv fields"><tr><th>Veld</th><th>Soort</th>' + (body ? '<th>Verplicht</th>' : '') + '<th>Wat het is</th></tr>' + rows.map(([p, val]) =>
    '<tr><td title="' + esc(p) + '">' + cell(p) + '</td><td class="kind">' + kindOf(p, val) + '</td>' + (body ? '<td class="kind">' + requiredOf(e, p) + '</td>' : '') + '<td>' + md(fieldDesc(e, side, p, v) || '') + '</td></tr>').join('') + '</table>';
}

function epHtml(e, open) {
  const a = auth(e);
  const vars = pathVars(e);
  let addr = '';
  if (vars.length) addr += '<div class="box"><h4>In het adres</h4>' + tbl(['Variabele', 'Wat het is', 'Voorbeeld', 'Waar je het vandaan haalt'], vars.map(v => { const d = PP[e.pp[v]]; return ['{' + v + '}', d[0], '`' + d[1] + '`', d[2]]; }), 'vars') + '</div>';
  if (e.q) addr += '<div class="box"><h4>Na het vraagteken (allemaal niet verplicht, tenzij het erbij staat)</h4>' + tbl(['Parameter', 'Wat het is'], e.q.map(x => [x.name, x.desc])) + '</div>';
  if (e.headers) addr += '<div class="box"><h4>Extra kopregels</h4>' + tbl(null, e.headers) + '</div>';
  const hasBody = e.body !== undefined || e.bodyText;
  let left = '<div class="box"><h4>Wat je meestuurt (payload)</h4>' + (hasBody ? '<pre>' + (e.bodyText ? esc(e.bodyText) : json(e.body)) + '</pre>' : '<div class="none">Niets. Deze aanroep heeft geen inhoud.</div>') + '</div>';
  if (e.body !== undefined) left += '<div class="box"><h4>De velden van de payload</h4>' + (e.patch ? '<p class="hint">Alleen de velden die je meestuurt, veranderen.</p>' : '') + fieldTable(e, 'body', e.body) + '</div>';
  if (e.bodyRows) left += '<div class="box"><h4>De velden van de payload</h4>' + tbl(['Veld', 'Soort', 'Verplicht', 'Wat het is'], e.bodyRows, 'fields') + '</div>';
  let right = '<div class="box"><h4>Wat je terugkrijgt als het lukt<span class="st">' + okStatus(e) + '</span></h4>' +
    (e.res !== undefined ? '<pre>' + json(e.res) + '</pre>' : e.resText ? '<pre>' + esc(e.resText) + '</pre>' : '<div class="none">Geen inhoud. Alleen de code ' + okStatus(e) + '.</div>') + '</div>';
  if (e.res !== undefined) right += '<div class="box"><h4>De velden van het antwoord</h4>' + fieldTable(e, 'res', e.res) + '</div>';
  return '<details class="ep' + (open ? ' open' : '') + '" id="' + e.id + '"' + (open ? ' open' : '') + '>' +
    '<summary><span class="m ' + e.m + '">' + e.m + '</span><span class="path">' + pathHtml(e, true) + '</span><span class="ttl">' + esc(e.t) + '</span><span class="chip ' + a.c + '">' + esc(a.short) + '</span></summary>' +
    '<div class="body"><div class="does"><h4>Wat het doet</h4>' + prose(e.f) + '</div>' +
    '<p class="url">' + e.m + ' ' + esc(BASE + e.g.base + e.p) + '</p><div class="access ' + a.c + '"><b>Toegang</b><span>' + md(a.long) + '</span></div>' + addr +
    '<div class="grid"><div class="col">' + left + '</div><div class="col">' + right + '</div></div>' +
    '<div class="box"><h4>Antwoordcodes</h4>' + codesTbl(e.codes) + '<p class="hint">Een fout heeft altijd de vorm van <a href="#afspraken">de afspraken</a>: <code>code</code>, <code>message</code> en <code>fields</code>.</p></div>' +
    '<details class="tech"><summary>Wat er in de server gebeurt (technisch)</summary><ul>' + e.tech.map(t => '<li>' + md(t) + '</li>').join('') + '</ul></details>' +
    '</div></details>';
}

// ---- schermen
const accessShort = g => md(g.access.split('. ')[0].replace(/\.$/, ''));
function overview() {
  let h = '<h2>Overzicht</h2><p class="lead">Het programma <code>hkh-server</code> heeft zeven API\'s. Elke API heeft een eigen begin van het adres, één soort aanroeper en één regel voor toegang. Wie een adres ziet, weet daardoor meteen wie het mag gebruiken.</p>';
  h += '<p class="lead">In totaal ' + total + ' adressen. Klik op een API voor de uitleg en de adressen, en op een adres voor wat het doet, de payload, het antwoord, de toegang en de antwoordcodes. Onder elk adres staat ingeklapt wat er in de server gebeurt.</p>';
  h += '<table><tr><th>API</th><th>Adres begint met</th><th>Wie roept aan</th><th>Toegang</th><th>Adressen</th></tr>' + APIS.map(g =>
    '<tr class="link" onclick="location.hash=\'' + g.id + '\'"><td><span style="display:flex;gap:8px;align-items:center"><span class="dot c-' + g.color + '"></span><a href="#' + g.id + '"><b>' + g.name + '</b></a></span></td><td class="mono">' + g.base + '</td><td>' + md(g.who) + '</td><td>' + accessShort(g) + '</td><td>' + eps(g).length + '</td></tr>').join('') + '</table>';
  h += '<div class="legend"><span><span class="dot c-g"></span>voor bezoekers</span><span><span class="dot c-a"></span>voor het beheer, na inloggen</span><span><span class="dot c-n"></span>voor programma\'s</span><span><span class="dot c-w"></span>gedeeld</span></div>';
  h += '<h3>Wat elke API doet, en wat niet</h3><table><tr><th>API</th><th>Doet</th><th>Doet niet</th></tr>' + APIS.map(g => '<tr><td><a href="#' + g.id + '"><b>' + g.name + '</b></a></td><td>' + md(g.does) + '</td><td>' + md(g.doesnt) + '</td></tr>').join('') + '</table>';
  h += '<h3>Wat de afbakening oplevert</h3><table>' + [
    ['De toegang is aan het adres te zien', 'De beveiliging is één regel per API, niet een regel per adres. Een vergeten controle op één adres kan daardoor niet voorkomen.'],
    ['Een API kan niet buiten zijn gebied', 'Wat de Publieke API teruggeeft, bevat nooit persoonsgegevens van een ander en nooit iets dat niet gepubliceerd is, wat er ook wordt gevraagd.'],
    ['De tunnel kan een API afsluiten', 'De Interne API wordt door de tunnel niet doorgegeven en is van buiten niet bereikbaar.'],
    ['Elk scherm gebruikt één API', 'De site gebruikt Publiek en Account, het functionele beheer Redactie, het technische beheer Techniek. Alleen Inloggen delen ze.'],
    ['Dezelfde gegevens, twee API\'s', 'Een activiteit is in Publiek alleen de vrije plaatsen, en in Redactie het hele ding met de deelnemerslijst. Elke API toont wat zijn aanroeper mag zien.']
  ].map(r => '<tr><td style="width:30%"><b>' + r[0] + '</b></td><td>' + r[1] + '</td></tr>').join('') + '</table>';
  h += '<h3>Hoe je dit leest</h3><table>' + [
    ['Eerst het verhaal', 'Elke API begint met “Hoe het werkt”: de begrippen en de gang van zaken, met de adressen als stappen.'],
    ['Dan de adressen', 'Per adres: wat het doet en welke regels gelden, de variabelen in het adres, elk veld van de payload en van het antwoord, en de antwoordcodes.'],
    ['Technisch, als je het wilt weten', 'Onder elk adres staat ingeklapt wat de server doet: welke gegevens hij leest en schrijft, wat hij in gang zet, en wat er gebeurt als het misgaat.'],
    ['Wat overal geldt', 'Onder Afspraken. Onder Begrippen staan de woorden die steeds terugkomen. Onder Gegevens en taken staat wat de server bewaart, wat vanzelf gaat, hoe lang iets bewaard blijft en welke e-mail hij verstuurt.']
  ].map(r => '<tr><td style="width:30%"><b>' + r[0] + '</b></td><td>' + r[1] + '</td></tr>').join('') + '</table>';
  h += '<p class="lead" style="margin-top:18px">Dit is een ontwerp: er is nog niets gebouwd. De keuzes die nog bevestigd moeten worden, staan in het document <code>besluiten-bij-de-api.md</code>, naast deze pagina.</p>';
  return h;
}
function conventions() {
  let h = '<h2>Afspraken voor alle adressen</h2><p class="lead">Deze afspraken gelden overal. Ze staan daarom niet bij elk adres herhaald.</p>';
  h += '<table>' + CONVENTIONS.map(r => '<tr><td style="width:22%"><b>' + r[0] + '</b></td><td>' + md(r[1]) + '</td></tr>').join('') + '</table>';
  h += '<h3>Een fout heeft altijd dezelfde vorm</h3><div class="grid"><div><pre>' + json(ERROR_EXAMPLE) + '</pre></div><div>' + tbl(null, ERROR_FIELDS) + '</div></div>';
  h += '<h3>Antwoordcodes</h3>' + codesTbl(Object.values(C).concat([[413, 'het bestand of de inhoud is te groot']]).sort((a, b) => a[0] - b[0]));
  h += '<p class="lead" style="margin-top:10px">Bij 409 en 422 zegt de <code>code</code> in het antwoord precies wat er aan de hand is; bij elk adres staan de codes die daar kunnen voorkomen. Een code vanaf 500 betekent dat het aan de server ligt; de aanroeper kan het later opnieuw proberen.</p>';
  return h;
}
function glossary() {
  return '<h2>Begrippen</h2><p class="lead">De woorden die steeds terugkomen, met wat ze hier betekenen.</p><table>' + GLOSSARY.map(r => '<tr><td style="width:24%"><b>' + r[0] + '</b></td><td>' + md(r[1]) + '</td></tr>').join('') + '</table>';
}
function dataPage() {
  let h = '<h2>Gegevens en taken</h2><p class="lead">Wat de server bewaart, wat hij vanzelf doet, hoe lang iets blijft staan en welke e-mail hij verstuurt. De namen van de tabellen komen terug onder “Wat er in de server gebeurt” bij de adressen. Dit is het uitgangspunt voor het schema van de database; de kolommen worden daar uitgewerkt.</p>';
  h += '<h3>Wat de server bewaart</h3><p class="sec-intro">Alles staat in PostgreSQL, één database per omgeving. Bestanden (foto\'s, documenten, ingestuurde bestanden) staan in mappen op de server.</p>';
  TABLES.forEach(t => { h += '<h4 class="tt">' + t.title + '</h4>' + (t.note ? '<p class="sec-intro">' + md(t.note) + '</p>' : '') + tbl(null, t.rows, 'tables'); });
  h += '<h3>Wat vanzelf gaat</h3><p class="sec-intro">Taken binnen <code>hkh-server</code>. Elke omgeving draait ze zelf, tenzij het erbij staat.</p>' + tbl(['Wanneer', 'Wat'], JOBS);
  h += '<h3>Hoe lang iets bewaard blijft</h3><p class="sec-intro">De nachtelijke opruiming verwijdert wat over de termijn is.</p>' + tbl(['Wat', 'Hoe lang'], RETENTION);
  h += '<h3>E-mail die de server verstuurt</h3><p class="sec-intro">Versturen gaat via een mailserver die bij het inrichten wordt ingesteld, vanaf een adres van de HKH. Op test gaat alle e-mail naar één vast testadres.</p>' + tbl(['E-mail', 'Wanneer', 'Aan wie', 'Wat erin staat'], MAILS);
  return h;
}
function allPage() {
  let h = '<h2>Alle adressen</h2><p class="lead">Alle ' + total + ' adressen op één bladzijde. Klik op een regel voor de details.</p><table class="all">';
  APIS.forEach(g => {
    h += '<tr class="g"><td colspan="4">' + g.name + ' &nbsp;<span class="mono" style="font-weight:400">' + g.base + '</span></td></tr>';
    eps(g).forEach(e => { h += '<tr class="link" onclick="location.hash=\'' + g.id + '/' + e.id + '\'"><td style="width:1%"><span class="m ' + e.m + '">' + e.m + '</span></td><td class="path">' + pathHtml(e, true) + '</td><td>' + esc(e.t) + '</td><td style="white-space:nowrap;color:var(--sub);font-size:13px">' + esc(auth(e).short) + '</td></tr>'; });
  });
  return h + '</table>';
}
const FULL = { auth: 'Inloggen', public: 'De Publieke API', account: 'De Account-API', editorial: 'De Redactie-API', technical: 'De Techniek-API', workflow: 'De Workflow-API', internal: 'De Interne API' };
function apiPage(g, openId) {
  let h = '<h2>' + (FULL[g.id] || g.name) + '</h2><div class="base mono">' + BASE + '<b>' + g.base + '</b></div>';
  h += '<div class="facts"><div class="fact who"><b>Wie roept aan</b>' + md(g.who) + '</div><div class="fact key"><b>Toegang</b>' + md(g.access) + '</div><div class="fact yes"><b>Doet</b>' + md(g.does) + '</div><div class="fact no"><b>Doet niet</b>' + md(g.doesnt) + '</div></div>';
  h += '<h3 id="' + g.id + '-how">Hoe het werkt</h3><div class="how">' + g.how.map(b => {
    const ps = b.p ? b.p.map(x => '<p>' + md(x) + '</p>').join('') : '';
    const ol = b.steps ? '<ol>' + b.steps.map(x => '<li>' + md(x) + '</li>').join('') + '</ol>' : '';
    return '<div class="blk"><h4>' + esc(b.h) + '</h4>' + (b.pFirst ? ps + ol : ol + ps) + '</div>';
  }).join('') + '</div>';
  if (g.rights) h += '<h3 id="' + g.id + '-rights">De rechten</h3><p class="sec-intro">Een redacteur krijgt een of meer van deze rechten. Een recht is het hele onderdeel: maken, wijzigen en publiceren. Bij elk adres hieronder staat welk recht nodig is. De beheerder heeft ze allemaal, en is de enige die redacteuren en medewerkers toevoegt.</p>' + tbl(['Recht', 'In het beheer', 'Wat het geeft'], g.rights);
  h += '<div class="tools"><button onclick="toggleAll(true)">Alles uitklappen</button><button onclick="toggleAll(false)">Alles inklappen</button><span style="color:var(--sub);font-size:14px">' + eps(g).length + ' adressen · klik op een adres voor de details</span></div>';
  g.sections.forEach((s, i) => {
    h += '<h3 id="' + g.id + '-s' + i + '">' + esc(s.title) + '</h3>' + (s.intro ? '<p class="sec-intro">' + md(s.intro) + '</p>' : '') + s.eps.map(e => epHtml(e, e.id === openId)).join('');
  });
  return h;
}
function searchPage(q) {
  const w = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hay = e => (e.m + ' ' + e.g.base + e.p + ' ' + e.t + ' ' + e.g.name + ' ' + e.s.title + ' ' + JSON.stringify([e.f, e.tech, e.body, e.res, e.bodyF, e.resF, e.q, e.codes])).toLowerCase();
  const hits = ALL.filter(e => w.every(x => hay(e).includes(x)));
  let h = '<h2>Zoeken: “' + esc(q) + '”</h2><p class="lead">' + hits.length + ' van de ' + total + ' adressen. Er wordt gezocht in adres, uitleg, payload, antwoord en antwoordcodes.</p>';
  let last = null;
  hits.forEach(e => { if (e.g !== last) { h += '<h3>' + e.g.name + '</h3>'; last = e.g; } h += epHtml(e, hits.length === 1); });
  return h;
}
function toggleAll(open) { document.querySelectorAll('details.ep').forEach(d => { d.open = open; d.classList.toggle('open', open); }); }

const PAGES = { overzicht: ['Overzicht', overview], begrippen: ['Begrippen', glossary], afspraken: ['Afspraken', conventions], gegevens: ['Gegevens en taken', dataPage], alles: ['Alle adressen', allPage] };
function navHtml(cur) {
  let h = Object.keys(PAGES).map(k => '<a href="#' + k + '" class="' + (cur === k ? 'on' : '') + '">' + PAGES[k][0] + (k === 'alles' ? '<span class="n">' + total + '</span>' : '') + '</a>').join('') + '<div class="lbl">De zeven API\'s</div>';
  APIS.forEach(g => {
    h += '<a href="#' + g.id + '" class="' + (cur === g.id ? 'on' : '') + '"><span class="dot c-' + g.color + '"></span><span>' + g.name + '<small class="mono">' + g.base + '</small></span><span class="n">' + eps(g).length + '</span></a>';
    if (cur === g.id) h += '<div class="sub"><a href="#' + g.id + '" onclick="event.preventDefault();document.getElementById(\'' + g.id + '-how\').scrollIntoView()">Hoe het werkt</a>' +
      g.sections.map((s, i) => '<a href="#' + g.id + '" onclick="event.preventDefault();document.getElementById(\'' + g.id + '-s' + i + '\').scrollIntoView()">' + esc(s.title) + '<span class="n">' + s.eps.length + '</span></a>').join('') + '</div>';
  });
  return h;
}
function show() {
  const q = $('#q').value.trim();
  const [id, ep] = (location.hash.slice(1) || 'overzicht').split('/');
  const g = APIS.find(x => x.id === id);
  $('#main').innerHTML = q ? searchPage(q) : g ? apiPage(g, ep) : (PAGES[id] || PAGES.overzicht)[1]();
  $('#nav').innerHTML = navHtml(q ? '' : g ? g.id : PAGES[id] ? id : 'overzicht');
  document.querySelectorAll('details.ep').forEach(d => d.addEventListener('toggle', () => d.classList.toggle('open', d.open)));
  const el = ep && document.getElementById(ep);
  if (el) el.scrollIntoView({ block: 'start' }); else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { $('#q').value = ''; show(); });
$('#q').addEventListener('input', show);
show();
