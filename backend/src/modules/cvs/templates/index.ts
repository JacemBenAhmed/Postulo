import {
  TEMPLATE_COLORS,
  templateOptionsSchema,
  type CountryId,
  type Policy,
  type TemplateCatalog,
  type TemplateOptions,
  type TemplatePreset,
} from '../../../contracts';
import { COUNTRIES, country } from '../../countries/data';
import { FONTS, LAYOUTS, renderTemplate } from './render';

export { renderTemplate, readTemplateOptions, LAYOUTS, FONTS } from './render';

const SHOWN: Policy[] = ['required', 'expected', 'common'];

/** The best starting point for a country, straight from its rules. */
export function countryDefaults(id: CountryId): TemplateOptions {
  const c = country(id);
  const layout = LAYOUTS.find((l) => l.id === c.layouts[0])!;
  return templateOptionsSchema.parse({
    layout: layout.id,
    font: layout.defaultFont,
    color: layout.defaultColor,
    country: id,
    language: c.languages[0],
    paper: c.paper,
    photo: SHOWN.includes(c.photo),
  });
}

/** One preset per country, plus a few popular styles and the three original template ids. */
const PRESETS: TemplatePreset[] = [
  ...COUNTRIES.map((c) => ({
    id: `country-${c.id}`,
    name: { en: `${c.docName} · ${c.name.en}`, fr: `${c.docName} · ${c.name.fr}` },
    description: {
      en: `${c.pages.typical === c.pages.max ? c.pages.max : `${c.pages.typical}–${c.pages.max}`} page(s), ${c.paper === 'letter' ? 'US Letter' : 'A4'}, photo ${c.photo === 'avoid' ? 'not allowed' : SHOWN.includes(c.photo) ? 'included' : 'optional'}.`,
      fr: `${c.pages.typical === c.pages.max ? c.pages.max : `${c.pages.typical}–${c.pages.max}`} page(s), ${c.paper === 'letter' ? 'US Letter' : 'A4'}, photo ${c.photo === 'avoid' ? 'interdite' : SHOWN.includes(c.photo) ? 'incluse' : 'facultative'}.`,
    },
    options: countryDefaults(c.id),
  })),
  {
    id: 'classic',
    name: { en: 'Classic (English)', fr: 'Classique (anglais)' },
    description: { en: 'The original Postulo template.', fr: 'Le modèle Postulo d\'origine.' },
    options: { ...countryDefaults('uk'), layout: 'classic', font: 'lmodern', color: 'navy' },
  },
  {
    id: 'modern',
    name: { en: 'Modern (English)', fr: 'Moderne (anglais)' },
    description: { en: 'Sans-serif with an emerald accent.', fr: 'Sans-serif avec une couleur émeraude.' },
    options: { ...countryDefaults('uk'), layout: 'modern', font: 'lato', color: 'emerald' },
  },
  {
    id: 'french',
    name: { en: 'CV français', fr: 'CV français' },
    description: { en: 'French headings and conventions.', fr: 'Titres et usages français.' },
    options: { ...countryDefaults('fr'), layout: 'classic', font: 'lmodern', color: 'navy' },
  },
];

export const presetOptions = (id?: string): TemplateOptions =>
  PRESETS.find((p) => p.id === id)?.options ?? PRESETS.find((p) => p.id === 'classic')!.options;

export const catalog = (): TemplateCatalog => ({
  layouts: LAYOUTS,
  fonts: FONTS,
  colors: { ...TEMPLATE_COLORS },
  presets: PRESETS,
});

export const DEFAULT_CV = () => renderTemplate(presetOptions('classic')).source;
