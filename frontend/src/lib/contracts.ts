/**
 * API contracts: the types and Zod schemas of the Postulo HTTP API.
 * The backend and the frontend each keep their own copy of this file, so each service stays
 * standalone. When you change the API, update both copies (backend/src/contracts.ts and
 * frontend/src/lib/contracts.ts).
 */
import { z } from 'zod';

export const APP_NAME = 'Postulo';

/* ----------------------------------------------------------------------------
   Errors: every API error has this body.
   -------------------------------------------------------------------------- */
export const ERROR_CODES = [
  'validation',
  'unauthorized',
  'forbidden',
  'not_found',
  'conflict',
  'too_many_attempts',
  // AI-specific: shown to the user with a fix
  'ai_no_key',
  'ai_invalid_key',
  'ai_rate_limited',
  'ai_quota_exceeded',
  'ai_model_unavailable',
  'ai_provider_error',
  'ai_bad_output',
  'ai_service_down',
  // LaTeX compile
  'latex_error',
  'latex_engine_missing',
  'latex_timeout',
  'internal',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    /** Provider concerned, for AI errors. */
    provider?: AiProviderId;
    /** Seconds until a rate limit resets, when the provider says. */
    retryAfterSeconds?: number;
    details?: unknown;
  };
}

/* ----------------------------------------------------------------------------
   Accounts
   -------------------------------------------------------------------------- */
