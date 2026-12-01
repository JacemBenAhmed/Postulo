import type { CountryId, CountryRules } from '../../contracts';

/**
 * CV conventions by country. One source of truth for the template generator, the compliance
 * check and every AI prompt (the rules are pasted into the prompt, so the AI never guesses).
 *
 * Policies are deliberately strict: "avoid" means anti-discrimination law or a strong norm says the
 * item must not be on the CV (e.g. photo and date of birth in the US, UK, Canada, Australia).
 * When the law makes something optional but most CVs still include it (photo in Germany),
 * the policy is "common", and the notes say why.
 */

type Base = Omit<CountryRules, 'id' | 'name' | 'flag'>;

const b = (en: string, fr: string) => ({ en, fr });

/* ------------------------------------------------------------------ English-speaking, anti-discrimination */
const ANGLO_NO_PERSONAL: CountryRules['personal'] = {
  dateOfBirth: 'avoid',
  nationality: 'avoid',
  maritalStatus: 'avoid',
  gender: 'avoid',
  fullAddress: 'optional',
  workPermit: 'optional',
  drivingLicence: 'optional',
};

const US: Base = {
  region: 'north_america',
  docName: 'Résumé',
  languages: ['en'],
  paper: 'letter',
  pages: { typical: 1, max: 2, note: b('One page under ~10 years of experience; two pages for senior profiles only.', "Une page sous ~10 ans d'expérience ; deux pages seulement pour les profils seniors.") },
  photo: 'avoid',
  personal: ANGLO_NO_PERSONAL,
  sections: ['summary', 'experience', 'education', 'skills', 'projects', 'certifications'],
  dateFormat: 'Jan 2023 – Present',
  references: 'omit',
  signature: 'avoid',
  coverLetter: 'common',
  layouts: ['ivy', 'classic', 'modern', 'compact', 'minimal'],
  dos: [
    b('US Letter paper (8.5 × 11 in), not A4.', 'Format US Letter (8,5 × 11 po), pas A4.'),
    b('Start every bullet with an action verb and show a result with a number.', "Commencer chaque puce par un verbe d'action et montrer un résultat chiffré."),
    b('City and state are enough for the address.', "La ville et l'État suffisent pour l'adresse."),
    b('State your work authorization only if you need to (e.g. "Authorized to work in the US").', 'Indiquer l\'autorisation de travail seulement si utile (ex. « Authorized to work in the US »).'),
  ],
  donts: [
    b('No photo, date of birth, age, marital status, gender, religion or nationality: recruiters discard such CVs to avoid discrimination claims (Title VII, ADEA).', "Pas de photo, date de naissance, âge, situation familiale, genre, religion ni nationalité : les recruteurs écartent ces CV pour éviter tout risque de discrimination (Title VII, ADEA)."),
    b('No "References available upon request".', 'Pas de « References available upon request ».'),
    b('No first person ("I") in bullets.', 'Pas de « je » dans les puces.'),
  ],
  notes: [b('Most large employers parse résumés with an ATS: single column, standard headings.', "La plupart des grandes entreprises passent les CV dans un ATS : une colonne, titres standards.")],
};

const CA: Base = {
  ...US,
  languages: ['en', 'fr'],
  pages: { typical: 2, max: 2, note: b('One to two pages; two is normal with experience.', "Une à deux pages ; deux est normal avec de l'expérience.") },
  notes: [
    b('Québec: French CV expected for French-speaking employers; bilingualism is a strong asset, say it.', 'Québec : CV en français attendu chez les employeurs francophones ; le bilinguisme est un vrai atout, le mentionner.'),
    b('Canadian human-rights law: same personal-data rules as the US.', 'Lois canadiennes sur les droits de la personne : mêmes règles que les États-Unis sur les données personnelles.'),
  ],
};

const UK: Base = {
  region: 'europe',
  docName: 'CV',
  languages: ['en'],
  paper: 'a4',
  pages: { typical: 2, max: 2, note: b('Two pages is the norm; one page for graduates.', 'Deux pages est la norme ; une page pour les jeunes diplômés.') },
  photo: 'avoid',
  personal: { ...ANGLO_NO_PERSONAL, fullAddress: 'optional', workPermit: 'common' },
  sections: ['summary', 'experience', 'education', 'skills', 'interests'],
  sectionTitles: { summary: 'Profile' },
  dateFormat: 'Jan 2023 – Present',
  references: 'omit',
  signature: 'avoid',
  coverLetter: 'common',
  layouts: ['classic', 'modern', 'minimal', 'compact'],
  dos: [
    b('Open with a short personal profile (3–4 lines).', 'Commencer par un court profil (3–4 lignes).'),
    b('British spelling (organise, programme, CV).', 'Orthographe britannique (organise, programme, CV).'),
    b('If you are not British/Irish, state your right to work (e.g. "Skilled Worker visa").', 'Si vous n\'êtes pas britannique/irlandais, indiquer le droit de travailler (ex. « Skilled Worker visa »).'),
  ],
  donts: [
    b('No photo, date of birth, age or marital status (Equality Act 2010).', 'Pas de photo, date de naissance, âge ni situation familiale (Equality Act 2010).'),
    b('"References available on request" is outdated: leave it out.', '« References available on request » est dépassé : l\'omettre.'),
  ],
  notes: [],
};

