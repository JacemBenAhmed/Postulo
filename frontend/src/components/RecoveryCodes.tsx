import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Download, KeyRound, LifeBuoy } from 'lucide-react';
import { CopyButton } from '@/components/EmailComposer';
import { Card } from '@/components/Page';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Input } from '@/components/ui/Input';
import { useT } from '@/lib/i18n';
import { useMe, useRecoveryCodesLeft, useRegenerateCodes } from '@/lib/queries';
import { useRecoveryCodes } from '@/lib/recovery-store';

/**
 * Shows new recovery codes once. Postulo sends no email, so these codes are the only way back into
 * the account after a forgotten password: the dialog can't be closed before they are saved.
 */
export function RecoveryCodesDialog() {
  const t = useT();
  const { data: me } = useMe();
  const { codes, clear } = useRecoveryCodes();
  const [saved, setSaved] = useState(false);
  if (!codes) return null;
  const text = `Postulo recovery codes for ${me?.email ?? 'your account'}\nEach code works once. Keep them somewhere safe.\n\n${codes.join('\n')}\n`;
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'postulo-recovery-codes.txt';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSaved(true);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && saved && (clear(), setSaved(false))}>
      <DialogContent
        title={t('Save your recovery codes')}
        description={t('If you forget your password, one of these codes lets you choose a new one. Each code works once. They are shown only now.')}
      >
        <ul className="grid grid-cols-2 gap-2 rounded-lg bg-surface-2 p-4 font-mono text-sm">
          {codes.map((c) => (
            <li key={c} className="tabular">
              {c}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={download}>
            <Download /> {t('Download (.txt)')}
          </Button>
          <span onClick={() => setSaved(true)}>
            <CopyButton text={text} label={t('Copy')} />
          </span>
        </div>
        <label className="mt-4 flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-[var(--brand)]" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
          {t('I saved them somewhere safe (password manager, file, paper)')}
        </label>
        <div className="mt-4 flex justify-end">
          <Button
            variant="primary"
            disabled={!saved}
            onClick={() => {
              clear();
              setSaved(false);
            }}
          >
            {t('Done')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Settings: how many codes are left, and making a new set (needs the password). */
export function RecoveryCodesCard() {
  const t = useT();
  const { data: left } = useRecoveryCodesLeft();
  const regen = useRegenerateCodes();
  const show = useRecoveryCodes((s) => s.show);
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    regen.mutate(password, {
      onSuccess: ({ recoveryCodes }) => {
        setAsking(false);
        setPassword('');
        show(recoveryCodes);
      },
      onError: (err) => toast.error(err.message),
    });
  };

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <LifeBuoy className="size-4 text-brand" /> {t('Recovery codes')}
        </span>
      }
      description={t('Postulo sends no email: if you forget your password, a recovery code lets you set a new one.')}
    >
      <p className="text-sm">
        {left === undefined ? '…' : left === 0 ? <span className="text-danger">{t('No code left: make new ones now.')}</span> : t('{n} unused code(s) left.', { n: left })}
      </p>
      {!asking ? (
        <Button className="mt-3" variant={left === 0 ? 'primary' : 'secondary'} onClick={() => setAsking(true)}>
          <KeyRound /> {t('Make new codes')}
        </Button>
      ) : (
        <form onSubmit={submit} className="mt-3 flex flex-wrap items-end gap-2">
          <Field id="rc-pw" label={t('Your password, to confirm')}>
            <Input id="rc-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus />
          </Field>
          <Button type="button" variant="ghost" onClick={() => setAsking(false)}>
            {t('Cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={regen.isPending} disabled={!password}>
            {t('Make new codes')}
          </Button>
        </form>
      )}
      <p className="mt-3 text-xs text-fg-3">{t('Making new codes turns off the old ones.')}</p>
    </Card>
  );
}
