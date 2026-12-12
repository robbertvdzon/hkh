// Controleert of het ontwerp volledig is beschreven. Draaien: node controle.js (vanuit deze map).
const fs = require('fs'), path = require('path');
const files = fs.readdirSync(__dirname).filter(f => /^\d\d-.*\.js$/.test(f)).sort();
const src = files.map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
const problems = new Function(src + `
  const out = [];
  const say = (e, m) => out.push(e.m + ' ' + e.g.base + e.p + ': ' + m);
  const seen = new Set();
  ALL.forEach(e => {
    const key = e.m + ' ' + e.g.base + e.p;
    if (seen.has(key)) say(e, 'staat er twee keer'); seen.add(key);
    if (!e.t) say(e, 'geen titel');
    if (!e.f || !e.f.length) say(e, 'geen functionele uitleg');
    if (!e.tech || !e.tech.length) say(e, 'geen technische uitleg');
    if (!e.codes || !e.codes.length) say(e, 'geen antwoordcodes');
    const ok = e.status || 200;
    if (e.codes && !e.codes.some(c => c[0] === ok)) say(e, 'de code ' + ok + ' staat niet bij de antwoordcodes');
    const needsLogin = !(e.g.id === 'public' || (e.g.id === 'auth' && e.auth === 'geen'));
    if (needsLogin && !e.codes.some(c => c[0] === 401)) say(e, '401 ontbreekt');
    if ((e.g.id === 'editorial' || e.g.id === 'technical') && !e.codes.some(c => c[0] === 403)) say(e, '403 ontbreekt');
    if (e.g.id === 'editorial' && !e.right) say(e, 'geen recht');
    if (e.g.id === 'auth' && !e.auth) say(e, 'geen auth');
    pathVars(e).forEach(v => { const k = (e.pp || {})[v]; if (!k) say(e, 'variabele {' + v + '} niet beschreven'); else if (!PP[k]) say(e, 'onbekende beschrijving ' + k); else if (!e.no404 && !e.codes.some(c => c[0] === 404)) say(e, 'heeft een variabele maar geen 404'); });
    Object.keys(e.pp || {}).forEach(v => { if (!pathVars(e).includes(v)) say(e, 'beschrijft {' + v + '} maar die staat niet in het adres'); });
    (e.q || []).forEach(q => { if (!q.name || !q.desc || /,/.test(q.name)) say(e, 'parameter ' + q.name + ' niet goed beschreven'); });
    if (e.status === 204 && (e.res !== undefined || e.resText)) say(e, '204 met inhoud');
    if (e.status !== 204 && e.res === undefined && !e.resText) say(e, 'geen antwoord beschreven');
    if (e.body !== undefined) walk(e.body, '', []).forEach(([p]) => { if (!fieldDesc(e, 'body', p, e.body)) say(e, 'payload: veld ' + p + ' zonder uitleg'); });
    if (e.bodyText && !e.bodyRows) say(e, 'payload als tekst zonder tabel');
    if ((e.m === 'POST' || e.m === 'PUT' || e.m === 'PATCH') && e.body !== undefined && !e.codes.some(c => c[0] === 422)) say(e, 'heeft een payload maar geen 422');
    if (e.res !== undefined) walk(e.res, '', []).forEach(([p]) => { if (!fieldDesc(e, 'res', p, e.res)) say(e, 'antwoord: veld ' + p + ' zonder uitleg'); });
    (e.opt || []).forEach(o => { if (e.body !== undefined && !walk(e.body, '', []).some(([p]) => p === o)) say(e, 'opt noemt ' + o + ' maar dat veld staat niet in de payload'); });
  });
  APIS.forEach(a => { if (!a.how || !a.how.length) out.push(a.name + ': geen Hoe het werkt'); });
  // elke tabel die in de technische uitleg wordt genoemd, moet in het overzicht van gegevens staan
  const known = new Set(TABLES.flatMap(t => t.rows.flatMap(r => r[0].split(', '))));
  ALL.forEach(e => e.tech.join(' ').replace(/\`([a-z]+(?:_[a-z]+)+)\`/g, (m, n) => { if (!known.has(n) && !/^[a-z]+_(only|yet|full|closed|registered|cancelled|late|use|editor|technical|ready|running|scheduled|tested|low|registrations|reached|expired|back|progress|confirmation|promoted|message|all)$/.test(n) && !['rolled_back','find_only'].includes(n)) say(e, 'noemt tabel ' + n + ' die niet in het overzicht staat'); }));
  out.push('--- ' + APIS.map(a => a.name + ' ' + eps(a).length).join(', ') + ', totaal ' + total);
  return out;
`)();
console.log(problems.join('\n'));