const IE: Base = { ...UK, notes: [b('Same conventions as the UK; Employment Equality Acts protect age and family status.', 'Mêmes usages qu\'au Royaume-Uni ; les Employment Equality Acts protègent l\'âge et la situation familiale.')] };

const AU: Base = {
  ...UK,
  region: 'asia_pacific',
  docName: 'Resume',
  pages: { typical: 2, max: 3, note: b('Two to three pages is normal.', 'Deux à trois pages est normal.') },
  references: 'list',
  sectionTitles: { summary: 'Career Summary', references: 'Referees' },
  sections: ['summary', 'experience', 'education', 'skills', 'certifications', 'references'],
  dos: [
    b('List two referees (name, title, company, phone) or write "Referees available upon request".', 'Lister deux référents (nom, poste, entreprise, téléphone) ou écrire « Referees available upon request ».'),
    b('State your work rights (citizen, permanent resident, visa type).', 'Indiquer le droit de travailler (citoyen, résident permanent, type de visa).'),
    b('Australian/British spelling.', 'Orthographe australienne/britannique.'),
  ],
  donts: [b('No photo, date of birth or marital status (Age Discrimination Act, Sex Discrimination Act).', 'Pas de photo, date de naissance ni situation familiale (Age/Sex Discrimination Acts).')],
};

const NZ: Base = { ...AU, sectionTitles: { summary: 'Profile', references: 'Referees' } };

/* ------------------------------------------------------------------ Francophone Europe */
const FR: Base = {
  region: 'europe',
  docName: 'CV',
  languages: ['fr', 'en'],
  paper: 'a4',
  pages: { typical: 1, max: 2, note: b('One page under ~10 years of experience; two pages beyond.', "Une page sous ~10 ans d'expérience ; deux pages au-delà.") },
  photo: 'optional',
  personal: {
    dateOfBirth: 'optional',
    nationality: 'optional',
    maritalStatus: 'discouraged',
    gender: 'avoid',
    fullAddress: 'optional',
    workPermit: 'optional',
    drivingLicence: 'common',
  },
  sections: ['summary', 'experience', 'education', 'skills', 'languages', 'interests'],
  dateFormat: 'sept. 2021 – juin 2023',
  references: 'omit',
  signature: 'avoid',
  coverLetter: 'common',
  layouts: ['classic', 'modern', 'minimal', 'sidebar', 'timeline'],
  dos: [
    b('Put a CV title under your name (the job you target, e.g. "Développeur Full-stack").', 'Mettre un titre de CV sous le nom (le poste visé, ex. « Développeur Full-stack »).'),
    b('Language levels with the CEFR scale (A1–C2) or "courant", "bilingue", "langue maternelle".', 'Niveaux de langue selon le CECRL (A1–C2) ou « courant », « bilingue », « langue maternelle ».'),
    b('Mention "Permis B" if the job may involve driving.', 'Mentionner « Permis B » si le poste peut impliquer de conduire.'),
    b('French degree names (Master, Licence, BTS, diplôme d\'ingénieur) with the school.', 'Noms de diplômes français (Master, Licence, BTS, diplôme d\'ingénieur) avec l\'établissement.'),
  ],
  donts: [
    b('No marital status or children: outdated, and employers may not ask (Code du travail, L1132-1).', 'Pas de situation familiale ni d\'enfants : dépassé, et l\'employeur ne peut pas le demander (Code du travail, L1132-1).'),
    b('No "Curriculum Vitae" as the title.', 'Pas de « Curriculum Vitae » comme titre.'),
  ],
  notes: [
    b('Photo: legal to include, never required; about half of French CVs still have one. Professional photo only.', 'Photo : autorisée, jamais obligatoire ; environ la moitié des CV français en ont encore une. Photo professionnelle uniquement.'),
    b('Non-EU candidates: mention your titre de séjour / autorisation de travail.', 'Candidats hors UE : mentionner le titre de séjour / l\'autorisation de travail.'),
  ],
};

const BE: Base = {
  ...FR,
  languages: ['fr', 'nl', 'en'],
  pages: { typical: 2, max: 2, note: b('One to two pages.', 'Une à deux pages.') },
  dos: [
    ...FR.dos.slice(0, 2),
    b('Languages matter a lot: give your level in French, Dutch, English and German.', 'Les langues comptent beaucoup : indiquer le niveau en français, néerlandais, anglais et allemand.'),
  ],
  notes: [b('Write the CV in the language of the region/employer (French in Wallonia/Brussels, Dutch in Flanders).', 'Rédiger le CV dans la langue de la région / de l\'employeur (français en Wallonie/Bruxelles, néerlandais en Flandre).')],
};

