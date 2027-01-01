'use strict';
{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = s => s ? `${MON[+s.slice(5, 7) - 1]} ${+s.slice(8)}, ${s.slice(0, 4)}` : '';
const month = s => s ? s.slice(0, 7) : '';
const showMonth = s => s ? `${MON[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}` : s;
const vinSort = s => s.startsWith('Under') ? 0 : parseInt(s, 10);
const vinName = k => k ? k + ',000s' : 'Under 1,000';
const LEADS = R2Rules.BUILD_ISSUES.slice(0, 3);
const MIN_CENTER = 5, PAGE = 25;

// Every way to slice the data. Filters, charts and the comparison table are all built from this list.
const DIMS = [
  { key: 'issue', name: 'Issue', get: e => [e.issue] },
  { key: 'state', name: 'State', get: e => [e.state] },
  { key: 'center', name: 'Delivery center', get: e => [e.delivery_center], min: MIN_CENTER },
  { key: 'vin', name: 'VIN range', get: e => [e.vin_range], sort: (a, b) => vinSort(a) - vinSort(b) },
  { key: 'part', name: 'Part of the car', get: e => [e.part] },
  { key: 'happened', name: 'Month it happened', get: e => [month(R2Rules.trendDate(e))], show: showMonth, sort: (a, b) => a.localeCompare(b) },
  { key: 'delivered', name: 'Month delivered', get: e => [month(e.delivery_date)], show: showMonth, sort: (a, b) => a.localeCompare(b) },
  { key: 'found', name: 'When it was found', get: e => [e.found] },
  { key: 'fixed', name: 'Fixed?', get: e => [e.fixed] },
  { key: 'source', name: 'Source', get: e => [...new Set(e.sources.map(s => s.type))] },
];
const MORE = ['happened', 'delivered', 'found', 'fixed', 'source'];
let moreOpen = false;
const dim = key => DIMS.find(d => d.key === key);
const show = (d, v) => d.show ? d.show(v) : v;
let all = [], mentions = [], today = '', limit = PAGE, side = 'center', axis = 'happened';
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
  const have = DIMS.filter(d => tally(all, d).length), extra = have.filter(d => MORE.includes(d.key));
  const open = moreOpen || extra.some(d => on[d.key]);
  $('more-filters').hidden = !extra.length; $('more-filters').textContent = open ? 'Fewer filters' : 'More filters'; $('more-filters').setAttribute('aria-expanded', open);
  $('filters').replaceChildren(...have.filter(d => open || !extra.includes(d)).map(d => {
    const opts = tally(all, d);
    const s = el('select', { id: 'f-' + d.key }, el('option', { value: '', textContent: 'Any' }),
      ...opts.map(([v, n]) => el('option', { value: v, textContent: `${show(d, v)} (${n})` })));
    s.onchange = () => set(d.key, s.value);
    return el('label', {}, d.name, s);
  }), el('label', {}, 'Search', Object.assign(el('input', { id: 'f-q', type: 'search' }), { oninput: e => set('q', e.target.value.trim()) })));
}

// Everything here ignores its own filter, so the other rows stay visible to compare and click.
const caught = e => e.found === 'Before handover';
function leads() {
  const list = all.filter(e => matches(e, 'issue')), up = new Map(R2Rules.recent(list, today).map(x => [x.issue, x]));
  $('leads').replaceChildren(...LEADS.map(k => {
    const mine = list.filter(e => e.issue === k), early = mine.filter(caught).length, r = up.get(k);
    const say = !mine.length ? 'No reports yet' : [r?.now && `${r.now} dated in the last 30 days`, early && `${early} caught before handover`].filter(Boolean).join(', ') || (mine.some(R2Rules.trendDate) ? 'None dated in the last 30 days' : 'Date not given');
    const b = el('button', { type: 'button', className: 'lead3', id: 'l-' + k }, el('b', { textContent: mine.length }), el('strong', { textContent: k }), el('span', { textContent: say }));
    b.setAttribute('aria-pressed', on.issue === k); b.onclick = () => set('issue', on.issue === k ? '' : k); return b;
  }));
  for (const m of document.querySelectorAll('.mark')) m.classList.toggle('on', on.issue === m.dataset.issue);
}