export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Enter your name').max(80),
  email: z.email('Enter a valid email').trim().toLowerCase(),
  password: z.string().min(8, 'At least 8 characters').max(200),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.email('Enter a valid email').trim().toLowerCase(),
  password: z.string().min(1, 'Enter your password'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const updateAccountSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

/** Forgotten password: no email needed, one of the recovery codes given at sign-up proves it's you. */
export const recoverAccountSchema = z.object({
  email: z.email('Enter a valid email').trim().toLowerCase(),
  code: z.string().trim().min(8, 'Enter one of your recovery codes').max(40),
  password: z.string().min(8, 'At least 8 characters').max(200),
});
/** New recovery codes (the old ones stop working); needs the password. */
export const regenerateCodesSchema = z.object({ password: z.string().min(1, 'Enter your password') });
export const changePasswordSchema = z.object({
  current: z.string().min(1, 'Enter your current password'),
  password: z.string().min(8, 'At least 8 characters').max(200),
});
export const deleteAccountSchema = z.object({ password: z.string().min(1, 'Enter your password') });

/* ----------------------------------------------------------------------------
   AI providers and per-user keys
   -------------------------------------------------------------------------- */
export const AI_PROVIDERS = ['groq', 'gemini'] as const;
export type AiProviderId = (typeof AI_PROVIDERS)[number];
export const aiProviderSchema = z.enum(AI_PROVIDERS);

export const PROVIDER_INFO: Record<
  AiProviderId,
  { name: string; keyUrl: string; usedFor: string; keyPrefix: string }
> = {
  groq: {
    name: 'Groq',
    keyUrl: 'https://console.groq.com/keys',
    usedFor: 'Fast edits, chat, and web search fallback',
    keyPrefix: 'gsk_',
  },
  gemini: {
    name: 'Google Gemini',
    keyUrl: 'https://aistudio.google.com/apikey',
    usedFor: 'Job analysis, ATS scoring, company research with Google Search',
    keyPrefix: 'AIza',
  },
};

/**
 * valid         last check passed
 * invalid       provider rejected the key → user must replace it
 * rate_limited  per-minute limit hit; works again soon
 * quota_exceeded daily / plan quota used up
 * unchecked     saved but not tested yet
 */
export type KeyStatus = 'valid' | 'invalid' | 'rate_limited' | 'quota_exceeded' | 'unchecked';

export interface ApiKeyInfo {
  provider: AiProviderId;
  /** Last 4 characters only — the key itself never leaves the server. */
  last4: string;
  status: KeyStatus;
  statusMessage: string | null;
  checkedAt: string | null;
  updatedAt: string;
}

export const saveKeySchema = z.object({
  key: z.string().trim().min(10, 'This does not look like an API key').max(400),
});

/* ----------------------------------------------------------------------------
   Company & recruiter research
   -------------------------------------------------------------------------- */
export const researchRequestSchema = z.object({
  company: z.string().trim().min(1, 'Enter a company').max(120),
  website: z.string().trim().max(200).optional().or(z.literal('')),
  role: z.string().trim().max(160).optional().or(z.literal('')),
  location: z.string().trim().max(120).optional().or(z.literal('')),
  /** Run a new search even if the same company was researched in the last 7 days. */
  force: z.boolean().optional(),
});
export type ResearchRequest = Omit<z.infer<typeof researchRequestSchema>, 'force'>;

export interface ScoreReason {
  /** Points this check added or removed. */
  delta: number;
  text: string;
}

export interface ResearchContact {
  name: string;
  title: string;
  linkedinUrl: string | null;
  email: string | null;
  /** found = seen on a public page; pattern = guessed from the company's email format. */
  emailSource: 'found' | 'pattern' | null;
  /** Final 0–10 confidence that this person is real, at this company, with this contact info. */
  confidence: number;
  reasons: ScoreReason[];
  sources: string[];
}

export interface CompanyProfile {
  name: string;
  website: string | null;
  domain: string | null;
  linkedinUrl: string | null;
  industry: string | null;
  size: string | null;
  headquarters: string | null;
  summary: string | null;
  techStack: string[];
  recentNews: { title: string; url: string | null; date: string | null }[];
  emailPattern: string | null;
  /** Whether the company's email domain accepts mail (has MX records). */
  domainAcceptsMail: boolean | null;
}

export interface ResearchResult {
  id: string;
  request: ResearchRequest;
  company: CompanyProfile;
  contacts: ResearchContact[];
  sources: { title: string; url: string }[];
  provider: AiProviderId;
  model: string;
  createdAt: string;
}

export interface ResearchSummary {
  id: string;
  company: string;
  role: string | null;
  contacts: number;
  bestConfidence: number;
  createdAt: string;
}

/* ----------------------------------------------------------------------------
   Countries: CV conventions per country (served by GET /api/countries).
   The same rules drive the templates, the compliance check and every AI prompt.
   -------------------------------------------------------------------------- */
export const COUNTRY_IDS = [
  'us', 'ca', 'uk', 'ie', 'au', 'nz',
  'fr', 'be', 'lu', 'ch', 'de', 'at', 'nl', 'es', 'it', 'pt', 'pl', 'se', 'dk', 'no', 'fi', 'eu',
  'ae', 'sa', 'qa', 'tn', 'ma', 'dz',
  'in', 'sg', 'jp', 'cn',
  'br', 'mx',
] as const;
export type CountryId = (typeof COUNTRY_IDS)[number];
export const countryIdSchema = z.enum(COUNTRY_IDS);

export type WorldRegion = 'north_america' | 'europe' | 'mena' | 'asia_pacific' | 'latin_america';

/**
 * How a country treats one item on a CV, strictest first:
 * required    the CV is rejected or looks wrong without it
 * expected    nearly every CV has it
 * common      many CVs have it; leaving it out is fine
 * optional    neutral: add it only if it helps
 * discouraged outdated or slightly negative
 * avoid       must not appear (anti-discrimination law or strong norm)
 */
export type Policy = 'required' | 'expected' | 'common' | 'optional' | 'discouraged' | 'avoid';

/** Text in English and French (the two interface languages). */
export interface Bi {
  en: string;
  fr: string;
}

export const SECTION_IDS = [
  'personal', 'summary', 'experience', 'education', 'skills', 'projects',
  'certifications', 'languages', 'interests', 'references',
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export interface CountryRules {
  id: CountryId;
  name: Bi;
  /** Flag emoji, for display only. */
  flag: string;
  region: WorldRegion;
  /** What the document is called there (Résumé, CV, Lebenslauf…). */
  docName: string;
  /** CV languages accepted, most usual first. */
  languages: CvLanguage[];
  paper: 'a4' | 'letter';
  pages: { typical: number; max: number; note: Bi };
  photo: Policy;
  personal: {
    dateOfBirth: Policy;
    nationality: Policy;
    maritalStatus: Policy;
    gender: Policy;
    fullAddress: Policy;
    workPermit: Policy;
    drivingLicence: Policy;
  };
  /** Usual order of sections. */
  sections: SectionId[];
  /** Section titles that differ from the language default (e.g. UK: "Profile"). */
  sectionTitles?: Partial<Record<SectionId, string>>;
  /** How dates are usually written, as an example. */
  dateFormat: string;
  references: 'omit' | 'on_request' | 'list';
  /** "Place, date + signature" at the bottom. */
  signature: Policy;
  /** A closing statement some countries expect (GDPR consent, declaration). */
  closingClause?: { policy: Policy; text: string; note: Bi };
  coverLetter: Policy;
  /** Layout ids that fit this country best, best first. */
  layouts: TemplateLayoutId[];
  dos: Bi[];
  donts: Bi[];
  /** Anything special: other documents, local formats, legal background. */
  notes: Bi[];
}

/* ----------------------------------------------------------------------------
   Template designer: layout × font × colour × country × language × paper × photo
   -------------------------------------------------------------------------- */
export const CV_LANGUAGES = ['en', 'fr', 'de', 'es', 'it', 'pt', 'nl'] as const;
export type CvLanguage = (typeof CV_LANGUAGES)[number];
export const CV_LANGUAGE_NAMES: Record<CvLanguage, Bi> = {
  en: { en: 'English', fr: 'Anglais' },
  fr: { en: 'French', fr: 'Français' },
  de: { en: 'German', fr: 'Allemand' },
  es: { en: 'Spanish', fr: 'Espagnol' },
  it: { en: 'Italian', fr: 'Italien' },
  pt: { en: 'Portuguese', fr: 'Portugais' },
  nl: { en: 'Dutch', fr: 'Néerlandais' },
};

export const TEMPLATE_LAYOUTS = ['classic', 'ivy', 'modern', 'minimal', 'executive', 'compact', 'timeline', 'sidebar'] as const;
export type TemplateLayoutId = (typeof TEMPLATE_LAYOUTS)[number];

export const TEMPLATE_FONTS = [
  'lmodern', 'charter', 'pagella', 'termes', 'libertinus',
  'sourcesans', 'lato', 'roboto', 'fira', 'opensans', 'raleway', 'plex', 'inter', 'heros',
] as const;
export type TemplateFontId = (typeof TEMPLATE_FONTS)[number];

export const TEMPLATE_COLORS = {
  emerald: '047857',
  navy: '1F3A5F',
  blue: '1D4ED8',
  teal: '0F766E',
  burgundy: '8B1E3F',
  purple: '6D28D9',
  orange: 'C2410C',
  gold: '8A6D1C',
  slate: '334155',
  black: '111111',
} as const;
export type TemplateColorId = keyof typeof TEMPLATE_COLORS;

export const templateOptionsSchema = z.object({
  layout: z.enum(TEMPLATE_LAYOUTS).default('classic'),
  font: z.enum(TEMPLATE_FONTS).default('lmodern'),
  color: z.enum(Object.keys(TEMPLATE_COLORS) as [TemplateColorId, ...TemplateColorId[]]).default('navy'),
  country: countryIdSchema.default('fr'),
  language: z.enum(CV_LANGUAGES).default('en'),
  paper: z.enum(['a4', 'letter']).default('a4'),
  photo: z.boolean().default(false),
  fontSize: z.enum(['10pt', '11pt']).default('10pt'),
});
export type TemplateOptions = z.infer<typeof templateOptionsSchema>;

export interface TemplateLayoutInfo {
  id: TemplateLayoutId;
  name: Bi;
  description: Bi;
  /** How reliably ATS software reads it. Two columns can be read out of order. */
  ats: 'high' | 'medium';
  defaultFont: TemplateFontId;
  defaultColor: TemplateColorId;
}

export interface TemplateFontInfo {
  id: TemplateFontId;
  name: string;
  kind: 'serif' | 'sans';
}

/** A ready-made starting point: one country's conventions + a layout that suits it. */
export interface TemplatePreset {
  id: string;
  name: Bi;
  description: Bi;
  options: TemplateOptions;
}

export interface TemplateCatalog {
  layouts: TemplateLayoutInfo[];
  fonts: TemplateFontInfo[];
  colors: Record<TemplateColorId, string>;
  presets: TemplatePreset[];
}

/** Turns an existing CV into another template / country (AI, reviewed as a diff). */
export const cvConvertSchema = z.object({
  source: z.string().min(20).max(60_000),
  options: templateOptionsSchema,
  /** Translate the content into the template language (otherwise only headings change). */
  translate: z.boolean().default(false),
  instruction: z.string().trim().max(1000).optional(),
});
export type CvConvertInput = z.infer<typeof cvConvertSchema>;

/* ----------------------------------------------------------------------------
   CV checks: country compliance (rules), ATS keyword match, recruiter review (AI)
   -------------------------------------------------------------------------- */
export type CheckSeverity = 'error' | 'warning' | 'info' | 'ok';

export interface CheckItem {
  id: string;
  severity: CheckSeverity;
  title: Bi;
  detail: Bi;
  /** Line in the source this is about, when known. */
  line?: number | null;
}

export const cvCheckSchema = z.object({
  source: z.string().min(20).max(200_000),
  country: countryIdSchema,
  /** Page count of the last compiled PDF, when known. */
  pages: z.number().int().min(0).max(50).optional(),
  jobDescription: z.string().trim().max(30_000).optional(),
  applicationId: z.string().max(64).optional(),
});
export type CvCheckInput = z.infer<typeof cvCheckSchema>;

export interface KeywordMatch {
  term: string;
  found: boolean;
  /** must = required by the job; nice = nice to have; keyword = ATS keyword. */
  weight: 'must' | 'nice' | 'keyword';
}

export interface CvCheckResult {
  country: CountryId;
  /** 0–100: share of the country rules the CV follows. */
  complianceScore: number;
  items: CheckItem[];
  /** Present when a job (description or application) was given. */
  ats: {
    score: number;
    keywords: KeywordMatch[];
    /** Where the keywords came from. */
    source: 'analysis' | 'text';
  } | null;
  stats: { words: number; bullets: number; bulletsWithNumbers: number; sections: string[] };
}

export const cvReviewSchema = z.object({
  source: z.string().min(20).max(60_000),
  country: countryIdSchema,
  jobDescription: z.string().trim().max(20_000).optional(),
  language: z.enum(['en', 'fr']).default('en'),
});

export interface CvReview {
  score: number;
  firstImpression: string;
  strengths: string[];
  issues: { severity: 'high' | 'medium' | 'low'; problem: string; fix: string }[];
  missingKeywords: string[];
  provider: AiProviderId;
  model: string;
}

/* ----------------------------------------------------------------------------
   CVs (LaTeX documents) and AI edits
   -------------------------------------------------------------------------- */
export type CvKind = 'cv' | 'letter';

export interface CvSummary {
  id: string;
  title: string;
  /** A CV or a cover letter (both are LaTeX documents compiled the same way). */
  kind: CvKind;
  updatedAt: string;
  createdAt: string;
}

export interface Cv extends CvSummary {
  source: string;
}

export const createCvSchema = z.object({
  title: z.string().trim().min(1).max(120).default('My CV'),
  /** Start from this LaTeX (an imported .tex)… */
  source: z.string().max(200_000).optional(),
  /** …or from one of the built-in templates (default: "classic"). */
  templateId: z.string().max(40).optional(),
  /** …or from template designer options. */
  template: templateOptionsSchema.optional(),
});

export const updateCvSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    source: z.string().max(200_000),
  })
  .partial();

