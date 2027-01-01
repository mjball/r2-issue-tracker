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
const MIN_CENTER = 5, PAGE = 25, FIRST = innerWidth < 620 ? 6 : 12;

// Every way to slice the data. Filters, charts and the comparison table are all built from this list.
const DIMS = [
  { key: 'area', name: 'Area', get: e => [R2Rules.groupOf(e.issue)] },
  { key: 'issue', name: 'Issue', get: e => [e.issue] },
  { key: 'state', name: 'State', get: e => [e.state] },
  { key: 'center', name: 'Delivery center', get: e => [e.delivery_center], min: MIN_CENTER },
  { key: 'vin', name: 'VIN range', get: e => [e.vin_range], sort: (a, b) => vinSort(a) - vinSort(b) },
  { key: 'part', name: 'Part of the car', get: e => [e.part] },
  { key: 'happened', name: 'Month it happened', get: e => [month(R2Rules.trendDate(e))], show: showMonth, sort: (a, b) => a.localeCompare(b) },
  { key: 'delivered', name: 'Month delivered', get: e => [month(e.delivery_date)], show: showMonth, sort: (a, b) => a.localeCompare(b) },
  { key: 'found', name: 'When it showed up', get: e => [timing(e)] },
  { key: 'fixed', name: 'Fixed?', get: e => [e.fixed] },
  { key: 'source', name: 'Source', get: e => [...new Set(e.sources.map(s => s.type))] },
];
// The site opens on problems a quality check could have caught: present at handover, or showing within a week.
const { timing } = R2Rules, EARLY = ['Before handover', 'At delivery', 'First week'];
const VIEWS = { '': e => EARLY.includes(timing(e)), later: e => timing(e) === 'Later', unknown: e => timing(e) === 'Not known', all: () => true };
const PLACE = ['state', 'center', 'vin', 'delivered']; // the filters that also make sense for a car with no problems
const MORE = ['part', 'happened', 'delivered', 'found', 'fixed', 'source'];
let moreOpen = false;
const dim = key => DIMS.find(d => d.key === key);
const show = (d, v) => d.show ? d.show(v) : v;
let allCards = false, all = [], clean = [], mentions = [], today = '', limit = PAGE, side = 'center', axis = 'happened';
const on = {}; // active filters, key -> value; `q` is the search box

// Every count on the page is cars, so one car with ten problems counts once.
const cars = list => new Set(list.map(e => e.car)).size, some = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const matches = (e, skip) => (skip === 'when' || VIEWS[on.when ?? ''](e)) && (!on.car || e.car === on.car) && DIMS.every(d => d.key === skip || !on[d.key] || d.get(e).includes(on[d.key]))
  && (!on.q || [e.note, e.city, e.issue, e.id, ...e.sources.map(s => s.ref)].join(' ').toLowerCase().includes(on.q.toLowerCase()));