// Every step on the axis is drawn, including empty ones, so a gap in time or VINs looks like a gap.
function steps(list) {
  const have = tally(list, dim(axis)).map(x => x[0]); if (!have.length) return [];
  if (axis === 'vin') { const a = vinSort(have[0]), z = vinSort(have.at(-1)); return Array.from({ length: z - a + 1 }, (_, i) => vinName(a + i)); }
  const out = [], end = have.at(-1); let [y, m] = have[0].split('-').map(Number);
  for (let s = have[0]; s <= end; s = `${y}-${String(m).padStart(2, '0')}`) { out.push(s); if (++m > 12) { m = 1; y++; } }
  return out.slice(-18);
}
function trends() {
  const d = dim(axis), list = all.filter(e => matches(e, 'issue')), cols = steps(list), up = new Map(R2Rules.recent(list, today).map(x => [x.issue, x]));
  const count = (k, c) => list.filter(e => e.issue === k && d.get(e)[0] === c).length;
  const used = new Set(list.map(e => e.issue)), top = Math.max(1, ...[...used].flatMap(k => cols.map(c => count(k, c))));
  const short = (c, i) => { if (axis === 'vin') return c.replace(',000s', 'k').replace('Under 1,000', '0k'); return i && !c.endsWith('-01') ? MON[+c.slice(5) - 1] : `${MON[+c.slice(5) - 1]} ’${c.slice(2, 4)}`; };
  const every = Math.ceil(cols.length / (innerWidth < 620 ? 7 : 12));
  const row = k => {
    const n = list.filter(e => e.issue === k).length, r = up.get(k) ?? { now: 0, before: 0 }, big = LEADS.includes(k);
    const bits = cols.map(c => { const v = count(k, c), i = el('i', { className: v ? '' : 'z', title: `${k}, ${show(d, c)}: ${v}` }); i.style.setProperty('--h', `${v / top * 100}%`); return i; });
    const plot = el('span', { className: 'cols' }, ...bits); plot.setAttribute('aria-hidden', 'true');
    const b = el('button', { type: 'button', className: 'trend trow' + (big ? ' big' : ''), id: 't-' + k }, el('span', { className: 'n', textContent: k }), plot, el('b', {}, String(n), el('span', { className: 'sr', textContent: ' reports in total,' })),
      el('span', { className: 'r' + (r.now >= 3 && r.now >= 2 * r.before ? ' up' : '') }, r.now ? `+${r.now}` : '0', el('span', { className: 'sr', textContent: ' in the last 30 days' })));
    b.setAttribute('aria-pressed', on.issue === k); b.onclick = () => set('issue', on.issue === k ? '' : k); return b;
  };
  const block = (name, ks) => ks.length ? [el('h3', { className: 'group', textContent: name }), ...ks.map(row)] : [];
  const by = (a, b) => list.filter(e => e.issue === b).length - list.filter(e => e.issue === a).length;
  const build = [...LEADS, ...R2Rules.BUILD_ISSUES.slice(3).filter(k => used.has(k)).sort(by)], rest = R2Rules.SYSTEM_ISSUES.filter(k => used.has(k)).sort(by);
  const marks = el('span', { className: 'cols' }, ...cols.map((c, i) => el('i', { textContent: i % every ? '' : short(c, i) })));
  const ax = el('div', { className: 'trend axis' }, el('span'), marks); ax.setAttribute('aria-hidden', 'true');
  const th = el('div', { className: 'trend thead' }, ...['Issue', show0(), 'Total', '30 days'].map(t => el('span', { textContent: t }))); th.setAttribute('aria-hidden', 'true');
  $('trend').replaceChildren(th, ...block('Build and delivery', build), ...block('How the car works', rest), ax);
  $('trend-sub').textContent = { happened: 'Reports per month. Select an issue to filter the page.', delivered: 'Reports by the month the car was delivered.', vin: 'Reports per 1,000 VINs, in build order. A cluster can point to one production batch.' }[axis];
  const blank = list.filter(e => !d.get(e)[0]).length;
  $('trend-foot').textContent = blank ? `${blank} of ${list.length} reports do not give the ${{ vin: 'VIN range', delivered: 'delivery date', happened: 'date it happened' }[axis]}, so they are in the totals but not in the columns${axis === 'happened' ? ' or the 30-day count' : ''}.` : '';
  $('axis').replaceChildren(...[['happened', 'Month it happened'], ['delivered', 'Month delivered'], ['vin', 'VIN range']].map(([k, t]) => { const b = el('button', { type: 'button', id: 'a-' + k, textContent: t }); b.setAttribute('aria-pressed', axis === k); b.onclick = () => { axis = k; draw(); }; return b; }));
}
const show0 = () => axis === 'vin' ? 'By VIN range' : 'By month';

