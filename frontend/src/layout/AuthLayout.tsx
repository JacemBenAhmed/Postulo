import { Navigate, Outlet } from 'react-router';
import { Building2, FileCheck2, Target } from 'lucide-react';
import { LanguageSwitch } from '@/components/LanguageSwitch';
import { Logo } from '@/components/Logo';
import { useMe } from '@/lib/queries';
import { FullScreenLoader } from './AppShell';
import { tk, useT } from '@/lib/i18n';

const points = [
  { icon: FileCheck2, title: tk('A CV tailored to every job'), text: tk('Paste the job description, get a version of your CV that speaks its language.') },
  { icon: Target, title: tk('The rules of 34 countries'), text: tk('Templates and checks that follow each country\'s CV conventions: photo, length, personal details.') },
  { icon: Building2, title: tk('Reach the right person'), text: tk('Company insights and recruiter contacts, each with a confidence score.') },
];

/** Split screen: brand panel on the left (hidden on small screens), form on the right. */
export function AuthLayout() {
  const t = useT();
  const { data: user, isLoading } = useMe();
  if (isLoading) return <FullScreenLoader />;
  if (user) return <Navigate to="/" replace />;

  return (
    <div className="grid h-full overflow-y-auto lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#064e3b] p-12 text-white lg:flex">
        {/* quiet dot texture */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.12]"
          style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '22px 22px' }}
        />
        <div className="relative flex items-center gap-2.5">
          <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
            <rect width="32" height="32" rx="9" fill="#fff" />
            <path d="M11 24V8.5h6.2a5 5 0 0 1 0 10H11" fill="none" stroke="#047857" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="22.5" cy="23.5" r="2.2" fill="#34d399" />
          </svg>
          <span className="text-lg font-semibold tracking-[-0.02em]">Postulo</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-[32px] leading-[40px] font-semibold tracking-[-0.02em]">
            {t('Apply smarter, not more.')}
          </h2>
          <ul className="mt-10 space-y-6">
            {points.map((p) => (
              <li key={p.title} className="flex gap-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10">
                  <p.icon className="size-5 text-[#6ee7b7]" strokeWidth={1.9} />
                </span>
                <span>
                  <span className="block font-semibold">{t(p.title)}</span>
                  <span className="mt-0.5 block text-sm text-white/70">{t(p.text)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/50">{t('Your keys, your data. AI runs on your own Groq or Gemini key.')}</p>
      </aside>

      <div className="flex flex-col px-6 py-10 sm:px-12">
        <div className="flex items-center justify-between">
          <Logo className="lg:hidden" />
          <LanguageSwitch className="ml-auto" />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
