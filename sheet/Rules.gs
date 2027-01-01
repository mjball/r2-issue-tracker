// Shared rules: issue list, keyword sorting, and duplicate matching.
// Plain script on purpose. The web page, the daily job and the Google Sheet all use this same file.
// (tests/rules.test.mjs checks that sheet/Rules.gs is an exact copy.)

// Anything a quality check could catch on a new car, by area.
var GROUPS = [
  { name: 'Body and paint', issues: ['Panel gaps & alignment', 'Paint defects', 'Scuffs, scratches & dents', 'Exterior trim & badges'] },
  { name: 'Glass, doors and seals', issues: ['Window separation', 'Glass & windshield', 'Doors & locks', 'Hood & tailgate', 'Charge port door', 'Water leaks'] },
  { name: 'Interior', issues: ['Interior & trim', 'Seats', 'Noises & rattles'] },
  { name: 'Wheels and driving', issues: ['Wheels, tires & alignment', 'Steering & suspension', 'Brakes', 'Motors & drivetrain', 'Unintended acceleration'] },
  { name: 'Electronics and comfort', issues: ['Software, screens & audio', 'Driver assistance & cameras', 'Electrical & shutdowns', 'Battery & charging', 'Lights, wipers & visibility', 'AC & heating', 'Airbags & seatbelts'] },
  { name: 'Handover', issues: ['Missing or wrong parts', 'Dirty or not prepped'] },
  { name: 'Other', issues: ['Other'] },
];
var ISSUES = GROUPS.reduce(function (all, g) { return all.concat(g.issues); }, []).concat(['No problems']);
function groupOf(issue) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].issues.indexOf(issue) >= 0) return GROUPS[i].name; return ''; }
// Where on the car. Optional.
var PARTS = ['Hood', 'Frunk', 'Front bumper', 'Fenders', 'Windshield', 'Front doors', 'Rear doors', 'Mirrors & side trim', 'Roof', 'Tailgate', 'Rear bumper', 'Charge port', 'Wheels', 'Underbody', 'Seats', 'Dashboard & screens', 'Elsewhere'];

// When the problem showed up. "After delivery" is kept for reports that do not say how long after.
var FOUND = ['Before handover', 'At delivery', 'First week', 'Later', 'After delivery'];
// The same, worked out from the dates when the report does not say. Seven days or less counts as the first week.
function timing(e) {
  if (FOUND.indexOf(e.found) >= 0 && e.found !== 'After delivery') return e.found;
  var days = e.issue_date && e.delivery_date ? (Date.parse(e.issue_date) - Date.parse(e.delivery_date)) / 864e5 : NaN;
  return days >= 0 ? (days <= 7 ? 'First week' : 'Later') : 'Not known';
}

// First rule that matches wins. `text` is the description, `parts` is NHTSA's own component list.
var ISSUE_RULES = [
  { issue: 'Unintended acceleration', text: /(unintend|uncontrol|uncommand|sudden)\w*\s+(\w+\s+)?accelerat|accelerat\w*\s+(unintention|uncontrol|on its own|by itself)/i },
  { issue: 'Window separation', text: /windows?\b(?!s?hield)[^.]{0,80}\b(track|detach\w*|fell|fall\w*|regulator|dropp?\w*|stuck|off)\b/i },
  { issue: 'Airbags & seatbelts', parts: /AIR BAG|SEAT BELT/i },
  { issue: 'Driver assistance & cameras', parts: /FORWARD COLLISION|LANE DEPARTURE|BACK OVER/i },
  { issue: 'Brakes', parts: /BRAKE/i },
  { issue: 'Electrical & shutdowns', text: /shut ?down|went dark|stuck in park|zone controller|lost (all )?power|loss of power|bricked/i },
  { issue: 'Lights, wipers & visibility', text: /\bglare\b|reflect\w*[^.]{0,40}\b(sun|light|eyes?)/i },
  { issue: 'Steering & suspension', parts: /STEERING|SUSPENSION/i },
  { issue: 'Battery & charging', parts: /FUEL|PROPULSION|BATTERY/i },
  { issue: 'Electrical & shutdowns', parts: /ELECTRICAL/i },
  { issue: 'Lights, wipers & visibility', parts: /VISIBILITY|LIGHT/i },
  { issue: 'Doors & locks', parts: /LATCHES|LOCKS/i },
  { issue: 'Water leaks', text: /water (leak|intrusion)|leak\w*[^.]{0,30}\b(rain|car ?wash|sunroof|cabin)/i },
  { issue: 'Panel gaps & alignment', text: /panel gap|misalign|(hood|door|tailgate|liftgate|fender|panel)s?\b[^.]{0,40}\b(not aligned|uneven|gaps?)\b/i },
  { issue: 'Scuffs, scratches & dents', text: /\b(scratch\w*|scuff\w*|dent(s|ed)?)\b/i },
  { issue: 'Paint defects', text: /\b(paint\w*|orange peel|clear ?coat|overspray)\b/i },
  { issue: 'Wheels, tires & alignment', parts: /WHEELS|TIRES/i },
  { issue: 'Motors & drivetrain', parts: /POWER TRAIN|ENGINE/i },
  { issue: 'Seats', parts: /SEATS/i },
];

