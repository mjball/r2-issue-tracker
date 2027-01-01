// Fixed rules that read a post. No AI, no network. A wrong guess costs little:
// nothing is stored until the author confirms or corrects it.
import tracker from './tracker.json';

export const NAME: string = tracker.name;
export const ISSUES: string[] = tracker.issues;
// How long after delivery it showed up. The form leaves out the last, vaguer choice.
export const FOUND: string[] = tracker.found.filter(f => f !== 'After delivery');
export const STATES: string[] = [...tracker.states, 'Outside the US'];
const BY_STATE: Record<string, string[]> = tracker.centers;
export const CENTERS: string[] = Object.entries(BY_STATE).flatMap(([s, list]) => list.map(c => `${c}, ${s}`));

export type Guess = { issue: string; state: string; center: string };
export type Verdict = { invite: true; guess: Guess } | { invite: false; why: string };

const STATE_NAMES: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE',
  'district of columbia': 'DC', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
  kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN',
  mississippi: 'MS', missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR',
  pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT',
  vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
};

// Something going wrong, in the words owners use.
const WRONG = String.raw`(?:problem|issue|defect|broke|broken|fail|fault|stuck|detach|fell|fall(?:s|ing|en)? |off (?:its|the) track|came (?:off|loose)|loose|malfunction|swerv|violent|(?:wo|does|do|did|is|are|would|could)(?:n['’]?t| ?not)|not (?:work|clos|open|charg|latch|lock|align|seal|detect)|stopped|quit|lost|loss of|slump|sideways|blown|stutter|cut(?:s|ting)? out|damage|inop|no longer|leak|crack|misalign|uneven|scratch|chip|dent|peel|dead|died|error|warning|grind|squeal|glitch|freez|froze|black|blank|refus|replac|repair|warp|torn|rip)`;
const near = (part: string) => new RegExp(String.raw`\b(?:${part})\b[^.!?\n]{0,60}?\b${WRONG}|\b${WRONG}\w*[^.!?\n]{0,40}?\b(?:${part})\b`, 'gi');

