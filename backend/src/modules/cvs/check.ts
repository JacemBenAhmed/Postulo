import type { CheckItem, CountryRules, CvCheckResult, CvLanguage, JobAnalysis, KeywordMatch, Policy } from '../../contracts';
import { SECTION_TITLES } from './templates/content';

/**
 * Deterministic CV checks — no AI, so the same CV always gets the same verdict.
 *  - Country compliance: the country's rules (photo, personal data, length, paper, clauses…).
 *  - ATS hygiene: contact details, quantified bullets, columns, icons.
 *  - Job match: which of the job's keywords the CV contains.
 */

const b = (en: string, fr: string) => ({ en, fr });
const MUST_SHOW: Policy[] = ['required', 'expected'];

/* ------------------------------------------------------------------ LaTeX → text */
/** Source without comments (an escaped \% is kept). */
export const stripComments = (src: string) =>
  src
    .split('\n')
    .map((l) => l.replace(/(^|[^\\])%.*$/, '$1'))
    .join('\n');

export function latexToText(src: string): string {
  let s = stripComments(src);
  const start = s.indexOf('\\begin{document}');
  if (start >= 0) s = s.slice(start + '\\begin{document}'.length);
  s = s.split('\\end{document}')[0]!;
  s = s.replace(/\\href\{[^}]*\}\{([^}]*)\}/g, '$1');
  s = s.replace(/\\(?:sub)*section\*?\{([^}]*)\}/g, '\n\n$1\n');
  s = s.replace(/\\cvsection\{([^}]*)\}/g, '\n\n$1\n');
  s = s.replace(/\\item\s*/g, '\n- ');
  s = s.replace(/\\\\(\[[^\]]*\])?/g, '\n');
  s = s.replace(/\\par\b/g, '\n');
  s = s.replace(/\\(?:begin|end)\{[^}]*\}(\[[^\]]*\])?(\{[^}]*\})?/g, ' ');
  s = s.replace(/\\(?:hfill|quad|qquad|enspace|noindent|centering|,|;|!)/g, ' ');
  s = s.replace(/\\(?:vspace|hspace)\*?\{[^}]*\}/g, ' ');
  s = s.replace(/\\([%&$#_{}])/g, '$1');
  s = s.replace(/\\[a-zA-Z@]+\*?(\[[^\]]*\])?/g, ' ');
  s = s.replace(/[{}]/g, ' ').replace(/~/g, ' ').replace(/---?/g, '-');
  s = s.replace(/[ \t]+/g, ' ');
  return s
    .split('\n')
    .map((l) => l.trim())
    .filter((l, i, a) => l || a[i - 1])
    .join('\n')
    .trim();
}

const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Section titles found in the source, in order. */
export function sectionTitles(src: string): string[] {
  const code = stripComments(src);
  return [...code.matchAll(/\\(?:sub)?(?:section|cvsection)\*?\{([^}]*)\}/g)].map((m) => m[1]!.replace(/\\[a-zA-Z]+\s*/g, '').trim()).filter(Boolean);
}

/** Language of the headings, by matching them against known titles in each language. */
export function headingLanguage(titles: string[]): CvLanguage | null {
  const score = new Map<CvLanguage, number>();
  for (const [lang, map] of Object.entries(SECTION_TITLES) as [CvLanguage, Record<string, string>][]) {
    const known = new Set(Object.values(map).map(fold));
    const extra = EXTRA_TITLES[lang].map(fold);
    for (const t of titles) if (known.has(fold(t)) || extra.includes(fold(t))) score.set(lang, (score.get(lang) ?? 0) + 1);
  }
  // Titles shared by several languages (e.g. "Certifications", "Contact") count for each: keep the best.
  const best = [...score.entries()].sort((a, b) => b[1] - a[1]);
  if (!best.length) return null;
  if (best.length > 1 && best[0]![1] === best[1]![1]) {
    // Tie: prefer a language whose titles are not shared.
    return best.find(([l]) => l !== 'en')?.[0] ?? best[0]![0];
  }
  return best[0]![0];
}