function bars() {
  const d = dim(side), rows = tally(all.filter(e => matches(e, d.key)), d), kept = rows.filter(r => r[1] >= (d.min ?? 1) || on[d.key] === r[0]);
  const top = Math.max(1, ...kept.map(r => r[1])), blank = all.filter(e => matches(e, d.key) && !d.get(e).some(Boolean)).length, held = rows.length - kept.length;
  $('side-title').textContent = { center: 'By delivery center', part: 'By part of the car', found: 'By when it was found', fixed: 'Fixed or not', source: 'By source' }[side];
  const out = kept.slice(0, 12).map(([v, n]) => {
    const i = el('i'); i.style.width = `${n / top * 100}%`;
    const b = el('button', { className: 'bar', type: 'button', id: `b-${d.key}-${v}` }, el('span', { textContent: show(d, v) }), el('span', {}, i), el('b', { textContent: n }));
    b.setAttribute('aria-pressed', on[d.key] === v); b.onclick = () => set(d.key, on[d.key] === v ? '' : v); return b;
  });
  if (!kept.length) { const p = el('p', { textContent: held ? `No center has ${d.min} reports yet, which is too few to compare fairly. ` : 'No report says this yet. Owners are the best source for it. ' }); p.append(el('a', { href: 'report.html', textContent: 'Add a report' })); out.push(el('div', { className: 'blank' }, p)); }
  const say = []; if (held && kept.length) say.push(`${held} more with fewer than ${d.min} reports.`); if (blank && kept.length) say.push(`${blank} ${blank === 1 ? 'report does' : 'reports do'} not say.`);
  if (say.length) out.push(el('p', { className: 'dim small foot', textContent: say.join(' ') }));
  $('bars').replaceChildren(...out);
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
      if (n) { td.className = n / top > .6 && top > 2 ? 'on deep' : 'on'; td.style.setProperty('--a', top > 2 ? `${n / top > .6 ? 100 : 14 + 30 * n / top}%` : '18%'); }
      return td;
    })))));
}