export const compileSchema = z.object({
  source: z.string().min(1).max(200_000),
  /** The CV being edited: its files (photo) are written next to main.tex. */
  cvId: z.string().max(64).optional(),
});

/** Result of a successful compile, besides the PDF: font fixes made for XeTeX. */
export interface LatexFontFix {
  kind: 'font_swap' | 'encoding_fallback';
  line: number;
  original: string;
  replacement: string;
  font: string;
}

/** One problem found while compiling, with the line in main.tex when known. */
export interface LatexProblem {
  line: number | null;
  message: string;
}

export const cvEditSchema = z.object({
  source: z.string().min(20).max(60_000),
  instruction: z.string().trim().max(2000).optional(),
  jobDescription: z.string().trim().max(20_000).optional(),
  /** Let the AI bring in facts from the master profile (experiences, projects, skills). */
  useProfile: z.boolean().default(true),
  /** Earlier turns of the conversation with the AI about this CV, oldest first. */
  history: z.array(z.object({ instruction: z.string().max(2000), changes: z.array(z.string().max(300)).max(10) })).max(10).optional(),
});
export type CvEditInput = z.input<typeof cvEditSchema>;

export interface CvEditResult {
  latex: string;
  changes: string[];
  unchanged: boolean;
  provider: AiProviderId;
  model: string;
  /** Facts taken from the master profile, when the AI used it. */
  fromProfile?: string[];
}

