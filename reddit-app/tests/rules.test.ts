import { expect, test } from 'vitest';
import { guessPlace, readPost, readReply } from '../src/rules.js';
import manifest from '../devvit.json';
import { ISSUES, NAME, SORTED_INTO, guessIssue } from '../src/rules.js';
import saved from '../src/tracker.json';
import { added, declined, expired, invited as ask, removed } from '../src/words.js';

const invited = (title: string, body = '') => { const v = readPost(title, body, true); return v.invite ? v.guess : v.why; };

test.each([
  ['My R2 window fell off its track', 'Two days after delivery in Denver, CO the driver window detached.', { issue: 'Window separation', state: 'CO', center: 'Denver, CO' }],
  ['R2 brake grinding', 'Took delivery last week from the Tempe service center. My brakes are grinding at low speed.', { issue: 'Brakes', state: 'AZ', center: 'Tempe, AZ' }],
  ['Anyone else’s R2 charge port door stuck?', 'Mine won’t close since pickup. I’m in Texas.', { issue: 'Charge port door', state: 'TX', center: '' }],
  ['R2 shut down on the highway', 'Our car went dark and was towed.', { issue: 'Electrical & shutdowns', state: '', center: '' }],
  ['Paint chip at delivery', 'My R2 had a paint chip on the hood. Otherwise great', { issue: 'Paint defects', state: '', center: '' }],
  ['My R2 has a rattle', 'Constant squeak from the rear.', { issue: 'Noises & rattles', state: '', center: '' }],
  ['My R2 camera is not working', 'Backup camera shows a black image.', { issue: 'Driver assistance & cameras', state: '', center: '' }],
  ['R2 A/C stopped', 'Our AC won’t blow cold. Update: the heater works.', { issue: 'AC & heating', state: '', center: '' }],
  ['R2 panel gaps', 'Picked it up today and the hood is misaligned. Huge gap on the left side.', { issue: 'Panel gaps & alignment', state: '', center: '' }],
  ['My R2 door sits proud', 'It is not flush with the fender.', { issue: 'Panel gaps & alignment', state: '', center: '' }],
  ['Delivery damage on my R2', 'Scuffs on the bumper and a dent in the rear door.', { issue: 'Scuffs, scratches & dents', state: '', center: '' }],
  ['My R2 leaks', 'Water leaking from the roof, and the carpet is soaked. Wet carpet again today.', { issue: 'Water leaks', state: '', center: '' }],
  ['R2 windshield', 'Our windshield had a crack at delivery.', { issue: 'Glass & windshield', state: '', center: '' }],
  ['My R2 frunk', 'The frunk won’t latch.', { issue: 'Hood & tailgate', state: '', center: '' }],
  ['My R2 pulls to the left', 'Steady drift on the highway since delivery.', { issue: 'Wheels, tires & alignment', state: '', center: '' }],
  ['My R2 steering wheel is stuck', 'It won’t adjust.', { issue: 'Steering & suspension', state: '', center: '' }],
  ['My R2 came without mats', 'Missing floor mats and the charger was missing too.', { issue: 'Missing or wrong parts', state: '', center: '' }],
  ['My R2 was delivered dirty', 'It arrived filthy.', { issue: 'Dirty or not prepped', state: '', center: '' }],
  ['My R2 badge', 'The rear badge is peeling and loose, the emblem fell.', { issue: 'Exterior trim & badges', state: '', center: '' }],
  ['My R2 seat', 'Driver seat stopped moving.', { issue: 'Seats', state: '', center: '' }],
  ['My R2 motor', 'Rear motor failed and was replaced.', { issue: 'Motors & drivetrain', state: '', center: '' }],
  ['R2 pickup canceled', 'They canceled my pickup over the driver window, a part is being replaced.', { issue: 'Window separation', state: '', center: '' }],
  ['My R2 has no heat', 'Lost cabin heat on day two.', { issue: 'AC & heating', state: '', center: '' }],
  ['R2 power steering', 'Our car lost power steering.', { issue: 'Steering & suspension', state: '', center: '' }],
  ['My R2 hood', 'The hood and fender don’t line up.', { issue: 'Panel gaps & alignment', state: '', center: '' }],
  // Wording owners used in complaints to NHTSA.
  ['R2 sped up', 'I purchased my R2 in August. My vehicle began accelerating unintentionally.', { issue: 'Unintended acceleration', state: '', center: '' }],
  ['R2 airbag sensor', 'I have an R2 and the passenger airbag sensor does not detect my wife.', { issue: 'Airbags & seatbelts', state: '', center: '' }],
  ['R2 hands free scare', 'I was driving on the highway and the car suddenly swerved back.', { issue: 'Driver assistance & cameras', state: '', center: '' }],
  ['R2 hood glare', 'I have an R2. The hood reflects the sunlight into my eyes.', { issue: 'Lights, wipers & visibility', state: '', center: '' }],
])('invites: %s', (title, body, want) => expect(invited(title, body)).toEqual(want));

