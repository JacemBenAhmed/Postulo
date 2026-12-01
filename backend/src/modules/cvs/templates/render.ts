import {
  TEMPLATE_COLORS,
  type CountryRules,
  type Policy,
  type SectionId,
  type TemplateFontId,
  type TemplateFontInfo,
  type TemplateLayoutId,
  type TemplateLayoutInfo,
  type TemplateOptions,
} from '../../../contracts';
import { country as countryRules } from '../../countries/data';
import { SAMPLES, SECTION_TITLES, type SampleContent } from './content';

/* ==========================================================================
   Catalogue
   ========================================================================== */
const bi = (en: string, fr: string) => ({ en, fr });

export const LAYOUTS: TemplateLayoutInfo[] = [
  { id: 'classic', name: bi('Classic', 'Classique'), description: bi('Centred header, ruled sections. Safe for any company and any ATS.', 'En-tête centré, sections soulignées. Sûr pour toute entreprise et tout ATS.'), ats: 'high', defaultFont: 'lmodern', defaultColor: 'navy' },
  { id: 'ivy', name: bi('Ivy', 'Ivy'), description: bi('The US "Harvard" résumé: Times-like serif, small caps, organisation first. Finance, consulting, law.', 'Le CV « Harvard » américain : serif type Times, petites capitales, organisation d\'abord. Finance, conseil, droit.'), ats: 'high', defaultFont: 'termes', defaultColor: 'black' },
  { id: 'modern', name: bi('Modern', 'Moderne'), description: bi('Sans-serif, coloured headings, compact entries. Tech and startups.', 'Sans-serif, titres en couleur, entrées compactes. Tech et startups.'), ats: 'high', defaultFont: 'lato', defaultColor: 'emerald' },
  { id: 'minimal', name: bi('Minimal', 'Minimal'), description: bi('No rules, quiet small headings, lots of white space. Design and product roles.', 'Sans filets, petits titres discrets, beaucoup d\'air. Design et produit.'), ats: 'high', defaultFont: 'sourcesans', defaultColor: 'slate' },
  { id: 'executive', name: bi('Executive', 'Exécutif'), description: bi('Coloured name band and strong headings. Senior and management profiles.', 'Bandeau coloré et titres marqués. Profils seniors et managers.'), ats: 'high', defaultFont: 'pagella', defaultColor: 'navy' },
  { id: 'compact', name: bi('Compact', 'Compact'), description: bi('Narrow margins, dense one-page layout. Fits a lot on one page.', 'Marges étroites, mise en page dense. Tient beaucoup sur une page.'), ats: 'high', defaultFont: 'charter', defaultColor: 'blue' },
  { id: 'timeline', name: bi('Timeline (Europe)', 'Chronologique (Europe)'), description: bi('Dates in a left column, personal-data block: the German Lebenslauf and Europass style.', 'Dates dans une colonne à gauche, bloc de données personnelles : le style Lebenslauf allemand et Europass.'), ats: 'high', defaultFont: 'sourcesans', defaultColor: 'teal' },
  { id: 'sidebar', name: bi('Sidebar', 'Colonne latérale'), description: bi('Coloured side column for contact, skills and languages. Eye-catching; some ATS read two columns out of order.', 'Colonne latérale colorée pour contact, compétences et langues. Visuel ; certains ATS lisent mal deux colonnes.'), ats: 'medium', defaultFont: 'raleway', defaultColor: 'purple' },
];

export const FONTS: TemplateFontInfo[] = [
  { id: 'lmodern', name: 'Latin Modern', kind: 'serif' },
  { id: 'charter', name: 'Charter', kind: 'serif' },
  { id: 'pagella', name: 'Pagella (Palatino)', kind: 'serif' },
  { id: 'termes', name: 'Termes (Times)', kind: 'serif' },
  { id: 'libertinus', name: 'Libertinus', kind: 'serif' },
  { id: 'sourcesans', name: 'Source Sans', kind: 'sans' },
  { id: 'lato', name: 'Lato', kind: 'sans' },
  { id: 'roboto', name: 'Roboto', kind: 'sans' },
  { id: 'fira', name: 'Fira Sans', kind: 'sans' },
  { id: 'opensans', name: 'Open Sans', kind: 'sans' },
  { id: 'raleway', name: 'Raleway', kind: 'sans' },
  { id: 'plex', name: 'IBM Plex Sans', kind: 'sans' },
  { id: 'inter', name: 'Inter', kind: 'sans' },
  { id: 'heros', name: 'Heros (Helvetica)', kind: 'sans' },
];