/* ----------------------------------------------------------------------------
   Applications and regions (used by the tracker and templates)
   -------------------------------------------------------------------------- */
export type ApplicationStatus = 'saved' | 'applied' | 'interview' | 'offer' | 'rejected';
export const APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'saved',
  'applied',
  'interview',
  'offer',
  'rejected',
];

/* ----------------------------------------------------------------------------
   Health
   -------------------------------------------------------------------------- */
export interface HealthResponse {
  status: 'ok';
  version: string;
  uptimeSeconds: number;
}

/* ----------------------------------------------------------------------------
   PDF → source (SyncTeX)
   -------------------------------------------------------------------------- */
export const synctexSchema = z.object({
  compileId: z.string().min(1).max(64),
  page: z.number().int().min(1),
  /** PDF points from the top-left of the page. */
  x: z.number(),
  y: z.number(),
});

/* ----------------------------------------------------------------------------
   Applications (the tracker)
   -------------------------------------------------------------------------- */
export const LANGUAGES = ['fr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

const optionalText = (max: number) => z.string().trim().max(max).optional().nullable();
const optionalDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .optional()
  .nullable()
  .or(z.literal(''));

export const applicationInputSchema = z.object({
  company: z.string().trim().min(1, 'Enter the company').max(120),
  role: z.string().trim().min(1, 'Enter the role').max(160),
  location: optionalText(120),
  jobUrl: optionalText(500),
  jobDescription: optionalText(30_000),
  language: z.enum(LANGUAGES).optional().nullable(),
  status: z.enum(['saved', 'applied', 'interview', 'offer', 'rejected']).default('saved'),
  cvId: optionalText(64),
  contactName: optionalText(120),
  contactEmail: optionalText(200),
  notes: optionalText(10_000),
  appliedAt: optionalDate,
  followUpAt: optionalDate,
  analysis: z.unknown().optional().nullable(),
  salary: optionalText(120),
  offer: z.lazy(() => offerSchema).optional().nullable(),
});
export type ApplicationInput = z.infer<typeof applicationInputSchema>;
export const applicationPatchSchema = applicationInputSchema.partial();

export interface Application {
  id: string;
  company: string;
  role: string;
  location: string | null;
  jobUrl: string | null;
  jobDescription: string | null;
  language: Language | null;
  status: ApplicationStatus;
  cvId: string | null;
  contactName: string | null;
  contactEmail: string | null;
  notes: string | null;
  appliedAt: string | null;
  followUpAt: string | null;
  analysis: JobAnalysis | null;
  /** Salary range advertised or discussed. */
  salary: string | null;
  /** Details of an offer received, to compare offers. */
  offer: Offer | null;
  /** Follow-ups already sent for this application. */
  followUpCount: number;
  createdAt: string;
  updatedAt: string;
}

export const offerSchema = z.object({
  baseSalary: z.number().min(0).max(100_000_000).nullable().optional(),
  currency: z.string().trim().max(8).nullable().optional(),
  bonus: z.string().trim().max(200).nullable().optional(),
  remoteDays: z.number().int().min(0).max(5).nullable().optional(),
  vacationDays: z.number().int().min(0).max(100).nullable().optional(),
  startDate: optionalDate,
  deadline: optionalDate,
  benefits: z.string().trim().max(1000).nullable().optional(),
  /** How much you like it overall, 1–5. */
  rating: z.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});
export type Offer = z.infer<typeof offerSchema>;

export interface DashboardStats {
  total: number;
  byStatus: Record<ApplicationStatus, number>;
  sentLast14Days: number;
  sentToday: number;
  dailyGoal: number;
  streakDays: number;
  responseRate: number | null; // 0–100, null when nothing sent yet
  answered: number;
  sent: number;
  followUpsDue: Application[];
  recent: Application[];
  /** Applications sent per day, last 28 days, oldest first. */
  activity: { date: string; count: number }[];
  sentThisWeek: number;
  sentLastWeek: number;
  /** Saved more than 3 days ago and still not sent. */
  staleSaved: Application[];
  /** Applications at the interview stage. */
  interviews: Application[];
  /** No answer long after applying and every follow-up sent: time to close them. */
  toClose: Application[];
  /** Median days between applying and an answer; null without data. */
  medianDaysToAnswer: number | null;
  cvCount: number;
  emailCount: number;
  researchCount: number;
}

/* ----------------------------------------------------------------------------
   Job analysis (AI reads a job description)
   -------------------------------------------------------------------------- */
export interface JobAnalysis {
  company: string | null;
  role: string | null;
  location: string | null;
  remote: string | null;
  seniority: string | null;
  contract: string | null;
  salary: string | null;
  language: Language | null;
  mustHave: string[];
  niceToHave: string[];
  keywords: string[];
  summary: string | null;
}

export const analyzeJobSchema = z.object({ jobDescription: z.string().trim().min(40, 'Paste the full job description').max(30_000) });

/* ----------------------------------------------------------------------------
   Profile (who you are: used in emails and as defaults)
   -------------------------------------------------------------------------- */
export const profileSchema = z.object({
  headline: optionalText(160),
  phone: optionalText(40),
  location: optionalText(120),
  linkedin: optionalText(200),
  github: optionalText(200),
  website: optionalText(200),
  signature: optionalText(600),
  defaultLanguage: z.enum(LANGUAGES).default('fr'),
  dailyGoal: z.number().int().min(1).max(50).default(3),
  defaultCvId: optionalText(64),
  /** Days between follow-ups after applying, e.g. [7, 7] = first at day 7, second at day 14. */
  followUpSequence: z.array(z.number().int().min(1).max(60)).max(5).default([7, 7]),
  /** No answer this many days after applying (and all follow-ups sent): suggest closing it. */
  closeAfterDays: z.number().int().min(7).max(180).default(30),
});
export type Profile = z.infer<typeof profileSchema>;

/* ----------------------------------------------------------------------------
   Emails
   -------------------------------------------------------------------------- */
export const EMAIL_KINDS = [
  'application',
  'follow_up',
  'thank_you',
  'networking',
  'referral',
  'spontaneous',
  'accept_offer',
  'decline_offer',
  'withdraw',
] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];

