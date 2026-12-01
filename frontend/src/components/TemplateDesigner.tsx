import { useEffect, useMemo, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { AlertTriangle, Ban, Check, FileText, Image, Info, Loader2, ShieldCheck } from 'lucide-react';
import {
  CV_LANGUAGE_NAMES,
  type CountryId,
  type CountryRules,
  type Policy,
  type TemplateCatalog,
  type TemplateLayoutId,
  type TemplateOptions,
  type WorldRegion,
} from '@/lib/contracts';
import { apiBlob } from '@/lib/api';
import { cn } from '@/lib/cn';
import { tk, useBi, useT } from '@/lib/i18n';
import { PdfViewer } from './PdfViewer';
import { Badge, type Tone } from './ui/Badge';
import { Select } from './ui/Select';

/* ========================================================================== policies */
export const POLICY_META: Record<Policy, { label: string; tone: Tone }> = {
  required: { label: tk('Required'), tone: 'brand' },
  expected: { label: tk('Expected'), tone: 'brand' },
  common: { label: tk('Common'), tone: 'info' },
  optional: { label: tk('Optional'), tone: 'neutral' },
  discouraged: { label: tk('Discouraged'), tone: 'warning' },
  avoid: { label: tk('Not allowed'), tone: 'danger' },
};

export function PolicyBadge({ policy }: { policy: Policy }) {
  const t = useT();
  const m = POLICY_META[policy];
  return (
    <Badge tone={m.tone}>
      {policy === 'avoid' && <Ban />}
      {t(m.label)}
    </Badge>
  );
}

export const REGION_LABEL: Record<WorldRegion, string> = {
  north_america: tk('North America'),
  europe: tk('Europe'),
  mena: tk('Middle East & North Africa'),
  asia_pacific: tk('Asia-Pacific'),
  latin_america: tk('Latin America'),
};

/** Native select of countries, grouped by world region, with flags. */
export function CountrySelect({
  countries,
  value,
  onChange,
  id,
}: {
  countries: CountryRules[];
  value: CountryId;
  onChange: (id: CountryId) => void;
  id?: string;
}) {
  const t = useT();
  const bi = useBi();
  const groups = useMemo(() => {
    const m = new Map<WorldRegion, CountryRules[]>();
    for (const c of countries) m.set(c.region, [...(m.get(c.region) ?? []), c]);
    return [...m.entries()];
  }, [countries]);
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value as CountryId)}>
      {groups.map(([region, list]) => (
        <optgroup key={region} label={t(REGION_LABEL[region])}>
          {list.map((c) => (
            <option key={c.id} value={c.id}>
              {c.flag} {bi(c.name)}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}

/* ========================================================================== rules card */
const PERSONAL_LABEL: Record<keyof CountryRules['personal'], string> = {
  dateOfBirth: tk('Date of birth'),
  nationality: tk('Nationality'),
  maritalStatus: tk('Marital status'),
  gender: tk('Gender'),
  fullAddress: tk('Full address'),
  workPermit: tk('Work permit / visa'),
  drivingLicence: tk('Driving licence'),
};

/** Everything a recruiter in that country expects, at a glance. */
export function CountryRulesCard({ c, compact }: { c: CountryRules; compact?: boolean }) {
  const t = useT();
  const bi = useBi();
  return (
    <div className="space-y-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-2xl leading-none">{c.flag}</span>
        <p className="font-semibold">{bi(c.name)}</p>
        <Badge>{c.docName}</Badge>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Fact label={t('Length')} value={c.pages.typical === c.pages.max ? t('{n} page(s)', { n: c.pages.max }) : t('{a}–{b} pages', { a: c.pages.typical, b: c.pages.max })} />
        <Fact label={t('Paper')} value={c.paper === 'letter' ? 'US Letter' : 'A4'} />
        <Fact label={t('Photo')} value={<PolicyBadge policy={c.photo} />} />
        <Fact label={t('Cover letter')} value={<PolicyBadge policy={c.coverLetter} />} />
      </div>
      <p className="text-xs text-fg-3">{bi(c.pages.note)}</p>
      <div>
        <p className="mb-1.5 text-xs font-medium text-fg-3">{t('Personal details')}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {(Object.keys(PERSONAL_LABEL) as (keyof CountryRules['personal'])[]).map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="text-fg-2">{t(PERSONAL_LABEL[k])}</span>
              <PolicyBadge policy={c.personal[k]} />
            </span>
          ))}
        </div>
      </div>
      {c.closingClause && (
        <div className="rounded-lg border border-border bg-surface-2/60 p-3">
          <p className="flex items-center gap-2 text-xs font-medium">
            {t('Closing clause')} <PolicyBadge policy={c.closingClause.policy} />
          </p>
          <p className="mt-1 text-xs text-fg-2 italic">“{c.closingClause.text}”</p>
          <p className="mt-1 text-xs text-fg-3">{bi(c.closingClause.note)}</p>
        </div>
      )}
      {!compact && (
        <div className="grid gap-4 md:grid-cols-2">
          <RuleList title={t('Do')} icon={<Check className="size-4 text-success" />} items={c.dos.map(bi)} />
          <RuleList title={t("Don't")} icon={<Ban className="size-4 text-danger" />} items={c.donts.map(bi)} />
        </div>
      )}
      {!compact && c.notes.length > 0 && <RuleList title={t('Good to know')} icon={<Info className="size-4 text-info" />} items={c.notes.map(bi)} />}
      <p className="text-xs text-fg-3">
        {t('Dates like')} <span className="font-mono">{c.dateFormat}</span> ·{' '}
        {t('References')}: {t(c.references === 'list' ? 'list two referees' : c.references === 'on_request' ? '"available on request"' : 'leave out')}
      </p>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <p className="text-xs text-fg-3">{label}</p>
      <div className="mt-0.5 font-medium">{value}</div>
    </div>
  );
}

function RuleList({ title, icon, items }: { title: string; icon: React.ReactNode; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-fg-3">{title}</p>
      <ul className="space-y-1.5">
        {items.map((x, i) => (
          <li key={i} className="flex gap-2 text-fg-2">
            <span className="mt-0.5 shrink-0">{icon}</span>
            {x}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ========================================================================== layout thumbnails */
/** Abstract drawing of a layout (no fake text), in the chosen colour. */
export function LayoutThumb({ id, color, photo }: { id: TemplateLayoutId; color: string; photo?: boolean }) {
  const accent = `#${color}`;
  const line = (w: string, strong = false, key?: number) => (
    <span key={key} className="block h-[3px] rounded-full" style={{ width: w, background: strong ? accent : 'rgb(27 27 27 / 0.14)' }} />
  );
  const heading = (k: number) => (
    <div key={k} className="mt-2.5 space-y-1">
      {id === 'minimal' ? line('22%', false) : <span className="block h-[4px] w-[34%] rounded-full" style={{ background: id === 'ivy' ? '#1b1b1b' : accent }} />}
      {['classic', 'ivy', 'modern', 'compact', 'timeline', 'sidebar'].includes(id) && <span className="block h-px" style={{ background: id === 'ivy' ? '#1b1b1b' : accent, opacity: 0.5 }} />}
      {id === 'timeline' ? (
        <div className="flex gap-1.5">
          <div className="w-1/4 space-y-1">{line('80%')}</div>
          <div className="flex-1 space-y-1">
            {line('70%', false)}
            {line('100%')}
            {line('90%')}
          </div>
        </div>
      ) : (
        <>
          {line('100%')}
          {line('92%')}
          {k < 2 && line('78%')}
        </>
      )}
    </div>
  );
  const photoBox = photo && <span className="block h-7 w-6 shrink-0 rounded-[2px] bg-paper-ink/15" />;
  const centered = id === 'classic' || id === 'ivy';

  return (
    <div className="relative aspect-[210/297] w-full overflow-hidden rounded-sm bg-paper shadow-card">
      {id === 'sidebar' && <div className="absolute inset-y-0 left-0 w-[34%]" style={{ background: `${accent}18` }} />}
      <div className={cn('relative h-full p-[9%]', id === 'sidebar' && 'flex gap-[8%]', id === 'compact' && 'p-[6%]')}>
        {id === 'sidebar' ? (
          <>
            <div className="w-[30%] space-y-1">
              {photoBox}
              {[0, 1, 2].map((k) => (
                <div key={k} className="mt-2 space-y-1">
                  <span className="block h-[3px] w-3/4 rounded-full" style={{ background: accent }} />
                  {line('90%')}
                  {line('70%')}
                </div>
              ))}
            </div>
            <div className="flex-1">
              <span className="block h-[6px] w-3/4 rounded-full bg-paper-ink/80" />
              <span className="mt-1 block h-[3px] w-1/2 rounded-full" style={{ background: accent }} />
              {[0, 1, 2].map(heading)}
            </div>
          </>
        ) : (
          <>
            <div
              className={cn('flex items-center gap-2', id === 'executive' && '-mx-[4%] rounded-[2px] px-[5%] py-[5%]')}
              style={id === 'executive' ? { background: accent } : undefined}
            >
              <div className={cn('flex-1 space-y-1', centered && 'flex flex-col items-center')}>
                <span className={cn('block h-[6px] rounded-full', id === 'executive' ? 'bg-white' : 'bg-paper-ink/80')} style={{ width: centered ? '45%' : '55%' }} />
                {id !== 'ivy' && <span className="block h-[3px] w-[35%] rounded-full" style={{ background: id === 'executive' ? '#ffffffaa' : id === 'classic' ? 'rgb(27 27 27 / 0.3)' : accent }} />}
                <span className={cn('block h-[2px] rounded-full', id === 'executive' ? 'bg-white/60' : 'bg-paper-ink/15')} style={{ width: centered ? '70%' : '85%' }} />
              </div>
              {photoBox}
            </div>
            {[0, 1, 2, 3].slice(0, id === 'compact' ? 4 : 3).map(heading)}
          </>
        )}
      </div>
    </div>
  );
}

/* ========================================================================== live preview */
/** Real compiled PDF of the options (cached by the server and by React Query). */
export function useTemplatePreview(options: TemplateOptions) {
  const [debounced, setDebounced] = useState(options);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(options), 350);
    return () => clearTimeout(id);
  }, [options]);
  return useQuery({
    queryKey: ['template-preview', debounced],
    queryFn: async () => (await apiBlob('/templates/preview', debounced)).blob.arrayBuffer(),
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

export function TemplatePreview({ options, className }: { options: TemplateOptions; className?: string }) {
  const t = useT();
  const preview = useTemplatePreview(options);
  return (
    <div className={cn('relative overflow-hidden rounded-xl border border-border bg-surface-2', className)}>
      {preview.data ? (
        <PdfViewer data={preview.data} />
      ) : (
        <div className="flex h-full items-center justify-center gap-2 text-sm text-fg-3">
          {preview.isError ? (
            <>
              <AlertTriangle className="size-4 text-warning" /> {t('Preview unavailable (is the LaTeX engine installed?)')}
            </>
          ) : (
            <>
              <Loader2 className="size-4 animate-spin" /> {t('Building a real PDF preview…')}
            </>
          )}
        </div>
      )}
      {preview.isFetching && preview.data && (
        <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-surface-3">
          <div className="h-full w-2/5 bg-brand [animation:indeterminate_1.2s_ease-in-out_infinite]" />
        </div>
      )}
    </div>
  );
}

/* ========================================================================== controls */
/**
 * All template choices. Changing the country applies its conventions (language, paper, photo,
 * best layout); everything stays editable afterwards.
 */
export function TemplateControls({
  catalog,
  countries,
  value,
  onChange,
}: {
  catalog: TemplateCatalog;
  countries: CountryRules[];
  value: TemplateOptions;
  onChange: (o: TemplateOptions) => void;
}) {
  const t = useT();
  const bi = useBi();
  const c = countries.find((x) => x.id === value.country)!;
  const set = (patch: Partial<TemplateOptions>) => onChange({ ...value, ...patch });

  const applyCountry = (id: CountryId) => {
    const next = countries.find((x) => x.id === id)!;
    const layout = catalog.layouts.find((l) => l.id === next.layouts[0])!;
    onChange({
      ...value,
      country: id,
      language: next.languages[0]!,
      paper: next.paper,
      photo: ['required', 'expected', 'common'].includes(next.photo),
      layout: layout.id,
      font: layout.defaultFont,
      color: layout.defaultColor,
    });
  };

  const photoBlocked = c.photo === 'avoid';
  const otherLanguages = (Object.keys(CV_LANGUAGE_NAMES) as (keyof typeof CV_LANGUAGE_NAMES)[]).filter((l) => !c.languages.includes(l));

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{t('Country')}</span>
          <CountrySelect countries={countries} value={value.country} onChange={applyCountry} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{t('CV language')}</span>
          <Select value={value.language} onChange={(e) => set({ language: e.target.value as TemplateOptions['language'] })}>
            <optgroup label={t('Used in {country}', { country: bi(c.name) })}>
              {c.languages.map((l) => (
                <option key={l} value={l}>
                  {bi(CV_LANGUAGE_NAMES[l])}
                </option>
              ))}
            </optgroup>
            <optgroup label={t('Other languages')}>
              {otherLanguages.map((l) => (
                <option key={l} value={l}>
                  {bi(CV_LANGUAGE_NAMES[l])}
                </option>
              ))}
            </optgroup>
          </Select>
        </label>
      </div>
      {!c.languages.includes(value.language) && (
        <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          {t('Employers in {country} rarely accept a CV in this language.', { country: bi(c.name) })}
        </p>
      )}

      <div>
        <p className="mb-2 flex items-center justify-between text-sm font-medium">
          {t('Layout')}
          <span className="text-xs font-normal text-fg-3">
            {t('Best for {country}', { country: bi(c.name) })}: {c.layouts.slice(0, 2).map((l) => bi(catalog.layouts.find((x) => x.id === l)!.name)).join(', ')}
          </span>
        </p>
        <div className="grid grid-cols-4 gap-2">
          {catalog.layouts.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => set({ layout: l.id, ...(value.layout !== l.id ? { font: l.defaultFont, color: l.defaultColor } : {}) })}
              className={cn(
                'group cursor-pointer rounded-lg border p-1.5 text-left transition-colors',
                value.layout === l.id ? 'border-brand bg-brand-soft/60 ring-2 ring-brand/30' : 'border-border hover:border-border-strong',
              )}
              title={bi(l.description)}
            >
              <LayoutThumb id={l.id} color={catalog.colors[value.layout === l.id ? value.color : l.defaultColor]} photo={value.photo && !photoBlocked} />
              <span className="mt-1.5 flex items-center gap-1 px-0.5 text-xs font-medium">
                <span className="truncate">{bi(l.name)}</span>
                {c.layouts[0] === l.id && <ShieldCheck className="size-3.5 shrink-0 text-brand" aria-label={t('Recommended')} />}
              </span>
            </button>
          ))}
        </div>
        {catalog.layouts.find((l) => l.id === value.layout)?.ats === 'medium' && (
          <p className="mt-2 text-xs text-warning">{t('Two columns: some ATS read them out of order. Prefer a one-column layout for large companies.')}</p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{t('Font')}</span>
          <Select value={value.font} onChange={(e) => set({ font: e.target.value as TemplateOptions['font'] })}>
            {(['serif', 'sans'] as const).map((kind) => (
              <optgroup key={kind} label={kind === 'serif' ? t('Serif') : t('Sans-serif')}>
                {catalog.fonts
                  .filter((f) => f.kind === kind)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </Select>
        </label>
        <div>
          <span className="mb-1.5 block text-sm font-medium">{t('Colour')}</span>
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Colour')}>
            {Object.entries(catalog.colors).map(([id, hex]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={value.color === id}
                aria-label={id}
                title={id}
                onClick={() => set({ color: id as TemplateOptions['color'] })}
                className={cn('size-7 cursor-pointer rounded-full border-2 transition-transform hover:scale-110', value.color === id ? 'border-fg' : 'border-transparent')}
                style={{ background: `#${hex}` }}
              >
                {value.color === id && <Check className="mx-auto size-3.5 text-white" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium">
            <FileText className="size-3.5 text-fg-3" /> {t('Paper')}
          </span>
          <Select value={value.paper} onChange={(e) => set({ paper: e.target.value as TemplateOptions['paper'] })}>
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
          </Select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">{t('Text size')}</span>
          <Select value={value.fontSize} onChange={(e) => set({ fontSize: e.target.value as TemplateOptions['fontSize'] })}>
            <option value="10pt">10 pt</option>
            <option value="11pt">11 pt</option>
          </Select>
        </label>
        <div>
          <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium">
            <Image className="size-3.5 text-fg-3" /> {t('Photo')} <PolicyBadge policy={c.photo} />
          </span>
          <label className={cn('flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm', photoBlocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer')}>
            <input
              type="checkbox"
              checked={value.photo && !photoBlocked}
              disabled={photoBlocked}
              onChange={(e) => set({ photo: e.target.checked })}
              className="size-4 accent-[var(--brand)]"
            />
            {photoBlocked ? t('Not allowed here') : t('Include a photo')}
          </label>
        </div>
      </div>
      {value.paper !== c.paper && (
        <p className="text-xs text-warning">{t('Recruiters in {country} use {paper}.', { country: bi(c.name), paper: c.paper === 'letter' ? 'US Letter' : 'A4' })}</p>
      )}
    </div>
  );
}