/* ==========================================================================
   Fonts: each works with XeTeX (Tectonic) and pdfLaTeX, with real bold and italic.
   pdfLaTeX-only packages are loaded with \RequirePackage so the XeTeX font fix leaves them alone.
   ========================================================================== */
const gyre = (cmd: 'setmainfont' | 'setsansfont', name: string, legacy: string) =>
  String.raw`\ifPDFTeX\RequirePackage{${legacy}}\else\usepackage{fontspec}` +
  '\\' +
  cmd +
  String.raw`{${name}}[Extension=.otf,UprightFont=*-regular,BoldFont=*-bold,ItalicFont=*-italic,BoldItalicFont=*-bolditalic]\fi`;

const SANS = String.raw`\renewcommand{\familydefault}{\sfdefault}`;

const FONT_TEX: Record<TemplateFontId, string> = {
  lmodern: String.raw`\usepackage{lmodern}`,
  charter: String.raw`\usepackage{XCharter}`,
  pagella: gyre('setmainfont', 'texgyrepagella', 'tgpagella'),
  termes: gyre('setmainfont', 'texgyretermes', 'tgtermes'),
  libertinus: String.raw`\usepackage{libertinus}`,
  sourcesans: String.raw`\usepackage[default]{sourcesanspro}` + SANS,
  lato: String.raw`\usepackage[default]{lato}` + SANS,
  roboto: String.raw`\usepackage[sfdefault]{roboto}` + SANS,
  fira: String.raw`\usepackage[sfdefault]{FiraSans}` + SANS,
  opensans: String.raw`\usepackage[default]{opensans}` + SANS,
  raleway: String.raw`\usepackage[default]{raleway}` + SANS,
  plex: String.raw`\usepackage[sfdefault]{plex-sans}` + SANS,
  inter: String.raw`\usepackage{inter}` + SANS,
  heros: gyre('setsansfont', 'texgyreheros', 'tgheros') + SANS,
};

/* ==========================================================================
   Layouts: each defines the same macros, so content (and the AI) can move between them.
     \cvheader{name}{title}{contact line}{extra line}   \cvsection{Title}
     \cventry{role}{dates}{organisation}{place}          \begin{cvitems} \item … \end{cvitems}
     \cvitem{label}{text}   \cvtext{paragraph}   \cvproject{name}{description}{tech}
     \cvsep  (separator in the contact line)    \cvphoto (photo.jpg/.png, or a frame)
   ========================================================================== */
interface LayoutTex {
  margins: string;
  defs: string;
}

const PHOTO = String.raw`\newcommand{\cvphoto}{\IfFileExists{photo.jpg}{\includegraphics[width=2.7cm,height=3.4cm,keepaspectratio]{photo.jpg}}{\IfFileExists{photo.png}{\includegraphics[width=2.7cm,height=3.4cm,keepaspectratio]{photo.png}}{\fbox{\parbox[c][3.3cm][c]{2.5cm}{\centering\footnotesize\color{muted} Photo}}}}}`;