export const emailExampleSchema = z.object({
  name: z.string().trim().min(1, 'Give it a name').max(80),
  language: z.enum(LANGUAGES),
  body: z.string().trim().min(40, 'Paste a full email (at least a few lines)').max(6000),
});
export interface EmailExample extends z.infer<typeof emailExampleSchema> {
  id: string;
  createdAt: string;
}

export const generateEmailSchema = z.object({
  applicationId: optionalText(64),
  kind: z.enum(EMAIL_KINDS).default('application'),
  language: z.enum(LANGUAGES),
  company: optionalText(120),
  role: optionalText(160),
  jobDescription: optionalText(30_000),
  recipientName: optionalText(120),
  cvId: optionalText(64),
  exampleId: optionalText(64),
  /** A one-off example pasted for this email only. */
  exampleText: optionalText(6000),
  instructions: optionalText(1000),
});
export type GenerateEmailInput = z.infer<typeof generateEmailSchema>;

export interface GeneratedEmail {
  id: string;
  applicationId: string | null;
  kind: EmailKind;
  language: Language;
  subject: string;
  body: string;
  provider: AiProviderId;
  createdAt: string;
}

/* ----------------------------------------------------------------------------
   Interview preparation (AI, per application)
   -------------------------------------------------------------------------- */
export const interviewPrepSchema = z.object({ language: z.enum(LANGUAGES).default('en') });

