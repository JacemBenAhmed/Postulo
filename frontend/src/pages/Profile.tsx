import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { BellRing, Briefcase, FileText, Plus, UserRound } from 'lucide-react';
import { profileSchema, type Profile as ProfileData } from '@/lib/contracts';
import { Avatar } from '@/components/Avatar';
import { Card, Page, PageHeader } from '@/components/Page';
import { Button } from '@/components/ui/Button';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { Segmented, Select } from '@/components/ui/Select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { MasterProfile } from '@/components/MasterProfile';
import { FullScreenLoader } from '@/layout/AppShell';
import { fmtDay } from '@/lib/format';
import { useCvs, useMe, useProfile, useSaveProfile } from '@/lib/queries';
import { zodFieldErrors } from './auth/form';
import { useT } from '@/lib/i18n';

function ProfileForm({ initial }: { initial: ProfileData }) {
  const t = useT();
  const { data: user } = useMe();
  const { data: cvs } = useCvs();
  const save = useSaveProfile();
  const [p, setP] = useState<ProfileData>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof ProfileData>(k: K, v: ProfileData[K]) => setP((x) => ({ ...x, [k]: v }));

  const suggestedSignature = [user?.name, p.headline, p.phone, p.linkedin].filter(Boolean).join('\n');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = profileSchema.safeParse(p);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    save.mutate(parsed.data, { onSuccess: () => toast.success(t('Profile saved')) });
  };

  return (
    <form onSubmit={submit} noValidate className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        <Card title={t('About you')} description={t('Used to sign your emails and as defaults across Postulo.')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field id="headline" label={t('Headline')} hint={t('One line: what you do.')} error={errors.headline}>
                <Input id="headline" value={p.headline ?? ''} onChange={(e) => set('headline', e.target.value)} placeholder={t('Full-stack developer · React, Node.js')} />
              </Field>
            </div>
            <Field id="phone" label={t('Phone')} optional>
              <Input id="phone" value={p.phone ?? ''} onChange={(e) => set('phone', e.target.value)} placeholder="+33 6 00 00 00 00" />
            </Field>
            <Field id="location" label={t('Location')} optional>
              <Input id="location" value={p.location ?? ''} onChange={(e) => set('location', e.target.value)} placeholder={t('Paris, open to remote')} />
            </Field>
            <Field id="linkedin" label={t('LinkedIn')} optional>
              <Input id="linkedin" value={p.linkedin ?? ''} onChange={(e) => set('linkedin', e.target.value)} placeholder={t('linkedin.com/in/you')} />
            </Field>
            <Field id="github" label={t('GitHub')} optional>
              <Input id="github" value={p.github ?? ''} onChange={(e) => set('github', e.target.value)} placeholder={t('github.com/you')} />
            </Field>
            <div className="sm:col-span-2">
              <Field id="website" label={t('Website / portfolio')} optional>
                <Input id="website" value={p.website ?? ''} onChange={(e) => set('website', e.target.value)} />
              </Field>
            </div>
          </div>
        </Card>

        <Card title={t('Email signature')} description={t('Added at the end of every generated email, exactly as written.')}>
          <Textarea
            value={p.signature ?? ''}
            onChange={(e) => set('signature', e.target.value)}
            className="h-28 text-sm"
            placeholder={suggestedSignature || t('Your Name\nPhone\nLinkedIn')}
            aria-label={t('Email signature')}
          />
          {!p.signature && suggestedSignature && (
            <button type="button" onClick={() => set('signature', suggestedSignature)} className="mt-2 cursor-pointer text-sm text-brand hover:underline">
              {t('Use the suggestion')}
            </button>
          )}
        </Card>

        <Card
          title={
            <span className="flex items-center gap-2">
              <BellRing className="size-4 text-brand" /> {t('Follow-ups')}
            </span>
          }
          description={t('When Postulo reminds you to follow up, and when it suggests closing an application.')}
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="seq" label={t('Follow-up sequence (days)')} hint={t('Days between follow-ups after applying. "7, 7" = day 7 and day 14.')} error={errors.followUpSequence}>
                <Input
                  id="seq"
                  defaultValue={p.followUpSequence.join(', ')}
                  onBlur={(e) =>
                    set(
                      'followUpSequence',
                      e.target.value
                        .split(/[,; ]+/)
                        .map(Number)
                        .filter((n) => Number.isInteger(n) && n > 0 && n <= 60)
                        .slice(0, 5),
                    )
                  }
                  placeholder="7, 7"
                />
              </Field>
              <Field id="close" label={t('Suggest closing after (days)')} hint={t('No answer this long after applying, and all follow-ups sent.')}>
                <Input id="close" type="number" min={7} max={180} value={p.closeAfterDays} onChange={(e) => set('closeAfterDays', Math.max(7, Math.min(180, Number(e.target.value) || 30)))} className="w-28" />
              </Field>
            </div>
          </div>
        </Card>
      </div>

      <div className="space-y-6">
        <Card>
          <div className="flex items-center gap-3">
            <Avatar name={user?.name ?? '?'} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{user?.name}</p>
              <p className="truncate text-sm text-fg-2">{user?.email}</p>
            </div>
          </div>
        </Card>

        <Card title={t('Preferences')}>
          <div className="space-y-4">
            <div>
              <p className="mb-1.5 text-sm font-medium">{t('Default language')}</p>
              <Segmented
                label={t('Default language')}
                value={p.defaultLanguage}
                onChange={(v) => set('defaultLanguage', v)}
                options={[
                  { value: 'fr', label: 'Français' },
                  { value: 'en', label: 'English' },
                ]}
              />
            </div>
            <Field id="goal" label={t('Daily goal')} hint={t('Applications to send per day.')} error={errors.dailyGoal}>
              <Input
                id="goal"
                type="number"
                min={1}
                max={50}
                value={p.dailyGoal}
                onChange={(e) => set('dailyGoal', Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                className="w-24"
              />
            </Field>
            <Field id="defcv" label={t('Main CV')} hint={t('Used for emails when no CV is linked.')}>
              <Select id="defcv" value={p.defaultCvId ?? ''} onChange={(e) => set('defaultCvId', e.target.value || null)}>
                <option value="">{t('Most recently edited')}</option>
                {cvs?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </Card>

        <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={save.isPending}>
          {t('Save profile')}
        </Button>

        <Card title={t('Your CVs')} bodyClassName="p-2" actions={<Link to="/templates" className="text-xs text-fg-3 hover:text-fg">{t('Templates')}</Link>}>
          {cvs?.length ? (
            <ul>
              {cvs.map((c) => (
                <li key={c.id}>
                  <Link to={`/editor/${c.id}`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-surface-2">
                    <FileText className="size-4 text-brand" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.title}</span>
                    <span className="text-xs text-fg-3">{fmtDay(c.updatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Link to="/templates" className="flex items-center gap-2 px-3 py-2.5 text-sm text-brand hover:underline">
              <Plus className="size-4" /> {t('Create your first CV')}
            </Link>
          )}
        </Card>
      </div>
    </form>
  );
}

export default function Profile() {
  const t = useT();
  const { data: profile, isLoading } = useProfile();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'experience' ? 'experience' : 'about';
  return (
    <Page>
      <PageHeader title={t('My profile')} description={t('Who you are and everything you have done, once: Postulo uses it to tailor CVs, write letters and sign emails.')} />
      <Tabs value={tab} onValueChange={(v) => setParams(v === 'about' ? {} : { tab: v }, { replace: true })}>
        <TabsList className="mb-6">
          <TabsTrigger value="about">
            <UserRound /> {t('About you')}
          </TabsTrigger>
          <TabsTrigger value="experience">
            <Briefcase /> {t('Experience & skills')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="about">{isLoading || !profile ? <FullScreenLoader /> : <ProfileForm initial={profile} />}</TabsContent>
        <TabsContent value="experience">
          <MasterProfile />
        </TabsContent>
      </Tabs>
    </Page>
  );
}