function map() {
  const d = dim('state'), n = new Map(tally(all.filter(e => matches(e, 'state')), d)), top = Math.max(1, ...n.values());
  $('map').replaceChildren(...TILES.map(([s, x, y]) => {
    const c = n.get(s) ?? 0, t = el(c ? 'button' : 'span', { className: c ? (c / top > .6 && top > 2 ? 'tile on deep' : 'tile on') : 'tile' }, s, ...(c ? [el('b', { textContent: c }), el('span', { className: 'sr', textContent: c === 1 ? ' report' : ' reports' })] : []));
    t.style.gridArea = `${y + 1} / ${x + 1}`;
    if (c) { t.type = 'button'; t.id = 'm-' + s; t.style.setProperty('--a', top > 2 ? `${c / top > .6 ? 100 : 14 + 30 * c / top}%` : '24%'); t.setAttribute('aria-pressed', on.state === s); t.onclick = () => set('state', on.state === s ? '' : s); }
    return t;
  }));
  const blank = all.filter(e => matches(e, 'state') && !TILES.some(t => t[0] === e.state)).length;
  $('map-foot').textContent = `NHTSA complaints use the owner's home state.${blank ? ` ${blank} ${blank === 1 ? 'report gives' : 'reports give'} no US state.` : ''}`;
}

const link = (href, words) => /^https:\/\//.test(href) ? el('a', { href, textContent: words, rel: 'noopener nofollow ugc' }) : words;
function drawMentions() {
  $('said').hidden = !mentions.length;
  if (!mentions.length) return;
  const list = mentions.filter(m => (!on.issue || m.issue === on.issue) && (!on.state || m.state === on.state) && (!on.happened || month(m.date) === on.happened));
  const n = new Map(); for (const m of list) n.set(m.issue, (n.get(m.issue) ?? 0) + 1);
  $('mention-counts').textContent = [...n].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ') || 'None match these filters.';
  $('mentions').replaceChildren(...list.slice(0, 50).map(m => el('li', {}, link(m.url, `${m.issue} on ${m.from}`), [m.state, day(m.date)].filter(Boolean).map(x => ', ' + x).join(''))));
}