const LU: Base = {
  ...BE,
  languages: ['fr', 'en', 'de'],
  photo: 'common',
  notes: [b('Multilingual market: French, German and English are all used; Luxembourgish is a plus.', 'Marché multilingue : français, allemand et anglais sont tous utilisés ; le luxembourgeois est un plus.')],
};

/* ------------------------------------------------------------------ DACH */
const DE: Base = {
  region: 'europe',
  docName: 'Lebenslauf',
  languages: ['de', 'en'],
  paper: 'a4',
  pages: { typical: 2, max: 3, note: b('Two pages is normal; three for long careers.', 'Deux pages est normal ; trois pour les longues carrières.') },
  photo: 'common',
  personal: {
    dateOfBirth: 'common',
    nationality: 'common',
    maritalStatus: 'optional',
    gender: 'avoid',
    fullAddress: 'expected',
    workPermit: 'optional',
    drivingLicence: 'optional',
  },
  sections: ['personal', 'experience', 'education', 'skills', 'languages', 'interests'],
  dateFormat: '03/2021 – 06/2023',
  references: 'omit',
  signature: 'optional',
  coverLetter: 'expected',
  layouts: ['timeline', 'classic', 'modern', 'sidebar'],
  dos: [
    b('Tabular layout: dates (MM/YYYY) in a left column, reverse-chronological.', 'Mise en page en tableau : dates (MM/AAAA) dans une colonne à gauche, ordre antichronologique.'),
    b('"Persönliche Daten" block: full address, phone, email; date and place of birth and nationality are usual.', 'Bloc « Persönliche Daten » : adresse complète, téléphone, email ; date et lieu de naissance et nationalité sont courants.'),
    b('No unexplained gaps: say what you did (Weiterbildung, Elternzeit, Reisen…).', 'Pas de trous non expliqués : dire ce que vous avez fait (Weiterbildung, Elternzeit, voyages…).'),
    b('Language levels with CEFR (A1–C2) or "Muttersprache", "verhandlungssicher", "fließend".', 'Niveaux de langue CECRL (A1–C2) ou « Muttersprache », « verhandlungssicher », « fließend ».'),
  ],
  donts: [
    b('No casual photo: a professional portrait or none.', 'Pas de photo décontractée : un portrait professionnel ou rien.'),
    b('No religion or gender.', 'Pas de religion ni de genre.'),
  ],
  notes: [
    b('Since the AGG (2006) a photo, age and nationality cannot be required, but most German CVs still include them.', "Depuis l'AGG (2006), photo, âge et nationalité ne peuvent pas être exigés, mais la plupart des CV allemands les contiennent encore."),
    b('A full application (Bewerbungsmappe) = Anschreiben + Lebenslauf + certificates (Arbeitszeugnisse, diplomas).', 'Un dossier complet (Bewerbungsmappe) = Anschreiben + Lebenslauf + certificats (Arbeitszeugnisse, diplômes).'),
    b('"Ort, Datum" and a signature at the bottom are traditional but now optional.', '« Ort, Datum » et une signature en bas sont traditionnels mais désormais facultatifs.'),
  ],
};

const AT: Base = {
  ...DE,
  photo: 'expected',
  notes: [
    b('Photo and date of birth are even more usual than in Germany.', 'Photo et date de naissance encore plus habituelles qu\'en Allemagne.'),
    ...DE.notes.slice(1),
  ],
};

const CH: Base = {
  ...DE,
  languages: ['de', 'fr', 'en'],
  photo: 'expected',
  personal: { ...DE.personal, dateOfBirth: 'expected', nationality: 'expected', workPermit: 'required', maritalStatus: 'common' },
  references: 'list',
  dos: [
    ...DE.dos,
    b('Non-Swiss: state your permit (B, C, G or L) right in the personal details.', 'Non-Suisses : indiquer le permis (B, C, G ou L) dans les données personnelles.'),
    b('List two references (name, role, company, phone) or "Referenzen auf Anfrage".', 'Lister deux références (nom, poste, entreprise, téléphone) ou « Referenzen auf Anfrage ».'),
  ],
  notes: [
    b('Write in the language of the canton/employer (German, French or Italian).', 'Rédiger dans la langue du canton / de l\'employeur (allemand, français ou italien).'),
    b('Swiss employers read Arbeitszeugnisse (work certificates) carefully: attach them.', 'Les employeurs suisses lisent attentivement les certificats de travail : les joindre.'),
  ],
};

/* ------------------------------------------------------------------ Rest of Europe */
const NL: Base = {
  region: 'europe',
  docName: 'CV',
  languages: ['nl', 'en'],
  paper: 'a4',
  pages: { typical: 2, max: 2, note: b('One to two pages; be concise and direct.', 'Une à deux pages ; être concis et direct.') },
  photo: 'optional',
  personal: { dateOfBirth: 'optional', nationality: 'optional', maritalStatus: 'discouraged', gender: 'avoid', fullAddress: 'optional', workPermit: 'optional', drivingLicence: 'optional' },
  sections: ['summary', 'experience', 'education', 'skills', 'languages', 'interests'],
  dateFormat: '03/2021 – 06/2023',
  references: 'on_request',
  signature: 'avoid',
  coverLetter: 'common',
  layouts: ['modern', 'classic', 'minimal', 'sidebar'],
  dos: [b('Short, factual profile; Dutch recruiters value directness.', 'Profil court et factuel ; les recruteurs néerlandais apprécient la franchise.'), b('English CVs are fine for international companies.', 'CV en anglais accepté dans les entreprises internationales.')],
  donts: [b('No marital status or religion.', 'Pas de situation familiale ni de religion.')],
  notes: [],
};