const EXTRA_TITLES: Record<CvLanguage, string[]> = {
  en: ['Work Experience', 'Professional Experience', 'Employment History', 'Technical Skills', 'Profile', 'Professional Summary', 'Career Summary', 'Objective', 'Referees', 'Publications', 'Awards', 'Volunteering', 'Activities', 'Leadership'],
  fr: ['Expérience', 'Expériences professionnelles', 'Expériences', 'Diplômes', 'Formations', 'Compétences techniques', 'Loisirs', 'Projets personnels', 'Accroche', 'Résumé', 'Bénévolat', 'Distinctions'],
  de: ['Berufliche Erfahrung', 'Beruflicher Werdegang', 'Bildungsweg', 'Schulbildung', 'Studium', 'IT-Kenntnisse', 'EDV-Kenntnisse', 'Fähigkeiten', 'Hobbys', 'Kurzprofil', 'Weiterbildung', 'Sprachen', 'Kontakt'],
  es: ['Experiencia', 'Educación', 'Formación', 'Habilidades', 'Aficiones', 'Objetivo', 'Contacto'],
  it: ['Esperienze professionali', 'Esperienza lavorativa', 'Formazione', 'Istruzione', 'Capacità', 'Hobby', 'Contatti'],
  pt: ['Experiência', 'Formação', 'Habilitações', 'Competências técnicas', 'Objetivo', 'Formação Acadêmica', 'Contacto', 'Contato'],
  nl: ['Ervaring', 'Werkervaring', 'Opleidingen', 'Hobby\'s', 'Contactgegevens'],
};

/* ------------------------------------------------------------------ detectors */
const has = (text: string, re: RegExp) => re.test(text);

