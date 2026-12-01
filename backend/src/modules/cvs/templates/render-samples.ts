/**
 * Writes sample PDFs of the templates to a folder, to look at them (dev only).
 *   npx tsx src/modules/cvs/templates/render-samples.ts <out-dir>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TEMPLATE_LAYOUTS, type TemplateOptions } from '../../../contracts';
import { compileLatex } from '../../latex/engine';
import { countryDefaults, renderTemplate } from './index';

const out = process.argv[2]!;
mkdirSync(out, { recursive: true });
const cases: [string, TemplateOptions][] = TEMPLATE_LAYOUTS.map((layout, i) => [
  `layout-${layout}`,
  { ...countryDefaults('fr'), layout, language: 'en', photo: i % 2 === 1 },
]);
cases.push(['country-de', countryDefaults('de')], ['country-us', countryDefaults('us')], ['country-it', countryDefaults('it')], ['font-libertinus', { ...countryDefaults('uk'), font: 'libertinus' }]);
for (const [name, o] of cases) {
  const r = await compileLatex(renderTemplate(o).source);
  if (r.ok) writeFileSync(join(out, `${name}.pdf`), r.pdf);
  console.log(name, r.ok ? 'ok' : r.problems);
}
