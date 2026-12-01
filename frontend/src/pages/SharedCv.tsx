import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { Download } from 'lucide-react';
import { PdfViewer } from '@/components/PdfViewer';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/Button';
import { useT } from '@/lib/i18n';

/** Public, read-only view of a shared CV (no login). */
export default function SharedCv() {
  const t = useT();
  const { token } = useParams();
  const [meta, setMeta] = useState<{ title: string; owner: string } | null>(null);
  const [pdf, setPdf] = useState<ArrayBuffer | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const m = await fetch(`/api/public/cv/${token}`);
      if (!m.ok) throw new Error(t('This link does not exist or was turned off by its owner.'));
      const info = (await m.json()) as { title: string; owner: string };
      if (!alive) return;
      setMeta(info);
      document.title = `${info.owner} · CV`;
      const p = await fetch(`/api/public/cv/${token}/pdf`);
      if (!p.ok) throw new Error(t('The CV could not be prepared. Try again later.'));
      const buf = await p.arrayBuffer();
      if (alive) setPdf(buf);
    })().catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [token, t]);

  return (
    <div className="flex h-full flex-col bg-surface-2">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-surface px-4">
        <span className="font-semibold">{meta ? meta.owner : ''}</span>
        <span className="text-sm text-fg-3">{meta ? 'CV' : ''}</span>
        {pdf && (
          <Button size="sm" className="ml-auto" asChild>
            <a href={`/api/public/cv/${token}/pdf`} download>
              <Download /> {t('Download PDF')}
            </a>
          </Button>
        )}
      </header>
      <div className="relative min-h-0 flex-1">
        {error ? (
          <p className="p-10 text-center text-fg-2">{error}</p>
        ) : pdf ? (
          <PdfViewer data={pdf} />
        ) : (
          <p className="p-10 text-center text-fg-3">{t('Loading the CV…')}</p>
        )}
      </div>
      <footer className="flex h-10 shrink-0 items-center justify-center border-t border-border bg-surface text-xs text-fg-3">
        <Logo className="scale-75" />
      </footer>
    </div>
  );
}
