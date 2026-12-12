// Zoekt bij elk veld van een voorbeeld de uitleg op. Gebruikt door de pagina en door de controle.
const eps = a => a.sections.flatMap(s => s.eps);
APIS.forEach(a => a.sections.forEach((s, si) => s.eps.forEach((e, ei) => { e.g = a; e.s = s; e.id = a.id + '-' + si + '-' + ei; })));
const ALL = APIS.flatMap(eps);
const total = ALL.length;

// alle velden van een voorbeeld, als [pad, waarde]
function walk(v, prefix, out) {
  if (Array.isArray(v)) { if (v.length && v[0] !== null && typeof v[0] === 'object') walk(v[0], prefix + '[]', out); return out; }
  if (v && typeof v === 'object') Object.keys(v).forEach(k => { const p = prefix ? prefix + '.' + k : k; out.push([p, v[k]]); walk(v[k], p, out); });
  return out;
}
const SUBTYPE = { 'questions[]': 'question', user: 'user', lastUpload: 'upload', scheduled: 'upload', lastRestoreTest: 'restore', application: 'application', 'lastRun': null };
function inDict(d, path) {
  if (!d) return null;
  if (d[path]) return d[path];
  const segs = path.split('.');
  for (let i = 1; i <= segs.length - 2; i++) { const s = segs.slice(i).join('.'); if (d[s]) return d[s]; }
  return null;
}
function fieldDesc(e, side, path, root) {
  const strip = side === 'res' && root && !Array.isArray(root) && root.items && ('next' in root || Object.keys(root).length === 1);
  const norm = path.replace(/^items\[\]\./, '');
  const explicit = e[side + 'F'] || {};
  let r = inDict(explicit, path) || inDict(explicit, norm);
  if (r) return r;
  const p = strip ? norm : path;
  if (strip && path === 'items') return G.items;
  const dicts = (e.types || []).map(t => T[t]);
  for (const d of dicts) { r = inDict(d, p); if (r) return r; }
  for (const pre of Object.keys(SUBTYPE)) {
    if (!SUBTYPE[pre]) continue;
    const idx = p.indexOf(pre + '.');
    if (idx === 0 || (idx > 0 && p[idx - 1] === '.')) { const rest = p.slice(idx + pre.length + 1); r = inDict(T[SUBTYPE[pre]], rest) || (!rest.includes('.') && G[rest]); if (r) return r; }
  }
  if (!p.includes('.')) return G[p] || null;
  return null;
}
// de soort van een veld dat in dit voorbeeld leeg is, afgeleid uit andere voorbeelden waar het gevuld is
const KINDS = {};
ALL.forEach(e => [e.body, e.res].forEach(x => { if (x !== undefined) walk(x, '', []).forEach(([p, v]) => { const k = p.split('.').pop(); if (v !== null && !KINDS[k]) KINDS[k] = kindOf(p, v); }); }));
Object.assign(KINDS, { remark: 'tekst', waitlistPosition: 'getal', cancelledBy: 'tekst', error: 'tekst', reason: 'tekst', progress: 'tekst', documentId: 'tekst', handledBy: 'tekst', redirectAllTo: 'tekst', message: 'tekst', listing: 'tekst', original: 'tekst', pdfUrl: 'tekst', summary: 'tekst', running: 'tekst', confirm: 'tekst', detail: 'tekst', application: 'groep', scheduled: 'groep' });
function kindOf(path, v) {
  const k = path.split('.').pop();
  if (v === null && k === 'cancelled' && !path.includes('counts.')) return 'groep';
  if (v === null && !/(At|From|Until)$/.test(k) && KINDS[k]) return KINDS[k];
  if (Array.isArray(v)) return 'lijst';
  if (v !== null && typeof v === 'object') return 'groep';
  if (typeof v === 'boolean') return 'ja/nee';
  if (typeof v === 'number') return 'getal';
  if (/(At|From|Until)$/.test(k) || k === 'at') return /^\d{4}-\d\d-\d\d$/.test(v || '') || k === 'visibleFrom' || k === 'publicFrom' ? 'datum' : 'tijdstip';
  if (k === 'date' && /^\d{4}-\d\d-\d\d$/.test(v || '')) return 'datum';
  if (typeof v === 'string') return 'tekst';
  return '—';
}
function requiredOf(e, path) {
  if (e.patch) return 'nee';
  const opt = e.opt || [];
  if (opt.includes(path)) return 'nee';
  if (opt.some(o => path.startsWith(o + '.') || path.startsWith(o + '[].'))) return '';
  return 'ja';
}
function pathVars(e) { return (e.p.match(/\{[^}]+\}/g) || []).map(x => x.slice(1, -1)); }
