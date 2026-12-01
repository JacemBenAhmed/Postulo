import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Award, Briefcase, FolderGit2, GraduationCap, Languages, Pencil, Plus, Sparkles, Trash2, Wrench } from 'lucide-react';
import { PROFILE_ITEM_KINDS, profileItemSchema, type ProfileItem, type ProfileItemInput, type ProfileItemKind } from '@/lib/contracts';
import { Card, EmptyState } from '@/components/Page';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { showAiError } from '@/lib/ai-errors';
import { cn } from '@/lib/cn';
import { tk, useT } from '@/lib/i18n';
import {
  useBulkSaveProfileItems,
  useCvs,
  useDeleteProfileItem,
  useImportProfile,
  useProfileItems,
  useReorderProfileItems,
  useSaveProfileItem,
} from '@/lib/queries';

export const KIND_META: Record<ProfileItemKind, { label: string; plural: string; icon: React.ReactNode; titleLabel: string; orgLabel: string }> = {
  experience: { label: tk('Experience'), plural: tk('Experience'), icon: <Briefcase />, titleLabel: tk('Job title'), orgLabel: tk('Employer') },
  project: { label: tk('Project'), plural: tk('Projects'), icon: <FolderGit2 />, titleLabel: tk('Project name'), orgLabel: tk('Context (company, school, personal)') },
  education: { label: tk('Education'), plural: tk('Education'), icon: <GraduationCap />, titleLabel: tk('Degree'), orgLabel: tk('School') },
  skill: { label: tk('Skill'), plural: tk('Skills'), icon: <Wrench />, titleLabel: tk('Skill'), orgLabel: '' },
  certification: { label: tk('Certification'), plural: tk('Certifications'), icon: <Award />, titleLabel: tk('Certificate'), orgLabel: tk('Issued by') },
  language: { label: tk('Language'), plural: tk('Languages'), icon: <Languages />, titleLabel: tk('Language'), orgLabel: '' },
};

