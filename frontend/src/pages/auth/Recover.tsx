import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { recoverAccountSchema } from '@/lib/contracts';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { useT } from '@/lib/i18n';
import { useRecover } from '@/lib/queries';
import { FormAlert, zodFieldErrors } from './form';

/** Forgotten password: email + one of the recovery codes given at sign-up → a new password. */
export default function Recover() {
  const t = useT();
  const navigate = useNavigate();
  const recover = useRecover();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    if (data.password !== data.confirm) return setErrors({ confirm: t('The two passwords are different') });
    const parsed = recoverAccountSchema.safeParse(data);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    recover.mutate(parsed.data, {
      onSuccess: ({ codesLeft }) => {
        toast.success(t('Password changed. You are logged in.'), {
          description: codesLeft <= 2 ? t('Only {n} recovery code(s) left: make new ones in Settings → Account.', { n: codesLeft }) : undefined,
          duration: 8000,
        });
        navigate('/', { replace: true });
      },
    });
  };

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">{t('Forgot your password?')}</h1>
      <p className="mt-2 text-base text-fg-2">{t('Use one of the recovery codes you saved when you created your account.')}</p>
      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        {recover.error && <FormAlert>{recover.error.message}</FormAlert>}
        <Field id="email" label={t('Email')} error={errors.email}>
          <Input id="email" name="email" type="email" autoComplete="email" autoFocus aria-invalid={!!errors.email} />
        </Field>
        <Field id="code" label={t('Recovery code')} error={errors.code} hint="xxxx-xxxx-xxxx">
          <Input id="code" name="code" autoComplete="one-time-code" spellCheck={false} className="font-mono" aria-invalid={!!errors.code} />
        </Field>
        <Field id="password" label={t('New password')} error={errors.password} hint={t('At least 8 characters')}>
          <Input id="password" name="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} />
        </Field>
        <Field id="confirm" label={t('Confirm it')} error={errors.confirm}>
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" aria-invalid={!!errors.confirm} />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={recover.isPending}>
          {t('Save the new password')}
        </Button>
      </form>
      <p className="mt-6 text-sm text-fg-3">{t('No code? Without email, Postulo cannot check it is you: the administrator of this Postulo server can reset your password.')}</p>
      <p className="mt-6 text-sm text-fg-2">
        <Link to="/login" className="font-medium text-brand hover:underline">
          {t('Back to log in')}
        </Link>
      </p>
    </>
  );
}