function sortIssue(text, parts) {
  for (var i = 0; i < ISSUE_RULES.length; i++) {
    var r = ISSUE_RULES[i];
    if (r.text && r.text.test(text || '')) return r.issue;
    if (r.parts && r.parts.test(parts || '')) return r.issue;
  }
  return 'Other';
}

// "023456" -> "23,000s". Only the range is ever published.
function vinRange(vin6) {
  var s = String(vin6 || '').trim();
  if (!/^\d{6}$/.test(s)) return '';
  var k = Math.floor(Number(s) / 1000);
  return k === 0 ? 'Under 1,000' : k + ',000s';
}

// The same post with tracking junk, www, or a page anchor should count as the same post.
function cleanUrl(u) {
  var m = /^https:\/\/([^\/?#\s]+)([^?#\s]*)/i.exec(String(u || '').trim());
  if (!m || /[@<>"'\\]/.test(m[0]) || !/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(m[1])) return '';
  // Reddit links end in words from the title, which vary. The post id, and comment id if any, are what count.
  var r = /^https:\/\/(?:\w+\.)?reddit\.com\/r\/(\w+)\/comments\/(\w+)(?:\/[^\/]*\/(\w+))?/i.exec(m[0]);
  if (r) return ('https://reddit.com/r/' + r[1] + '/comments/' + r[2] + (r[3] ? '/comment/' + r[3] : '')).toLowerCase();
  var host = m[1].toLowerCase().replace(/^(www|old|new|m|np)\./, '');
  var hash = /#(post-\d+)/.exec(u);
  return 'https://' + host + m[2].replace(/\/+$/, '') + keptQuery(u) + (hash ? '#' + hash[1] : '');
}

// Some sites, such as Facebook and YouTube, name the post after the "?". Keep those parts and drop the rest, which can identify the sender.
function keptQuery(u) {
  var q = /\?([^#\s]*)/.exec(String(u || ''));
  var keep = (q ? q[1] : '').split('&').filter(function (p) { return /^(v|id|fbid|story_fbid|multi_permalinks)=[\w.,-]+$/.test(p); }).sort();
  return keep.length ? '?' + keep.join('&') : '';
}

// The link the site shows: the address as sent, without the parts that only track people.
function shownUrl(u) {
  if (!cleanUrl(u)) return '';
  var hash = /#(post-\d+)/.exec(u);
  return String(u).trim().replace(/[?#].*$/, '') + keptQuery(u) + (hash ? '#' + hash[1] : '');
}

// Takes emails, phone numbers and full VINs out of text that will be public. A person still checks each report.
function scrub(text) {
  return String(text || '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email removed]')
    .replace(/\b(?=[A-HJ-NPR-Z0-9]*\d)[A-HJ-NPR-Z0-9]{17}\b/gi, '[VIN removed]')
    .replace(/(\+?1[\s.-]?)?(\(\d{3}\)\s?|\b\d{3}[\s.-])\d{3}[\s.-]\d{4}\b|\b\d{10}\b/g, '[phone removed]');
}

function daysApart(a, b) {
  if (!a || !b) return null;
  var d = Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
  return isNaN(d) ? null : d;
}

function lower(s) { return String(s || '').trim().toLowerCase(); }

// Points for two reports being the same car with the same issue. 0 = cannot be. 3 or more = ask a person.
function likeness(a, b) {
  if (a.issue !== b.issue || a.issue === 'No problems') return 0;
  if (a.state && b.state && a.state !== b.state) return 0;
  if (a.vin6 && b.vin6 && a.vin6 !== b.vin6) return 0;
  if (a.vin11 && b.vin11 && lower(a.vin11) !== lower(b.vin11)) return 0;
  if (a.vin_range && b.vin_range && a.vin_range !== b.vin_range) return 0;
  var delivered = daysApart(a.delivery_date, b.delivery_date);
  if (delivered !== null && delivered > 14) return 0;
  var p = 0;
  if (a.state && a.state === b.state) p += 1;
  if (a.city && lower(a.city) === lower(b.city)) p += 2;
  if (a.delivery_center && a.delivery_center === b.delivery_center) p += 2;
  if (delivered !== null && delivered <= 3) p += 2;
  var happened = daysApart(a.issue_date, b.issue_date);
  if (happened !== null) p += happened <= 3 ? 2 : happened <= 10 ? 1 : 0;
  if (a.vin11 && lower(a.vin11) === lower(b.vin11)) p += 1;
  return p;
}
var FLAG_AT = 3;

// Decide what to do with a new row, given the rows already stored.
//   same  = this exact source is already stored, drop it (one post or complaint may describe two issues)
//   merge = certainly the same car and issue, join that entry
//   flag  = probably the same, keep separate and ask a person
//   new   = nothing like it
function matchReport(row, rows) {
  var live = rows.filter(function (r) { return r.status !== 'Rejected'; });
  var i, r;
  for (i = 0; i < rows.length; i++) {
    r = rows[i];
    if (row.source_id && row.source === r.source && String(row.source_id) === String(r.source_id)
      && (row.source === 'Post' ? row.issue === r.issue : row.id === r.id)) return { kind: 'same', entry: r.entry };
  }
  for (i = 0; i < live.length; i++) {
    r = live[i];
    if (row.nhtsa_id && r.source === 'NHTSA' && String(r.source_id) === String(row.nhtsa_id) && r.issue === row.issue && r.state === row.state) return { kind: 'merge', entry: r.entry, why: 'gave this NHTSA number' };
    if (row.source === 'NHTSA' && r.nhtsa_id && String(r.nhtsa_id) === String(row.source_id) && r.issue === row.issue && r.state === row.state) return { kind: 'merge', entry: r.entry, why: 'owner gave this NHTSA number' };
    if (row.vin6 && row.vin6 === r.vin6 && row.issue === r.issue) return { kind: 'merge', entry: r.entry, why: 'same VIN digits and issue' };
  }
  var best = null, top = 0;
  for (i = 0; i < live.length; i++) {
    var p = likeness(row, live[i]);
    if (live[i].entry && row.same_as === live[i].entry) p += 10;
    if (p > top) { top = p; best = live[i]; }
  }
  if (best && top >= FLAG_AT) return { kind: 'flag', entry: best.entry, why: top >= 10 ? 'sender says it is the same' : 'likeness ' + top };
  return { kind: 'new' };
}

// Issues with at least 3 reports in the last 30 days, and at least twice as many as in the 30 days before.
// Uses trendDate below. `today` is when the data was last checked, so an old copy never claims to be current.
function rising(entries, today) {
  return recent(entries, today).filter(function (x) { return x.now >= 3 && x.now >= 2 * x.before; });
}

// The date used for trends. A news article can describe many older cases, so its own date would show a false spike.
function trendDate(e) {
  var news = (e.sources || []).length && e.sources.every(function (s) { return s.type === 'News'; });
  var t = timing(e);
  if (t === 'Before handover' || t === 'At delivery') return e.delivery_date || e.issue_date || '';
  return e.issue_date || (news ? '' : e.reported_date) || '';
}

// Reports per issue in the last 30 days and in the 30 days before.
function recent(entries, today) {
  var end = Date.parse(today.slice(0, 10)), n = {};
  entries.forEach(function (e) {
    var ago = (end - Date.parse(trendDate(e))) / 864e5;
    if (e.issue === 'No problems' || !(ago >= 0 && ago < 60)) return;
    var x = n[e.issue] = n[e.issue] || { issue: e.issue, now: 0, before: 0, states: [] };
    if (ago < 30) { x.now++; if (e.state && x.states.indexOf(e.state) < 0) x.states.push(e.state); } else x.before++;
  });
  return Object.keys(n).map(function (k) { return n[k]; })
    .sort(function (a, b) { return b.now - a.now; });
}

if (typeof globalThis !== 'undefined') {
  globalThis.R2Rules = { ISSUES: ISSUES, GROUPS: GROUPS, groupOf: groupOf, PARTS: PARTS, FOUND: FOUND, timing: timing, sortIssue: sortIssue, vinRange: vinRange, cleanUrl: cleanUrl, shownUrl: shownUrl, scrub: scrub, likeness: likeness, matchReport: matchReport, rising: rising, recent: recent, trendDate: trendDate, FLAG_AT: FLAG_AT };
}
