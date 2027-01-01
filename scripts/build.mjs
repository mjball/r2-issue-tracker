// Turns stored rows into what the site publishes: one entry per car and issue.
import '../site/rules.js';
const { matchReport, vinRange, shownUrl, scrub } = globalThis.R2Rules;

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

const RANK = { Owner: 0, NHTSA: 1, Post: 2 }; // whose facts win when sources differ
const FIELDS = ['issue', 'state', 'city', 'delivery_center', 'delivery_date', 'issue_date', 'reported_date', 'found', 'fixed', 'note'];

export function toEntries(rows) {
  const groups = new Map();
  for (const r of rows) if (r.status === 'Approved') {
    const key = r.entry || r.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const entries = [...groups].map(([id, g]) => {
    g.sort((a, b) => (RANK[a.source] ?? 9) - (RANK[b.source] ?? 9));
    const e = { id };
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