const ES: Base = {
  region: 'europe',
  docName: 'Currículum Vitae',
  languages: ['es', 'en'],
  paper: 'a4',
  pages: { typical: 1, max: 2, note: b('One to two pages.', 'Une à deux pages.') },
  photo: 'common',
  personal: { dateOfBirth: 'optional', nationality: 'optional', maritalStatus: 'discouraged', gender: 'avoid', fullAddress: 'optional', workPermit: 'optional', drivingLicence: 'common' },
  sections: ['summary', 'experience', 'education', 'skills', 'languages', 'interests'],
  dateFormat: '03/2021 – 06/2023',
  references: 'omit',
  signature: 'avoid',
  coverLetter: 'common',
  layouts: ['modern', 'classic', 'sidebar', 'timeline'],
  dos: [b('Professional photo is common.', 'La photo professionnelle est courante.'), b('Mention "Carné de conducir B" if relevant.', 'Mentionner « Carné de conducir B » si pertinent.')],
  donts: [b('No DNI number on the CV.', 'Pas de numéro de DNI sur le CV.')],
  notes: [b('Europass is widely used in the public sector.', 'Europass est très utilisé dans le secteur public.')],
};

const IT: Base = {
  region: 'europe',
  docName: 'Curriculum Vitae',
  languages: ['it', 'en'],
  paper: 'a4',
  pages: { typical: 2, max: 2, note: b('Two pages is normal.', 'Deux pages est normal.') },
  photo: 'common',
  personal: { dateOfBirth: 'common', nationality: 'common', maritalStatus: 'optional', gender: 'avoid', fullAddress: 'optional', workPermit: 'optional', drivingLicence: 'common' },
  sections: ['personal', 'summary', 'experience', 'education', 'skills', 'languages'],
  dateFormat: '03/2021 – 06/2023',
  references: 'omit',
  signature: 'optional',
  closingClause: {
    policy: 'expected',
    text: 'Autorizzo il trattamento dei miei dati personali presenti nel CV ai sensi del D.Lgs. 196/2003 e del Regolamento UE 2016/679 (GDPR).',
    note: b('Strictly not needed since the GDPR, but most Italian employers and job ads still ask for it: leave it in.', "Plus strictement nécessaire depuis le RGPD, mais la plupart des employeurs et annonces italiens la demandent encore : la garder."),
  },
  coverLetter: 'common',
  layouts: ['timeline', 'classic', 'modern'],
  dos: [b('End with the data-processing consent clause (GDPR).', 'Terminer par la clause de consentement au traitement des données (RGPD).'), b('Europass format is very common.', 'Le format Europass est très courant.')],
  donts: [b('No codice fiscale on the CV.', 'Pas de codice fiscale sur le CV.')],
  notes: [],
};

const PT: Base = {
  ...ES,
  docName: 'Curriculum Vitae',
  languages: ['pt', 'en'],
  pages: { typical: 2, max: 2, note: b('One to two pages.', 'Une à deux pages.') },
  photo: 'optional',
  dos: [b('Europass is common, especially in the public sector.', 'Europass est courant, surtout dans le public.')],
  donts: [b('No ID-card or tax number (NIF).', 'Pas de numéro de carte d\'identité ni de NIF.')],
  notes: [],
};

const PL: Base = {
  region: 'europe',
  docName: 'CV',
  languages: ['en'],
  paper: 'a4',
  pages: { typical: 1, max: 2, note: b('One to two pages.', 'Une à deux pages.') },
  photo: 'common',
  personal: { dateOfBirth: 'optional', nationality: 'optional', maritalStatus: 'discouraged', gender: 'avoid', fullAddress: 'optional', workPermit: 'optional', drivingLicence: 'optional' },
  sections: ['summary', 'experience', 'education', 'skills', 'languages', 'interests'],
  dateFormat: '03/2021 – 06/2023',
  references: 'omit',
  signature: 'avoid',
  closingClause: {
    policy: 'expected',
    text: 'Wyrażam zgodę na przetwarzanie moich danych osobowych dla potrzeb niezbędnych do realizacji procesu rekrutacji zgodnie z Rozporządzeniem Parlamentu Europejskiego i Rady (UE) 2016/679 z dnia 27 kwietnia 2016 r. (RODO).',
    note: b('The RODO consent clause is still requested by most Polish employers; it is required if your CV contains a photo or you agree to future recruitments.', "La clause RODO est encore demandée par la plupart des employeurs polonais ; elle est nécessaire si le CV contient une photo ou pour les recrutements futurs."),
  },
  coverLetter: 'optional',
  layouts: ['modern', 'classic', 'sidebar'],
  dos: [b('Add the RODO clause at the bottom, in Polish (even on an English CV).', 'Ajouter la clause RODO en bas, en polonais (même sur un CV en anglais).')],
  donts: [b('No PESEL number.', 'Pas de numéro PESEL.')],
  notes: [b('Templates are generated in English here; write the CV in Polish if the job ad is in Polish.', 'Les modèles sont générés en anglais ici ; rédiger le CV en polonais si l\'annonce est en polonais.')],
};

