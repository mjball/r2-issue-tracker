/** @OnlyCurrentDoc */ // Limits this script's access to this one sheet.
// The Google Sheet's script: receives reports, checks for duplicates, and hands approved rows to the website.
// Paste this and Rules.gs into Extensions > Apps Script, run setup() once, then deploy as a web app.

var COLUMNS = ['status', 'entry', 'maybe_same_as', 'why', 'source', 'issue', 'state', 'city', 'delivery_center', 'delivery_date',
  'issue_date', 'reported_date', 'found', 'fixed', 'part', 'note', 'url', 'vin_range', 'id', 'car', 'source_id', 'nhtsa_id', 'vin11', 'vin6', 'email'];
// Only these ever leave the sheet. vin6, vin11, email and nhtsa_id are not in the list on purpose.
var PUBLIC = ['id', 'car', 'entry', 'maybe_same_as', 'status', 'source', 'source_id', 'url', 'issue', 'state', 'city', 'delivery_center',
  'delivery_date', 'issue_date', 'reported_date', 'found', 'fixed', 'part', 'note', 'vin_range'];
var MAX_REPORTS_A_DAY = 300;

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName('Reports') || ss.insertSheet('Reports');
  sh.getRange(1, 1, 1, COLUMNS.length).setValues([COLUMNS]).setFontWeight('bold');
  sh.setFrozenRows(1);
  // Plain text everywhere, so dates and VIN digits such as 023456 stay exactly as sent.
  sh.getRange(1, 1, sh.getMaxRows(), COLUMNS.length).setNumberFormat('@');
  function pick(col, list) {
    sh.getRange(2, COLUMNS.indexOf(col) + 1, sh.getMaxRows() - 1, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).build());
  }
  pick('status', ['New', 'Approved', 'Rejected']);
  pick('issue', ISSUES);
  pick('part', PARTS);
  pick('found', FOUND);
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TOKEN')) props.setProperty('TOKEN', Utilities.getUuid() + Utilities.getUuid());
  Logger.log('Your SHEET_TOKEN for GitHub: ' + props.getProperty('TOKEN'));
}

function sheet_() { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Reports'); }

function rows_(sh) {
  var v = sh.getDataRange().getDisplayValues(), head = v[0];
  return v.slice(1).map(function (line) {
    var r = {};
    head.forEach(function (h, i) { r[h] = line[i]; });
    return r;
  }).filter(function (r) { return r.id; });
}

// A cell that starts with = + - or @ would run as a formula, so it gets a leading space.
function safe_(v, max) {
  var s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, max || 300);
  return /^[=+\-@]/.test(s) ? ' ' + s : s;
}

function add_(sh, rows) {
  if (!rows.length) return;
  var start = sh.getLastRow() + 1;
  if (start + rows.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 200);
  var range = sh.getRange(start, 1, rows.length, COLUMNS.length);
  range.setNumberFormat('@');
  range.setValues(rows.map(function (r) { return COLUMNS.map(function (c) { return safe_(r[c]); }); }));
}

function place_(row, rows) {
  var m = matchReport(row, rows);
  if (m.kind === 'same') return m;
  row.entry = m.kind === 'merge' ? m.entry : row.id;
  row.maybe_same_as = m.kind === 'flag' ? m.entry : '';
  row.why = m.why || '';
  // The same VIN digits mean the same car, also when the problem is a different one.
  var twin = row.vin6 && rows.filter(function (r) { return r.vin6 === row.vin6 && r.status !== 'Rejected'; })[0];
  row.car = (twin && twin.car) || row.car || row.id;
  return m;
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet() {
  var rows = rows_(sheet_()).filter(function (r) { return r.status === 'Approved'; }).map(function (r) {
    var o = {};
    PUBLIC.forEach(function (c) { o[c] = r[c] || ''; });
    return o;
  });
  return json_({ ok: true, rows: rows });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse(e.postData.contents);
    lock.waitLock(20000);
    if (body.action === 'import') return json_(import_(body));
    if (body.action === 'report') return json_(addReport_(body));
    return json_({ ok: false, error: 'Unknown request.' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'Something went wrong. Please try again.' });
  } finally { lock.releaseLock(); }
}

// Adds only complaints and starting reports the sheet does not have, so edits you make to older rows are never overwritten.
function import_(body) {
  var token = PropertiesService.getScriptProperties().getProperty('TOKEN');
  if (!token || body.token !== token) return { ok: false, error: 'Wrong token.' };
  var sh = sheet_(), rows = rows_(sh), fresh = [];
  (body.rows || []).forEach(function (r) {
    if (r.source === 'NHTSA' ? !/^\d+$/.test(r.source_id) : !/^S-/.test(r.id) || !/^(News|Post)$/.test(r.source) || !r.source_id || !cleanUrl(r.url)) return;
    if (place_(r, rows).kind === 'same') return;
    r.status = 'Approved';
    rows.push(r); fresh.push(r);
  });
  add_(sh, fresh);
  return { ok: true, added: fresh.length };
}

var DATE = /^20\d\d-\d\d-\d\d$/;
function addReport_(body) {
  var q = body.row || {}, now = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
  // Bots fill the hidden field or answer within seconds. They get a polite yes and nothing is stored.
  if (q.website || !(body.seconds >= 4)) return { ok: true, kind: 'new' };
  var post = q.source === 'Post';
  if (ISSUES.indexOf(q.issue) < 0) return { ok: false, error: 'Choose an issue.' };
  if (!/^([A-Z]{2}|Outside the US)$/.test(q.state)) return { ok: false, error: 'Choose a state.' };
  var url = post ? cleanUrl(q.url) : '';
  if (post && !url) return { ok: false, error: 'Add the full link to the post.' };
  var sh = sheet_(), rows = rows_(sh);
  var today = rows.filter(function (r) { return r.id.charAt(0) === 'R' && r.reported_date === now; }).length;
  if (today >= MAX_REPORTS_A_DAY) return { ok: false, error: 'The tracker is full for today. Please try again tomorrow.' };
  var vin6 = !post && /^\d{6}$/.test(q.vin6) ? q.vin6 : '';
  var row = {
    id: 'R' + Utilities.getUuid().slice(0, 8), status: 'New', source: post ? 'Post' : 'Owner', issue: q.issue, state: q.state,
    delivery_center: safe_(q.delivery_center, 60), delivery_date: DATE.test(q.delivery_date) ? q.delivery_date : '',
    issue_date: DATE.test(q.issue_date) ? q.issue_date : '', reported_date: now,
    found: FOUND.indexOf(q.found) < 0 ? '' : q.found,
    fixed: ['Yes', 'No', 'Waiting'].indexOf(q.fixed) < 0 ? '' : q.fixed,
    part: PARTS.indexOf(q.part) < 0 ? '' : q.part,
    note: safe_(scrub(q.note), 280), url: post ? safe_(shownUrl(q.url), 400) : '', source_id: url, vin6: vin6, vin_range: vinRange(vin6),
    nhtsa_id: !post && /^\d{6,9}$/.test(q.nhtsa_id) ? q.nhtsa_id : '', email: post ? '' : safe_(q.email, 120), same_as: q.same_as,
  };
  var m = place_(row, rows);
  if (m.kind !== 'same') add_(sh, [row]);
  return { ok: true, kind: m.kind === 'same' ? 'same' : 'new' };
}