const lines = (s: string) => s.split('\n').map((l) => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
const commaList = (s: string) => s.split(/[,\n]/).map((l) => l.trim()).filter(Boolean);
const blankItem = (kind: ProfileItemKind): ProfileItemInput => ({ kind, title: '', bullets: [], skills: [], tags: [] });

/**
 * The master profile: every experience, project, degree and skill, written once. Tailoring and
 * cover letters pick from it, so they can use facts that are not on the CV yet, and nothing else.
 */
export function MasterProfile() {
  const t = useT();
  const { data: items, isLoading } = useProfileItems();
  const del = useDeleteProfileItem();
  const reorder = useReorderProfileItems();
  const [editing, setEditing] = useState<{ item: ProfileItemInput; id?: string } | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const byKind = (k: ProfileItemKind) => items?.filter((i) => i.kind === k) ?? [];
  const move = (list: ProfileItem[], index: number, dir: -1 | 1) => {
    const next = [...list];
    const [x] = next.splice(index, 1);
    next.splice(index + dir, 0, x!);
    reorder.mutate(next.map((i) => i.id));
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{t('Your master profile')}</p>
            <p className="mt-0.5 text-sm text-fg-2">
              {t('Everything you have done, once, including what does not fit on one CV. Tailoring picks the most relevant facts from here and never invents others.')}
            </p>
          </div>
          <Button variant="soft" onClick={() => setImportOpen(true)}>
            <Sparkles /> {t('Import from a CV')}
          </Button>
        </div>
      </Card>

      {!isLoading && !items?.length && (
        <Card>
          <EmptyState icon={<Briefcase />} title={t('Your profile is empty')} action={<Button variant="primary" onClick={() => setImportOpen(true)}><Sparkles /> {t('Import from a CV')}</Button>}>
            {t('Import one of your CVs to start (you review every entry), then add what is missing: older jobs, side projects, skills.')}
          </EmptyState>
        </Card>
      )}

      {PROFILE_ITEM_KINDS.map((kind) => {
        const list = byKind(kind);
        if (!list.length && !items?.length) return null;
        const meta = KIND_META[kind];
        const compact = kind === 'skill' || kind === 'language';
        return (
          <Card
            key={kind}
            title={
              <span className="flex items-center gap-2 [&_svg]:size-4 [&_svg]:text-brand">
                {meta.icon} {t(meta.plural)} <span className="font-normal text-fg-3">{list.length || ''}</span>
              </span>
            }
            actions={
              <Button size="sm" variant="ghost" onClick={() => setEditing({ item: blankItem(kind) })}>
                <Plus /> {t('Add')}
              </Button>
            }
          >
            {!list.length ? (
              <p className="text-sm text-fg-3">{t('Nothing yet.')}</p>
            ) : compact ? (
              <div className="flex flex-wrap gap-1.5">
                {list.map((i) => (
                  <button key={i.id} onClick={() => setEditing({ item: i, id: i.id })} className="cursor-pointer" title={t('Edit')}>
                    <Badge tone={i.level?.toLowerCase() === 'learning' ? 'warning' : 'neutral'} className="hover:ring-1 hover:ring-border-strong">
                      {i.title}
                      {i.level && <span className="opacity-70">· {i.level.toLowerCase() === 'learning' ? t('learning') : i.level}</span>}
                    </Badge>
                  </button>
                ))}
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {list.map((i, idx) => (
                  <li key={i.id} className="group flex gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {i.title}
                        {i.organization && <span className="font-normal text-fg-2"> · {i.organization}</span>}
                      </p>
                      <p className="text-xs text-fg-3">{[i.location, [i.startDate, i.endDate].filter(Boolean).join(' – ')].filter(Boolean).join(' · ')}</p>
                      {i.description && <p className="mt-1 text-sm text-fg-2">{i.description}</p>}
                      {i.bullets.length > 0 && (
                        <ul className="mt-1 space-y-0.5 pl-4 text-sm text-fg-2">
                          {i.bullets.slice(0, 4).map((b, k) => (
                            <li key={k} className="list-disc">
                              {b}
                            </li>
                          ))}
                          {i.bullets.length > 4 && <li className="list-none text-xs text-fg-3">{t('+{n} more', { n: i.bullets.length - 4 })}</li>}
                        </ul>
                      )}
                      {i.skills.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {i.skills.map((s) => (
                            <Badge key={s} className="h-5 px-2">
                              {s}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col gap-0.5 opacity-60 group-hover:opacity-100">
                      <Button size="icon" variant="ghost" className="size-7" aria-label={t('Edit')} onClick={() => setEditing({ item: i, id: i.id })}>
                        <Pencil />
                      </Button>
                      <Button size="icon" variant="ghost" className="size-7" aria-label={t('Move up')} disabled={idx === 0} onClick={() => move(list, idx, -1)}>
                        <ArrowUp />
                      </Button>
                      <Button size="icon" variant="ghost" className="size-7" aria-label={t('Move down')} disabled={idx === list.length - 1} onClick={() => move(list, idx, 1)}>
                        <ArrowDown />
                      </Button>
                      <Button size="icon" variant="ghost" className="size-7" aria-label={t('Delete')} onClick={() => confirm(t('Delete "{title}"?', { title: i.title })) && del.mutate(i.id)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}

      {editing && <ItemDialog key={editing.id ?? editing.item.kind} initial={editing.item} id={editing.id} onClose={() => setEditing(null)} />}
      <ImportDialog open={importOpen} onOpenChange={setImportOpen} replaceable={Boolean(items?.length)} />
    </div>
  );
}

/* ========================================================================== edit one entry */
function ItemDialog({ initial, id, onClose }: { initial: ProfileItemInput; id?: string; onClose: () => void }) {
  const t = useT();
  const save = useSaveProfileItem();
  const del = useDeleteProfileItem();
  const [item, setItem] = useState(initial);
  const [bullets, setBullets] = useState(initial.bullets.join('\n'));
  const [skills, setSkills] = useState(initial.skills.join(', '));
  const [error, setError] = useState<string | null>(null);
  const meta = KIND_META[item.kind];
  const compact = item.kind === 'skill' || item.kind === 'language';
  const set = <K extends keyof ProfileItemInput>(k: K, v: ProfileItemInput[K]) => setItem((x) => ({ ...x, [k]: v }));

  const submit = () => {
    const parsed = profileItemSchema.safeParse({ ...item, bullets: lines(bullets), skills: commaList(skills) });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? t('Check the fields'));
    save.mutate({ ...parsed.data, id }, { onSuccess: () => (toast.success(t('Saved')), onClose()), onError: (e) => setError(e.message) });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={id ? t('Edit {kind}', { kind: t(meta.label).toLowerCase() }) : t('Add {kind}', { kind: t(meta.label).toLowerCase() })} className="w-[min(620px,calc(100vw-32px))]">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className={cn(compact ? 'sm:col-span-1' : 'sm:col-span-2')}>
              <Field id="pi-title" label={t(meta.titleLabel)} error={error ?? undefined}>
                <Input id="pi-title" value={item.title} onChange={(e) => set('title', e.target.value)} autoFocus />
              </Field>
            </div>
            {item.kind === 'skill' && (
              <Field id="pi-level" label={t('Level')} hint={t('"Learning" keeps it off your CVs.')}>
                <Select id="pi-level" value={item.level ?? ''} onChange={(e) => set('level', e.target.value || null)}>
                  <option value="">{t('I use it')}</option>
                  <option value="expert">{t('Expert')}</option>
                  <option value="learning">{t('Learning')}</option>
                </Select>
              </Field>
            )}
            {item.kind === 'language' && (
              <Field id="pi-level" label={t('Level')} hint="A1–C2, native">
                <Input id="pi-level" value={item.level ?? ''} onChange={(e) => set('level', e.target.value || null)} placeholder="C1" />
              </Field>
            )}
            {!compact && (
              <>
                <Field id="pi-org" label={t(meta.orgLabel)} optional={item.kind === 'project'}>
                  <Input id="pi-org" value={item.organization ?? ''} onChange={(e) => set('organization', e.target.value)} />
                </Field>
                <Field id="pi-loc" label={t('Location')} optional>
                  <Input id="pi-loc" value={item.location ?? ''} onChange={(e) => set('location', e.target.value)} />
                </Field>
                <Field id="pi-start" label={t('Start')} optional>
                  <Input id="pi-start" value={item.startDate ?? ''} onChange={(e) => set('startDate', e.target.value)} placeholder="2022-09" />
                </Field>
                <Field id="pi-end" label={t('End')} optional>
                  <Input id="pi-end" value={item.endDate ?? ''} onChange={(e) => set('endDate', e.target.value)} placeholder={t('Present')} />
                </Field>
              </>
            )}
          </div>
          {!compact && (
            <>
              <Field id="pi-desc" label={t('Short description')} optional>
                <Textarea id="pi-desc" value={item.description ?? ''} onChange={(e) => set('description', e.target.value)} className="h-16 text-sm" />
              </Field>
              <Field id="pi-bullets" label={t('Achievements, one per line')} hint={t('Write them all, with numbers. Alternative wordings of the same fact are fine: the AI picks the best fit.')}>
                <Textarea id="pi-bullets" value={bullets} onChange={(e) => setBullets(e.target.value)} className="h-36 text-sm" placeholder={t('Cut API response time by 40% by adding Redis caching')} />
              </Field>
              <Field id="pi-skills" label={t('Skills and tools used')} hint={t('Comma-separated. Used to match job requirements.')}>
                <Input id="pi-skills" value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Python, FastAPI, PostgreSQL" />
              </Field>
            </>
          )}
          <div className="flex items-center gap-2">
            {id && (
              <Button type="button" variant="danger" onClick={() => confirm(t('Delete "{title}"?', { title: item.title })) && del.mutate(id, { onSuccess: onClose })}>
                <Trash2 /> {t('Delete')}
              </Button>
            )}
            <Button type="button" variant="ghost" className="ml-auto" onClick={onClose}>
              {t('Cancel')}
            </Button>
            <Button type="submit" variant="primary" loading={save.isPending}>
              {t('Save')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ========================================================================== import from a CV */
function ImportDialog({ open, onOpenChange, replaceable }: { open: boolean; onOpenChange: (o: boolean) => void; replaceable: boolean }) {
  const t = useT();
  const navigate = useNavigate();
  const { data: cvs } = useCvs();
  const importer = useImportProfile();
  const bulk = useBulkSaveProfileItems();
  const [cvId, setCvId] = useState('');
  const [text, setText] = useState('');
  const [found, setFound] = useState<ProfileItemInput[] | null>(null);
  const [keep, setKeep] = useState<Set<number>>(new Set());
  const [replace, setReplace] = useState(false);
  const realCvs = cvs?.filter((c) => c.kind === 'cv') ?? [];
  const source = cvId || (realCvs[0]?.id ?? '');

  const reset = () => {
    setFound(null);
    setKeep(new Set());
    setText('');
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (importer.isPending || bulk.isPending) return;
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent
        title={t('Import from a CV')}
        description={t('The AI reads the CV into profile entries. Nothing is saved until you choose what to keep.')}
        className="w-[min(680px,calc(100vw-32px))]"
      >
        {!found ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              importer.mutate(text.trim().length >= 80 ? { text: text.trim() } : { cvId: source }, {
                onSuccess: ({ items }) => {
                  setFound(items);
                  setKeep(new Set(items.map((_, i) => i)));
                },
                onError: (err) => showAiError(err, navigate),
              });
            }}
          >
            {realCvs.length > 0 && (
              <Field id="imp-cv" label={t('One of your CVs')}>
                <Select id="imp-cv" value={source} onChange={(e) => setCvId(e.target.value)} disabled={text.trim().length >= 80}>
                  {realCvs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field id="imp-text" label={realCvs.length ? t('…or paste the text of a CV') : t('Paste the text of your CV')} optional={realCvs.length > 0}>
              <Textarea id="imp-text" value={text} onChange={(e) => setText(e.target.value)} className="h-40 text-sm" placeholder={t('Copy everything from your CV (PDF, Word, LinkedIn profile) and paste it here.')} />
            </Field>
            <div className="flex justify-end gap-2">
              {importer.isPending && <span className="mr-auto self-center text-xs text-fg-3">{t('Reading your CV… (10–40 s)')}</span>}
              <Button type="submit" variant="primary" loading={importer.isPending} disabled={!source && text.trim().length < 80}>
                <Sparkles /> {t('Read it')}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-fg-2">{t('{n} entries found. Untick what you do not want to keep.', { n: found.length })}</p>
            <ul className="max-h-[46vh] space-y-1.5 overflow-auto">
              {found.map((i, idx) => (
                <li key={idx}>
                  <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2 hover:bg-surface-2">
                    <input
                      type="checkbox"
                      className="mt-1 accent-[var(--brand)]"
                      checked={keep.has(idx)}
                      onChange={(e) =>
                        setKeep((s) => {
                          const n = new Set(s);
                          if (e.target.checked) n.add(idx);
                          else n.delete(idx);
                          return n;
                        })
                      }
                    />
                    <span className="min-w-0 text-sm">
                      <Badge className="mr-2 h-5">{t(KIND_META[i.kind].label)}</Badge>
                      <span className="font-medium">{i.title}</span>
                      {i.organization && <span className="text-fg-2"> · {i.organization}</span>}
                      {i.bullets.length > 0 && <span className="block text-xs text-fg-3">{t('{n} bullet(s)', { n: i.bullets.length })}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            {replaceable && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-[var(--brand)]" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                {t('Replace my current profile (otherwise added to it)')}
              </label>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={reset}>
                {t('Back')}
              </Button>
              <Button
                variant="primary"
                loading={bulk.isPending}
                disabled={!keep.size}
                onClick={() =>
                  bulk.mutate(
                    { items: found.filter((_, i) => keep.has(i)), replace },
                    {
                      onSuccess: () => {
                        toast.success(t('{n} entries added to your profile', { n: keep.size }));
                        reset();
                        onOpenChange(false);
                      },
                      onError: (e) => toast.error(e.message),
                    },
                  )
                }
              >
                {t('Save {n} entries', { n: keep.size })}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