const NORDIC: Base = {
  region: 'europe',
  docName: 'CV',
  languages: ['en'],
  paper: 'a4',
  pages: { typical: 2, max: 2, note: b('One to two pages.', 'Une à deux pages.') },
  photo: 'optional',
  personal: { dateOfBirth: 'optional', nationality: 'optional', maritalStatus: 'discouraged', gender: 'avoid', fullAddress: 'optional', workPermit: 'optional', drivingLicence: 'optional' },
  sections: ['summary', 'experience', 'education', 'skills', 'languages', 'interests', 'references'],
  dateFormat: '2021 – 2023',
  references: 'on_request',
  signature: 'avoid',
  coverLetter: 'expected',
  layouts: ['modern', 'minimal', 'classic'],
  dos: [
    b('Modest, factual tone: show results, avoid superlatives.', 'Ton modeste et factuel : montrer des résultats, éviter les superlatifs.'),
    b('Employers do call references: have two ready.', 'Les employeurs appellent vraiment les références : en avoir deux prêtes.'),
  ],
  donts: [b('No exaggeration or self-promotion.', "Pas d'exagération ni d'autopromotion.")],
  notes: [b('A personal cover letter is usually expected.', 'Une lettre de motivation personnelle est généralement attendue.')],
};

const EU: Base = {
  region: 'europe',
  docName: 'CV (Europass)',
  languages: ['en', 'fr', 'de', 'es', 'it', 'pt', 'nl'],
  paper: 'a4',
  pages: { typical: 2, max: 3, note: b('Two to three pages (Europass is long by design).', 'Deux à trois pages (Europass est long par nature).') },
  photo: 'optional',
  personal: { dateOfBirth: 'optional', nationality: 'optional', maritalStatus: 'discouraged', gender: 'optional', fullAddress: 'optional', workPermit: 'optional', drivingLicence: 'optional' },
  sections: ['personal', 'experience', 'education', 'skills', 'languages', 'certifications'],
  dateFormat: '03/2021 – 06/2023',
  references: 'omit',
  signature: 'avoid',
  coverLetter: 'common',
  layouts: ['timeline', 'classic'],
  dos: [b('Use for EU institutions, public bodies and EU-funded programmes that ask for Europass.', "À utiliser pour les institutions européennes, organismes publics et programmes européens qui demandent Europass."), b('Self-assess languages with the CEFR grid (listening, reading, speaking, writing).', 'Autoévaluer les langues avec la grille CECRL (écouter, lire, parler, écrire).')],
  donts: [b('Do not use Europass for private-sector jobs unless asked: it looks generic.', "Ne pas utiliser Europass dans le privé sauf demande : il paraît générique.")],
  notes: [],
};

/* ------------------------------------------------------------------ Middle East & North Africa */
const GULF: Base = {
  region: 'mena',
  docName: 'CV',
  languages: ['en'],
  paper: 'a4',
  pages: { typical: 2, max: 3, note: b('Two to three pages.', 'Deux à trois pages.') },
  photo: 'common',
  personal: { dateOfBirth: 'common', nationality: 'expected', maritalStatus: 'common', gender: 'optional', fullAddress: 'optional', workPermit: 'expected', drivingLicence: 'common' },
  sections: ['personal', 'summary', 'experience', 'education', 'skills', 'certifications', 'languages'],
  dateFormat: 'Jan 2023 – Present',
  references: 'on_request',
  signature: 'avoid',
  coverLetter: 'optional',
  layouts: ['modern', 'executive', 'classic', 'sidebar'],
  dos: [
    b('Nationality and visa status (e.g. "Residence visa, transferable") are read first.', 'Nationalité et statut de visa (ex. « Residence visa, transferable ») sont lus en premier.'),
    b('State your notice period / availability.', 'Indiquer le préavis / la disponibilité.'),
    b('Mention a local driving licence if you hold one.', 'Mentionner un permis de conduire local si vous en avez un.'),
    b('Languages: English and Arabic levels.', 'Langues : niveaux en anglais et en arabe.'),
  ],
  donts: [b('No religion.', 'Pas de religion.'), b('No salary on the CV.', 'Pas de salaire sur le CV.')],
  notes: [b('Professional photo is usual. English is the default business language; Arabic for public sector roles.', "Photo professionnelle habituelle. L'anglais est la langue des affaires ; l'arabe pour le secteur public.")],
};