export interface InterviewPrep {
  questions: {
    category: 'motivation' | 'technical' | 'behavioral' | 'situational' | 'company';
    question: string;
    why: string;
    hint: string;
  }[];
  /** STAR stories built only from the CV. */
  stories: { title: string; situation: string; task: string; action: string; result: string }[];
  questionsToAsk: string[];
  /** Weak spots an interviewer will probe (gaps, missing must-haves). */
  weakSpots: string[];
  provider: AiProviderId;
  model: string;
}

/* ----------------------------------------------------------------------------
   Agenda: to-dos with reminders, and "did they answer?" checks
   -------------------------------------------------------------------------- */
export const TASK_KINDS = ['follow_up', 'check_answer', 'interview', 'send', 'custom'] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

export const taskInputSchema = z.object({
  title: z.string().trim().min(1, 'Give it a title').max(200),
  kind: z.enum(TASK_KINDS).default('custom'),
  applicationId: z.string().max(64).optional().nullable(),
  /** ISO date-time (local time sent as an ISO string by the browser). */
  dueAt: z.string().min(10).max(40),
  /** Minutes before dueAt to remind; 0 = at the time. */
  remindBefore: z.number().int().min(0).max(10_080).default(60),
  note: z.string().trim().max(2000).optional().nullable(),
});
export type TaskInput = z.infer<typeof taskInputSchema>;
export const taskPatchSchema = taskInputSchema.partial().extend({ done: z.boolean().optional() });

