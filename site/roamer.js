'use strict';
// Two totals from Roamer, used with its permission: R2s delivered each week, and a count for each service center. Roamer's terms for using them:
// credit it with a direct link, call them "R2s on Roamer" wherever they appear, and never use them to work out a problem rate.
// So this section stands alone. Nothing here may be combined with the reports, and app.js must not read this file.
fetch('data/roamer.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const $ = id => document.getElementById(id), date = (s, o = { month: 'short', day: 'numeric', year: 'numeric' }) => new Date(s + 'T12:00').toLocaleDateString('en-US', o), num = n => n.toLocaleString('en-US');
  const source = () => el('a', { href: d.source, textContent: 'Roamer’s R2 tracker' }), L = d.label, FIRST = 12;
  const total = d.weeks.reduce((a, w) => a + w[1], 0), top = Math.max(...d.weeks.map(w => w[1])), last = d.weeks.length - 1;
  const partial = Date.parse(d.taken) - Date.parse(d.weeks[last][0]) < 6 * 864e5;
  $('roamer-sub').replaceChildren(`Only R2s whose owners linked them to Roamer and chose to share, so this is not every R2. From `, source(), `, as of ${date(d.taken)}.`);
  const say = $('week-now'), peak = d.weeks.find(w => w[1] === top), rest = `${num(total)} ${L} with a delivery date. The busiest week, ${date(peak[0], { month: 'short', day: 'numeric' })}, had ${num(top)}.${partial ? ' The dashed week is not finished.' : ''}`;
  const tell = i => { say.textContent = i < 0 ? rest : `Week of ${date(d.weeks[i][0])}: ${num(d.weeks[i][1])} ${L}${i === last && partial ? ', so far' : ''}`; };
  const cols = d.weeks.map(([w, n], i) => { const b = el('i', { className: i === last && partial ? 'part' : '' }); b.style.setProperty('--h', `${n / top * 100}%`); b.onpointerenter = () => tell(i); return b; });
  const plot = el('div', { className: 'weeks' }, ...cols); plot.setAttribute('aria-hidden', 'true'); plot.onpointerleave = () => tell(-1); tell(-1);
  // Each month is named under the first week that starts in it.
  const axis = el('div', { className: 'weeks names' }, ...d.weeks.map(([w], i) => el('i', { textContent: !i || w.slice(0, 7) !== d.weeks[i - 1][0].slice(0, 7) ? date(w, { month: 'short' }) : '' }))); axis.setAttribute('aria-hidden', 'true');
  const table = el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: 'Week of' }), el('th', { scope: 'col', textContent: L }))), el('tbody', {}, ...d.weeks.map(([w, n], i) => el('tr', {}, el('th', { scope: 'row', textContent: date(w) + (i === last && partial ? ' (so far)' : '') }), el('td', { textContent: num(n) })))));
  $('weeks').replaceChildren(plot, axis, el('details', {}, el('summary', { textContent: 'Show the numbers' }), table));
  const most = Math.max(...d.centers.map(c => c[1])), more = el('button', { type: 'button', className: 'btn' });
  const row = ([name, n]) => { const i = el('i'); i.style.width = `${n / most * 100}%`; return el('li', { className: 'bar still' }, el('span', { textContent: name }), el('span', {}, i), el('b', { textContent: num(n) })); };
  const list = el('ol', { className: 'plain' });
  const fill = all => { list.replaceChildren(...d.centers.slice(0, all ? undefined : FIRST).map(row)); more.textContent = all ? 'Show fewer centers' : `Show all ${d.centers.length} centers`; more.setAttribute('aria-expanded', all); };
  more.onclick = () => { const all = more.getAttribute('aria-expanded') !== 'true'; fill(all); if (!all) $('roamer-centers').scrollIntoView({ block: 'nearest' }); };
  fill(false); $('roamer-centers').replaceChildren(list, more);
  $('roamer-foot').textContent = `R2s that got a VIN since ${date(d.centers_since)} and were delivered, at centers with at least five.`;
  $('roamer').hidden = $('roamer-nav').hidden = false;
}).catch(() => {}); // the rest of the page does not need it