function report(e) {
  const facts = [e.city && e.state ? `${e.city}, ${e.state}` : e.state, e.issue_date ? `happened ${day(e.issue_date)}` : e.reported_date && `reported ${day(e.reported_date)}`, e.delivery_date && `delivered ${day(e.delivery_date)}`,
    e.delivery_center && `from ${e.delivery_center}`, e.vin_range && `VIN ${e.vin_range}`, e.part, e.found !== 'Before handover' && e.found, e.fixed && `fixed: ${e.fixed.toLowerCase()}`].filter(Boolean).join(' · ');
  const src = el('p', { className: 'small' }, 'Sources: ');
  e.sources.forEach((s, i) => {
    const words = s.type === 'NHTSA' ? `NHTSA complaint ${s.ref}` : s.type === 'Owner' ? 'Owner report' : `${s.type === 'News' ? 'News report,' : 'Post on'} ${s.url ? s.url.split('/')[2].replace(/^www\./, '') : 'the web'}`;
    src.append(i ? ', ' : '', /^https:\/\//.test(s.url) ? el('a', { href: s.url, textContent: words, rel: 'noopener nofollow ugc' }) : words);
  });
  const left = el('div', {}, el('h3', { textContent: e.issue }), el('p', { className: 'dim small', textContent: facts }));
  if (caught(e)) left.append(el('span', { className: 'tag', textContent: 'Caught before handover' }));
  if (e.maybe_same_as) left.append(el('span', { className: 'tag', textContent: `Possible duplicate of ${e.maybe_same_as.replace(/^N(?=\d)/, 'NHTSA ')}` }));
  const right = el('div'); if (e.note) right.append(el('p', { textContent: e.note })); right.append(src);
  const n = el('article', { className: 'report', id: e.id }, left, right);
  return n;
}

function draw() {
  const list = all.filter(e => matches(e)), active = Object.keys(on).length;
  for (const d of DIMS) { const s = $('f-' + d.key); if (s) { s.value = on[d.key] ?? ''; s.classList.toggle('set', !!on[d.key]); } }
  if ($('f-q') !== document.activeElement) $('f-q').value = on.q ?? '';
  $('count').textContent = active ? `${list.length} of ${all.length} reports` : `${all.length} reports`;
  $('clear').hidden = !active;
  const focus = document.activeElement?.id;
  leads(); trends(); map(); bars(); drawMentions();
  if (focus && $(focus) && document.activeElement?.id !== focus) $(focus).focus({ preventScroll: true }); // redrawing must not lose the keyboard position
  cross(list);
  $('list').replaceChildren(...(list.length ? list.slice(0, limit).map(report) : [el('p', { className: 'empty', textContent: 'No reports match these filters.' })]));
  $('more').hidden = list.length <= limit;
  const q = new URLSearchParams(on).toString();
  try { history.replaceState(null, '', q ? '?' + q : location.pathname); } catch {}
}

// Cells that start with = + - @ could run as formulas in a spreadsheet, so they get a leading quote.
const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function csv(list) {
  const cols = ['id', 'issue', 'state', 'city', 'delivery_center', 'vin_range', 'issue_date', 'delivery_date', 'reported_date', 'found', 'fixed', 'part', 'maybe_same_as', 'note'];
  return [[...cols, 'sources'], ...list.map(e => [...cols.map(c => e[c]), e.sources.map(s => `${s.type} ${s.ref} ${s.url}`.replace(/\s+/g, ' ').trim()).join('; ')])].map(r => r.map(cell).join(',')).join('\r\n');
}
$('csv').onclick = () => {
  const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + csv(all.filter(e => matches(e)))], { type: 'text/csv' })), download: 'r2it-reports.csv' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
};
$('link').onclick = async () => { let ok = true; try { await navigator.clipboard.writeText(location.href); } catch { ok = false; } $('link').textContent = ok ? 'Copied' : 'Copy the address bar instead'; setTimeout(() => $('link').textContent = 'Copy link', 2000); };
$('more-filters').onclick = () => { moreOpen = $('more-filters').getAttribute('aria-expanded') !== 'true'; if (!moreOpen) for (const k of MORE) delete on[k]; drawFilters(); draw(); };
$('clear').onclick = () => { for (const k in on) delete on[k]; $('f-q').value = ''; limit = PAGE; draw(); $('count').focus(); };
$('more').onclick = () => { limit += PAGE; draw(); };
$('across').append(...['state', 'happened', 'vin', 'delivered', 'center', 'part', 'found', 'source'].map(k => el('option', { value: k, textContent: dim(k).name })));
$('across').onchange = draw;
$('side').append(...['center', 'part', 'found', 'fixed', 'source'].map(k => el('option', { value: k, textContent: dim(k).name })));
$('side').onchange = () => { side = $('side').value; draw(); };
$('car').innerHTML = CAR; // our own fixed drawing, never report text
for (const m of document.querySelectorAll('.mark')) m.onclick = () => set('issue', on.issue === m.dataset.issue ? '' : m.dataset.issue);
let wide = innerWidth; addEventListener('resize', () => { if ((wide < 620) !== (innerWidth < 620)) { wide = innerWidth; if (all.length) draw(); } });
document.title = SITE_NAME + ': R2 issue tracker'; document.querySelector('[data-name]').textContent = SITE_NAME;

fetch('data/reports.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
  all = d.entries.filter(e => e.issue !== 'No problems'); today = d.checked; mentions = d.mentions ?? [];
  for (const [k, v] of new URLSearchParams(location.search)) if (v && (k === 'q' || dim(k))) on[k] = v;
  drawFilters();
  $('fresh').textContent = `Last checked ${new Date(d.checked).toLocaleDateString('en-US', { dateStyle: 'medium' })}. ${all.length} reports so far, including every R2 complaint filed with NHTSA.`;
  if (Date.now() - Date.parse(d.checked) > 3 * 864e5) $('fresh').textContent = `The daily update has not worked since ${new Date(d.checked).toLocaleDateString('en-US', { dateStyle: 'medium' })}, so newer reports are missing.`;
  draw();
}).catch(() => { $('fresh').textContent = 'The reports did not load. Please refresh the page.'; });
}
