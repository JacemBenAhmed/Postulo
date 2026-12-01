import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { loginSchema } from '@/lib/contracts';
import { Button } from '@/components/ui/Button';
import { Field, Input } from '@/components/ui/Input';
import { ApiError } from '@/lib/api';
import { useLogin } from '@/lib/queries';
import { FormAlert, zodFieldErrors } from './form';
import { useT } from '@/lib/i18n';

export default function Login() {
  const t = useT();
  const login = useLogin();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = loginSchema.safeParse(data);
    if (!parsed.success) return setErrors(zodFieldErrors(parsed.error));
    setErrors({});
    login.mutate(parsed.data, {
      onSuccess: () => navigate(from, { replace: true }),
      onError: (err) => err instanceof ApiError && err.fields && setErrors(err.fields),
    });
  };

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">{t('Welcome back')}</h1>
      <p className="mt-2 text-base text-fg-2">{t('Log in to continue your applications.')}</p>

      <form onSubmit={submit} noValidate className="mt-8 space-y-5">
        {login.error && !Object.keys(errors).length && <FormAlert>{login.error.message}</FormAlert>}
        <Field id="email" label={t('Email')} error={errors.email}>
          <Input id="email" name="email" type="email" autoComplete="email" autoFocus aria-invalid={!!errors.email} />
        </Field>
        <Field id="password" label={t('Password')} error={errors.password}>
          <Input id="password" name="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} />
        </Field>
        <Link to="/recover" className="-mt-2 block text-right text-sm text-brand hover:underline">
          {t('Forgot your password?')}
        </Link>
        <Button type="submit" variant="primary" size="lg" className="w-full justify-center" loading={login.isPending}>
          {t('Log in')}
        </Button>
      </form>

      <p className="mt-8 text-sm text-fg-2">
        {t('New to Postulo?')}{' '}
        <Link to="/register" className="font-medium text-brand hover:underline">
          {t('Create an account')}
        </Link>
      </p>
    </>
  );
}