function tally(list, d) {
  const m = new Map();
  for (const e of list) for (const v of d.get(e)) if (v) { if (!m.has(v)) m.set(v, new Set()); m.get(v).add(e.car); }
  return [...m].map(([v, s]) => [v, s.size]).sort(d.sort ? (a, b) => d.sort(a[0], b[0]) : (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
function set(key, v) { if (v) on[key] = v; else delete on[key]; limit = PAGE; draw(); }

function drawFilters() {
  // A filter with nothing to choose from yet stays out of the way.
  const from = d => PLACE.includes(d.key) ? all.concat(clean) : all;
  const have = DIMS.filter(d => tally(from(d), d).length), extra = have.filter(d => MORE.includes(d.key));
  const open = moreOpen || extra.some(d => on[d.key]);
  $('more-filters').hidden = !extra.length; $('more-filters').textContent = open ? 'Fewer filters' : 'More filters'; $('more-filters').setAttribute('aria-expanded', open);
  $('filters').replaceChildren(...have.filter(d => open || !extra.includes(d)).map(d => {
    const opts = tally(from(d), d);
    const s = el('select', { id: 'f-' + d.key }, el('option', { value: '', textContent: 'Any' }),
      ...opts.map(([v]) => el('option', { value: v, textContent: show(d, v) })));
    s.onchange = () => set(d.key, s.value);
    return el('label', {}, d.name, s);
  }), el('label', {}, 'Search', Object.assign(el('input', { id: 'f-q', type: 'search' }), { oninput: e => set('q', e.target.value.trim()) })));
}

// Everything here ignores its own filter, so the other rows stay visible to compare and click.
const caught = e => e.found === 'Before handover';
function views() {
  const list = all.filter(e => matches(e, 'when')), n = k => cars(list.filter(VIEWS[k])), t = k => cars(list.filter(e => timing(e) === k));
  $('views').replaceChildren(...[['', 'At delivery or in the first week', `${t('Before handover')} stopped before handover, ${t('At delivery')} at delivery, ${t('First week')} in the first week`],
    ['later', 'Later', 'After the first week'], ['unknown', 'Not known', 'The report does not say when'], ['all', 'All cars', 'Everything in the guide']].map(([k, name, say]) => {
    const b = el('button', { type: 'button', className: 'view', id: 'v-' + k }, el('b', { textContent: n(k) }), el('strong', { textContent: name }), el('span', { textContent: say }));
    b.setAttribute('aria-pressed', (on.when ?? '') === k); b.onclick = () => set('when', k); return b;
  }));
  const now = all.filter(e => matches(e, 'area'));
  for (const m of document.querySelectorAll('.mark')) {
    const a = m.dataset.area, t = m.querySelector('text'); t.dataset.name ??= t.textContent;
    t.textContent = `${t.dataset.name} ${cars(now.filter(e => R2Rules.groupOf(e.issue) === a))}`; m.classList.toggle('on', on.area === a);
  }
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
  const count = (k, c) => cars(list.filter(e => e.issue === k && d.get(e)[0] === c));
  const used = new Set(list.map(e => e.issue)), top = Math.max(1, ...[...used].flatMap(k => cols.map(c => count(k, c))));
  const short = (c, i) => { if (axis === 'vin') return c.replace(',000s', 'k').replace('Under 1,000', '0k'); return i && !c.endsWith('-01') ? MON[+c.slice(5) - 1] : `${MON[+c.slice(5) - 1]} ’${c.slice(2, 4)}`; };
  const every = Math.ceil(cols.length / (innerWidth < 620 ? 7 : 12));
  const row = k => {
    const n = cars(list.filter(e => e.issue === k)), r = up.get(k) ?? { now: 0, before: 0 };
    const bits = cols.map(c => { const v = count(k, c), i = el('i', { className: v ? '' : 'z', title: `${k}, ${show(d, c)}: ${v}` }); i.style.setProperty('--h', `${v / top * 100}%`); return i; });
    const dated = cols.some(c => count(k, c)), plot = dated ? el('span', { className: 'cols' }, ...bits) : el('span', { className: 'nodate', textContent: { happened: 'No dates given', delivered: 'No delivery dates given', vin: 'No VIN ranges given' }[axis] }); plot.setAttribute('aria-hidden', 'true');
    const b = el('button', { type: 'button', className: 'trend trow', id: 't-' + k }, el('span', { className: 'n', textContent: k }), plot, el('b', {}, String(n), el('span', { className: 'sr', textContent: ' cars in total,' })),
      el('span', { className: 'r' + (r.now >= 3 && r.now >= 2 * r.before ? ' up' : '') }, r.now ? `+${r.now}` : '0', el('span', { className: 'sr', textContent: ' in the last 30 days' })));
    b.setAttribute('aria-pressed', on.issue === k); b.onclick = () => set('issue', on.issue === k ? '' : k); return b;
  };
  const size = k => cars(list.filter(e => e.issue === k)), sum = g => cars(list.filter(e => g.issues.includes(e.issue)));
  const groups = R2Rules.GROUPS.filter(sum).sort((a, b) => (a.name === 'Other') - (b.name === 'Other') || sum(b) - sum(a));
  const marks = el('span', { className: 'cols' }, ...cols.map((c, i) => el('i', { textContent: i % every ? '' : short(c, i) })));
  const ax = el('div', { className: 'trend axis' }, el('span'), marks); ax.setAttribute('aria-hidden', 'true');
  const th = el('div', { className: 'trend thead' }, ...['Issue', show0(), 'Total', '30 days'].map(t => el('span', { textContent: t }))); th.setAttribute('aria-hidden', 'true');
  $('trend').replaceChildren(th, ...groups.flatMap(g => [el('h3', { className: 'group' }, g.name, el('span', { textContent: sum(g) })), ...g.issues.filter(k => used.has(k)).sort((a, b) => size(b) - size(a)).map(row)]), ax);
  if (!groups.length) $('trend').replaceChildren(el('p', { className: 'blank', textContent: 'No reports match these filters.' }));
  $('trend-sub').textContent = { happened: 'Cars per month. Select an issue to filter the page.', delivered: 'Cars by the month they were delivered.', vin: 'Cars per 1,000 VINs, in build order. A cluster can point to one production batch.' }[axis];
  const blank = list.filter(e => !d.get(e)[0]).length;
  $('trend-foot').textContent = blank ? `${blank} of ${list.length} problems do not give the ${{ vin: 'VIN range', delivered: 'delivery date', happened: 'date it happened' }[axis]}, so they are in the totals but not in the columns${axis === 'happened' ? ' or the 30-day count' : ''}.` : '';
  $('axis').replaceChildren(...[['happened', 'Month'], ['delivered', 'Delivery month'], ['vin', 'VIN range']].map(([k, t]) => { const b = el('button', { type: 'button', id: 'a-' + k, textContent: t }); b.setAttribute('aria-pressed', axis === k); b.onclick = () => { axis = k; draw(); }; return b; }));
}
const show0 = () => axis === 'vin' ? 'By VIN range' : 'By month';

function bars() {
  const d = dim(side), rows = tally(all.filter(e => matches(e, d.key)), d), kept = rows.filter(r => r[1] >= (d.min ?? 1) || on[d.key] === r[0]);
  const top = Math.max(1, ...kept.map(r => r[1])), blank = cars(all.filter(e => matches(e, d.key) && !d.get(e).some(Boolean))), held = rows.length - kept.length;
  $('side-title').textContent = { center: 'By delivery center', part: 'By part of the car', found: 'By when it showed up', area: 'By area', fixed: 'Fixed or not', source: 'By source' }[side];
  const good = new Map(side === 'center' ? tally(spotless('center'), d) : []);
  const out = kept.slice(0, 12).map(([v, n]) => {
    const i = el('i'); i.style.width = `${n / top * 100}%`;
    const b = el('button', { className: 'bar', type: 'button', id: `b-${d.key}-${v}` }, el('span', { textContent: show(d, v) + (good.has(v) ? ` (${good.get(v)} more with no problems)` : '') }), el('span', {}, i), el('b', { textContent: n }));
    b.setAttribute('aria-pressed', on[d.key] === v); b.onclick = () => set(d.key, on[d.key] === v ? '' : v); return b;
  });
  if (!kept.length) { const p = el('p', { textContent: held ? `No center has ${d.min} cars here yet, which is too few to compare fairly. ` : 'No report says this yet. Owners are the best source for it. ' }); p.append(el('a', { href: 'report.html', textContent: 'Report a sighting' })); out.push(el('div', { className: 'blank' }, p)); }
  const say = []; if (held && kept.length) say.push(`${held} more with fewer than ${d.min} cars.`); if (blank && kept.length) say.push(`Not given for ${some(blank, 'car')}.`);
  if (say.length) out.push(el('p', { className: 'dim small foot', textContent: say.join(' ') }));
  $('bars').replaceChildren(...out);
}

function cross(list) {
  const r = dim('issue'), c = dim($('across').value), cols = tally(list, c).filter(x => x[1] >= (c.min ?? 1)).map(x => x[0]), rows = tally(list, r);
  const count = (a, b) => cars(list.filter(e => r.get(e).includes(a) && c.get(e).includes(b)));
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

function tiles(n, pick) {
  const top = Math.max(1, ...n.values());
  return TILES.map(([s, x, y]) => {
    const c = n.get(s) ?? 0, t = el(c && pick ? 'button' : 'span', { className: c ? (c / top > .6 && top > 2 ? 'tile on deep' : 'tile on') : 'tile' }, s, ...(c ? [el('b', { textContent: c }), el('span', { className: 'sr', textContent: c === 1 ? ' car' : ' cars' })] : []));
    t.style.gridArea = `${y + 1} / ${x + 1}`;
    if (c) t.style.setProperty('--a', top > 2 ? `${c / top > .6 ? 100 : 14 + 30 * c / top}%` : '24%');
    if (c && pick) { t.type = 'button'; t.id = 'm-' + s; t.setAttribute('aria-pressed', on.state === s); t.onclick = () => set('state', on.state === s ? '' : s); }
    return t;
  });
}
function map() {
  $('map').replaceChildren(...tiles(new Map(tally(all.filter(e => matches(e, 'state')), dim('state'))), true));
  const blank = cars(all.filter(e => matches(e, 'state') && !TILES.some(t => t[0] === e.state)));
  $('map-foot').textContent = `NHTSA complaints use the owner's home state.${blank ? ` No US state is given for ${some(blank, 'car')}.` : ''}`;
}

// Cars delivered with nothing wrong. They are kept apart, so they are in no problem count or chart.
const spotless = skip => clean.filter(e => PLACE.every(k => k === skip || !on[k] || dim(k).get(e).includes(on[k])));
function drawClean() {
  const list = spotless(), used = PLACE.filter(k => on[k]).length;
  $('clean-sub').textContent = list.length ? `${some(cars(list), 'car')}${used ? ' matching your filters' : ''}. Not part of any count or chart above, except as a note beside a delivery center.`
    : clean.length ? 'None match these filters.' : 'Nobody has reported one yet. Good deliveries count too, because they put the problems in context.';
  $('clean').replaceChildren(...list.slice(0, 50).map(e => el('li', {}, [e.delivery_center || e.state || 'Place not given', e.delivery_date && `delivered ${day(e.delivery_date)}`, e.vin_range && `VIN ${e.vin_range}`].filter(Boolean).join(', ') + (e.note ? `: ${e.note}` : ''))));
}

// The entry cards follow every filter on the page. An entry itself always shows everything known about its issue.
const facts = rows => el('dl', { className: 'facts' }, ...rows.flatMap(([a, b, c = '']) => [el('dt', { className: c, textContent: a }), el('dd', { className: c, textContent: b })]));
const stateList = (list, n) => { const s = tally(list, dim('state')).map(x => x[0]); return !s.length ? 'Not given' : s.slice(0, n).join(', ') + (s.length > n ? ` and ${s.length - n} more` : ''); };
function noticed(list) {
  const t = tally(list, dim('found')).filter(x => x[0] !== 'Not known'), lost = cars(list.filter(e => timing(e) === 'Not known'));
  return lost * 2 > cars(list) ? 'Mostly not known' : t[1] && t[1][1] === t[0][1] ? 'Varies' : t[0][0];
}
function cards(list) {
  const have = tally(list, dim('issue')).filter(x => TEXT[x[0]]), shown = allCards ? have : have.slice(0, FIRST);
  $('cards').replaceChildren(...shown.map(([k, n]) => {
    const safe = SAFETY.includes(k), mine = list.filter(e => e.issue === k);
    return el('article', { className: 'entry' }, plate(k), el('h3', {}, el('a', { href: '#e/' + slug(k), id: 'c-' + slug(k), textContent: k })), el('p', { textContent: TEXT[k][0] }),
      facts([[safe ? 'Reported' : 'Spotted', some(n, 'car')], ['Where', TEXT[k][2], 'wide'], ['States', stateList(mine, 3), 'wide'], ['Noticed', noticed(mine)], ...(safe ? [['Type', 'Safety problem']] : [])]));
  }));
  $('more-cards').hidden = have.length <= FIRST; $('more-cards').textContent = allCards ? 'Show fewer entries' : `Show all ${have.length} entries`;
  const rest = Object.keys(TEXT).filter(k => !all.some(e => e.issue === k)), links = rest.flatMap((k, i) => [i ? ', ' : '', el('a', { href: '#e/' + slug(k), textContent: k })]), other = cars(list.filter(e => !TEXT[e.issue]));
  const say = []; if (!have.length) say.push(el('p', { textContent: 'No entries match these filters.' }));
  if (rest.length) say.push(el('p', {}, el('strong', { textContent: 'Not yet spotted: ' }), ...links));
  if (other) say.push(el('p', { className: 'dim small', textContent: `${some(other, 'car')} had a problem that doesn’t fit an entry, or that wasn’t named.` }));
  $('none').replaceChildren(...say);
}

let opened = '', from = 0;
function openEntry(k) {
  const list = all.filter(e => e.issue === k).sort((a, b) => (b.issue_date || b.reported_date).localeCompare(a.issue_date || a.reported_date)), n = cars(list), safe = SAFETY.includes(k), [look, check, where] = TEXT[k];
  const early = cars(list.filter(VIEWS[''])), order = Object.keys(TEXT).map(x => [x, cars(all.filter(e => e.issue === x))]).sort((a, b) => b[1] - a[1]).map(x => x[0]), i = order.indexOf(k);
  const flat = rows => { const top = Math.max(1, ...rows.map(r => r[1])); return el('div', {}, ...rows.map(([v, c]) => { const b = el('i'); b.style.width = `${c / top * 100}%`; return el('div', { className: 'bar still' }, el('span', { textContent: v }), el('span', {}, c ? b : ''), el('b', { textContent: c })); })); };
  const count = (d, v) => cars(list.filter(e => (d === 'found' ? timing(e) : e.fixed) === v)), states = new Map(tally(list, dim('state'))), blank = cars(list.filter(e => !TILES.some(t => t[0] === e.state)));
  const grid = el('div', { className: 'grid' }, ...tiles(states)); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Cars by state');
  const h = el('h1', { tabIndex: -1, textContent: k }), log = el('div', {}, ...list.slice(0, 8).map(e => report(e, true))), rest = el('button', { type: 'button', className: 'btn', textContent: `Show all ${list.length}` });
  rest.onclick = () => { log.append(...list.slice(8).map(e => report(e, true))); rest.remove(); log.children[8].tabIndex = -1; log.children[8].focus({ preventScroll: true }); };
  const tell = el('p', {}, 'Tell Rivian, and ', el('a', { href: 'https://www.nhtsa.gov/report-a-safety-problem', textContent: 'report it to NHTSA' }), ', the US road safety agency.');
  const like = ALIKE[k], sec = (title, ...kids) => el('section', {}, el('h2', { textContent: title }), ...kids);
  $('one').replaceChildren(...[el('a', { className: 'back', href: '#entries', textContent: 'All entries' }),
    el('div', { className: 'lead2' }, plate(k, true), el('div', {}, h, el('p', { className: 'big', textContent: look }),
      facts([[safe ? 'Reported' : 'Spotted', n ? `${n} of ${cars(all)} cars${early ? `, ${early === n ? '' : early + ' '}by the first week` : ''}` : 'Not yet'], ...(n ? [['States', stateList(list, 8)], ['Noticed', noticed(list)]] : []), ...(safe ? [['Type', 'Safety problem']] : [])]),
      el('div', { className: safe ? 'check stop' : 'check' }, el('h2', { textContent: safe ? 'If this happens to you' : 'How to check' }), el('p', { textContent: check }), safe ? tell : ''), el('a', { className: 'btn main', href: 'report.html?issue=' + encodeURIComponent(k), textContent: 'Report a sighting' }))),
    el('div', { className: 'two' }, sec('Where on the car', el('p', { className: 'dim', textContent: where + '. Drawn from the driver’s side.' }), whereOnCar(k), like ? el('p', { className: 'like' }, el('strong', { textContent: 'Easily confused with ' }), el('a', { href: '#e/' + slug(like[0]), textContent: like[0] }), '. ' + like[1]) : ''),
      ...(n ? [sec(safe ? 'Reports by state' : 'Range map', el('p', { className: 'dim', textContent: 'Cars with this problem. A busy state may just have more R2s.' }), grid, blank ? el('p', { className: 'dim small foot', textContent: `No US state is given for ${some(blank, 'car')}.` }) : '')] : [])),
    ...(n ? [el('div', { className: 'two' }, sec('When it was noticed', flat([...EARLY, 'Later', 'Not known'].map(v => [v, count('found', v)]))), sec('Was it fixed?', flat([['Yes', 'Fixed'], ['Waiting', 'Waiting'], ['No', 'Not fixed'], ['', 'Not said']].map(([v, name]) => [name, count('fixed', v)])))),
      sec(safe ? some(list.length, 'report') : some(list.length, 'sighting'), log, list.length > 8 ? rest : '')] : []),
    el('nav', { className: 'step', ariaLabel: 'Entries' }, ...[[-1, 'Previous'], [1, 'Next']].map(([d, w]) => order[i + d] ? el('a', { href: '#e/' + slug(order[i + d]), textContent: `${w}: ${order[i + d]}` }) : el('span')))].filter(Boolean));
  return h;
}
const asked = () => location.hash.startsWith('#e/') ? Object.keys(TEXT).find(k => slug(k) === location.hash.slice(3)) || '' : '';
function route() {
  const was = opened; opened = asked();
  if (opened && !was) from = scrollY;
  $('home').hidden = $('hero').hidden = !!opened; $('one').hidden = !opened; document.title = opened ? `${opened} · ${SITE_NAME}` : TITLE;
  if (opened) { const h = openEntry(opened); scrollTo(0, 0); h.focus({ preventScroll: true }); return; }
  if (!was) return;
  const to = location.hash.slice(1); if (to && to !== 'entries' && $(to)) $(to).scrollIntoView(); else if (from) scrollTo(0, from); else $('entries').scrollIntoView();
  $('c-' + slug(was))?.focus({ preventScroll: true });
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

function report(e, inEntry) {
  const facts = [e.city && e.state ? `${e.city}, ${e.state}` : e.state, e.issue_date ? `happened ${day(e.issue_date)}` : e.reported_date && `reported ${day(e.reported_date)}`, e.delivery_date && `delivered ${day(e.delivery_date)}`,
    e.delivery_center && `from ${e.delivery_center}`, e.vin_range && `VIN ${e.vin_range}`, e.part && e.part.toLowerCase(), !caught(e) && { 'At delivery': 'at delivery', 'First week': 'in the first week', Later: 'after the first week' }[timing(e)], e.fixed && `fixed: ${e.fixed.toLowerCase()}`].filter(Boolean).join(' · ');
  const src = el('p', { className: 'small' }, 'Sources: ');
  e.sources.forEach((s, i) => {
    const words = s.type === 'NHTSA' ? `NHTSA complaint ${s.ref}` : s.type === 'Owner' ? 'Owner report' : `${s.type === 'News' ? 'News report,' : 'Post on'} ${s.url ? s.url.split('/')[2].replace(/^www\./, '') : 'the web'}`;
    src.append(i ? ', ' : '', /^https:\/\//.test(s.url) ? el('a', { href: s.url, textContent: words, rel: 'noopener nofollow ugc' }) : words);
  });
  const left = el('div', {}, inEntry ? '' : el('h3', {}, TEXT[e.issue] ? el('a', { href: '#e/' + slug(e.issue), textContent: e.issue }) : e.issue), el('p', { className: 'dim small', textContent: facts || 'Place and date not given' }));
  if (caught(e)) left.append(el('span', { className: 'tag', textContent: 'Stopped before handover' }));
  if (timing(e) === 'Not known') left.append(el('span', { className: 'tag dim', textContent: 'Timing not known' }));
  if (e.maybe_same_as) left.append(el('span', { className: 'tag', textContent: `Possible duplicate of ${e.maybe_same_as.replace(/^N(?=\d)/, 'NHTSA ')}` }));
  const more = all.filter(x => x.car === e.car).length - 1;
  if (more && on.car !== e.car) { const b = el('button', { type: 'button', className: 'same', textContent: `${more} more ${more === 1 ? 'problem' : 'problems'} on this car` }); b.onclick = () => { for (const k in on) delete on[k]; on.car = e.car; if (inEntry) { location.hash = ''; route(); } set('when', 'all'); $('count').focus(); }; left.append(b); }
  const right = el('div'); if (e.note) right.append(el('p', { textContent: e.note })); right.append(src);
  const n = el('article', { className: 'report', id: e.id }, left, right);
  return n;
}

function draw() {
  const list = all.filter(e => matches(e)), active = Object.keys(on).filter(k => k !== 'when').length;
  for (const d of DIMS) { const s = $('f-' + d.key); if (s) { s.value = on[d.key] ?? ''; s.classList.toggle('set', !!on[d.key]); } }
  if ($('f-q') !== document.activeElement) $('f-q').value = on.q ?? '';
  $('count').textContent = `${some(cars(list), 'car')}, ${some(list.length, 'sighting')}`;
  $('clear').hidden = !active;
  // The filters sit below the car, so say at the top when its numbers are not the whole picture.
  const named = Object.entries(on).filter(([k]) => k !== 'when').map(([k, v]) => k === 'q' ? `“${v}”` : k === 'car' ? 'one car' : show(dim(k), v));
  const undo = el('button', { type: 'button', id: 'only-clear', textContent: 'Show everything' }); undo.onclick = () => $('clear').onclick();
  $('only').hidden = !active; $('only').replaceChildren(`Showing only: ${named.join(', ')}.`, ' ', undo);
  const focus = document.activeElement?.id;
  views(); cards(list); trends(); map(); bars(); drawClean(); drawMentions();
  if (focus && $(focus) && document.activeElement?.id !== focus) $(focus).focus({ preventScroll: true }); // redrawing must not lose the keyboard position
  cross(list);
  $('list').replaceChildren(...(list.length ? list.slice(0, limit).map(e => report(e)) : [el('p', { className: 'empty', textContent: 'No reports match these filters.' })]));
  $('more').hidden = list.length <= limit;
  const q = new URLSearchParams(on).toString();
  try { history.replaceState(null, '', (q ? '?' + q : location.pathname) + (opened ? '#e/' + slug(opened) : '')); } catch {}
}

// Cells that start with = + - @ could run as formulas in a spreadsheet, so they get a leading quote.
const cell = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function csv(list) {
  const cols = ['id', 'car', 'issue', 'state', 'city', 'delivery_center', 'vin_range', 'issue_date', 'delivery_date', 'reported_date', 'fixed', 'part', 'when', 'maybe_same_as', 'note'];
  return [[...cols, 'sources'], ...list.map(e => [...cols.map(c => c === 'when' ? timing(e) : e[c]), e.sources.map(s => `${s.type} ${s.ref} ${s.url}`.replace(/\s+/g, ' ').trim()).join('; ')])].map(r => r.map(cell).join(',')).join('\r\n');
}
$('csv').onclick = () => {
  const a = el('a', { href: URL.createObjectURL(new Blob(['\ufeff' + csv(all.filter(e => matches(e)))], { type: 'text/csv' })), download: 'r2it-reports.csv' });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
};
$('link').onclick = async () => { let ok = true; try { await navigator.clipboard.writeText(location.href); } catch { ok = false; } $('link').textContent = ok ? 'Copied' : 'Copy the address bar instead'; setTimeout(() => $('link').textContent = 'Copy link', 2000); };
$('more-filters').onclick = () => { moreOpen = $('more-filters').getAttribute('aria-expanded') !== 'true'; if (!moreOpen) for (const k of MORE) delete on[k]; drawFilters(); draw(); };
$('clear').onclick = () => { for (const k in on) if (k !== 'when') delete on[k]; $('f-q').value = ''; limit = PAGE; draw(); $('count').focus(); };
$('more-cards').onclick = () => { allCards = !allCards; draw(); if (!allCards) $('entries').scrollIntoView(); };
$('more').onclick = () => { limit += PAGE; draw(); };
$('across').append(...['state', 'happened', 'vin', 'delivered', 'center', 'part', 'found', 'source'].map(k => el('option', { value: k, textContent: dim(k).name })));
$('across').onchange = draw;
$('side').append(...['center', 'area', 'part', 'found', 'fixed', 'source'].map(k => el('option', { value: k, textContent: dim(k).name })));
$('side').onchange = () => { side = $('side').value; draw(); };
$('car').innerHTML = HERO; // our own fixed drawing, never report text
for (const m of document.querySelectorAll('.mark')) m.onclick = () => set('area', on.area === m.dataset.area ? '' : m.dataset.area);
let wide = innerWidth; addEventListener('resize', () => { if ((wide < 620) !== (innerWidth < 620)) { wide = innerWidth; if (all.length) draw(); } });
const TITLE = document.title = SITE_NAME + ': a field guide to R2 defects'; document.querySelector('[data-name]').textContent = SITE_NAME;

// If a newer version was published while the browser kept this page, load the new one. Once per version, so it can never loop.
const mine = document.documentElement.dataset.version;
if (mine) fetch('version.txt', { cache: 'no-store' }).then(r => r.ok ? r.text() : '').then(async t => {
  const live = t.trim();
  if (!/^[\w-]+$/.test(live) || live === mine || sessionStorage.getItem('tried') === live) return;
  sessionStorage.setItem('tried', live); await fetch(location.href, { cache: 'reload' }); location.reload();
}).catch(() => {});

fetch('data/reports.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
  all = d.entries.filter(e => e.issue !== 'No problems');
  // If the same car also has a problem from its first week, or an undated one, it was not a clean delivery.
  const bad = new Set(all.filter(e => timing(e) !== 'Later').map(e => e.car)); clean = d.entries.filter(e => e.issue === 'No problems' && !bad.has(e.car));
  today = d.checked; mentions = d.mentions ?? [];
  for (const [k, v] of new URLSearchParams(location.search)) if (v && (k === 'q' || k === 'car' || dim(k) || (k === 'when' && Object.hasOwn(VIEWS, v)))) on[k] = v;
  drawFilters();
  $('fresh').textContent = `Last checked ${new Date(d.checked).toLocaleDateString('en-US', { dateStyle: 'medium' })}. ${some(all.length, 'sighting')} on ${some(cars(all), 'car')} so far, including every R2 complaint filed with NHTSA.`;
  if (Date.now() - Date.parse(d.checked) > 3 * 864e5) $('fresh').textContent = `The daily update has not worked since ${new Date(d.checked).toLocaleDateString('en-US', { dateStyle: 'medium' })}, so newer reports are missing.`;
  opened = asked(); // before the first draw, which rewrites the address
  draw(); addEventListener('hashchange', route); route();
}).catch(() => { $('fresh').textContent = 'The reports did not load. Please refresh the page.'; });
}