const SA: Base = {
  ...GULF,
  notes: [
    ...GULF.notes,
    b('Saudization (Nitaqat) makes nationality decisive; expats should state Iqama status and whether it is transferable.', 'La saoudisation (Nitaqat) rend la nationalité décisive ; les expatriés indiquent le statut de leur Iqama et sa transférabilité.'),
  ],
};

const MAGHREB: Base = {
  region: 'mena',
  docName: 'CV',
  languages: ['fr', 'en'],
  paper: 'a4',
  pages: { typical: 1, max: 2, note: b('One page for juniors, two for experienced profiles.', 'Une page pour les juniors, deux pour les profils expérimentés.') },
  photo: 'common',
  personal: { dateOfBirth: 'common', nationality: 'common', maritalStatus: 'optional', gender: 'avoid', fullAddress: 'optional', workPermit: 'optional', drivingLicence: 'common' },
  sections: ['summary', 'experience', 'education', 'skills', 'projects', 'languages', 'interests'],
  dateFormat: '09/2021 – 06/2023',
  references: 'omit',
  signature: 'avoid',
  coverLetter: 'common',
  layouts: ['classic', 'modern', 'sidebar', 'timeline'],
  dos: [
    b('French is the default for private companies; English for international firms and offshore/IT companies.', "Le français par défaut dans le privé ; l'anglais pour les entreprises internationales et l'offshore/IT."),
    b('Internships (stages) and the final-year project (PFE) count: describe them like jobs, with results.', 'Les stages et le projet de fin d\'études (PFE) comptent : les décrire comme des postes, avec des résultats.'),
    b('Languages: Arabic, French, English with real levels (CEFR).', 'Langues : arabe, français, anglais avec de vrais niveaux (CECRL).'),
  ],
  donts: [b('Targeting Europe? Follow the destination country\'s rules (e.g. no photo or age for the UK).', 'Vous visez l\'Europe ? Suivre les règles du pays de destination (ex. pas de photo ni d\'âge pour le Royaume-Uni).')],
  notes: [b('Arabic CVs are used mainly for the public sector.', 'Les CV en arabe servent surtout dans le secteur public.')],
};

/* ------------------------------------------------------------------ Asia */
const IN: Base = {
  region: 'asia_pacific',
  docName: 'Resume',
  languages: ['en'],
  paper: 'a4',
  pages: { typical: 2, max: 2, note: b('One page for freshers, two for experienced profiles.', 'Une page pour les débutants, deux pour les expérimentés.') },
  photo: 'optional',
  personal: { dateOfBirth: 'common', nationality: 'common', maritalStatus: 'optional', gender: 'optional', fullAddress: 'optional', workPermit: 'optional', drivingLicence: 'optional' },
  sections: ['summary', 'experience', 'education', 'skills', 'projects', 'certifications', 'personal'],
  dateFormat: 'Jan 2023 – Present',
  references: 'omit',
  signature: 'optional',
  closingClause: {
    policy: 'common',
    text: 'I hereby declare that the information furnished above is true to the best of my knowledge.',
    note: b('Traditional in India (Indian companies, public sector); multinationals do not need it.', 'Traditionnelle en Inde (entreprises indiennes, secteur public) ; inutile pour les multinationales.'),
  },
  coverLetter: 'optional',
  layouts: ['classic', 'modern', 'compact'],
  dos: [b('Give percentages/CGPA for degrees: Indian recruiters filter on them.', 'Donner pourcentages / CGPA des diplômes : les recruteurs indiens filtrent dessus.'), b('Multinationals prefer the modern format without personal details.', 'Les multinationales préfèrent le format moderne sans données personnelles.')],
  donts: [b('No caste or religion.', 'Pas de caste ni de religion.')],
  notes: [],
};

const SG: Base = {
  region: 'asia_pacific',
  docName: 'Resume',
  languages: ['en'],
  paper: 'a4',
  pages: { typical: 2, max: 2, note: b('Two pages.', 'Deux pages.') },
  photo: 'optional',
  personal: { dateOfBirth: 'optional', nationality: 'common', maritalStatus: 'optional', gender: 'optional', fullAddress: 'optional', workPermit: 'expected', drivingLicence: 'optional' },
  sections: ['summary', 'experience', 'education', 'skills', 'certifications', 'languages'],
  dateFormat: 'Jan 2023 – Present',
  references: 'on_request',
  signature: 'avoid',
  coverLetter: 'optional',
  layouts: ['modern', 'classic', 'compact'],
  dos: [b('State citizenship / PR or pass type (EP, S Pass): it decides eligibility.', 'Indiquer citoyenneté / PR ou type de pass (EP, S Pass) : cela décide de l\'éligibilité.')],
  donts: [b('Avoid race and religion (Tripartite Guidelines on Fair Employment).', 'Éviter origine et religion (Tripartite Guidelines on Fair Employment).')],
  notes: [],
};

