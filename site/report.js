'use strict';
{
const $ = id => document.getElementById(id), R = globalThis.R2Rules, opened = Date.now();
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const opts = (s, list, first) => s.replaceChildren(el('option', { value: '', textContent: first }), ...list.map(v => el('option', { value: v, textContent: v })));
const FIELDS = ['issue', 'issue_date', 'found', 'fixed', 'part', 'note', 'state', 'delivery_center', 'delivery_date', 'vin6', 'nhtsa_id', 'email', 'url', 'website'];
let entries = [];
$('issue').replaceChildren(el('option', { value: '', textContent: 'Choose one' }), ...R.GROUPS.map(g => { const o = el('optgroup', { label: g.name }); o.append(...g.issues.map(v => el('option', { value: v, textContent: v }))); return o; }), el('option', { value: 'No problems', textContent: 'No problems' })); opts($('part'), R.PARTS, 'Not sure'); opts($('state'), [...STATES, 'Outside the US'], 'Choose one');
{ const want = new URLSearchParams(location.search).get('issue'); if (R.ISSUES.includes(want)) $('issue').value = want; }
const today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
$('issue_date').max = $('delivery_date').max = today;
$('closed').hidden = !!SHEET_URL; $('send').disabled = !SHEET_URL;
document.title = 'Report a sighting · ' + SITE_NAME;
fetch('data/reports.json', { cache: 'no-cache' }).then(r => r.json()).then(d => { entries = d.entries; check(); }).catch(() => {});

const post = () => $('s-post').checked;
function centers() { const keep = $('delivery_center').value, c = CENTERS[$('state').value] ?? [], all = Object.entries(CENTERS).flatMap(([s, l]) => l.map(n => `${n}, ${s}`));
  // Nearby states come after this state's own centers, since many owners pick up across a border.
  const mine = c.map(n => `${n}, ${$('state').value}`); opts($('delivery_center'), [...mine, 'Delivered to my home', 'Not listed', ...all.filter(x => !mine.includes(x))], 'Not sure'); $('delivery_center').value = keep; }
function read() { const r = { source: post() ? 'Post' : 'Owner' }; for (const f of FIELDS) r[f] = $(f).value.trim(); r.same_as = document.querySelector('[name=same]:checked')?.value ?? ''; return r; }
function check() {
  const r = read(), keep = r.same_as;
  $('l-url').hidden = !post(); $('own').hidden = post(); $('issue-more').hidden = r.issue === 'No problems';
  const near = r.issue && r.state ? entries.map(e => [R.likeness(r, e), e]).filter(x => x[0] >= 1).sort((a, b) => b[0] - a[0]).slice(0, 4) : [];
  const ids = near.map(x => x[1].id).join();
  if (ids === $('likes').dataset.ids) return; // rebuilding mid-click would lose the choice
  $('likes').dataset.ids = ids;
  $('like').hidden = !near.length;
  const line = (v, t) => el('label', { className: 'pick' }, el('input', { type: 'radio', name: 'same', value: v, checked: v === keep }), el('span', { textContent: t }));
  $('likes').replaceChildren(...near.map(([, e]) => line(e.id, `${e.issue}, ${[e.city, e.state].filter(Boolean).join(', ')}${e.issue_date ? ', ' + e.issue_date : ''}: ${e.note.slice(0, 110)}`)), ...(near.length ? [line('', 'No, mine is new')] : []));
}
$('state').addEventListener('change', centers);
$('form').addEventListener('change', e => { $('msg').textContent = ''; if (e.target.name !== 'same') check(); });
function problem(r) {
  if (!r.issue) return ['issue', 'Choose an issue.'];
  if (!r.state) return ['state', 'Choose a state.'];
  if (r.source === 'Post' && !R.cleanUrl(r.url)) return ['url', 'Add the full link to the post, starting with https://'];
  if (r.source === 'Owner' && r.vin6 && !/^\d{6}$/.test(r.vin6)) return ['vin6', 'Use exactly six digits, or leave the VIN empty.'];
  if (r.issue === 'Other' && !r.note) return ['note', 'Say what happened in a sentence.'];
  for (const f of ['issue_date', 'delivery_date']) if (r[f] > today) return [f, 'That date is in the future.'];
}
$('form').addEventListener('submit', async ev => {
  ev.preventDefault();
  const r = read(), p = problem(r);
  $('msg').textContent = p ? p[1] : '';
  for (const f of FIELDS) { $(f).removeAttribute('aria-invalid'); $(f).removeAttribute('aria-describedby'); if (p?.[0] === f) { $(f).setAttribute('aria-invalid', 'true'); $(f).setAttribute('aria-describedby', 'msg'); } }
  if (p) return $(p[0]).focus();
  if (!SHEET_URL) return;
  if (r.source === 'Post') r.vin6 = r.nhtsa_id = r.email = ''; else r.url = '';
  if (r.issue === 'No problems') r.issue_date = r.found = r.fixed = r.part = '';
  $('send').disabled = true; $('send').textContent = 'Sending…';
  try {
    // No content-type header: that keeps it a simple request, which Apps Script needs.
    const res = await fetch(SHEET_URL, { method: 'POST', body: JSON.stringify({ action: 'report', seconds: Math.round((Date.now() - opened) / 1000), row: r }) });
    const b = await res.json();
    if (!b.ok) throw new Error(b.error);
    $('form').hidden = true; $('done').hidden = false; $('thanks').focus();
    $('done-text').textContent = b.kind === 'same' ? 'That post is already in the tracker, so nothing was added twice.' : 'It will appear after a person has checked it.';
  } catch (e) { $('msg').textContent = e.message && !/fetch|JSON/i.test(e.message) ? e.message : 'It did not send. Your answers are still here, so please try again.'; }
  $('send').disabled = false; $('send').textContent = 'Send report';
});
centers(); check();
}
