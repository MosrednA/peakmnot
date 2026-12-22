// Writes server/change.json, what the score server knows of Exact Change's rules (peak/change/routedata.js), after a
// change to them:  node tools/export_change.mjs
import { writeFileSync } from 'node:fs';
import { routeFingerprint } from '../peak/change/routedata.js';

const fingerprint = await routeFingerprint(async () => {});
writeFileSync(new URL('../server/change.json', import.meta.url), `${JSON.stringify({ v: 1, game: 'change', fingerprint }, null, 2)}\n`);
console.log(`Wrote server/change.json (fingerprint ${fingerprint.slice(0, 12)}).`);