// A part needs a WRONG word beside it. The few `direct` rules are problems by themselves. Earlier rows win ties.
const SIGNS: [issue: string, sign: RegExp][] = [
  ['Unintended acceleration', /\b(?:unintend|uncontrol|uncommand|sudden)\w*\s+(?:\w+\s+)?accelerat\w*|\baccelerat\w*\s+(?:unintention|uncontrol|on its own|by itself)\w*/gi],
  ['Electrical & shutdowns', /\bshut(?:s|ting)? ?down\b|\bwent dark\b|\bstuck in park\b|\b(?:lost|loss of) (?:all )?power\b(?! steering)|\bbricked\b|\bwon['’]?t (?:start|turn on|power on|wake)\b|\btowed\b|\b(?:random|unexpected|constant)(?:ly)? reboot\w*|\bkeeps? rebooting\b/gi],
  // Build problems come first: they are what the tracker is about.
  ['Window separation', /\bwindows?\b(?!s?hield)[^.!?\n]{0,60}?\b(?:separat|detach|track|fell|fall|drop|off\b|loose|regulator|stuck|(?:wo|does|did)n['’]?t (?:go|roll|close|open|stay|seat|seal))|\b(?:separat|detach|loose|fallen|dropped|stuck)\w*[^.!?\n]{0,40}?\bwindows?\b/gi],
  ['Window separation', near('windows?')],
  ['Window separation', /\b(?:cancel|delay|postpon)\w*[^.!?\n]{0,60}?\bwindows?\b/gi],
  ['Panel gaps & alignment', /\b(?:did|does|do)(?:n['’]?t| not) line up\b|\b(?:panel|hood|door|fender|bumper|tail ?gate|lift ?gate|uneven|huge|big|wide)s? gaps?\b|\bgaps? (?:between|around|in|on|at)\b|\b(?:mis-?align|unaligned|not (?:aligned|flush|lined up)|sits? (?:proud|high|low|crooked)|crooked)\w*/gi],
  ['Scuffs, scratches & dents', /\b(?:shipping|transport|delivery|body) damage\b|\b(?:scratch|scuff|dent|ding|gouge)(?:s|es|ed)?\b/gi],
  ['Paint defects', /\bpaint (?:chip|mismatch|defect|flaw|run|drip|bubbl|peel|swirl)\w*|\bmismatched paint\b|\borange peel\b|\boverspray\b|\bclear ?coat (?:peel|fail|defect)\w*/gi],
  ['Water leaks', /\bwater (?:leak|intrusion|ingress|inside|coming|dripp|pool)\w*|\brain (?:entered|came in|got in|gets in|inside)\b|\bleak\w* (?:water|when it rain|in the rain)\w*|\b(?:roof|glass|windshield|window|door|seal|trunk|frunk|hatch)s?\b[^.!?\n]{0,20}\bleak\w*|\b(?:wet|soaked|damp) (?:carpet|floor|seat|headliner)s?\b/gi],
  ['Glass & windshield', /\b(?:crack|chip|shatter|distort|broken|scratch)\w* (?:in |on )?(?:the |my |our )?(?:\w+ )?(?:windshield|glass|sunroof)\b|\b(?:windshield|glass(?: roof)?|sunroof)\b[^.!?\n]{0,30}?\b(?:crack|chip|shatter|distort|delaminat|broke)\w*/gi],
  ['Missing or wrong parts', /\bmissing (?:\w+ ){0,3}?(?:parts?|floor ?mats?|mats?|charger|cable|key ?cards?|key ?fobs?|screws?|bolts?|clips?|badges?|covers?|caps?|accessor\w*|tow hook|plates?)\b|\b(?:mats?|charger|cable|key ?cards?|key ?fobs?|cover|badge)\b[^.!?\n]{0,20}?\b(?:is|was|were|are) missing\b|\b(?:wrong|incorrect) (?:\w+ )?(?:parts?|wheels?|tires?|color|colour|interior|trim|seats?|mats?|badge)\b/gi],
  ['Dirty or not prepped', /\b(?:delivered|arrived|handed over|showed up|came|was|it['’]s)\b[^.!?\n]{0,15}?\b(?:dirty|filthy|unwashed|not (?:cleaned|washed|detailed|prepped))\b|\b(?:stains?|adhesive|glue|residue|plastic wrap)\b[^.!?\n]{0,40}?\b(?:delivery|pick ?up|seats?|dash|paint)\b|\bnot prepped\b/gi],
  ['Exterior trim & badges', near('exterior trim|badges?|emblem|mold(?:ing)?|cladding|roof rails?|side trim|wheel ?arch\\w*')],
  ['Hood & tailgate', near('hood|frunk|lift ?gate|tail ?gate|hatch')],
  ['Motors & drivetrain', near('motors?|drive ?train|drive unit|gearbox|half ?shafts?|differential')],
  ['Wheels, tires & alignment', near('(?<!steering )wheels?|rims?|tires?|lug nuts?|wheel alignment|tpms')],
  ['Wheels, tires & alignment', /\bpull(?:s|ing)? to the (?:left|right)\b|\bwheel (?:bent|out of (?:balance|round))\b|\bout of alignment\b|\bbent (?:wheel|rim)s?\b/gi],
  ['Charge port door', near('charge[- ]?(?:port )?(?:door|flap|cover)|charging (?:door|flap)')],
  ['Airbags & seatbelts', near('air ?bags?|seat ?belts?|occupant classification')],
  ['Brakes', near('brak(?:e|es|ing)|breaks? (?:system|pedal)')],
  ['Driver assistance & cameras', near('cameras?|lane (?:keep\\w*|assist|change)|autonomy|driver assist\\w*|cruise(?: control)?|collision|parking sensors?|hands[- ]free')],
  ['Driver assistance & cameras', /\bphantom brak\w*|\b(?:it|car|truck|vehicle) (?:\w+ )?(?:braked|swerved)\b/gi],
  ['Steering & suspension', near('steering(?: wheel)?|suspension|shocks?|struts?')],
  ['AC & heating', /\bno (?:cabin )?(?:heat|hot air|hot or cold air|cold air|a\/?c)\b|\b(?:lost|losing) (?:all )?(?:cabin )?heat\b|\b(?:vents?|a\/?c|heat(?:er)?) (?:blew|blows|blowing|is blowing) (?:cold|warm|hot)\b/gi],
  ['AC & heating', near('a/?c|air con\\w*|heat(?:er|ing)|hvac|climate(?: control)?|defrost\\w*')],
  ['Lights, wipers & visibility', near('headlights?|tail ?lights?|light ?bar|wipers?|mirrors?')],
  ['Lights, wipers & visibility', /\bglare\b|\breflect\w*[^.!?\n]{0,40}\b(?:sun|light|eyes?)/gi],
  ['Battery & charging', near('charg(?:e|es|er|ing)|12 ?v(?:olt)?|battery|batteries')],
  ['Doors & locks', near('doors?|latch(?:es)?|locks?|handles?|key ?(?:card|fob)|phone key')],
  ['Software, screens & audio', near('screens?|display|infotainment|software|ota|update|bluetooth|sub ?woofer|microphone|voice assistant|speakers?|audio|sound system')],
  ['Paint defects', near('paint|clear ?coat')],
  ['Seats', near('seats?(?! ?belt)|seat ?(?:heater|motor)s?|headrests?|recliner')],
  ['Interior & trim', near('(?:interior |door )?trim|upholstery|dash(?:board)?|console|glove ?box|headliner|carpet|cup ?holders?')],
  ['Noises & rattles', /\b(?:rattl|squeak|creak|clunk|buzz|whin)\w*|\b(?:clicking|popping|grinding|knocking) (?:sound|noise)s?\b|\bwind noise\b/gi],
];

const OWNER = /\b(?:my|our)\b|\b(?:i|we)(?:['’]ve)? (?:just |recently |finally )?(?:have|own|bought|purchased|got|was driving|were driving|experienced)\b|\bmine\b|\b(?:took|taken|taking) delivery\b|\bpicked (?:it|her|him|ours?|up)\b|\bat (?:delivery|pick ?up)\b|\b(?:since|after) (?:delivery|pick ?up)\b/i;
const NOT_YET = /\bwaiting (?:for|on) (?:my |our |the )?(?:delivery|r2)\b|\b(?:thinking (?:about|of)|considering|worth) (?:buying|ordering|getting|cancel\w*|it)\b|\bshould i (?:buy|order|cancel|wait|get)\b|\b(?:haven['’]?t|have not|not yet) (?:taken|received|got(?:ten)?|picked)\b|\bbefore (?:i|we) (?:take|get|pick)\b/i;
const FINE = /\b(?:no|zero|without(?: any)?|never had(?: any| an?)?|(?:haven['’]?t|have not) had(?: any| an?)?|not a single)\s+(?:[\w-]+\s+){0,3}?(?:issues?|problems?|rattl\w*|squeaks?|defects?|complaints?|noises?|leaks?|gaps?|dents?|dings?|scuffs?|damage|misalign\w*|scratch(?:es)?)\b/gi;

export const SORTED_INTO = [...new Set(SIGNS.map(([issue]) => issue))];

export function guessIssue(title: string, body: string): string {
  const points: Record<string, number> = {};
  for (const [issue, sign] of SIGNS) points[issue] = (points[issue] ?? 0) + (title.match(sign)?.length ?? 0) * 3 + (body.match(sign)?.length ?? 0);
  let best = '';
  for (const issue in points) if (points[issue]! > (points[best] ?? 0)) best = issue;
  return best;
}

export function stateFrom(word: string): string {
  const w = word.trim().toLowerCase();
  return STATE_NAMES[w] ?? (tracker.states.includes(w.toUpperCase()) ? w.toUpperCase() : '');
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Empty when nothing is said, or when two different places are named.
export function guessPlace(text: string): { state: string; center: string } {
  const states = new Set<string>();
  // "Kansas City" is usually Missouri, and "Washington DC" is not the state.
  let t = text.replace(/\bkansas city\b/gi, ' ').replace(/\bwashington,?\s+d\.?c\b\.?/gi, 'District of Columbia');
  const names = Object.keys(STATE_NAMES).sort((a, b) => b.length - a.length);
  for (const m of t.matchAll(new RegExp(String.raw`\b(?:${names.join('|')})\b`, 'gi'))) states.add(STATE_NAMES[m[0].toLowerCase()]!);
  // Two letters count only after a place name or in brackets, because IN, OR, ME and OK are words.
  for (const m of t.matchAll(/(?:[A-Z][a-z]+, ?|\()([A-Z]{2})\b/g)) if (tracker.states.includes(m[1]!)) states.add(m[1]!);
  const named = CENTERS.filter(c => {
    const city = esc(c.slice(0, -4));
    return new RegExp(String.raw`\b${city}\b,?(?: [A-Z]{2})?\s+(?:rivian |service |delivery |sales ){0,2}(?:center|sc|space|hub)\b|\b(?:delivered|delivery|picked (?:it |her |him )?up|pick ?up)\s+(?:was\s+)?(?:in|at|from)\s+(?:the\s+)?${city}\b`, 'i').test(t);
  }).filter(c => !states.size || states.has(c.slice(-2)));
  const center = named.length === 1 ? named[0]! : '';
  if (!states.size && center) states.add(center.slice(-2));
  return { state: states.size === 1 ? [...states][0]! : '', center };
}

export function readPost(title: string, body: string, needR2: boolean): Verdict {
  const all = `${title}\n${body}`.replace(/https?:\/\/\S+/g, ' ');
  if (needR2 && !/\bR2s?\b/i.test(all)) return { invite: false, why: 'it does not mention the R2' };
  if (NOT_YET.test(all)) return { invite: false, why: 'the author seems to be waiting for a car or deciding' };
  if (!OWNER.test(all)) return { invite: false, why: 'it does not sound like the author’s own car' };
  const issue = guessIssue(title.replace(FINE, ' '), body.replace(/https?:\/\/\S+/g, ' ').replace(FINE, ' '));
  if (!issue) return { invite: false, why: 'no problem from the issue list was found' };
  return { invite: true, guess: { issue, ...guessPlace(all) } };
}

// Only a plain answer counts. "Yes, but what is this?" is a question, not consent.
export function readReply(text: string): { answer: 'yes'; state: string } | { answer: 'no' | 'remove'; state?: undefined } | null {
  const t = text.replace(/[*_~`>"“”.!]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (/^(?:no|nope|no thanks|no thank you)$/.test(t)) return { answer: 'no' };
  if (/^(?:please )?(?:remove|delete)(?: (?:it|this|me|my post))?(?: please)?$/.test(t)) return { answer: 'remove' };
  const m = /^(?:yes|yep|yeah|sure|ok|okay|add it)(?: please)?(?:[, ]+(.+))?$/.exec(t);
  if (!m) return null;
  const state = m[1] ? stateFrom(m[1]) : '';
  return m[1] && !state ? null : { answer: 'yes', state };
}
