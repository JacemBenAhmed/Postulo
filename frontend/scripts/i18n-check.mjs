/**
 * Lists translation keys used in src/ (t('…'), tk('…'), t("…")) that have no French translation.
 *   npm run i18n:check          → missing keys, exit 1 if any
 *   npm run i18n:check -- --json → missing keys as a JSON array (to fill src/locales/fr.ts)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const files = [];
const walk = (d) => {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(tsx?|mjs)$/.test(f) && !p.includes('locales')) files.push(p);
  }
};
walk(root);

const unescape = (s, q) => s.replace(new RegExp(`\\\\${q}`, 'g'), q).replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
const keys = new Set();
const re = /\b(?:t|tk|tt)\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\$]|\\.)*)`)/g;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(re)) {
    const k = m[1] !== undefined ? unescape(m[1], "'") : m[2] !== undefined ? unescape(m[2], '"') : unescape(m[3], '`');
    if (k) keys.add(k);
  }
}

const fr = readFileSync(join(root, 'locales', 'fr.ts'), 'utf8');
const known = new Set();
for (const m of fr.matchAll(/^\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")\s*:/gm)) known.add(m[1] !== undefined ? unescape(m[1], "'") : unescape(m[2], '"'));

const missing = [...keys].filter((k) => !known.has(k)).sort();
if (process.argv.includes('--json')) {
  console.log(JSON.stringify(missing, null, 1));
} else {
  console.log(`${keys.size} keys used, ${known.size} translated, ${missing.length} missing`);
  for (const k of missing) console.log('  - ' + JSON.stringify(k));
}
process.exit(missing.length && !process.argv.includes('--json') ? 1 : 0);
