// Copies the name, issue list, timing choices, states and delivery centers from the tracker, so both always match.
//   npm run sync
import { readFileSync, writeFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const code = ['config', 'rules', 'centers'].map(f => readFileSync(new URL(`../../site/${f}.js`, import.meta.url), 'utf8')).join('\n');
export const data = runInNewContext(`${code}\n;({ name: SITE_NAME, issues: ISSUES, found: FOUND, states: STATES, centers: CENTERS })`, {});
if (process.argv[1]?.endsWith('sync.mjs')) writeFileSync(new URL('../src/tracker.json', import.meta.url), JSON.stringify(data, null, 1) + '\n');
if (process.argv[1]?.endsWith('sync.mjs')) console.log(`Copied "${data.name}": ${data.issues.length} issues, ${Object.values(data.centers).flat().length} delivery centers`);