test.each([
  ['Should I wait for R2 window fixes?', 'I am worried about my order. The windows fail.'],
  ['Waiting for delivery of my R2', 'Heard about window problems'],
  ['R2 window recall news', 'Rivian says some windows may detach. Article inside.'],
  ['Two weeks with my R2', 'Loving it. No panel gaps, no scratches, no rattles, no issues with the windows, zero problems.'],
  ['My R2 in the mountains', 'Look at this view! Great weekend.'],
  ['R2 or Model Y?', 'We have a Model Y. Does the R2 have a better screen?'],
  ['My R2 wrap is done', 'We went with satin green and I love how the paint film came out.'],
  ['My R2 road trip', 'I drove 900 miles. Charging was quick and the seats are comfy.'],
  ['My R2 in the rain', 'Lovely sound of rain on the roof, windows down after.'],
  ['My R2 wheels', 'Went with the 21 inch wheels and the tires look great.'],
  ['My R1S window fell off', 'Service center is booked out.'],
])('leaves alone: %s', (title, body) => expect(typeof invited(title, body)).toBe('string'));

test('places', () => {
  expect(guessPlace('I live in West Virginia')).toEqual({ state: 'WV', center: '' });
  expect(guessPlace('Washington DC here')).toEqual({ state: 'DC', center: '' });
  expect(guessPlace('Drove from Ohio to Indiana').state).toBe('');
  expect(guessPlace('OK so it is IN the shop, OR not').state).toBe('');
  expect(guessPlace('Back to normal now, delivery was in Normal').center).toBe('Normal, IL');
  expect(guessPlace('I live in Nevada and picked it up in Salt Lake City')).toEqual({ state: 'NV', center: '' });
});

test('only a plain answer is an answer', () => {
  expect(readReply('Yes!')).toEqual({ answer: 'yes', state: '' });
  expect(readReply('**yes** CO')).toEqual({ answer: 'yes', state: 'CO' });
  expect(readReply('yes, north carolina')).toEqual({ answer: 'yes', state: 'NC' });
  expect(readReply('No thanks.')).toEqual({ answer: 'no' });
  expect(readReply('remove')).toEqual({ answer: 'remove' });
  for (const t of ['yes but what is this?', 'Yes, I think so', 'yesterday', 'not sure', 'no idea what this is', 'who runs this', '']) expect(readReply(t)).toBeNull();
});

test('the menu label in devvit.json matches the name used in comments', () =>
  expect(manifest.menu.items[0]!.label).toBe(`Add my post to ${NAME}`));

test('the lists still match the website (if not: npm run sync)', async () => {
  // @ts-ignore plain script
  expect(saved).toEqual(JSON.parse(JSON.stringify((await import('../scripts/sync.mjs')).data)));
});

// PREVIEW.md is written from the app's real words, so it cannot go out of date. To refresh it: npm run unit -- -u
test('PREVIEW.md shows what the app says', async () => {
  const title = 'My R2 window fell off its track', body = 'Took delivery in Denver, CO two days ago. This morning the driver window detached and won\u2019t close.';
  const v = readPost(title, body, true); if (!v.invite) throw new Error(v.why);
  const quote = (s: string) => s.split('\n').map(l => `> ${l}`.trimEnd()).join('\n');
  const part = (head: string, text: string) => `## ${head}\n\n${quote(text)}\n`;
  await expect([`# What people see\n\nAn invented post, and the app\u2019s own words. The app leaves one comment per post and edits it as the author answers.\n`,
    part('1. Someone posts', `**${title}**\n\n${body}`), part('2. The app asks, once', ask(v.guess)), part('3. The author replies \u201cyes\u201d', added(v.guess)),
    part('Or the author replies \u201cno\u201d', declined()), part('Later, the author replies \u201cremove\u201d', removed()), part('The author answers after 30 days', expired()),
    `If the post is deleted, the app deletes its comment and everything it stored about the post.\n`].join('\n')).toMatchFileSnapshot('../PREVIEW.md');
  expect(guessIssue(title, body)).toBe('Window separation');
});

test('every issue the rules can pick is in the website’s list', () => expect(SORTED_INTO.filter(i => !ISSUES.includes(i))).toEqual([]));

test('the rules can pick every issue except the two that need a person', () => expect(ISSUES.filter(i => !SORTED_INTO.includes(i))).toEqual(['Other', 'No problems']));
