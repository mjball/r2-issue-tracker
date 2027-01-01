'use strict';
{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = s => s ? `${MON[+s.slice(5, 7) - 1]} ${+s.slice(8)}, ${s.slice(0, 4)}` : '';
const month = s => s ? s.slice(0, 7) : '';
const showMonth = s => s ? `${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}` : s;
const vinSort = s => s.startsWith('Under') ? 0 : parseInt(s, 10);
const MIN_CENTER = 5, PAGE = 25;

// Every way to slice the data. Filters, charts and the comparison table are all built from this list.
const DIMS = [
  { key: 'issue', name: 'Issue', get: e => [e.issue] },
  { key: 'state', name: 'State', get: e => [e.state] },
  { key: 'center', name: 'Delivery center', get: e => [e.delivery_center], min: MIN_CENTER },
  { key: 'vin', name: 'VIN range', get: e => [e.vin_range], sort: (a, b) => vinSort(a) - vinSort(b) },
  { key: 'happened', name: 'Month it happened', get: e => [month(e.issue_date)], show: showMonth, sort: (a, b) => a.localeCompare(b) },
  { key: 'delivered', name: 'Month delivered', get: e => [month(e.delivery_date)], show: showMonth, sort: (a, b) => a.localeCompare(b) },
  { key: 'found', name: 'When it was found', get: e => [e.found] },
  { key: 'fixed', name: 'Fixed?', get: e => [e.fixed] },
  { key: 'source', name: 'Source', get: e => [...new Set(e.sources.map(s => s.type))] },
];
const dim = key => DIMS.find(d => d.key === key);
const show = (d, v) => d.show ? d.show(v) : v;
let all = [], notices = [], mentions = [], openNotices = false, limit = PAGE, where = 'center', when = 'happened';
const on = {}; // active filters, key -> value; `q` is the search box

const matches = (e, skip) => DIMS.every(d => d.key === skip || !on[d.key] || d.get(e).includes(on[d.key]))
  && (!on.q || [e.note, e.city, e.issue, e.id, ...e.sources.map(s => s.ref)].join(' ').toLowerCase().includes(on.q.toLowerCase()));
function tally(list, d) {
  const m = new Map();
  for (const e of list) for (const v of d.get(e)) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].sort(d.sort ? (a, b) => d.sort(a[0], b[0]) : (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
function set(key, v) { if (v) on[key] = v; else delete on[key]; limit = PAGE; draw(); }

function drawFilters() {
  // A filter with nothing to choose from yet stays out of the way.
  $('filters').replaceChildren(...DIMS.filter(d => tally(all, d).length).map(d => {
    const opts = tally(all, d);
    const s = el('select', { id: 'f-' + d.key }, el('option', { value: '', textContent: 'All' }),
      ...opts.map(([v, n]) => el('option', { value: v, textContent: `${show(d, v)} (${n})` })));
    s.onchange = () => set(d.key, s.value);
    return el('label', {}, d.name, s);
  }), el('label', {}, 'Search the text', Object.assign(el('input', { id: 'f-q', type: 'search' }), { oninput: e => set('q', e.target.value.trim()) })));
}

// A chart ignores its own filter, so the other bars stay visible to compare and click.
function chart(d, title, swap) {
  const rows = tally(all.filter(e => matches(e, d.key)), d), kept = rows.filter(r => r[1] >= (d.min ?? 1) || on[d.key] === r[0]);
  const top = Math.max(1, ...kept.map(r => r[1])), blank = all.filter(e => matches(e, d.key) && !d.get(e).some(Boolean)).length, held = rows.length - kept.length;
  const box = el('section', {}, el('div', { className: 'head' }, el('h2', { textContent: title }), ...(swap ? [swap] : [])));
  for (const [v, n] of kept) {
    const i = el('i'); i.style.width = `${n / top * 100}%`;
    const b = el('button', { className: 'bar', type: 'button', id: `b-${d.key}-${v}` }, el('span', { textContent: show(d, v) }), el('span', {}, i), el('b', { textContent: n }));
    b.setAttribute('aria-pressed', on[d.key] === v);
    b.onclick = () => set(d.key, on[d.key] === v ? '' : v);
    box.append(b);
  }
  const say = [];
  if (held) say.push(`${held} ${held === 1 ? 'center has' : 'centers have'} fewer than ${d.min} reports, too few to compare.`);
  if (blank) say.push(`${blank} ${blank === 1 ? 'report does' : 'reports do'} not say.`);
  if (!rows.length) say.push('This fills in as owners add reports.');
  if (say.length) box.append(el('p', { className: 'dim small', textContent: say.join(' ') }));
  return box;
}
function swapper(id, options, value, go) {
  const s = el('select', { id }, ...options.map(k => el('option', { value: k, textContent: dim(k).name, selected: k === value })));
  s.setAttribute('aria-label', 'Chart shows'); s.onchange = () => { go(s.value); draw(); }; return s;
}

function cross(list) {
  const r = dim('issue'), c = dim($('across').value), cols = tally(list, c).filter(x => x[1] >= (c.min ?? 1)).map(x => x[0]), rows = tally(list, r);
  const count = (a, b) => list.filter(e => r.get(e).includes(a) && c.get(e).includes(b)).length;
  const top = Math.max(1, ...rows.flatMap(([a]) => cols.map(b => count(a, b))));
  if (!cols.length) return $('cross').replaceChildren(el('tbody', {}, el('tr', {}, el('td', { textContent: 'Not enough data yet for this comparison.' }))));
  $('cross').replaceChildren(
    el('thead', {}, el('tr', {}, el('th', { textContent: 'Issue' }), ...cols.map(v => el('th', { scope: 'col', textContent: show(c, v) })))),
    el('tbody', {}, ...rows.map(([a]) => el('tr', {}, el('th', { scope: 'row', textContent: a }), ...cols.map(b => {
      const n = count(a, b), td = el('td', { textContent: n || '' });
      if (n) { td.className = 'on'; td.style.setProperty('--a', `${12 + 33 * n / top}%`); }
      return td;
    })))));
}

function map() {
  const d = dim('state'), n = new Map(tally(all.filter(e => matches(e, 'state')), d)), top = Math.max(1, ...n.values());
  $('map').replaceChildren(...TILES.map(([s, x, y]) => {
    const c = n.get(s) ?? 0, t = el(c ? 'button' : 'span', { className: c ? 'tile on' : 'tile' }, s, ...(c ? [el('b', { textContent: c }), el('span', { className: 'sr', textContent: c === 1 ? ' report' : ' reports' })] : []));
    t.style.gridArea = `${y + 1} / ${x + 1}`;
    if (c) { t.type = 'button'; t.id = 'm-' + s; t.style.setProperty('--a', `${12 + 33 * c / top}%`); t.setAttribute('aria-pressed', on.state === s); t.onclick = () => set('state', on.state === s ? '' : s); }
    return t;
  }));
}

const link = (href, words) => /^https:\/\//.test(href) ? el('a', { href, textContent: words, rel: 'noopener nofollow ugc' }) : words;
// Notices and news are about the whole country, so only the issue filter applies to them.
function known() {
  const list = [...notices, ...NEWS.map(n => ({ ...n, kind: 'News' }))].filter(n => !on.issue || n.issue === on.issue).sort((a, b) => b.date.localeCompare(a.date));
  const nth = {}, some = openNotices || on.issue ? list : list.filter(n => (nth[n.kind] = (nth[n.kind] ?? 0) + 1) <= 2); // the newest two of each kind
  $('notices').replaceChildren(...(some.length ? some.map(n => {
    const by = n.kind === 'News' ? n.from : n.kind === 'Recall' ? `NHTSA ${n.id}` : `Rivian ${n.id}`;
    const size = n.vehicles ? ` · up to ${n.vehicles.toLocaleString('en-US')} ${n.other_models ? 'vehicles, including R1s' : 'R2s'}` : '';
    return el('article', { className: 'report' }, el('h3', { textContent: `${n.kind}: ${n.issue}` }), el('p', { className: 'dim small' }, `${day(n.date)}${size} · `, link(n.url, by)), el('p', { textContent: n.text }));
  }) : [el('p', { textContent: `No recall, bulletin or news for ${on.issue} yet.` })]));
  $('all-notices').hidden = !!on.issue || (!openNotices && some.length === list.length);
  $('all-notices').textContent = openNotices ? 'Show fewer' : `Show all ${list.length}`;
}

function drawMentions() {
  $('said').hidden = !mentions.length;
  if (!mentions.length) return;
  const list = mentions.filter(m => (!on.issue || m.issue === on.issue) && (!on.state || m.state === on.state) && (!on.happened || month(m.date) === on.happened));
  const n = new Map(); for (const m of list) n.set(m.issue, (n.get(m.issue) ?? 0) + 1);
  $('mention-counts').textContent = [...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ') || 'None match these filters.';
  $('mentions').replaceChildren(...list.slice(0, 50).map(m => el('li', {}, link(m.url, `${m.issue} on ${m.from}`), [m.state, day(m.date)].filter(Boolean).map(x => ', ' + x).join(''))));
}

function report(e) {
  const facts = [e.city && e.state ? `${e.city}, ${e.state}` : e.state, e.issue_date && `happened ${day(e.issue_date)}`, e.delivery_date && `delivered ${day(e.delivery_date)}`,
    e.delivery_center && `from ${e.delivery_center}`, e.vin_range && `VIN ${e.vin_range}`, e.found, e.fixed && `fixed: ${e.fixed.toLowerCase()}`].filter(Boolean).join(' · ');
  const src = el('p', { className: 'small' }, 'Sources: ');
  e.sources.forEach((s, i) => {
    const words = s.type === 'NHTSA' ? `NHTSA complaint ${s.ref}` : s.type === 'Owner' ? 'Owner report' : `Post on ${s.url ? s.url.split('/')[2].replace(/^www\./, '') : 'the web'}`;
    src.append(i ? ', ' : '', /^https:\/\//.test(s.url) ? el('a', { href: s.url, textContent: words, rel: 'noopener nofollow ugc' }) : words);
  });
  const n = el('article', { className: 'report', id: e.id }, el('h3', { textContent: e.issue }), el('p', { className: 'dim small', textContent: facts }));
  if (e.note) n.append(el('p', { textContent: e.note }));
  n.append(src);
  if (e.maybe_same_as) n.append(el('p', {}, el('span', { className: 'flag', textContent: `Possible duplicate of ${e.maybe_same_as.replace(/^N(?=\d)/, 'NHTSA ')}` })));
  return n;
}

function draw() {
  const list = all.filter(e => matches(e)), active = Object.keys(on).length;
  for (const d of DIMS) { const s = $('f-' + d.key); if (s) s.value = on[d.key] ?? ''; }
  if ($('f-q') !== document.activeElement) $('f-q').value = on.q ?? '';
  $('count').textContent = active ? `${list.length} of ${all.length} reports` : `${all.length} reports`;
  $('clear').hidden = !active;
  const focus = document.activeElement?.id;
  map(); known(); drawMentions();
  $('charts').replaceChildren(chart(dim('issue'), 'What goes wrong'),
    chart(dim(where), 'Where', swapper('where', ['center', 'state'], where, v => where = v)),
    chart(dim(when), 'When', swapper('when', ['happened', 'delivered'], when, v => when = v)),
    chart(dim('vin'), 'VIN range'));
  if (focus && $(focus) && document.activeElement?.id !== focus) $(focus).focus({ preventScroll: true }); // redrawing must not lose the keyboard position
  cross(list);
  $('few').hidden = list.length >= 30 || !all.length;
  $('few').textContent = `With only ${list.length} ${list.length === 1 ? 'report' : 'reports'} here, a difference between places or VIN ranges may be chance.`;
  $('list').replaceChildren(...(list.length ? list.slice(0, limit).map(report) : [el('p', { className: 'empty', textContent: globalThis.NOTHING ?? 'No reports match these filters.' })]));
  $('more').hidden = list.length <= limit;
  const q = new URLSearchParams(on).toString();
  try { history.replaceState(null, '', q ? '?' + q : location.pathname); } catch {}
}

// Cells that start with = + - @ could run as formulas in a spreadsheet, so they get a leading quote.
const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function csv(list) {
  const cols = ['id', 'issue', 'state', 'city', 'delivery_center', 'vin_range', 'issue_date', 'delivery_date', 'reported_date', 'found', 'fixed', 'maybe_same_as', 'note'];
  return [[...cols, 'sources'], ...list.map(e => [...cols.map(c => e[c]), e.sources.map(s => `${s.type} ${s.ref} ${s.url}`.replace(/\s+/g, ' ').trim()).join('; ')])].map(r => r.map(cell).join(',')).join('\r\n');
}
$('csv').onclick = () => {
  const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + csv(all.filter(e => matches(e)))], { type: 'text/csv' })), download: 'r2it-reports.csv' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
};
$('link').onclick = async () => { let ok = true; try { await navigator.clipboard.writeText(location.href); } catch { ok = false; } $('link').textContent = ok ? 'Copied' : 'Copy the address bar instead'; setTimeout(() => $('link').textContent = 'Copy link to this view', 2000); };
$('clear').onclick = () => { for (const k in on) delete on[k]; $('f-q').value = ''; limit = PAGE; draw(); $('count').focus(); };
$('all-notices').onclick = () => { openNotices = !openNotices; draw(); };
$('more').onclick = () => { limit += PAGE; draw(); };
$('across').append(...['state', 'vin', 'happened', 'delivered', 'center', 'found', 'source'].map(k => el('option', { value: k, textContent: dim(k).name })));
$('across').onchange = draw;
document.title = SITE_NAME + ': R2 issue tracker'; document.querySelector('[data-name]').textContent = SITE_NAME;

fetch('data/reports.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
  all = d.entries; notices = d.notices ?? []; mentions = d.mentions ?? [];
  drawFilters();
  for (const [k, v] of new URLSearchParams(location.search)) if (v && (k === 'q' || dim(k))) on[k] = v;
  $('fresh').textContent = `Last checked ${new Date(d.checked).toLocaleDateString('en-US', { dateStyle: 'medium' })}. Includes all ${d.nhtsa_complaints} R2 complaints filed with NHTSA so far.`;
  if (Date.now() - Date.parse(d.checked) > 3 * 864e5) $('fresh').textContent = `The daily update has not worked since ${new Date(d.checked).toLocaleDateString('en-US', { dateStyle: 'medium' })}, so newer reports are missing.`;
  const up = R2Rules.rising(all, d.checked);
  $('rise').hidden = !up.length;
  $('rising').replaceChildren(...up.map(x => {
    const b = el('button', { type: 'button', textContent: x.issue }); b.onclick = () => set('issue', x.issue);
    return el('li', {}, b, ` ${x.now} in the last 30 days, ${x.before || 'none'} in the 30 days before. ${x.states.length > 1 ? `Spread over ${x.states.length} states.` : x.states.length ? `All in ${x.states[0]}.` : ''}`);
  }));
  draw();
}).catch(() => { $('fresh').textContent = 'The reports did not load. Please refresh the page.'; });
}