const RE = {
  photo: /\\includegraphics|\\cvphototrue|\\photo\{|\\photo\[/,
  dob: /(date of birth|\bd\.?o\.?b\b|\bborn\b|n[ée]e? le\b|date de naissance|geburtsdatum|\bgeboren\b|fecha de nacimiento|data di nascita|nat[oa] il\b|data de nascimento|geboortedatum|\b\d{2}\s?(?:years old|ans|jahre|años|anni|anos|jaar)\b)/i,
  marital: /(marital status|situation familiale|familienstand|estado civil|stato civile|burgerlijke staat|\bmarried\b|\bsingle\b|\bdivorced\b|mari[ée]e?\b|c[ée]libataire|pacs[ée]|verheiratet|\bledig\b|casad[oa]|solter[oa]|sposat[oa]|nubile|celibe|\bchildren\b|\benfants?\b|\bkinder\b)/i,
  nationality: /(nationality|citizenship|nationalit[ée]|staatsangeh[öo]rigkeit|nationalit[äa]t|nacionalidad|nazionalit[àa]|nacionalidade|nationaliteit)/i,
  gender: /(\bgender\b|\bsex\s*:|\bsexe\b|geschlecht|\bg[ée]nero\b|\bsesso\b)/i,
  permit: /(work permit|work authori[sz]ation|right to work|authori[sz]ed to work|\bvisa\b|\bresidence\b|titre de s[ée]jour|autorisation de travail|permis de travail|aufenthalt|arbeitserlaubnis|bewilligung|\bpermis\s?[bcgl]\b|\biqama\b|permiso de trabajo|permesso di (?:lavoro|soggiorno)|werkvergunning|\bpass\b|green card|citizen|\bpr\b)/i,
  licence: /(driving licen[cs]e|driver'?s licen[cs]e|permis (?:de conduire|b)\b|f[üu]hrerschein|carn[ée] de conducir|patente|carta de condu[çc][ãa]o|rijbewijs)/i,
  references: /(references|referees|r[ée]f[ée]rences|referenzen|referencias|referenze|refer[êe]ncias|referenties)/i,
  referencesOnRequest: /(available (?:up)?on request|sur demande|auf anfrage|a petici[óo]n|su richiesta|mediante pedido|op aanvraag)/i,
  email: /[\w.+-]+@[\w-]+\.[\w.]+/,
  phone: /(\+?\d[\d ()./-]{7,}\d)/,
  linkedin: /linkedin\.com\//i,
  icons: /\\fa[A-Z][A-Za-z]*|\\usepackage(?:\[[^\]]*\])?\{fontawesome5?\}|\\faicon/,
  columns: /\\usepackage(?:\[[^\]]*\])?\{(?:paracol|multicol)\}|\\begin\{(?:paracol|multicols)\}/,
  firstPerson: /(^|[\s(])(I|my|me)\s/,
};

function paperOf(code: string): 'a4' | 'letter' {
  if (/a4paper|paper\s*=\s*a4|\ba4\b/i.test(code.split('\\begin{document}')[0]!)) return 'a4';
  return 'letter'; // LaTeX's default paper is US Letter
}

/* ------------------------------------------------------------------ main check */
export interface CheckInput {
  source: string;
  country: CountryRules;
  pages?: number;
  analysis?: JobAnalysis | null;
  jobDescription?: string | null;
}

export function checkCv({ source, country: c, pages, analysis, jobDescription }: CheckInput): CvCheckResult {
  const code = stripComments(source);
  const text = latexToText(source);
  const items: CheckItem[] = [];
  const add = (id: string, severity: CheckItem['severity'], title: CheckItem['title'], detail: CheckItem['detail']) =>
    items.push({ id, severity, title, detail });
  const name = c.name;

  /* --- paper --- */
  const paper = paperOf(code);
  if (paper !== c.paper) {
    add('paper', 'warning', b(`Paper: ${paper === 'a4' ? 'A4' : 'US Letter'} instead of ${c.paper === 'a4' ? 'A4' : 'US Letter'}`, `Format : ${paper === 'a4' ? 'A4' : 'US Letter'} au lieu de ${c.paper === 'a4' ? 'A4' : 'US Letter'}`),
      b(`Recruiters in ${name.en} print and read ${c.paper === 'a4' ? 'A4' : 'US Letter'}. Use \\documentclass[${c.paper}paper]{…}${paper === 'letter' && !/letterpaper/.test(code) ? ' (LaTeX defaults to US Letter when no paper is set)' : ''}.`,
        `Les recruteurs (${name.fr}) impriment en ${c.paper === 'a4' ? 'A4' : 'US Letter'}. Utiliser \\documentclass[${c.paper}paper]{…}${paper === 'letter' && !/letterpaper/.test(code) ? ' (LaTeX utilise US Letter par défaut)' : ''}.`));
  } else add('paper', 'ok', b(`Paper size: ${c.paper === 'a4' ? 'A4' : 'US Letter'}`, `Format : ${c.paper === 'a4' ? 'A4' : 'US Letter'}`), b('Matches the country.', 'Conforme au pays.'));

  /* --- length --- */
  if (pages) {
    if (pages > c.pages.max) {
      add('pages', 'error', b(`${pages} pages: too long for ${name.en}`, `${pages} pages : trop long pour ${name.fr}`), b(`Maximum ${c.pages.max}. ${c.pages.note.en}`, `Maximum ${c.pages.max}. ${c.pages.note.fr}`));
    } else if (pages > c.pages.typical) {
      add('pages', 'info', b(`${pages} pages (usual: ${c.pages.typical})`, `${pages} pages (habituel : ${c.pages.typical})`), c.pages.note);
    } else add('pages', 'ok', b(`${pages} page${pages > 1 ? 's' : ''}`, `${pages} page${pages > 1 ? 's' : ''}`), c.pages.note);
  }

  /* --- photo --- */
  // The preamble may *define* a photo macro without using it: look at the switch and the body only.
  const docBody = code.split('\\begin{document}')[1] ?? code;
  const photo = /\\cvphototrue/.test(code) || /\\includegraphics|\\cvphoto\b(?!true|false)|\\photo[[{]/.test(docBody);
  if (photo && c.photo === 'avoid') {
    add('photo', 'error', b('Remove the photo', 'Retirer la photo'), b(`A photo must not appear on a CV for ${name.en}: recruiters reject it to avoid discrimination claims.`, `Pas de photo sur un CV pour ${name.fr} : les recruteurs l'écartent pour éviter tout risque de discrimination.`));
  } else if (photo && c.photo === 'discouraged') {
    add('photo', 'warning', b('Photo: better without', 'Photo : mieux sans'), b(`Photos are discouraged in ${name.en}.`, `Les photos sont déconseillées (${name.fr}).`));
  } else if (!photo && MUST_SHOW.includes(c.photo)) {
    add('photo', c.photo === 'required' ? 'error' : 'warning', b('Add a professional photo', 'Ajouter une photo professionnelle'), b(`A photo is ${c.photo} on CVs in ${name.en}.`, `Une photo est ${c.photo === 'required' ? 'obligatoire' : 'attendue'} sur les CV (${name.fr}).`));
  } else if (!photo && c.photo === 'common') {
    add('photo', 'info', b('No photo (fine, but common here)', 'Pas de photo (possible, mais courant ici)'), b(`Many CVs in ${name.en} include a professional photo.`, `Beaucoup de CV (${name.fr}) ont une photo professionnelle.`));
  } else add('photo', 'ok', b(photo ? 'Photo' : 'No photo', photo ? 'Photo' : 'Pas de photo'), b('Fits the country.', 'Conforme au pays.'));

  /* --- personal data --- */
  const personal: [keyof CountryRules['personal'], RegExp, CheckItem['title']][] = [
    ['dateOfBirth', RE.dob, b('Date of birth / age', 'Date de naissance / âge')],
    ['maritalStatus', RE.marital, b('Marital status / children', 'Situation familiale / enfants')],
    ['nationality', RE.nationality, b('Nationality', 'Nationalité')],
    ['gender', RE.gender, b('Gender', 'Genre')],
    ['workPermit', RE.permit, b('Work permit / visa status', 'Permis de travail / visa')],
    ['drivingLicence', RE.licence, b('Driving licence', 'Permis de conduire')],
  ];
  for (const [key, re, title] of personal) {
    const policy = c.personal[key];
    const present = has(text, re);
    if (present && policy === 'avoid') {
      add(key, key === 'nationality' ? 'warning' : 'error', b(`Remove: ${title.en.toLowerCase()}`, `Retirer : ${title.fr.toLowerCase()}`),
        b(`Must not appear on a CV for ${name.en} (anti-discrimination rules).${key === 'nationality' ? ' A work-authorization line ("Authorized to work in …") is fine.' : ''}`,
          `Ne doit pas figurer sur un CV pour ${name.fr} (règles anti-discrimination).${key === 'nationality' ? ' Une ligne d\'autorisation de travail est acceptée.' : ''}`));
    } else if (present && policy === 'discouraged') {
      add(key, 'warning', b(`Better without: ${title.en.toLowerCase()}`, `Mieux sans : ${title.fr.toLowerCase()}`), b(`Outdated in ${name.en}.`, `Dépassé (${name.fr}).`));
    } else if (!present && MUST_SHOW.includes(policy)) {
      add(key, policy === 'required' ? 'error' : 'warning', b(`Add: ${title.en.toLowerCase()}`, `Ajouter : ${title.fr.toLowerCase()}`), b(`${policy === 'required' ? 'Required' : 'Expected'} on CVs in ${name.en}.`, `${policy === 'required' ? 'Obligatoire' : 'Attendu'} sur les CV (${name.fr}).`));
    } else if (present || MUST_SHOW.includes(policy) || policy === 'avoid') {
      add(key, 'ok', title, b(present ? 'Present, as usual here.' : 'Not on the CV, as it should be.', present ? 'Présent, comme il se doit ici.' : 'Absent du CV, comme il se doit.'));
    }
  }

  /* --- closing clause --- */
  if (c.closingClause) {
    const keyWords = c.id === 'in' ? /hereby declare/i : /2016\/679|GDPR|RODO|RGPD|196\/2003/i;
    const present = keyWords.test(text);
    const p = c.closingClause.policy;
    if (!present && MUST_SHOW.includes(p)) {
      add('clause', 'error', b('Add the closing clause', 'Ajouter la clause de fin'), b(`${c.closingClause.note.en} Text: "${c.closingClause.text}"`, `${c.closingClause.note.fr} Texte : « ${c.closingClause.text} »`));
    } else if (!present && p === 'common') {
      add('clause', 'info', b('Closing declaration (usual here)', 'Déclaration finale (habituelle ici)'), b(`${c.closingClause.note.en} Text: "${c.closingClause.text}"`, `${c.closingClause.note.fr} Texte : « ${c.closingClause.text} »`));
    } else if (present) add('clause', 'ok', b('Closing clause', 'Clause de fin'), b('Present.', 'Présente.'));
  }

  /* --- references --- */
  const refLine = has(text, RE.referencesOnRequest);
  if (refLine && c.references === 'omit') {
    add('references', 'warning', b('Remove "References available on request"', 'Retirer « Références sur demande »'), b(`Outdated in ${name.en}: it is assumed.`, `Dépassé (${name.fr}) : cela va de soi.`));
  } else if (c.references === 'list' && !has(text, RE.references)) {
    add('references', 'info', b('Referees are usually listed here', 'Les référents sont habituellement listés ici'), b('List two referees (name, role, company, phone) or say they are available on request.', 'Lister deux référents (nom, poste, entreprise, téléphone) ou indiquer « sur demande ».'));
  }

  /* --- signature --- */
  if (MUST_SHOW.includes(c.signature) && !/\\today|unterschrift|signature|firma|assinatura/i.test(code)) {
    add('signature', 'warning', b('Add place, date and signature', 'Ajouter lieu, date et signature'), b(`Expected at the bottom of CVs in ${name.en}.`, `Attendu en bas des CV (${name.fr}).`));
  }

  /* --- language of the headings --- */
  const titles = sectionTitles(source);
  const lang = headingLanguage(titles);
  if (lang && !c.languages.includes(lang)) {
    add('language', 'warning', b(`Headings are in ${LANG_EN[lang]}`, `Titres en ${LANG_FR[lang]}`),
      b(`Employers in ${name.en} expect ${c.languages.map((l) => LANG_EN[l]).join(' or ')}. Change template (language) or translate the CV.`,
        `Les employeurs (${name.fr}) attendent ${c.languages.map((l) => LANG_FR[l]).join(' ou ')}. Changer de modèle (langue) ou traduire le CV.`));
  } else if (lang) add('language', 'ok', b(`Language: ${LANG_EN[lang]}`, `Langue : ${LANG_FR[lang]}`), b('Accepted in this country.', 'Acceptée dans ce pays.'));

  /* --- ATS & recruiter hygiene --- */
  if (!RE.email.test(text)) add('email', 'error', b('No email address', "Pas d'adresse email"), b('Recruiters and ATS need it on the first lines.', 'Recruteurs et ATS en ont besoin dès les premières lignes.'));
  if (!RE.phone.test(text)) add('phone', 'warning', b('No phone number', 'Pas de numéro de téléphone'), b('Most recruiters call before they email.', 'La plupart des recruteurs appellent avant d\'écrire.'));
  if (!RE.linkedin.test(text)) add('linkedin', 'info', b('No LinkedIn link', 'Pas de lien LinkedIn'), b('Recruiters check it in nearly every process.', 'Les recruteurs le consultent presque toujours.'));
  if (RE.columns.test(code)) add('columns', 'info', b('Two-column layout', 'Mise en page à deux colonnes'), b('Some ATS read columns out of order. For big companies, a one-column template is safer.', 'Certains ATS lisent mal les colonnes. Pour les grandes entreprises, une colonne est plus sûre.'));
  if (RE.icons.test(code)) add('icons', 'info', b('Icons', 'Icônes'), b('ATS skip icons: keep the text next to them (e.g. the email itself, not only an envelope).', 'Les ATS ignorent les icônes : garder le texte à côté (l\'email lui-même, pas seulement une enveloppe).'));

  const bullets = text.split('\n').filter((l) => l.startsWith('- '));
  const withNumbers = bullets.filter((l) => /\d/.test(l));
  if (bullets.length >= 4 && withNumbers.length / bullets.length < 0.3) {
    add('numbers', 'warning', b(`Only ${withNumbers.length} of ${bullets.length} bullets have a number`, `Seulement ${withNumbers.length} puces sur ${bullets.length} ont un chiffre`), b('Recruiters skim for results: add numbers (users, %, time saved, team size, budget).', 'Les recruteurs cherchent des résultats : ajouter des chiffres (utilisateurs, %, temps gagné, taille d\'équipe, budget).'));
  } else if (bullets.length >= 4) add('numbers', 'ok', b('Bullets show results with numbers', 'Les puces montrent des résultats chiffrés'), b(`${withNumbers.length} of ${bullets.length}.`, `${withNumbers.length} sur ${bullets.length}.`));
  if (c.region === 'north_america' && bullets.some((l) => RE.firstPerson.test(l.slice(2)))) {
    add('pronouns', 'info', b('First person in bullets', 'Première personne dans les puces'), b('US/Canadian résumés drop "I" and "my": start with the verb.', 'Les CV nord-américains omettent « I » et « my » : commencer par le verbe.'));
  }

  /* --- score --- */
  const weights = { error: 3, warning: 2, info: 0.5, ok: 0 };
  const counted = items.filter((i) => i.severity !== 'info');
  const lost = items.reduce((n, i) => n + weights[i.severity], 0);
  const total = counted.length * 3 || 1;
  const complianceScore = Math.max(0, Math.round(100 * (1 - lost / total)));

  return {
    country: c.id,
    complianceScore,
    items: items.sort((x, y) => ORDER[x.severity] - ORDER[y.severity]),
    ats: analysis || jobDescription ? atsMatch(text, analysis ?? null, jobDescription ?? '') : null,
    stats: { words: text.split(/\s+/).filter(Boolean).length, bullets: bullets.length, bulletsWithNumbers: withNumbers.length, sections: titles },
  };
}

const ORDER = { error: 0, warning: 1, info: 2, ok: 3 };
const LANG_EN: Record<CvLanguage, string> = { en: 'English', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian', pt: 'Portuguese', nl: 'Dutch' };
const LANG_FR: Record<CvLanguage, string> = { en: 'anglais', fr: 'français', de: 'allemand', es: 'espagnol', it: 'italien', pt: 'portugais', nl: 'néerlandais' };

/* ------------------------------------------------------------------ job keywords */
const STOP = new Set(
  'the and for with you our your are will this that from have has who what when where why how job role team work years year experience strong good great ability skills knowledge including such about into must should would can may les des une pour avec vous nous dans sur par est sont aux qui que plus être avoir der die das und mit für wir sie ein eine den von'.split(' '),
);

const compact = (s: string) => fold(s).replace(/[^a-z0-9+#]/g, '');
/** Key used to compare terms (case, accents, spaces and dots ignored). */
export const termKey = compact;

/**
 * Names that mean the same skill. A job asking for one is matched by any of the others in the CV.
 * Keep each group to true equivalents (not "related" tech): a recruiter would accept either word.
 */
export const SYNONYM_GROUPS: string[][] = [
  ['JavaScript', 'JS', 'ECMAScript', 'ES6'],
  ['TypeScript', 'TS'],
  ['Node.js', 'NodeJS', 'Node'],
  ['React', 'React.js', 'ReactJS'],
  ['Vue', 'Vue.js', 'VueJS'],
  ['Angular', 'AngularJS'],
  ['Next.js', 'NextJS'],
  ['Express', 'Express.js', 'ExpressJS'],
  ['NestJS', 'Nest.js'],
  ['Kubernetes', 'K8s'],
  ['PostgreSQL', 'Postgres', 'psql'],
  ['MongoDB', 'Mongo'],
  ['Microsoft SQL Server', 'SQL Server', 'MSSQL'],
  ['Amazon Web Services', 'AWS'],
  ['Google Cloud Platform', 'Google Cloud', 'GCP'],
  ['Microsoft Azure', 'Azure'],
  ['CI/CD', 'continuous integration', 'continuous delivery', 'continuous deployment'],
  ['Machine Learning', 'ML', 'apprentissage automatique'],
  ['Deep Learning', 'DL', 'apprentissage profond'],
  ['Artificial Intelligence', 'AI', 'IA', 'intelligence artificielle'],
  ['Natural Language Processing', 'NLP', 'TALN'],
  ['Large Language Models', 'LLM', 'LLMs'],
  ['Computer Vision', 'vision par ordinateur'],
  ['C#', 'CSharp', 'C Sharp'],
  ['C++', 'CPP'],
  ['.NET', 'dotnet', 'ASP.NET'],
  ['Golang', 'Go'],
  ['Python', 'Python3', 'Python 3'],
  ['scikit-learn', 'sklearn'],
  ['TensorFlow', 'TF'],
  ['REST', 'RESTful', 'REST API', 'API REST'],
  ['GraphQL', 'GQL'],
  ['Agile', 'Scrum', 'Kanban', 'méthodes agiles', 'agilité'],
  ['DevOps', 'SRE'],
  ['Git', 'GitHub', 'GitLab', 'Bitbucket'],
  ['Docker', 'containers', 'conteneurs', 'containerization'],
  ['Infrastructure as Code', 'IaC', 'Terraform'],
  ['UX', 'User Experience', 'expérience utilisateur'],
  ['UI', 'User Interface', 'interface utilisateur'],
  ['Search Engine Optimization', 'SEO', 'référencement'],
  ['Customer Relationship Management', 'CRM', 'Salesforce', 'HubSpot'],
  ['Enterprise Resource Planning', 'ERP', 'SAP'],
  ['Business Intelligence', 'BI', 'Power BI', 'Tableau'],
  ['Key Performance Indicators', 'KPI', 'KPIs', 'indicateurs de performance'],
  ['Project Management', 'gestion de projet', 'chef de projet', 'project manager'],
  ['Product Management', 'product manager', 'product owner', 'PO'],
  ['Unit testing', 'tests unitaires', 'Jest', 'pytest', 'JUnit'],
  ['Object-Oriented Programming', 'OOP', 'POO', 'programmation orientée objet'],
  ['Microservices', 'micro-services', 'microservice'],
  ['English', 'anglais', 'Englisch', 'inglés', 'inglese'],
  ['French', 'français', 'Französisch', 'francés', 'francese'],
  ['German', 'allemand', 'Deutsch', 'alemán', 'tedesco'],
  ['Spanish', 'espagnol', 'Spanisch', 'español', 'spagnolo'],
  ['Bachelor', 'Licence', 'BSc', 'B.Sc', 'Bachelor\'s degree'],
  ['Master', 'MSc', 'M.Sc', 'Master\'s degree', 'Diplôme d\'ingénieur', 'engineering degree'],
  ['PhD', 'Ph.D', 'doctorat', 'doctorate'],
];

const SYNONYMS = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) for (const name of group) SYNONYMS.set(compact(name), group);

/** The term and every equivalent name for it. */
export const equivalents = (term: string): string[] => {
  const group = SYNONYMS.get(compact(term));
  return group ? [term, ...group.filter((g) => compact(g) !== compact(term))] : [term];
};

/** Does the CV text contain this term or one of its synonyms (accents, case, dots and spaces ignored)? */
export function containsTerm(text: string, term: string): boolean {
  return equivalents(term).some((name) => containsExact(text, name));
}

function containsExact(text: string, term: string): boolean {
  const t = compact(term);
  if (!t) return false;
  if (t.length <= 3) {
    const esc = fold(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9+#]|$)`, 'i').test(fold(text));
  }
  // Also accept the term's parts in order, e.g. "Node.js" ↔ "node js", "CI/CD" ↔ "CICD".
  return compact(text).includes(t);
}

/** Terms from a raw job description when there is no AI analysis: capitalised/technical words, most frequent first. */
export function keywordsFromText(jd: string, max = 20): string[] {
  const counts = new Map<string, number>();
  for (const m of jd.matchAll(/(?<![\w.])([A-Z][A-Za-z0-9+#.]*[A-Za-z0-9+#]|[A-Za-z]+\.js|C\+\+|C#|\.NET)(?![\w])/g)) {
    const w = m[1]!;
    if (w.length < 2 || STOP.has(w.toLowerCase())) continue;
    // A capitalised word right after a full stop is just a sentence start, unless it looks technical.
    const before = jd.slice(Math.max(0, m.index! - 2), m.index);
    if (/[.!?]\s$|^\s*$/.test(before) && !/[A-Z].*[A-Z]|\d|[+#.]/.test(w.slice(1))) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([w]) => w);
}

export function atsMatch(text: string, analysis: JobAnalysis | null, jd: string): NonNullable<CvCheckResult['ats']> {
  const terms: KeywordMatch[] = [];
  const seen = new Set<string>();
  const push = (term: string, weight: KeywordMatch['weight']) => {
    const k = compact(term);
    if (!k || seen.has(k)) return;
    seen.add(k);
    terms.push({ term, weight, found: containsTerm(text, term) });
  };
  if (analysis && (analysis.mustHave.length || analysis.keywords.length)) {
    analysis.mustHave.forEach((t) => push(t, 'must'));
    analysis.keywords.forEach((t) => push(t, 'keyword'));
    analysis.niceToHave.forEach((t) => push(t, 'nice'));
  } else {
    keywordsFromText(jd).forEach((t) => push(t, 'keyword'));
  }
  // Long must-have sentences ("3+ years of React in production") rarely match word for word:
  // a must-have counts as found when most of its significant words are in the CV.
  for (const k of terms) {
    if (k.found || k.term.split(/\s+/).length < 3) continue;
    const words = k.term.split(/[\s,/()]+/).filter((w) => w.length > 2 && !STOP.has(w.toLowerCase()) && !/^\d/.test(w));
    if (words.length && words.filter((w) => containsTerm(text, w)).length / words.length >= 0.6) k.found = true;
  }
  const w = { must: 3, keyword: 2, nice: 1 };
  const total = terms.reduce((n, t) => n + w[t.weight], 0) || 1;
  const got = terms.filter((t) => t.found).reduce((n, t) => n + w[t.weight], 0);
  return { score: Math.round((100 * got) / total), keywords: terms, source: analysis ? 'analysis' : 'text' };
}
