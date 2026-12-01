import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ArrowRight, Ban, Check, FilePlus2, FileUp, Globe2, Minus, Palette, Search, Wand2 } from 'lucide-react';
import { templateOptionsSchema, type CountryId, type CountryRules, type TemplateCatalog, type TemplateOptions } from '@/lib/contracts';
import { Card, Page, PageHeader } from '@/components/Page';
import { CountryRulesCard, PolicyBadge, REGION_LABEL, TemplateControls, TemplatePreview } from '@/components/TemplateDesigner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { FullScreenLoader } from '@/layout/AppShell';
import { cn } from '@/lib/cn';
import { useBi, useLocale, useT } from '@/lib/i18n';
import { useCountries, useCreateCv, useCvs, useTemplateCatalog } from '@/lib/queries';
import { ImportCvDialog } from '@/components/ImportCvDialog';

const POPULAR: CountryId[] = ['fr', 'us', 'uk', 'de', 'ch', 'ca', 'ae', 'tn', 'be', 'nl'];

/** Defaults for a country, the same way the server builds its presets. */
export function countryOptions(catalog: TemplateCatalog, countries: CountryRules[], id: CountryId): TemplateOptions {
  const c = countries.find((x) => x.id === id)!;
  const layout = catalog.layouts.find((l) => l.id === c.layouts[0])!;
  return templateOptionsSchema.parse({
    layout: layout.id,
    font: layout.defaultFont,
    color: layout.defaultColor,
    country: id,
    language: c.languages[0],
    paper: c.paper,
    photo: ['required', 'expected', 'common'].includes(c.photo),
  });
}

export default function Templates() {
  const t = useT();
  const { data: catalog } = useTemplateCatalog();
  const { data: countries } = useCountries();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'design';
  const [importOpen, setImportOpen] = useState(false);

  if (!catalog || !countries) return <FullScreenLoader />;
  return (
    <Page wide>
      <PageHeader
        actions={
          <Button onClick={() => setImportOpen(true)}>
            <FileUp /> {t('Import my CV (PDF or Word)')}
          </Button>
        }
        title={t('Templates & countries')}
        description={t(
          'Pick the country you apply to: Postulo applies its CV rules (length, photo, personal details, paper, mandatory clauses) to a layout you can customise, and checks your CV against them.',
        )}
      />
      <ImportCvDialog open={importOpen} onOpenChange={setImportOpen} />
      <div className="mb-6 flex flex-wrap gap-2">
        {[
          [countries.length, t('countries')],
          [catalog.layouts.length, t('layouts')],
          [catalog.fonts.length, t('fonts')],
          [Object.keys(catalog.colors).length, t('colours')],
          [7, t('CV languages')],
        ].map(([n, label]) => (
          <span key={String(label)} className="rounded-full border border-border bg-surface px-3 py-1 text-sm shadow-card">
            <span className="tabular font-semibold">{n}</span> <span className="text-fg-2">{label}</span>
          </span>
        ))}
      </div>
      <Tabs value={tab} onValueChange={(v) => setParams((p) => (p.set('tab', v), p), { replace: true })}>
        <TabsList className="mb-6">
          <TabsTrigger value="design">
            <Palette /> {t('Design a template')}
          </TabsTrigger>
          <TabsTrigger value="guide">
            <Globe2 /> {t('Country guide')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="design">
          <Designer catalog={catalog} countries={countries} />
        </TabsContent>
        <TabsContent value="guide">
          <CountryGuide countries={countries} onUse={(id) => setParams({ tab: 'design', country: id })} />
        </TabsContent>
      </Tabs>
    </Page>
  );
}

/* ========================================================================== designer */
function Designer({ catalog, countries }: { catalog: TemplateCatalog; countries: CountryRules[] }) {
  const t = useT();
  const bi = useBi();
  const locale = useLocale((s) => s.locale);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const create = useCreateCv();
  const { data: cvs } = useCvs();
  const start = (params.get('country') as CountryId | null) ?? (locale === 'fr' ? 'fr' : 'uk');
  const [options, setOptions] = useState<TemplateOptions>(() =>
    countryOptions(catalog, countries, countries.some((c) => c.id === start) ? start : 'fr'),
  );
  const [targetCv, setTargetCv] = useState('');
  const c = countries.find((x) => x.id === options.country)!;

  const createCv = () =>
    create.mutate(
      { title: `CV · ${bi(c.name)}`, template: options },
      {
        onSuccess: ({ cv }) => {
          toast.success(t('CV created from the template'));
          navigate(`/editor/${cv.id}`);
        },
      },
    );

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[460px_minmax(0,1fr)]">
      <div className="space-y-6">
        <Card title={t('Start from a country')} description={t('Applies its conventions in one click. Everything stays editable.')}>
          <div className="flex flex-wrap gap-1.5">
            {POPULAR.map((id) => {
              const x = countries.find((k) => k.id === id)!;
              return (
                <button
                  key={id}
                  onClick={() => setOptions(countryOptions(catalog, countries, id))}
                  className={cn(
                    'flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm transition-colors',
                    options.country === id ? 'border-brand bg-brand-soft text-brand-ink' : 'border-border hover:bg-surface-2',
                  )}
                >
                  <span>{x.flag}</span> {bi(x.name)}
                </button>
              );
            })}
          </div>
        </Card>
        <Card title={t('Customise')}>
          <TemplateControls catalog={catalog} countries={countries} value={options} onChange={setOptions} />
        </Card>
        <Card title={t('Rules applied for {country}', { country: bi(c.name) })}>
          <CountryRulesCard c={c} compact />
        </Card>
      </div>

      <div className="space-y-4 xl:sticky xl:top-6">
        <TemplatePreview options={options} className="h-[min(78vh,900px)]" />
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4 shadow-card">
          <Button variant="primary" onClick={createCv} loading={create.isPending}>
            {!create.isPending && <FilePlus2 />} {t('Create a CV with this template')}
          </Button>
          {cvs && cvs.length > 0 && (
            <div className="flex flex-1 items-center gap-2">
              <span className="text-sm text-fg-3">{t('or')}</span>
              <Select value={targetCv} onChange={(e) => setTargetCv(e.target.value)} className="min-w-44 flex-1" aria-label={t('CV to move')}>
                <option value="">{t('Move one of my CVs into it…')}</option>
                {cvs.map((cv) => (
                  <option key={cv.id} value={cv.id}>
                    {cv.title}
                  </option>
                ))}
              </Select>
              <Button disabled={!targetCv} onClick={() => navigate(`/editor/${targetCv}`, { state: { convertTo: options } })}>
                <Wand2 /> {t('Move with AI')}
              </Button>
            </div>
          )}
        </div>
        <p className="text-xs text-fg-3">
          {t('"Move with AI" keeps all your content, puts it in this layout, translates headings, follows the country rules (removes what is not allowed, marks what is missing) and shows every change before applying it.')}
        </p>
      </div>
    </div>
  );
}