const JP: Base = {
  region: 'asia_pacific',
  docName: 'Rirekisho (履歴書) + Shokumu-keirekisho (職務経歴書)',
  languages: ['en'],
  paper: 'a4',
  pages: { typical: 2, max: 2, note: b('Rirekisho is a fixed form; the career history is 1–2 pages.', 'Le rirekisho est un formulaire fixe ; l\'historique de carrière fait 1–2 pages.') },
  photo: 'required',
  personal: { dateOfBirth: 'required', nationality: 'common', maritalStatus: 'optional', gender: 'optional', fullAddress: 'required', workPermit: 'expected', drivingLicence: 'common' },
  sections: ['personal', 'education', 'experience', 'certifications', 'skills', 'summary'],
  dateFormat: '2021年4月 / Apr 2021',
  references: 'omit',
  signature: 'avoid',
  coverLetter: 'optional',
  layouts: ['classic', 'timeline'],
  dos: [
    b('Japanese companies: a rirekisho on the standard JIS-style form (photo 3 × 4 cm, date of birth, address) plus a free-form career history.', 'Entreprises japonaises : un rirekisho sur le formulaire standard type JIS (photo 3 × 4 cm, date de naissance, adresse) et un historique de carrière libre.'),
    b('Foreign-affiliated companies usually accept an English résumé.', 'Les entreprises étrangères acceptent généralement un CV en anglais.'),
    b('State your visa / residence status.', 'Indiquer le statut de visa / résidence.'),
  ],
  donts: [b('Do not send a Western-style CV to a traditional Japanese company in place of the rirekisho.', 'Ne pas envoyer un CV occidental à une entreprise japonaise traditionnelle à la place du rirekisho.')],
  notes: [
    b('Postulo generates the English résumé and the career history; the rirekisho itself is a standard form (fill it on the official template).', "Postulo génère le CV anglais et l'historique de carrière ; le rirekisho est un formulaire standard (à remplir sur le modèle officiel)."),
    b('Since 2021 the gender field of the standard form is optional.', 'Depuis 2021, la case genre du formulaire standard est facultative.'),
  ],
};

const CN: Base = {
  region: 'asia_pacific',
  docName: '简历 / Resume',
  languages: ['en'],
  paper: 'a4',
  pages: { typical: 1, max: 2, note: b('One to two pages.', 'Une à deux pages.') },
  photo: 'common',
  personal: { dateOfBirth: 'common', nationality: 'optional', maritalStatus: 'optional', gender: 'common', fullAddress: 'optional', workPermit: 'optional', drivingLicence: 'optional' },
  sections: ['personal', 'summary', 'experience', 'education', 'skills', 'certifications', 'languages'],
  dateFormat: '2021.03 – 2023.06',
  references: 'omit',
  signature: 'avoid',
  coverLetter: 'optional',
  layouts: ['modern', 'classic', 'sidebar'],
  dos: [b('Photo, age and gender are usual on local CVs.', 'Photo, âge et genre sont habituels sur les CV locaux.'), b('Foreign companies: an English CV in international style is fine.', 'Entreprises étrangères : un CV anglais au format international convient.')],
  donts: [],
  notes: [b('Templates are generated in English here; Chinese CVs need a CJK font.', 'Les modèles sont générés en anglais ici ; un CV en chinois nécessite une police CJK.')],
};

/* ------------------------------------------------------------------ Latin America */
const BR: Base = {
  region: 'latin_america',
  docName: 'Currículo',
  languages: ['pt', 'en'],
  paper: 'a4',
  pages: { typical: 1, max: 2, note: b('One to two pages.', 'Une à deux pages.') },
  photo: 'discouraged',
  personal: { dateOfBirth: 'optional', nationality: 'optional', maritalStatus: 'optional', gender: 'avoid', fullAddress: 'optional', workPermit: 'optional', drivingLicence: 'optional' },
  sections: ['summary', 'experience', 'education', 'skills', 'languages', 'certifications'],
  dateFormat: '03/2021 – 06/2023',
  references: 'omit',
  signature: 'avoid',
  coverLetter: 'optional',
  layouts: ['modern', 'classic', 'minimal'],
  sectionTitles: { summary: 'Objetivo' },
  dos: [b('Start with a short "Objetivo" (target role).', 'Commencer par un court « Objetivo » (poste visé).')],
  donts: [b('No photo unless asked; no CPF/RG numbers.', 'Pas de photo sauf demande ; pas de numéros CPF/RG.')],
  notes: [b('Templates use European Portuguese headings; adjust spelling to Brazilian Portuguese (e.g. "Formação Acadêmica").', 'Les modèles utilisent des titres en portugais européen ; adapter à l\'orthographe brésilienne (ex. « Formação Acadêmica »).')],
};

const MX: Base = {
  ...ES,
  region: 'latin_america',
  photo: 'common',
  personal: { ...ES.personal, dateOfBirth: 'common', maritalStatus: 'optional' },
  docName: 'Currículum Vitae',
  notes: [b('Photo and age are still common on Mexican CVs.', 'Photo et âge encore courants sur les CV mexicains.')],
};

