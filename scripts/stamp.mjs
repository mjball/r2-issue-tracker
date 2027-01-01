// Runs just before publishing. Browsers may keep files for ten minutes, so each publish gives the styles and scripts new addresses,
// and version.txt lets an old copy of the page notice that it is old.
//   node scripts/stamp.mjs <version> [folder]
import { readFileSync, writeFileSync } from 'node:fs';
const [version, dir = 'site'] = process.argv.slice(2);
if (!/^[\w-]+$/.test(version ?? '')) throw new Error('Give a version, such as the run number.');
for (const f of ['index.html', 'report.html']) {
  const old = readFileSync(`${dir}/${f}`, 'utf8');
  const s = old.replace(/(src|href)="([\w-]+\.(?:js|css))"/g, `$1="$2?v=${version}"`).replace('<html ', `<html data-version="${version}" `);
  if (!s.includes(`style.css?v=${version}`) || !s.includes('data-version=')) throw new Error(`${f} was not stamped.`);
  writeFileSync(`${dir}/${f}`, s);
}
writeFileSync(`${dir}/version.txt`, version + '\n');