const LAYOUT_TEX: Record<TemplateLayoutId, LayoutTex> = {
  classic: {
    margins: 'margin=1.8cm',
    defs: String.raw`\titleformat{\section}{\large\bfseries\color{accent}}{}{0pt}{}[{\color{accent}\titlerule}]
\titlespacing*{\section}{0pt}{11pt}{6pt}
\setlist[itemize]{nosep, leftmargin=1.2em, topsep=2pt}
\newenvironment{cvitems}{\begin{itemize}}{\end{itemize}\vspace{4pt}}
\newcommand{\cvsep}{\enspace\textbullet\enspace}
\newcommand{\cvheader}[4]{%
  \ifcvphoto\begin{minipage}[c]{0.76\textwidth}\centering\else\begin{center}\fi
  {\LARGE\bfseries #1}\\[4pt]
  {\large #2}\\[4pt]
  {\small #3}\ifx\relax#4\relax\else\\[2pt]{\small #4}\fi
  \ifcvphoto\end{minipage}\hfill\begin{minipage}[c]{0.2\textwidth}\raggedleft\cvphoto\end{minipage}\par\else\end{center}\fi}
\newcommand{\cvsection}[1]{\section*{#1}}
\newcommand{\cventry}[4]{\textbf{#1}\hfill{\small #2}\par\textit{#3}\hfill{\small\itshape #4}\par}
\newcommand{\cvitem}[2]{\textbf{#1:} #2\par}
\newcommand{\cvtext}[1]{#1\par}
\newcommand{\cvproject}[3]{\textbf{#1} -- #2 \textit{#3}\par}`,
  },
  ivy: {
    margins: 'margin=1.9cm',
    defs: String.raw`\titleformat{\section}{\scshape\large}{}{0pt}{}[\vspace{-3pt}\titlerule]
\titlespacing*{\section}{0pt}{10pt}{5pt}
\setlist[itemize]{nosep, leftmargin=1.4em, topsep=1pt, label=\textbullet}
\newenvironment{cvitems}{\begin{itemize}}{\end{itemize}\vspace{5pt}}
\newcommand{\cvsep}{\enspace$\diamond$\enspace}
\newcommand{\cvheader}[4]{%
  \ifcvphoto\begin{minipage}[c]{0.76\textwidth}\centering\else\begin{center}\fi
  {\Huge\scshape #1}\\[5pt]
  {\small #3}\ifx\relax#4\relax\else\\[2pt]{\small #4}\fi
  \ifcvphoto\end{minipage}\hfill\begin{minipage}[c]{0.2\textwidth}\raggedleft\cvphoto\end{minipage}\par\else\end{center}\fi}
\newcommand{\cvsection}[1]{\section*{#1}}
\newcommand{\cventry}[4]{\textbf{#3}\hfill #4\par\textit{#1}\hfill\textit{#2}\par}
\newcommand{\cvitem}[2]{\textbf{#1:} #2\par}
\newcommand{\cvtext}[1]{#1\par}
\newcommand{\cvproject}[3]{\textbf{#1}, \textit{#3}. #2\par}`,
  },
  modern: {
    margins: 'margin=1.6cm',
    defs: String.raw`\titleformat{\section}{\color{accent}\normalsize\bfseries}{}{0pt}{\MakeUppercase}[{\color{accent!60}\titlerule}]
\titlespacing*{\section}{0pt}{10pt}{5pt}
\setlist[itemize]{nosep, leftmargin=1.1em, topsep=1pt, label={\color{accent}\textbullet}}
\newenvironment{cvitems}{\begin{itemize}}{\end{itemize}\vspace{5pt}}
\newcommand{\cvsep}{\enspace{\color{accent}|}\enspace}
\newcommand{\cvheader}[4]{%
  \ifcvphoto\begin{minipage}[c]{0.78\textwidth}\fi
  {\Huge\bfseries #1}\par\vspace{3pt}
  {\large\color{accent} #2}\par\vspace{5pt}
  {\small\color{muted} #3}\par\ifx\relax#4\relax\else\vspace{2pt}{\small\color{muted} #4}\par\fi
  \ifcvphoto\end{minipage}\hfill\begin{minipage}[c]{0.19\textwidth}\raggedleft\cvphoto\end{minipage}\par\fi}
\newcommand{\cvsection}[1]{\section*{#1}}
\newcommand{\cventry}[4]{{\bfseries #1}\enspace{\color{muted}|}\enspace #3\hfill{\small\color{muted} #2}\par\ifx\relax#4\relax\else{\small\color{muted} #4}\par\fi}
\newcommand{\cvitem}[2]{\textbf{#1}\enspace #2\par}
\newcommand{\cvtext}[1]{#1\par}
\newcommand{\cvproject}[3]{\textbf{#1} -- #2 {\small\color{muted} #3}\par}`,
  },
  minimal: {
    margins: 'left=2.2cm, right=2.2cm, top=2cm, bottom=2cm',
    defs: String.raw`\titleformat{\section}{\footnotesize\bfseries\color{muted}}{}{0pt}{\MakeUppercase}
\titlespacing*{\section}{0pt}{16pt}{6pt}
\setlist[itemize]{nosep, leftmargin=1em, topsep=2pt, label={\color{muted}--}}
\newenvironment{cvitems}{\begin{itemize}}{\end{itemize}\vspace{6pt}}
\newcommand{\cvsep}{\quad}
\newcommand{\cvheader}[4]{%
  \ifcvphoto\begin{minipage}[c]{0.78\textwidth}\fi
  {\huge\bfseries #1}\par\vspace{2pt}
  {\large\color{muted} #2}\par\vspace{8pt}
  {\small #3}\par\ifx\relax#4\relax\else\vspace{2pt}{\small #4}\par\fi
  \ifcvphoto\end{minipage}\hfill\begin{minipage}[c]{0.19\textwidth}\raggedleft\cvphoto\end{minipage}\par\fi}
\newcommand{\cvsection}[1]{\section*{#1}}
\newcommand{\cventry}[4]{\textbf{#1}, #3\hfill{\small\color{muted} #2}\par\ifx\relax#4\relax\else{\small\color{muted} #4}\par\fi}
\newcommand{\cvitem}[2]{{\color{muted}#1}\quad #2\par}
\newcommand{\cvtext}[1]{#1\par}
\newcommand{\cvproject}[3]{\textbf{#1} -- #2 {\small\color{muted} #3}\par}`,
  },
  executive: {
    margins: 'margin=1.7cm',
    defs: String.raw`\titleformat{\section}{\large\bfseries\color{accent}}{\color{accent}\rule[-2pt]{3pt}{13pt}\hspace{7pt}}{0pt}{}
\titlespacing*{\section}{0pt}{12pt}{6pt}
\setlist[itemize]{nosep, leftmargin=1.3em, topsep=2pt, label={\color{accent}\footnotesize$\triangleright$}}
\newenvironment{cvitems}{\begin{itemize}}{\end{itemize}\vspace{5pt}}
\newcommand{\cvsep}{\enspace\textbullet\enspace}
\newcommand{\cvheader}[4]{%
  \noindent\colorbox{accent}{\parbox{\dimexpr\textwidth-2\fboxsep}{\vspace{8pt}\color{white}%
    \ifcvphoto\begin{minipage}[c]{0.74\linewidth}\fi
    \hspace*{6pt}{\Huge\bfseries #1}\par\vspace{4pt}
    \hspace*{6pt}{\large #2}\par\vspace{5pt}
    \hspace*{6pt}{\small #3}\par\ifx\relax#4\relax\else\vspace{2pt}\hspace*{6pt}{\small #4}\par\fi
    \ifcvphoto\end{minipage}\hfill\begin{minipage}[c]{0.2\linewidth}\raggedleft{\color{black}\cvphoto}\hspace*{6pt}\end{minipage}\fi
    \vspace{8pt}}}\par}
\newcommand{\cvsection}[1]{\section*{#1}}
\newcommand{\cventry}[4]{\textbf{#1}\hfill{\color{accent}\small\bfseries #2}\par\textit{#3}\ifx\relax#4\relax\else, #4\fi\par}
\newcommand{\cvitem}[2]{\textbf{#1:} #2\par}
\newcommand{\cvtext}[1]{#1\par}
\newcommand{\cvproject}[3]{\textbf{#1} -- #2 \textit{#3}\par}`,
  },
  compact: {
    margins: 'margin=1.2cm',
    defs: String.raw`\titleformat{\section}{\bfseries\color{accent}}{}{0pt}{\MakeUppercase}[{\color{accent}\titlerule}]
\titlespacing*{\section}{0pt}{6pt}{3pt}
\setlist[itemize]{nosep, leftmargin=1em, topsep=0pt}
\newenvironment{cvitems}{\begin{itemize}}{\end{itemize}\vspace{2pt}}
\newcommand{\cvsep}{\enspace\textbullet\enspace}
\newcommand{\cvheader}[4]{%
  \begin{minipage}[c]{\ifcvphoto 0.42\else 0.45\fi\textwidth}{\LARGE\bfseries #1}\\{\color{accent} #2}\end{minipage}\hfill
  \begin{minipage}[c]{\ifcvphoto 0.4\else 0.53\fi\textwidth}\raggedleft\small #3\ifx\relax#4\relax\else\\#4\fi\end{minipage}%
  \ifcvphoto\hfill\begin{minipage}[c]{0.14\textwidth}\raggedleft\resizebox{!}{2.3cm}{\cvphoto}\end{minipage}\fi\par}
\newcommand{\cvsection}[1]{\section*{#1}}
\newcommand{\cventry}[4]{\textbf{#1}, \textit{#3}\ifx\relax#4\relax\else\ (#4)\fi\hfill{\small #2}\par}
\newcommand{\cvitem}[2]{\textbf{#1:} #2\par}
\newcommand{\cvtext}[1]{#1\par}
\newcommand{\cvproject}[3]{\textbf{#1} -- #2 \textit{#3}\par}`,
  },
  timeline: {
    margins: 'margin=1.9cm',
    defs: String.raw`\newlength{\cvdatew}\setlength{\cvdatew}{3.2cm}
\newlength{\cvgap}\setlength{\cvgap}{0.45cm}
\newlength{\cvmainw}
\titleformat{\section}{\large\bfseries\color{accent}}{}{0pt}{}[{\color{accent}\titlerule}]
\titlespacing*{\section}{0pt}{12pt}{6pt}
\setlist[itemize]{nosep, topsep=2pt}
\newenvironment{cvitems}{\begin{itemize}[leftmargin=\dimexpr\cvdatew+\cvgap+1.1em\relax]}{\end{itemize}\vspace{5pt}}
\newcommand{\cvsep}{\enspace\textbullet\enspace}
\newcommand{\cvheader}[4]{%
  \ifcvphoto\begin{minipage}[c]{0.76\textwidth}\fi
  {\huge\bfseries #1}\par\vspace{3pt}
  {\large\color{accent} #2}\par\vspace{5pt}
  {\small #3}\par\ifx\relax#4\relax\else\vspace{2pt}{\small #4}\par\fi
  \ifcvphoto\end{minipage}\hfill\begin{minipage}[c]{0.2\textwidth}\raggedleft\cvphoto\end{minipage}\par\fi}
\newcommand{\cvsection}[1]{\section*{#1}}
\newcommand{\cvrow}[2]{\setlength{\cvmainw}{\dimexpr\linewidth-\cvdatew-\cvgap\relax}%
  \noindent\parbox[t]{\cvdatew}{\raggedleft #1}\hspace{\cvgap}\parbox[t]{\cvmainw}{#2}\par\vspace{2pt}}
\newcommand{\cventry}[4]{\cvrow{\small\color{muted}#2}{\textbf{#1}\\#3\ifx\relax#4\relax\else, #4\fi}}
\newcommand{\cvitem}[2]{\cvrow{\small\bfseries #1}{#2}}
\newcommand{\cvtext}[1]{\cvrow{}{#1}}
\newcommand{\cvproject}[3]{\cvrow{\small\bfseries #1}{#2 {\small\color{muted} #3}}}`,
  },
  sidebar: {
    margins: 'left=1.3cm, right=1.5cm, top=1.6cm, bottom=1.6cm',
    defs: String.raw`\usepackage{paracol}
\usepackage{eso-pic}
\columnratio{0.31}
\setlength{\columnsep}{1.1cm}
\AddToShipoutPictureBG{\AtPageLowerLeft{\color{accent!9}\rule{\dimexpr 1.3cm+0.31\textwidth+0.45cm\relax}{\paperheight}}}
\titleformat{\section}{\color{accent}\normalsize\bfseries}{}{0pt}{\MakeUppercase}[{\color{accent!50}\titlerule}]
\titlespacing*{\section}{0pt}{10pt}{5pt}
\setlist[itemize]{nosep, leftmargin=1.1em, topsep=1pt, label={\color{accent}\textbullet}}
\newenvironment{cvitems}{\begin{itemize}}{\end{itemize}\vspace{5pt}}
\newcommand{\cvsep}{\par}
\newcommand{\cvheader}[4]{{\Huge\bfseries #1}\par\vspace{3pt}{\large\color{accent} #2}\par\vspace{6pt}}
\newcommand{\cvsection}[1]{\section*{#1}}
\newcommand{\cventry}[4]{{\bfseries #1}\hfill{\small\color{muted} #2}\par #3\ifx\relax#4\relax\else{\small\color{muted}, #4}\fi\par}
\newcommand{\cvitem}[2]{{\small\bfseries #1}\par{\small #2}\par\smallskip}
\newcommand{\cvtext}[1]{#1\par}
\newcommand{\cvproject}[3]{\textbf{#1} -- #2 {\small\color{muted} #3}\par}`,
  },
};

