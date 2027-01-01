// Turns stored rows into what the site publishes: one entry per car and issue.
import '../site/rules.js';
const { matchReport, vinRange, shownUrl, cleanUrl, scrub, ISSUES, PARTS, FOUND } = globalThis.R2Rules;

// Without the sheet (before it is set up) the same matching runs here, in memory.
export function assign(rows) {
  const out = [];
  for (const row of rows) {
    const m = matchReport(row, out);
    if (m.kind === 'same') continue;
    out.push({ ...row, entry: m.kind === 'merge' ? m.entry : row.id, maybe_same_as: m.kind === 'flag' ? m.entry : '' });
  }
  return out;
}

// Checks the one-time starting reports (data/starting-reports.json) and turns them into tracker rows.
// A row that breaks a rule stops the job, so a mistake is fixed rather than published.
export function readStarting(list) {
  const day = /^(20\d\d-\d\d-\d\d)?$/;
  const seen = new Set();
  return list.map((p, i) => {
    const url = cleanUrl(p.url), bad = why => { throw new Error(`data/starting-reports.json, item ${i + 1}: ${why}`); };
    if (!/^[\w-]{3,60}$/.test(p.id ?? '') || seen.has(p.id)) bad('needs its own id of letters, digits and hyphens');
    seen.add(p.id);
    if (p.car && !/^[\w-]{3,60}$/.test(p.car)) bad('car must be letters, digits and hyphens');
    if (!['News', 'Post'].includes(p.source)) bad('source must be News or Post');
    if (!url) bad('needs a full https link');
    if (!ISSUES.includes(p.issue)) bad(`unknown issue "${p.issue}"`);
    if (p.part && !PARTS.includes(p.part)) bad(`unknown part "${p.part}"`);
    if (p.state && !/^([A-Z]{2}|Outside the US)$/.test(p.state)) bad('state must be two letters');
    for (const f of ['issue_date', 'delivery_date', 'reported_date']) if (!day.test(p[f] ?? '')) bad(`${f} must be YYYY-MM-DD or empty`);
    if (!p.reported_date) bad('needs reported_date, the day it was published');
    if (p.vin_range && !/^(Under 1,000|[1-9]\d{0,2},000s)$/.test(p.vin_range)) bad('vin_range must look like "23,000s"');
    if (p.found && !FOUND.includes(p.found)) bad('unknown found');
    if (p.fixed && !['Yes', 'No', 'Waiting'].includes(p.fixed)) bad('unknown fixed');
    if ((p.note ?? '').length > 280) bad('note is over 280 characters');
    const row = { id: 'S-' + p.id, car: p.car ? 'C-' + p.car : 'S-' + p.id, source: p.source, source_id: p.id, status: 'Approved' };
    for (const f of ['url', 'issue', 'part', 'state', 'city', 'delivery_center', 'delivery_date', 'issue_date', 'reported_date', 'found', 'fixed', 'vin_range', 'note']) row[f] = p[f] ?? '';
    return row;
  });
}

// Facts a person read in the full complaint that the keyword rules miss (data/corrections.json):
// when it showed up, and extra problems named in the same complaint.
export function correct(rows, fixes) {
  const check = x => { if ((x.issue && !ISSUES.includes(x.issue)) || (x.part && !PARTS.includes(x.part)) || (x.found && !FOUND.includes(x.found))) throw new Error('data/corrections.json: unknown value in ' + JSON.stringify(x)); return x; };
  return rows.flatMap(r => {
    const f = fixes[r.source_id];
    return f ? [{ ...r, ...check(f.set ?? {}) }, ...(f.add ?? []).map((a, i) => ({ ...r, issue_date: '', fixed: '', part: '', ...check(a), id: `${r.id}-${i + 2}` }))] : [r];
  });
}

const RANK = { Owner: 0, NHTSA: 1, Post: 2, News: 3 }; // whose facts win when sources differ
const FIELDS = ['issue', 'state', 'city', 'delivery_center', 'delivery_date', 'issue_date', 'reported_date', 'found', 'fixed', 'part', 'note'];

export function toEntries(rows) {
  const groups = new Map();
  for (const r of rows) if (r.status === 'Approved') {
    const key = r.entry || r.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  // One car can have several problems. Rows that share a car id, or an entry, are the same car.
  const up = new Map(), root = c => { while (up.has(c)) c = up.get(c); return c; };
  for (const g of groups.values()) for (const r of g) { const a = root(r.car || r.id), b = root(g[0].car || g[0].id); if (a !== b) up.set(a, b); }
  const entries = [...groups].map(([id, g]) => {
    g.sort((a, b) => (RANK[a.source] ?? 9) - (RANK[b.source] ?? 9));
    const e = { id, car: root(g[0].car || g[0].id) };
    for (const f of FIELDS) e[f] = g.map(r => r[f]).find(Boolean) ?? '';
    e.note = scrub(e.note);
    e.vin_range = g.map(r => r.vin_range || vinRange(r.vin6)).find(Boolean) ?? '';
    e.sources = g.map(r => ({ type: r.source, ref: r.source === 'NHTSA' ? r.source_id : '', url: shownUrl(r.url) }));
    e.maybe_same_as = g.map(r => r.maybe_same_as).find(x => x && x !== id) ?? '';
    return e;
  });
  const ids = new Set(entries.map(e => e.id));
  for (const e of entries) if (!ids.has(e.maybe_same_as)) e.maybe_same_as = '';
  return entries.sort((a, b) => (b.issue_date || b.reported_date).localeCompare(a.issue_date || a.reported_date) || a.id.localeCompare(b.id));
}
