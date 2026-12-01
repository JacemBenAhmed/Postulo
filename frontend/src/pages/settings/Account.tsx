import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/Avatar';
import { Card } from '@/components/Page';
import { ChangePasswordCard, DataCard } from '@/components/AccountSecurity';
import { RecoveryCodesCard } from '@/components/RecoveryCodes';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { useMe, useUpdateAccount } from '@/lib/queries';
import { useT } from '@/lib/i18n';

export default function Account() {
  const t = useT();
  const { data: user } = useMe();
  const update = useUpdateAccount();
  const [name, setName] = useState(user?.name ?? '');
  if (!user) return null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    update.mutate({ name: name.trim() }, { onSuccess: () => toast.success(t('Name updated')) });
  };

  return (
    <div className="space-y-6">
    <Card title={t('Your account')} description={t('How you appear in Postulo.')}>
      <form onSubmit={submit} className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar name={user.name} size="lg" />
          <div>
            <p className="font-medium">{user.name}</p>
            <p className="text-sm text-fg-2">{user.email}</p>
          </div>
        </div>
        <Field id="name" label={t('Name')} error={update.error?.message}>
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} className="max-w-sm" />
        </Field>
        <Field id="email" label={t('Email')} hint={t('Email changes are not available yet.')}>
          <Input id="email" value={user.email} disabled className="max-w-sm opacity-70" />
        </Field>
        <Button type="submit" variant="primary" loading={update.isPending} disabled={name.trim() === user.name}>
          {t('Save changes')}
        </Button>
      </form>
    </Card>
    <ChangePasswordCard />
    <RecoveryCodesCard />
    <DataCard />
    </div>
  );
}
