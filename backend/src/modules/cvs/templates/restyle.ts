import { CV_LANGUAGES, type CvLanguage, type SectionId, type TemplateOptions } from '../../../contracts';
import { country as countryRules } from '../../countries/data';
import { SECTION_TITLES } from './content';
import { CONTACT, readTemplateOptions, renderTemplate } from './render';

/**
 * Instant template switch for CVs written with Postulo's macros (\cvheader, \cvsection, \cventry…).
 * No AI: the new template's preamble goes in front, the body is re-arranged for the layout
 * (one column ↔ sidebar), headings are translated when the language changes, and sections follow the
 * new country's order when the country changes. The user's own text is never rewritten.
 */

/** Reads `n` brace groups starting at `pos` (spaces allowed between them). */
export function readGroups(s: string, pos: number, n: number): { args: string[]; end: number } | null {
  const args: string[] = [];
  let i = pos;
  for (let k = 0; k < n; k++) {
    while (s[i] === ' ' || s[i] === '\n' || s[i] === '\r') i++;
    if (s[i] !== '{') return null;
    let depth = 0;
    const start = i;
    for (; i < s.length; i++) {
      if (s[i] === '\\') {
        i++;
        continue;
      }
      if (s[i] === '{') depth++;
      else if (s[i] === '}' && --depth === 0) break;
    }
    if (depth !== 0) return null;
    args.push(s.slice(start + 1, i));
    i++;
  }
  return { args, end: i };
}

/** Splits a brace-balanced string on a top-level token. */
function splitTop(s: string, token: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let last = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s.startsWith(token, i) && depth === 0) {
      out.push(s.slice(last, i));
      i += token.length - 1;
      last = i + 1;
      continue;
    }
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (s[i] === '{') depth++;
    else if (s[i] === '}') depth--;
  }
  out.push(s.slice(last));
  return out.map((x) => x.trim()).filter(Boolean);
}