/* ------------------------------------------------------------------ table */
const C = (id: CountryId, flag: string, en: string, fr: string, base: Base): CountryRules => ({ id, flag, name: { en, fr }, ...base });

export const COUNTRIES: CountryRules[] = [
  C('us', '🇺🇸', 'United States', 'États-Unis', US),
  C('ca', '🇨🇦', 'Canada', 'Canada', CA),
  C('uk', '🇬🇧', 'United Kingdom', 'Royaume-Uni', UK),
  C('ie', '🇮🇪', 'Ireland', 'Irlande', IE),
  C('au', '🇦🇺', 'Australia', 'Australie', AU),
  C('nz', '🇳🇿', 'New Zealand', 'Nouvelle-Zélande', NZ),
  C('fr', '🇫🇷', 'France', 'France', FR),
  C('be', '🇧🇪', 'Belgium', 'Belgique', BE),
  C('lu', '🇱🇺', 'Luxembourg', 'Luxembourg', LU),
  C('ch', '🇨🇭', 'Switzerland', 'Suisse', CH),
  C('de', '🇩🇪', 'Germany', 'Allemagne', DE),
  C('at', '🇦🇹', 'Austria', 'Autriche', AT),
  C('nl', '🇳🇱', 'Netherlands', 'Pays-Bas', NL),
  C('es', '🇪🇸', 'Spain', 'Espagne', ES),
  C('it', '🇮🇹', 'Italy', 'Italie', IT),
  C('pt', '🇵🇹', 'Portugal', 'Portugal', PT),
  C('pl', '🇵🇱', 'Poland', 'Pologne', PL),
  C('se', '🇸🇪', 'Sweden', 'Suède', { ...NORDIC, photo: 'common' }),
  C('dk', '🇩🇰', 'Denmark', 'Danemark', { ...NORDIC, photo: 'common' }),
  C('no', '🇳🇴', 'Norway', 'Norvège', NORDIC),
  C('fi', '🇫🇮', 'Finland', 'Finlande', NORDIC),
  C('eu', '🇪🇺', 'Europass (EU)', 'Europass (UE)', EU),
  C('ae', '🇦🇪', 'United Arab Emirates', 'Émirats arabes unis', GULF),
  C('sa', '🇸🇦', 'Saudi Arabia', 'Arabie saoudite', SA),
  C('qa', '🇶🇦', 'Qatar', 'Qatar', GULF),
  C('tn', '🇹🇳', 'Tunisia', 'Tunisie', MAGHREB),
  C('ma', '🇲🇦', 'Morocco', 'Maroc', MAGHREB),
  C('dz', '🇩🇿', 'Algeria', 'Algérie', MAGHREB),
  C('in', '🇮🇳', 'India', 'Inde', IN),
  C('sg', '🇸🇬', 'Singapore', 'Singapour', SG),
  C('jp', '🇯🇵', 'Japan', 'Japon', JP),
  C('cn', '🇨🇳', 'China', 'Chine', CN),
  C('br', '🇧🇷', 'Brazil', 'Brésil', BR),
  C('mx', '🇲🇽', 'Mexico', 'Mexique', MX),
];

const BY_ID = new Map(COUNTRIES.map((c) => [c.id, c]));
export const country = (id: CountryId): CountryRules => BY_ID.get(id)!;

/** Strict, compact text of a country's rules, pasted into AI prompts. */
export function rulesForPrompt(c: CountryRules): string {
  const p = c.personal;
  const lines = [
    `Target country: ${c.name.en}. Document: ${c.docName}. Paper: ${c.paper === 'letter' ? 'US Letter' : 'A4'}.`,
    `Length: typically ${c.pages.typical} page(s), never more than ${c.pages.max}. ${c.pages.note.en}`,
    `Photo: ${c.photo}. Date of birth: ${p.dateOfBirth}. Nationality: ${p.nationality}. Marital status: ${p.maritalStatus}. Gender: ${p.gender}. Full address: ${p.fullAddress}. Work permit/visa status: ${p.workPermit}. Driving licence: ${p.drivingLicence}.`,
    `Section order: ${c.sections.join(', ')}. Date format like "${c.dateFormat}". References: ${c.references}. Signature line: ${c.signature}.`,
  ];
  if (c.closingClause) lines.push(`Closing clause (${c.closingClause.policy}), exact text: "${c.closingClause.text}"`);
  lines.push('Do: ' + c.dos.map((d) => d.en).join(' '));
  if (c.donts.length) lines.push("Don't: " + c.donts.map((d) => d.en).join(' '));
  if (c.notes.length) lines.push('Notes: ' + c.notes.map((d) => d.en).join(' '));
  lines.push(
    'Policy meanings: "avoid" = must NOT appear on the CV (remove it if present); "required"/"expected" = must be present (keep it, or add a clearly marked placeholder if the CV lacks the fact — never invent the value); "common"/"optional" = keep if present, do not add; "discouraged" = remove unless the user asks.',
  );
  return lines.join('\n');
}