export interface Task {
  id: string;
  title: string;
  kind: TaskKind;
  applicationId: string | null;
  dueAt: string;
  remindBefore: number;
  note: string | null;
  doneAt: string | null;
  notifiedAt: string | null;
  createdAt: string;
}

/** Result of checking whether a company answered. */
export const CHECK_RESULTS = ['no_answer', 'interview', 'offer', 'rejected'] as const;
export type CheckResult = (typeof CHECK_RESULTS)[number];

export const applicationCheckSchema = z.object({
  result: z.enum(CHECK_RESULTS),
  /** Day checked (YYYY-MM-DD), default today. */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  /** "No answer yet": next check / follow-up in N days (default 3). */
  nextInDays: z.number().int().min(1).max(60).optional(),
  note: z.string().trim().max(500).optional(),
});

export interface ApplicationCheck {
  id: string;
  applicationId: string;
  date: string;
  result: CheckResult;
  note: string | null;
}

/* ----------------------------------------------------------------------------
   CV ↔ job match score (deterministic keyword match)
   -------------------------------------------------------------------------- */
export interface MatchScore {
  applicationId: string;
  cvId: string;
  cvTitle: string;
  score: number;
  found: number;
  total: number;
  keywords: KeywordMatch[];
}

/* ----------------------------------------------------------------------------
   Master profile: every experience, project and skill, once. Tailoring picks from it.
   -------------------------------------------------------------------------- */
export const PROFILE_ITEM_KINDS = ['experience', 'project', 'education', 'skill', 'certification', 'language'] as const;
export type ProfileItemKind = (typeof PROFILE_ITEM_KINDS)[number];

const shortList = (max: number, len: number) => z.array(z.string().trim().min(1).max(len)).max(max).default([]);

export const profileItemSchema = z.object({
  kind: z.enum(PROFILE_ITEM_KINDS),
  title: z.string().trim().min(1, 'Give it a title').max(200),
  organization: optionalText(200),
  location: optionalText(120),
  /** Free text such as "2023-04" or "Sept 2021". */
  startDate: optionalText(20),
  endDate: optionalText(20),
  description: optionalText(4000),
  /** Achievements, one per line. Alternative wordings of the same fact are welcome. */
  bullets: shortList(30, 500),
  skills: shortList(50, 60),
  tags: shortList(20, 40),
  /** Skill: "learning" keeps it off CVs. Language: CEFR level (B2, C1…) or "native". */
  level: optionalText(40),
});
export type ProfileItemInput = z.infer<typeof profileItemSchema>;

