import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Download, KeyRound, Trash2 } from 'lucide-react';
import { Card } from '@/components/Page';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { useT } from '@/lib/i18n';
import { useChangePassword, useDeleteAccount } from '@/lib/queries';

export function ChangePasswordCard() {
  const t = useT();
  const change = useChangePassword();
  const [error, setError] = useState<string | null>(null);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    const password = String(d.get('password') ?? '');
    if (password.length < 8) return setError(t('At least 8 characters'));
    if (password !== d.get('confirm')) return setError(t('The two passwords are different'));
    setError(null);
    change.mutate(
      { current: String(d.get('current') ?? ''), password },
      { onSuccess: () => (toast.success(t('Password changed. Other devices are logged out.')), form.reset()), onError: (err) => setError(err.message) },
    );
  };
  return (
    <Card title={<span className="flex items-center gap-2"><KeyRound className="size-4 text-brand" /> {t('Password')}</span>}>
      <form onSubmit={submit} className="grid max-w-xl gap-4 sm:grid-cols-3" noValidate>
        <Field id="pw-current" label={t('Current')}>
          <Input id="pw-current" name="current" type="password" autoComplete="current-password" />
        </Field>
        <Field id="pw-new" label={t('New')}>
          <Input id="pw-new" name="password" type="password" autoComplete="new-password" />
        </Field>
        <Field id="pw-confirm" label={t('Confirm')}>
          <Input id="pw-confirm" name="confirm" type="password" autoComplete="new-password" />
        </Field>
        <div className="flex items-center gap-3 sm:col-span-3">
          <Button type="submit" variant="primary" loading={change.isPending}>
            {t('Change password')}
          </Button>
          {error && <span className="text-sm text-danger">{error}</span>}
        </div>
      </form>
    </Card>
  );
}

export function DataCard() {
  const t = useT();
  const navigate = useNavigate();
  const del = useDeleteAccount();
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  return (
    <Card title={t('Your data')} description={t('Everything you stored in Postulo belongs to you.')}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild>
            <a href="/api/account/export" download>
              <Download /> {t('Download all my data (JSON)')}
            </a>
          </Button>
          <span className="text-xs text-fg-3">{t('Profile, CVs and versions, applications, emails, research, agenda. API keys are never exported.')}</span>
        </div>
        <div className="rounded-lg border border-danger/25 p-4">
          <p className="font-medium text-danger">{t('Delete my account')}</p>
          <p className="mt-0.5 text-sm text-fg-2">{t('Deletes your account and all its data right away. This cannot be undone: download your data first.')}</p>
          {!confirming ? (
            <Button variant="danger" className="mt-3" onClick={() => setConfirming(true)}>
              <Trash2 /> {t('Delete my account…')}
            </Button>
          ) : (
            <form
              className="mt-3 flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                del.mutate(password, {
                  onSuccess: () => {
                    toast.success(t('Your account was deleted.'));
                    navigate('/login', { replace: true });
                  },
                  onError: (err) => toast.error(err.message),
                });
              }}
            >
              <Field id="del-pw" label={t('Your password, to confirm')}>
                <Input id="del-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus />
              </Field>
              <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" variant="danger" loading={del.isPending} disabled={!password}>
                {t('Delete everything')}
              </Button>
            </form>
          )}
        </div>
      </div>
    </Card>
  );
}