/* ==========================================================================
   Content
   ========================================================================== */
export const CONTACT: Record<TemplateOptions['language'], string> = { en: 'Contact', fr: 'Contact', de: 'Kontakt', es: 'Contacto', it: 'Contatti', pt: 'Contacto', nl: 'Contact' };

const SHOWN: Policy[] = ['required', 'expected', 'common'];
const shown = (p: Policy) => SHOWN.includes(p);

function dateStyle(c: CountryRules): 'month' | 'numeric' | 'year' | 'dot' {
  if (/^\d{4}\.\d/.test(c.dateFormat)) return 'dot';
  if (/^\d{4} –/.test(c.dateFormat)) return 'year';
  if (/^\d{2}\//.test(c.dateFormat)) return 'numeric';
  return 'month';
}

function fmtDate(s: SampleContent, style: ReturnType<typeof dateStyle>, [y, m]: [number, number]) {
  if (style === 'numeric') return `${String(m).padStart(2, '0')}/${y}`;
  if (style === 'year') return String(y);
  if (style === 'dot') return `${y}.${String(m).padStart(2, '0')}`;
  return `${s.months[m - 1]} ${y}`;
}

const range = (s: SampleContent, c: CountryRules, from: [number, number], to: [number, number] | null) => {
  const st = dateStyle(c);
  return `${fmtDate(s, st, from)} -- ${to ? fmtDate(s, st, to) : s.present}`;
};

type PersonalKey = keyof SampleContent['personal'];
const PERSONAL_ORDER: [PersonalKey, keyof CountryRules['personal']][] = [
  ['address', 'fullAddress'],
  ['dateOfBirth', 'dateOfBirth'],
  ['nationality', 'nationality'],
  ['workPermit', 'workPermit'],
  ['maritalStatus', 'maritalStatus'],
  ['drivingLicence', 'drivingLicence'],
];

const POLICY_WORD: Record<Policy, string> = {
  required: 'required',
  expected: 'expected',
  common: 'usual',
  optional: 'optional',
  discouraged: 'discouraged',
  avoid: 'must not appear',
};

export interface RenderedTemplate {
  source: string;
  /** Everything before \begin{document}: kept as-is when converting a CV. */
  preamble: string;
  body: string;
}

export function renderTemplate(o: TemplateOptions): RenderedTemplate {
  const c = countryRules(o.country);
  const s = SAMPLES[o.language];
  const layout = LAYOUT_TEX[o.layout];
  const titles = { ...SECTION_TITLES[o.language], ...(o.language === c.languages[0] ? c.sectionTitles : {}) };
  const photo = o.photo && c.photo !== 'avoid';

  /* ----- personal details: shown, commented (optional) or left out (avoid/discouraged) ----- */
  const personalShown: [string, string][] = [];
  const personalComments: string[] = [];
  const leftOut: string[] = [];
  for (const [key, policyKey] of PERSONAL_ORDER) {
    const policy = c.personal[policyKey];
    const [label, value] = s.personal[key];
    if (shown(policy)) personalShown.push([label, value]);
    else if (policy === 'optional') personalComments.push(`% Optional in ${c.name.en}: \\cvitem{${label}}{${value}}`);
    else leftOut.push(`${label.toLowerCase()} (${POLICY_WORD[policy]})`);
  }
  if (!photo && c.photo !== 'avoid' && shown(c.photo)) personalComments.unshift(`% A photo is ${POLICY_WORD[c.photo]} in ${c.name.en}: turn it on in Postulo (Change template) or upload photo.jpg.`);
  if (c.photo === 'avoid') leftOut.unshift(`photo (${POLICY_WORD.avoid})`);

  // \mbox: an item never breaks in the middle (a phone number split over two lines).
  const contact = [
    s.city,
    String.raw`\href{mailto:${s.email}}{${s.email}}`,
    s.phone,
    String.raw`\href{https://${s.linkedin}}{${s.linkedin}}`,
    String.raw`\href{https://${s.github}}{${s.github}}`,
  ].map((x) => `\\mbox{${x}}`);
  const usePersonalSection = c.sections.includes('personal') && personalShown.length > 0;
  const inlinePersonal = usePersonalSection ? '' : personalShown.map(([l, v]) => `${l}: ${v}`).join(String.raw`\cvsep `);

  /* ----- sections ----- */
  const sec: Partial<Record<SectionId, string[]>> = {};
  sec.personal = usePersonalSection
    ? [`\\cvsection{${titles.personal}}`, ...personalShown.map(([l, v]) => `\\cvitem{${l}}{${v}}`), ...personalComments]
    : [];
  sec.summary = [`\\cvsection{${titles.summary}}`, `\\cvtext{${s.summary}}`];
  sec.experience = [`\\cvsection{${titles.experience}}`];
  for (const j of s.jobs) {
    sec.experience.push(`\\cventry{${j.role}}{${range(s, c, j.from, j.to)}}{${j.company}}{${j.city}}`, '\\begin{cvitems}', ...j.bullets.map((x) => `  \\item ${x}`), '\\end{cvitems}');
  }
  sec.education = [`\\cvsection{${titles.education}}`];
  for (const e of s.education) {
    sec.education.push(`\\cventry{${e.degree}}{${range(s, c, e.from, e.to)}}{${e.school}}{${e.city}}`, '\\begin{cvitems}', `  \\item ${e.detail}`, '\\end{cvitems}');
  }
  sec.skills = [`\\cvsection{${titles.skills}}`, ...s.skills.map(([l, v]) => `\\cvitem{${l}}{${v}}`)];
  sec.projects = [`\\cvsection{${titles.projects}}`, ...s.projects.map((p) => `\\cvproject{${p.name}}{${p.desc}}{${p.tech}}`)];
  sec.certifications = [`\\cvsection{${titles.certifications}}`, '\\begin{cvitems}', ...s.certifications.map((x) => `  \\item ${x}`), '\\end{cvitems}'];
  sec.languages = [`\\cvsection{${titles.languages}}`, ...s.languages.map(([l, v]) => `\\cvitem{${l}}{${v}}`)];
  sec.interests = [`\\cvsection{${titles.interests}}`, `\\cvtext{${s.interests}}`];
  sec.references =
    c.references === 'list'
      ? [`\\cvsection{${titles.references}}`, `\\cvitem{${s.referee.name}}{${s.referee.role}\\\\${s.referee.contact}}`, `\\cvitem{${s.referee.name}}{${s.referee.role}\\\\${s.referee.contact}}`]
      : c.references === 'on_request'
        ? [`\\cvsection{${titles.references}}`, `\\cvtext{${s.onRequest}}`]
        : [];

  // Every country gets experience, education, skills and languages, in the country's order.
  // A missing one goes right after the section that precedes it in the usual order.
  const order: SectionId[] = [...c.sections];
  if (!order.includes('personal')) order.unshift('personal');
  const CANONICAL: SectionId[] = ['personal', 'summary', 'experience', 'education', 'skills', 'languages'];
  CANONICAL.forEach((must, i) => {
    if (order.includes(must)) return;
    const prev = CANONICAL.slice(0, i).reverse().find((p) => order.includes(p));
    order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, must);
  });

  const closing: string[] = [];
  if (c.signature === 'common' || c.signature === 'expected' || c.signature === 'required') {
    closing.push('\\vspace{14pt}', `\\noindent ${s.city.split(',')[0]}, \\today\\hfill ${s.signature}`);
  } else if (c.signature === 'optional') {
    closing.push(`% Optional in ${c.name.en}: place, date and signature`, `% \\vspace{14pt}\\noindent ${s.city.split(',')[0]}, \\today\\hfill ${s.signature}`);
  }
  if (c.closingClause) {
    const clause = `{\\footnotesize\\color{muted} ${c.closingClause.text}}`;
    if (shown(c.closingClause.policy)) closing.push('\\vfill', `\\noindent ${clause}`);
    else closing.push(`% Optional in ${c.name.en}: \\vfill\\noindent ${clause}`);
  }

  /* ----- preamble ----- */
  const color = TEMPLATE_COLORS[o.color];
  const preamble = [
    `% Postulo template: layout=${o.layout}; font=${o.font}; color=${o.color}; country=${o.country}; language=${o.language}; paper=${o.paper}; photo=${photo ? 'on' : 'off'}`,
    `% ${c.docName} for ${c.name.en}: ${c.pages.typical} page(s) usually, ${c.pages.max} at most.`,
    ...(leftOut.length ? [`% Left out on purpose for ${c.name.en}: ${leftOut.join(', ')}.`] : []),
    '% Macros: \\cvheader{name}{title}{contact}{extra} \\cvsection{title} \\cventry{role}{dates}{organisation}{place}',
    '%         \\begin{cvitems} \\item ... \\end{cvitems}  \\cvitem{label}{text}  \\cvtext{paragraph}  \\cvproject{name}{description}{tech}',
    `\\documentclass[${o.fontSize},${o.paper}paper]{article}`,
    `\\usepackage[${layout.margins}]{geometry}`,
    '\\usepackage{iftex}',
    '\\ifPDFTeX\\RequirePackage[T1]{fontenc}\\RequirePackage[utf8]{inputenc}\\fi',
    FONT_TEX[o.font],
    '\\usepackage[dvipsnames]{xcolor}',
    '\\usepackage{graphicx}',
    '\\usepackage{enumitem}',
    '\\usepackage{titlesec}',
    '\\usepackage[hidelinks]{hyperref}',
    '',
    `\\definecolor{accent}{HTML}{${color}}`,
    '\\definecolor{muted}{HTML}{5B6472}',
    '\\setlength{\\parindent}{0pt}',
    '\\pagestyle{empty}',
    `\\newif\\ifcvphoto\\cvphoto${photo ? 'true' : 'false'}`,
    PHOTO,
    layout.defs,
    '',
  ].join('\n');

  /* ----- body ----- */
  const header = `\\cvheader{${s.name}}{${s.title}}{${contact.join('\\cvsep ')}}{${inlinePersonal}}`;
  let body: string;
  if (o.layout === 'sidebar') {
    const side: SectionId[] = ['skills', 'languages', 'interests', 'certifications'];
    const sideContact = [
      ...(photo ? ['\\cvphoto\\par\\vspace{10pt}'] : []),
      `\\cvsection{${CONTACT[o.language]}}`,
      ...contact.map((x) => `{\\small ${x}}\\par`),
      ...(usePersonalSection ? [] : personalShown.map(([l, v]) => `\\cvitem{${l}}{${v}}`)),
    ];
    const sideSecs = order.filter((id) => side.includes(id) || (id === 'personal' && usePersonalSection));
    const mainSecs = order.filter((id) => !side.includes(id) && id !== 'personal');
    body = [
      '\\begin{paracol}{2}',
      ...sideContact,
      ...sideSecs.flatMap((id) => sec[id] ?? []),
      ...(usePersonalSection ? [] : personalComments),
      '\\switchcolumn',
      `\\cvheader{${s.name}}{${s.title}}{}{}`,
      ...mainSecs.flatMap((id) => sec[id] ?? []),
      '\\end{paracol}',
      ...closing,
    ].join('\n');
  } else {
    body = [
      header,
      ...(usePersonalSection ? [] : personalComments),
      ...order.flatMap((id) => (id === 'personal' && !usePersonalSection ? [] : (sec[id] ?? []))),
      ...closing,
    ].join('\n');
  }

  const source = `${preamble}\\begin{document}\n\n${body}\n\n\\end{document}\n`;
  return { source, preamble, body };
}

/** Reads the options line a Postulo template starts with, so "Change template" can start from it. */
export function readTemplateOptions(source: string): Partial<TemplateOptions> | null {
  const m = /^% Postulo template: (.+)$/m.exec(source);
  if (!m) return null;
  const out: Record<string, string | boolean> = {};
  for (const part of m[1]!.split(';')) {
    const [k, v] = part.split('=').map((x) => x.trim());
    if (k && v) out[k] = k === 'photo' ? v === 'on' : v;
  }
  return out as Partial<TemplateOptions>;
}