export interface ProfileItem extends ProfileItemInput {
  id: string;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export const profileItemsBulkSchema = z.object({
  items: z.array(profileItemSchema).min(1).max(150),
  /** Delete the existing items first. */
  replace: z.boolean().default(false),
});

/** Read a CV (one of yours, or pasted text) into profile items, for review before saving. */
export const profileImportSchema = z.object({
  cvId: z.string().max(64).optional(),
  text: z.string().trim().max(60_000).optional(),
});

/* ----------------------------------------------------------------------------
   Gap report: job requirements vs your CV and master profile
   -------------------------------------------------------------------------- */
export const GAP_DECISIONS = ['have', 'learning', 'skip'] as const;
export type GapDecision = (typeof GAP_DECISIONS)[number];

export interface GapItem {
  term: string;
  weight: KeywordMatch['weight'];
  /** in_cv: the CV shows it · in_profile: only your profile has it (tailoring can add it) · missing: nowhere. */
  status: 'in_cv' | 'in_profile' | 'missing';
  decision: GapDecision | null;
  /** The profile entry that shows it, when status is in_profile. */
  profileItem: { id: string; title: string; kind: ProfileItemKind } | null;
}

export interface GapReport {
  applicationId: string;
  cvId: string | null;
  cvTitle: string | null;
  items: GapItem[];
  inCv: number;
  inProfile: number;
  missing: number;
}

export const gapDecisionSchema = z.object({
  term: z.string().trim().min(1).max(160),
  /** null clears an earlier decision. */
  decision: z.enum(GAP_DECISIONS).nullable(),
});

/* ----------------------------------------------------------------------------
   CV snapshots: the exact version sent with an application, and saved versions
   -------------------------------------------------------------------------- */
export interface CvSnapshot {
  id: string;
  cvId: string | null;
  applicationId: string | null;
  title: string;
  note: string | null;
  hasPdf: boolean;
  createdAt: string;
}

export const createSnapshotSchema = z.object({
  note: optionalText(200),
  applicationId: optionalText(64),
});

/* ----------------------------------------------------------------------------
   Import: a job from its URL, a CV from a PDF / Word file
   -------------------------------------------------------------------------- */
export const jobFetchSchema = z.object({ url: z.url('Enter the full link (https://…)').max(2000) });

export interface FetchedJob {
  url: string;
  title: string | null;
  company: string | null;
  location: string | null;
  text: string;
  /** json-ld: the page describes the job in structured data (reliable) · html: text of the page. */
  source: 'json-ld' | 'html';
}

export const docxTextSchema = z.object({ dataUrl: z.string().max(14_000_000) });

export const cvImportSchema = z.object({
  title: z.string().trim().min(1).max(120).default('Imported CV'),
  /** Plain text of the CV (read from the PDF or Word file). */
  text: z.string().trim().min(80, 'Could not read enough text from this file').max(60_000),
  options: templateOptionsSchema,
  /** Also save its experiences, projects and skills to the master profile. */
  fillProfile: z.boolean().default(true),
});

/* ----------------------------------------------------------------------------
   Duplicates: same company (and similar role) already in the tracker
   -------------------------------------------------------------------------- */
export interface DuplicateMatch {
  application: Application;
  /** same_role: same company and a very similar title · same_company: another role there. */
  kind: 'same_role' | 'same_company';
}

/* ----------------------------------------------------------------------------
   Cover letters (LaTeX, styled like the CV)
   -------------------------------------------------------------------------- */
export const coverLetterSchema = z.object({
  language: z.enum(CV_LANGUAGES).optional(),
  instructions: optionalText(1000),
});

/* ----------------------------------------------------------------------------
   Insights: what works, learned from your own results
   -------------------------------------------------------------------------- */
export interface InsightRow {
  key: string;
  label: string;
  sent: number;
  /** Any answer (interview, offer, rejection). */
  answered: number;
  /** Interview or offer. */
  positive: number;
  /** positive / sent, 0–100; null when too few to say. */
  rate: number | null;
}

export interface Insights {
  sent: number;
  positive: number;
  /** Groups with fewer applications than this have rate = null. */
  minSample: number;
  byScore: InsightRow[];
  byLayout: InsightRow[];
  byCountry: InsightRow[];
  byWeekday: InsightRow[];
  byFollowUps: InsightRow[];
  byEmail: InsightRow[];
  /** Job keywords your CV lacked, and how often that happened in rejected vs positive applications. */
  missingInRejected: { term: string; rejected: number; positive: number }[];
  tips: Bi[];
}

/* ----------------------------------------------------------------------------
   Mock interview (AI interviewer, one question at a time)
   -------------------------------------------------------------------------- */
export const mockInterviewSchema = z.object({
  language: z.enum(LANGUAGES).default('en'),
  history: z
    .array(z.object({ question: z.string().trim().max(1000), answer: z.string().trim().max(6000) }))
    .max(12)
    .default([]),
  /** Stop after this answer and summarise. */
  finish: z.boolean().default(false),
});

export interface MockFeedback {
  /** 1–5. */
  score: number;
  star: { situation: boolean; task: boolean; action: boolean; result: boolean };
  strengths: string[];
  improve: string[];
  betterAnswer: string;
}

export interface MockTurn {
  feedback: MockFeedback | null;
  nextQuestion: string | null;
  /** Overall summary when the interview ends. */
  summary: string | null;
  provider: AiProviderId;
  model: string;
}

/* ----------------------------------------------------------------------------
   AI usage: calls per provider, to see free-tier limits coming
   -------------------------------------------------------------------------- */
export interface AiUsage {
  providers: { provider: AiProviderId; today: number; failedToday: number; last7Days: number; last30Days: number }[];
  byFeature: { feature: string; count: number }[];
  days: { date: string; groq: number; gemini: number }[];
}

/* ----------------------------------------------------------------------------
   Sharing a CV (read-only link) and the agenda as a calendar feed
   -------------------------------------------------------------------------- */
export interface CvShare {
  token: string;
  cvId: string;
  createdAt: string;
  revokedAt: string | null;
  views: number;
  lastViewedAt: string | null;
}
