/**
 * Compiles a broad matrix of template options with the real LaTeX engine and reports failures,
 * font substitutions and page counts. Slow (one compile each): run by hand after changing templates.
 *   npx tsx src/modules/cvs/templates/compile-matrix.ts
 */
import { CV_LANGUAGES, TEMPLATE_FONTS, TEMPLATE_LAYOUTS, type TemplateOptions } from '../../../contracts';
import { COUNTRIES } from '../../countries/data';
import { compileLatex } from '../../latex/engine';
import { missingTuShapes } from '../../latex/fonts';
import { countryDefaults, renderTemplate } from './index';

const cases: [string, TemplateOptions][] = [];
const base = countryDefaults('fr');
for (const layout of TEMPLATE_LAYOUTS) {
  for (const photo of [false, true]) cases.push([`layout ${layout} photo=${photo}`, { ...base, layout, photo }]);
}
for (const language of CV_LANGUAGES) cases.push([`language ${language}`, { ...base, language, layout: 'timeline' }]);
for (const font of TEMPLATE_FONTS) cases.push([`font ${font}`, { ...base, font, layout: 'modern' }]);
for (const c of COUNTRIES) cases.push([`country ${c.id}`, countryDefaults(c.id)]);
cases.push(['letter 11pt executive', { ...base, paper: 'letter', fontSize: '11pt', layout: 'executive' }]);

const only = process.argv[2];
let failed = 0;
const queue = cases.filter(([name]) => !only || name.includes(only));
await Promise.all(
  Array.from({ length: 2 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [name, options] = next;
      const r = await compileLatex(renderTemplate(options).source);
      if (!r.ok) {
        failed++;
        console.log(`FAIL ${name}: ${r.problems.map((p) => `${p.line}: ${p.message}`).join(' | ')}`);
      } else {
        const fixes = r.fixes.length ? ` fixes=${r.fixes.map((f) => f.font).join(',')}` : '';
        console.log(`ok   ${name} (${r.ms} ms)${fixes}`);
      }
    }
  }),
);
console.log(failed ? `${failed} failed` : 'all compiled');
void missingTuShapes;
process.exit(failed ? 1 : 0);
