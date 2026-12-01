import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { registerSchema } from '@/lib/contracts';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { ApiError } from '@/lib/api';
import { useRegister } from '@/lib/queries';
import { FormAlert, zodFieldErrors } from './form';
import { useT } from '@/lib/i18n';

export default function Register() {
  const t = useT();
  const register = useRegister();
  const navigate = useNavigate();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = registerSchema.safeParse(data);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    register.mutate(parsed.data, {
      // First stop after sign-up: add an AI key.
      onSuccess: () => navigate('/settings/keys?welcome=1', { replace: true }),
      onError: (err) => err instanceof ApiError && err.fields && setErrors(err.fields),
    });
  };

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">{t('Create your account')}</h1>
      <p className="mt-2 text-base text-fg-2">{t('Free. Bring your own AI key; we never see your other data.')}</p>

      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        {register.error && !Object.keys(errors).length && <FormAlert>{register.error.message}</FormAlert>}
        <Field id="name" label={t('Your name')} error={errors.name}>
          <Input id="name" name="name" autoComplete="name" autoFocus aria-invalid={!!errors.name} />
        </Field>
        <Field id="email" label={t('Email')} error={errors.email}>
          <Input id="email" name="email" type="email" autoComplete="email" aria-invalid={!!errors.email} />
        </Field>
        <Field id="password" label={t('Password')} hint={t('At least 8 characters')} error={errors.password}>
          <Input id="password" name="password" type="password" autoComplete="new-password" aria-invalid={!!errors.password} />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={register.isPending}>
          {t('Create account')}
        </Button>
      </form>

      <p className="mt-8 text-sm text-fg-2">
        {t('Already have an account?')}{' '}
        <Link to="/login" className="font-medium text-brand hover:underline">
          {t('Log in')}
        </Link>
      </p>
    </>
  );
}
