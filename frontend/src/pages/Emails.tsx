import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Inbox, PenLine, Plus, Quote, Search, Trash2, Wand2 } from 'lucide-react';
import { emailExampleSchema, EMAIL_KINDS, type EmailKind, type GeneratedEmail, type Language } from '@/lib/contracts';
import { CopyButton, EmailComposer, KIND_META, SendButtons } from '@/components/EmailComposer';
import { Card, EmptyState, Page, PageHeader } from '@/components/Page';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Segmented, Select } from '@/components/ui/Select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { cn } from '@/lib/cn';
import { daysFromToday, fmtDay } from '@/lib/format';
import { useT } from '@/lib/i18n';
import { useApplications, useCreateEmailExample, useDeleteEmailExample, useEmailExamples, useEmails } from '@/lib/queries';
import { zodFieldErrors } from './auth/form';

/* ========================================================================== history */
function HistoryTab({ onReuse }: { onReuse: (e: GeneratedEmail) => void }) {
  const t = useT();
  const { data: emails, isLoading } = useEmails();
  const { data: applications } = useApplications();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<EmailKind | ''>('');
  const [lang, setLang] = useState<Language | ''>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const appName = (id: string | null) => {
    const a = id ? applications?.find((x) => x.id === id) : null;
    return a ? `${a.company} · ${a.role}` : null;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (emails ?? []).filter(
      (e) =>
        (!kind || e.kind === kind) &&
        (!lang || e.language === lang) &&
        (!q || e.subject.toLowerCase().includes(q) || e.body.toLowerCase().includes(q) || (appName(e.applicationId) ?? '').toLowerCase().includes(q)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emails, query, kind, lang, applications]);

  // Grouped by "Today", "This week", "Earlier".
  const groups = useMemo(() => {
    const g: [string, GeneratedEmail[]][] = [
      [t('Today'), []],
      [t('This week'), []],
      [t('Earlier'), []],
    ];
    for (const e of filtered) {
      const d = -daysFromToday(e.createdAt);
      g[d <= 0 ? 0 : d < 7 ? 1 : 2]![1].push(e);
    }
    return g.filter(([, list]) => list.length);
  }, [filtered, t]);

  const selected = filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? null;

  if (!isLoading && !emails?.length) {
    return (
      <Card>
        <EmptyState icon={<Inbox />} title={t('No email written yet')}>
          {t('Every email you generate is kept here, with its subject, so you can copy it again or start a new one from it.')}
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
      <Card bodyClassName="p-0">
        <div className="space-y-2 border-b border-border p-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3 size-4 text-fg-3" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Search subject, text or company…')} className="pl-9" aria-label={t('Search')} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select value={kind} onChange={(e) => setKind(e.target.value as EmailKind | '')} aria-label={t('Type')}>
              <option value="">{t('All types')}</option>
              {EMAIL_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(KIND_META[k].label)}
                </option>
              ))}
            </Select>
            <Select value={lang} onChange={(e) => setLang(e.target.value as Language | '')} aria-label={t('Language')}>
              <option value="">{t('All languages')}</option>
              <option value="fr">Français</option>
              <option value="en">English</option>
            </Select>
          </div>
        </div>
        <div className="max-h-[640px] overflow-y-auto p-2">
          {groups.map(([label, list]) => (
            <div key={label} className="mb-2">
              <p className="px-3 pt-2 pb-1 text-xs font-medium text-fg-3">{label}</p>
              {list.map((e) => {
                const m = KIND_META[e.kind] ?? KIND_META.application;
                return (
                  <button
                    key={e.id}
                    onClick={() => setSelectedId(e.id)}
                    className={cn('flex w-full cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 text-left', selected?.id === e.id ? 'bg-brand-soft' : 'hover:bg-surface-2')}
                  >
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-2">
                      <m.icon className="size-3.5 text-brand" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium">{e.subject}</span>
                        <span className="tabular ml-auto shrink-0 text-xs text-fg-3">{fmtDay(e.createdAt)}</span>
                      </span>
                      <span className="block truncate text-xs text-fg-3">{appName(e.applicationId) ?? t(m.label)}</span>
                      <span className="block truncate text-xs text-fg-2">{e.body.replace(/\s+/g, ' ').slice(0, 80)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
          {!filtered.length && <p className="p-4 text-sm text-fg-3">{t('No email matches these filters.')}</p>}
        </div>
      </Card>

      {selected && (
        <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-card">
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-2/60 px-5 py-3">
            <Badge tone="brand">{t(KIND_META[selected.kind]?.label ?? selected.kind)}</Badge>
            <Badge>{selected.language.toUpperCase()}</Badge>
            {appName(selected.applicationId) && (
              <Link to={`/applications/${selected.applicationId}`} className="text-sm text-brand hover:underline">
                {appName(selected.applicationId)}
              </Link>
            )}
            <span className="ml-auto text-xs text-fg-3">{new Date(selected.createdAt).toLocaleString()}</span>
          </div>
          <div className="border-b border-border px-5 py-3">
            <p className="text-xs text-fg-3">{t('Subject')}</p>
            <p className="font-medium">{selected.subject}</p>
          </div>
          <p className="max-h-[460px] overflow-y-auto px-5 py-4 text-[15px] leading-7 whitespace-pre-line">{selected.body}</p>
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-5 py-3">
            <SendButtons to={applications?.find((a) => a.id === selected.applicationId)?.contactEmail ?? ''} subject={selected.subject} body={selected.body} />
            <CopyButton text={selected.subject} label={t('Subject')} />
            <CopyButton text={selected.body} label={t('Email')} />
            <Button variant="soft" className="ml-auto" onClick={() => onReuse(selected)}>
              <PenLine /> {t('Edit / new version')}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

/* ========================================================================== style examples */
function StyleTab() {
  const t = useT();
  const { data: examples } = useEmailExamples();
  const create = useCreateEmailExample();
  const del = useDeleteEmailExample();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [language, setLanguage] = useState<Language>('fr');
  const [body, setBody] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = emailExampleSchema.safeParse({ name, language, body });
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    create.mutate(parsed.data, {
      onSuccess: () => {
        toast.success(t('Example saved'));
        setOpen(false);
        setName('');
        setBody('');
      },
    });
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card
        title={t('My email style')}
        description={t('Emails you wrote and liked. The AI copies their tone, length and structure, never their content.')}
        actions={
          !open && (
            <Button size="sm" variant="soft" onClick={() => setOpen(true)}>
              <Plus /> {t('Add an example')}
            </Button>
          )
        }
      >
        <div className="space-y-4">
          {open && (
            <form onSubmit={submit} noValidate className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-48 flex-1">
                  <Field id="ex-name" label={t('Name')} error={errors.name}>
                    <Input id="ex-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Startups, informal')} />
                  </Field>
                </div>
                <Segmented
                  label={t('Language')}
                  value={language}
                  onChange={setLanguage}
                  options={[
                    { value: 'fr', label: 'FR' },
                    { value: 'en', label: 'EN' },
                  ]}
                />
              </div>
              <Field id="ex-body" label={t('The email')} error={errors.body}>
                <Textarea id="ex-body" value={body} onChange={(e) => setBody(e.target.value)} className="h-44 text-sm" placeholder={t('Hello Paul,\n\nI am sending you my application for…')} />
              </Field>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  {t('Cancel')}
                </Button>
                <Button type="submit" variant="primary" loading={create.isPending}>
                  {t('Save example')}
                </Button>
              </div>
            </form>
          )}
          {examples?.length ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {examples.map((e) => (
                <li key={e.id} className="group relative rounded-lg border border-border p-4">
                  <div className="flex items-center gap-2">
                    <Quote className="size-4 text-brand" />
                    <p className="font-medium">{e.name}</p>
                    <Badge>{e.language.toUpperCase()}</Badge>
                  </div>
                  <p className="mt-2 line-clamp-5 text-sm whitespace-pre-line text-fg-2">{e.body}</p>
                  <button
                    onClick={() => confirm(t('Delete "{title}"?', { title: e.name })) && del.mutate(e.id)}
                    className="absolute top-3 right-3 hidden cursor-pointer rounded-md p-1.5 text-fg-3 group-hover:block hover:bg-surface-2 hover:text-danger"
                    aria-label={t('Delete')}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            !open && <p className="text-sm text-fg-3">{t("No example yet. Add one or two emails you're happy with: results sound much more like you.")}</p>
          )}
        </div>
      </Card>
      <Card title={t('Why it matters')}>
        <ul className="space-y-2 text-sm text-fg-2">
          <li>{t('Recruiters spot generic AI emails instantly: same openings, same adjectives.')}</li>
          <li>{t('With your own examples, Postulo copies your greeting, sign-off, sentence length and formality.')}</li>
          <li>{t('Keep one example per language and per tone (formal, startup).')}</li>
        </ul>
      </Card>
    </div>
  );
}

/* ========================================================================== page */
export default function Emails() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const { data: emails } = useEmails();
  const { data: examples } = useEmailExamples();
  const [reuse, setReuse] = useState<GeneratedEmail | null>(null);
  const tab = params.get('tab') ?? 'write';
  const defaults = {
    applicationId: params.get('application') ?? undefined,
    kind: (params.get('kind') as EmailKind | null) ?? undefined,
    company: params.get('company') ?? undefined,
    role: params.get('role') ?? undefined,
    recipientName: params.get('recipient') ?? undefined,
    to: params.get('to') ?? undefined,
  };
  const setTab = (v: string) =>
    setParams(
      (p) => {
        p.set('tab', v);
        return p;
      },
      { replace: true },
    );

  return (
    <Page wide>
      <PageHeader
        title={t('Emails')}
        description={t('Applications, follow-ups, networking, thank-you notes and offer replies, in French or English, in your own style.')}
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-6">
          <TabsTrigger value="write">
            <Wand2 /> {t('Write')}
          </TabsTrigger>
          <TabsTrigger value="history">
            <Inbox /> {t('History')}
            {emails?.length ? <Badge className="h-5 px-1.5">{emails.length}</Badge> : null}
          </TabsTrigger>
          <TabsTrigger value="style">
            <Quote /> {t('My style')}
            {examples?.length ? <Badge className="h-5 px-1.5">{examples.length}</Badge> : null}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="write">
          {/* key: a link with new parameters (or "reuse") starts a fresh composer */}
          <EmailComposer key={`${params.get('application')}-${params.get('kind')}-${reuse?.id}`} defaults={defaults} loaded={reuse} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab
            onReuse={(e) => {
              setReuse(e);
              setTab('write');
            }}
          />
        </TabsContent>
        <TabsContent value="style">
          <StyleTab />
        </TabsContent>
      </Tabs>
    </Page>
  );
}
