// Official recalls and Rivian's own service bulletins for the R2, both from NHTSA's public files.
import { pickFile, readZip } from './nhtsa.mjs';

const iso = s => /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : '';
const bare = s => (s ?? '').replace(/^"|"$/g, '').trim();
const isR2 = (make, model) => bare(make).toUpperCase() === 'RIVIAN' && /^R2\b/i.test(bare(model));

// Which issue a notice sits beside. First match wins. This sorts by part. It does not claim a cause.
const RULES = [
  [/accelerator pedal/i, 'Unintended acceleration'], [/window(?!shield)/i, 'Windows'], [/rearview camera|blind spot|driver assist/i, 'Driver assistance & cameras'],
  [/brak|\bABS\b/i, 'Brakes'], [/air ?bag|seat ?belt|occupant class/i, 'Airbags & seatbelts'],
  [/interior temperature|solar load|air condition|\bHVAC\b|heat pump/i, 'AC & heating'], [/charge port door/i, 'Charge port door'],
  [/noise in the/i, 'Noises & rattles'], [/damper|strut|suspension|steering/i, 'Steering & suspension'],
  [/charge port|AC charge|DC fast|battery fastener/i, 'Battery & charging'], [/lamp|headlight|wiper/i, 'Lights, wipers & visibility'],
  [/door (handle|latch|lock)/i, 'Doors & locks'], [/multifunction module|harness|drive power|12V/i, 'Electrical & shutdowns'],
  [/panel|paint|trim|adhes/i, 'Paint & body'], [/software|infotainment|display|speaker/i, 'Software, screens & audio'],
];
export const noticeIssue = text => RULES.find(r => r[0].test(text))?.[1] ?? 'Other';

// Cuts the sentences every Rivian notice repeats, so the actual fault comes first.
export function plain(text) {
  return text.replace(/\s+/g, ' ')
    .replace(/Rivian is (?:initiating|launching) a (?:customer satisfaction campaign|technical service bulletin) for some (?:model year )?\d{4} R2 vehicles(?:\. These vehicles| that| (with))?/i, (_, w) => 'Some R2s' + (w ? ' have' : ''))
    .replace(/\s*Rivian is launching this campaign for customer satisfaction[^.]*\.\s*/i, ' ')
    .replace(/^Rivian Automotive, LLC \(Rivian\) is recalling certain [^.]*? vehicles\.\s*/i, '').trim();
}

export async function parseRecalls(lines) {
  const out = new Map();
  for await (const l of lines) {
    const f = l.split('\t');
    if (f.length < 22 || !isR2(f[2], f[3]) || out.has(f[1])) continue;
    const fix = f[21].split(/(?<=\.)\s+/)[0];
    out.set(f[1], { id: f[1], kind: 'Recall', rivian_id: /FSAM-\d+/.exec(f[21])?.[0] ?? '', date: iso(f[15]), issue: noticeIssue(f[19]), text: `${plain(f[19])} ${fix}`,
      vehicles: +f[11] || 0, other_models: /\bR1[ST]\b/.test(f[19]), url: 'https://www.nhtsa.gov/recalls?nhtsaId=' + encodeURIComponent(f[1]) });
  }
  return [...out.values()];
}

export async function parseBulletins(lines) {
  const out = new Map();
  for await (const l of lines) {
    const f = l.split('\t').map(bare);
    if (f.length < 14 || !isR2(f[7], f[8]) || out.has(f[3])) continue;
    out.set(f[3], { id: f[3], kind: 'Service bulletin', rivian_id: f[5], date: iso(f[4]), issue: noticeIssue(f[13]), text: plain(f[13]), url: 'https://www.nhtsa.gov/vehicle/2027/RIVIAN/R2' });
  }
  return [...out.values()];
}

export async function fetchNotices() {
  const [recalls, bulletins] = await Promise.all([
    readZip('https://static.nhtsa.gov/odi/ffdd/rcl/FLAT_RCL_POST_2010.zip', parseRecalls),
    pickFile('tsbs/TSBS_RECEIVED_2025-').then(u => readZip(u, parseBulletins)),
  ]);
  const done = new Set(recalls.map(r => r.rivian_id).filter(Boolean)); // Rivian also files some recalls as bulletins
  return [...recalls, ...bulletins.filter(b => !done.has(b.rivian_id))].sort((a, b) => b.date.localeCompare(a.date));
}