export const isPostuloCv = (source: string) => {
  const body = source.split('\\begin{document}')[1] ?? '';
  return /\\cvsection\{/.test(body) && /\\cvheader\s*\{/.test(source) && /\\newcommand\{\\cventry\}/.test(source);
};

interface Parsed {
  name: string;
  title: string;
  contacts: string[];
  extra: string;
  /** Lines between the header and the first section (comments, notes). */
  intro: string;
  sections: { title: string; content: string }[];
  closing: string;
}

const CLOSING_START = /^\s*(\\vspace\{14pt\}|\\vfill\b|% Optional in [^:]+: (place, date|\\vfill))/m;
const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

function sectionId(title: string): SectionId | null {
  for (const lang of CV_LANGUAGES) {
    for (const [id, t] of Object.entries(SECTION_TITLES[lang]) as [SectionId, string][]) if (fold(t) === fold(title)) return id;
  }
  // Country-specific English/Portuguese titles.
  const extra: Record<string, SectionId> = { profile: 'summary', 'career summary': 'summary', objetivo: 'summary', referees: 'references' };
  return extra[fold(title)] ?? null;
}

const isContactTitle = (title: string) => Object.values(CONTACT).some((c) => fold(c) === fold(title));

/** Body → header, contacts, sections, closing. Works for both one-column and sidebar bodies. */
export function parseBody(body: string): Parsed | null {
  let text = body.replace(/\r\n/g, '\n');
  let closing = '';
  const sidebar = /\\begin\{paracol\}\{2\}/.test(text);
  if (sidebar) {
    const endIdx = text.indexOf('\\end{paracol}');
    closing = endIdx >= 0 ? text.slice(endIdx + '\\end{paracol}'.length).trim() : '';
    text = text
      .slice(0, endIdx >= 0 ? endIdx : undefined)
      .replace(/\\begin\{paracol\}\{2\}/, '')
      .replace(/\\switchcolumn\b/, '')
      .replace(/^\s*\\cvphoto\\par\\vspace\{10pt\}\s*$/m, '');
  }

  const h = text.indexOf('\\cvheader');
  if (h < 0) return null;
  const head = readGroups(text, h + '\\cvheader'.length, 4);
  if (!head) return null;
  const [name, title, contactArg, extra] = head.args as [string, string, string, string];
  // Remove the header from the text and parse sections from what remains.
  const rest = text.slice(0, h) + '\n' + text.slice(head.end);

  const sections: Parsed['sections'] = [];
  const re = /\\cvsection\s*\{/g;
  const starts: { at: number; title: string; end: number }[] = [];
  for (let m = re.exec(rest); m; m = re.exec(rest)) {
    const g = readGroups(rest, m.index + '\\cvsection'.length, 1);
    if (g) starts.push({ at: m.index, title: g.args[0]!, end: g.end });
  }
  if (!starts.length) return null;
  const intro = rest.slice(0, starts[0]!.at).trim();
  let contacts = splitTop(contactArg, 'cvsep');
  starts.forEach((s, i) => {
    let content = rest.slice(s.end, starts[i + 1]?.at ?? rest.length).trim();
    if (i === starts.length - 1 && !sidebar) {
      const m = CLOSING_START.exec(content);
      if (m) {
        closing = content.slice(m.index).trim();
        content = content.slice(0, m.index).trim();
      }
    }
    if (isContactTitle(s.title)) {
      // Sidebar contact block: one "{\small …}\par" per item; keep anything else (personal \cvitem) as a section.
      const items = [...content.matchAll(/\{\\small\s+([^\n]*)\}\\par/g)].map((x) => x[1]!.trim());
      if (items.length) contacts = items;
      const left = content.replace(/\{\\small\s+[^\n]*\}\\par\n?/g, '').trim();
      if (left) sections.push({ title: s.title, content: left });
      return;
    }
    sections.push({ title: s.title, content });
  });
  return { name, title, contacts, extra, intro, sections, closing };
}

const SIDE: SectionId[] = ['skills', 'languages', 'interests', 'certifications'];

export function restyle(source: string, options: TemplateOptions): { latex: string; changes: string[] } {
  const body = (source.split('\\begin{document}')[1] ?? '').split('\\end{document}')[0] ?? '';
  const parsed = parseBody(body);
  if (!parsed) throw new Error('not a Postulo CV');
  const before = readTemplateOptions(source) ?? {};
  const changes: string[] = [];
  const target = renderTemplate(options);
  const c = countryRules(options.country);
  const titles: Record<SectionId, string> = { ...SECTION_TITLES[options.language], ...(options.language === c.languages[0] ? c.sectionTitles : {}) };

  // Headings in the new language.
  const kept: string[] = [];
  const sections = parsed.sections.map((s) => {
    const id = sectionId(s.title);
    const newTitle = id ? titles[id] : s.title;
    if (!id && before.language && before.language !== options.language) kept.push(s.title);
    return { ...s, id, title: newTitle };
  });
  if (before.language !== options.language) changes.push(`Headings in ${options.language.toUpperCase()}`);
  if (kept.length) changes.push(`Kept as written (unknown heading): ${kept.join(', ')}`);

  // New country: its section order (unknown sections keep their place at the end).
  if (before.country && before.country !== options.country) {
    const rank = (id: SectionId | null) => (id && c.sections.includes(id) ? c.sections.indexOf(id) : 100);
    sections.sort((a, b) => rank(a.id) - rank(b.id));
    changes.push(`Sections in the usual order for ${c.name.en}`);
    changes.push('Country changed: run Check to see personal details or clauses to add or remove');
  }
  if (before.layout !== options.layout) changes.push(`Layout: ${before.layout ?? '?'} → ${options.layout}`);
  if (before.font !== options.font) changes.push(`Font: ${before.font ?? '?'} → ${options.font}`);
  if (before.color !== options.color) changes.push(`Colour: ${before.color ?? '?'} → ${options.color}`);
  if (before.paper !== options.paper) changes.push(`Paper: ${options.paper === 'a4' ? 'A4' : 'US Letter'}`);
  const photoOn = /\\cvphototrue/.test(target.preamble);
  if (Boolean(before.photo) !== photoOn) changes.push(photoOn ? 'Photo shown' : 'Photo hidden');

  const block = (s: { title: string; content: string }) => `\\cvsection{${s.title}}\n${s.content}`;
  let out: string;
  if (options.layout === 'sidebar') {
    const side = sections.filter((s) => s.id && SIDE.includes(s.id));
    const main = sections.filter((s) => !side.includes(s));
    out = [
      '\\begin{paracol}{2}',
      ...(photoOn ? ['\\cvphoto\\par\\vspace{10pt}'] : []),
      `\\cvsection{${CONTACT[options.language]}}`,
      ...parsed.contacts.map((x) => `{\\small ${x}}\\par`),
      ...(parsed.extra ? splitTop(parsed.extra, 'cvsep').map((x) => `{\\small ${x}}\\par`) : []),
      ...side.map(block),
      '\\switchcolumn',
      `\\cvheader{${parsed.name}}{${parsed.title}}{}{}`,
      ...(parsed.intro ? [parsed.intro] : []),
      ...main.map(block),
      '\\end{paracol}',
      ...(parsed.closing ? [parsed.closing] : []),
    ].join('\n');
  } else {
    out = [
      `\\cvheader{${parsed.name}}{${parsed.title}}{${parsed.contacts.join('\\cvsep ')}}{${parsed.extra}}`,
      ...(parsed.intro ? [parsed.intro] : []),
      ...sections.map(block),
      ...(parsed.closing ? [parsed.closing] : []),
    ].join('\n');
  }
  return { latex: `${target.preamble}\\begin{document}\n\n${out}\n\n\\end{document}\n`, changes: changes.length ? changes : ['Same template: nothing to change'] };
}

export type { CvLanguage };