/* ========================================================================== country guide */
function CountryGuide({ countries, onUse }: { countries: CountryRules[]; onUse: (id: CountryId) => void }) {
  const t = useT();
  const bi = useBi();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<CountryId>('fr');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return countries.filter((c) => !q || c.name.en.toLowerCase().includes(q) || c.name.fr.toLowerCase().includes(q) || c.id === q);
  }, [countries, query]);
  const regions = [...new Set(filtered.map((c) => c.region))];
  const c = countries.find((x) => x.id === selected)!;

  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <Card bodyClassName="p-3">
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute top-3 left-3 size-4 text-fg-3" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search a country…')} className="pl-9" aria-label={t('Search a country…')} />
          </div>
          <div className="max-h-[560px] space-y-3 overflow-y-auto">
            {regions.map((r) => (
              <div key={r}>
                <p className="px-2 pt-1 pb-1 text-xs font-medium text-fg-3">{t(REGION_LABEL[r])}</p>
                {filtered
                  .filter((x) => x.region === r)
                  .map((x) => (
                    <button
                      key={x.id}
                      onClick={() => setSelected(x.id)}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm',
                        selected === x.id ? 'bg-brand-soft text-brand-ink' : 'hover:bg-surface-2',
                      )}
                    >
                      <span>{x.flag}</span>
                      <span className="flex-1 truncate">{bi(x.name)}</span>
                      {x.photo === 'avoid' && <Ban className="size-3.5 text-fg-3" aria-label={t('No photo')} />}
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </Card>
        <Card
          title={bi(c.name)}
          actions={
            <Button size="sm" variant="primary" onClick={() => onUse(c.id)}>
              {t('Use this country')} <ArrowRight />
            </Button>
          }
        >
          <CountryRulesCard c={c} />
        </Card>
      </div>

      <Card title={t('All countries at a glance')} bodyClassName="p-0 pt-3 overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-fg-3">
              <th className="px-5 py-2.5 font-medium">{t('Country')}</th>
              <th className="px-3 py-2.5 font-medium">{t('Document')}</th>
              <th className="px-3 py-2.5 text-right font-medium">{t('Pages')}</th>
              <th className="px-3 py-2.5 font-medium">{t('Paper')}</th>
              <th className="px-3 py-2.5 font-medium">{t('Photo')}</th>
              <th className="px-3 py-2.5 font-medium">{t('Date of birth')}</th>
              <th className="px-3 py-2.5 font-medium">{t('Clause')}</th>
            </tr>
          </thead>
          <tbody>
            {countries.map((x) => (
              <tr key={x.id} onClick={() => setSelected(x.id)} className={cn('cursor-pointer border-b border-border last:border-0 hover:bg-surface-2/60', x.id === selected && 'bg-brand-soft/40')}>
                <td className="px-5 py-2.5">
                  {x.flag} {bi(x.name)}
                </td>
                <td className="px-3 py-2.5 text-fg-2">{x.docName}</td>
                <td className="tabular px-3 py-2.5 text-right text-fg-2">{x.pages.typical === x.pages.max ? x.pages.max : `${x.pages.typical}–${x.pages.max}`}</td>
                <td className="px-3 py-2.5 text-fg-2">{x.paper === 'letter' ? 'Letter' : 'A4'}</td>
                <td className="px-3 py-2.5">
                  <PolicyBadge policy={x.photo} />
                </td>
                <td className="px-3 py-2.5">
                  <PolicyBadge policy={x.personal.dateOfBirth} />
                </td>
                <td className="px-3 py-2.5">{x.closingClause ? <Check className="size-4 text-brand" /> : <Minus className="size-4 text-fg-3" />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="text-xs text-fg-3">
        <Badge tone="danger" className="mr-1">
          {t('Not allowed')}
        </Badge>
        {t('means anti-discrimination law or a strong norm: recruiters may reject the CV. The check in the CV editor flags these as errors.')}
      </p>
    </div>
  );
}
