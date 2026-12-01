import { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ScanText } from 'lucide-react';
import { CopyButton } from '@/components/EmailComposer';
import { cn } from '@/lib/cn';
import { useT } from '@/lib/i18n';
import { atsTextIssues, pdfToText, type AtsTextIssue } from '@/lib/pdf-text';

const ICON: Record<AtsTextIssue['level'], React.ReactNode> = {
  error: <AlertCircle className="size-4 text-danger" />,
  warning: <AlertTriangle className="size-4 text-warning" />,
  ok: <CheckCircle2 className="size-4 text-success" />,
};

/**
 * "What an ATS reads": the text extracted from the compiled PDF, in the order a simple parser reads
 * it, with the problems that would cost the CV (garbled characters, columns read across, no email).
 */
export function AtsTextPreview({ pdfData, sections }: { pdfData: ArrayBuffer | null; sections: string[] }) {
  const t = useT();
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!pdfData) return;
    let alive = true;
    pdfToText(pdfData).then(
      (r) => alive && (setText(r.text), setFailed(false)),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [pdfData]);

  const issues = text !== null ? atsTextIssues(text, sections) : [];

  return (
    <section className="rounded-xl border border-border p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <ScanText className="size-4 text-brand" /> {t('What an ATS reads')}
      </h3>
      <p className="mt-0.5 mb-3 text-xs text-fg-3">{t('The plain text recruiting software extracts from your PDF, in the order it reads it.')}</p>
      {!pdfData ? (
        <p className="text-sm text-fg-3">{t('Compile your CV to see it.')}</p>
      ) : failed ? (
        <p className="text-sm text-danger">{t('Could not read the text of this PDF.')}</p>
      ) : text === null ? (
        <p className="text-sm text-fg-3">{t('Reading the PDF…')}</p>
      ) : (
        <>
          <ul className="space-y-1.5">
            {issues.map((i) => (
              <li key={i.title} className={cn('flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm', i.level === 'error' ? 'border-danger/25 bg-danger-soft/50' : 'border-border')}>
                <span className="mt-0.5 shrink-0">{ICON[i.level]}</span>
                <span className="min-w-0">
                  <span className="block font-medium">{t(i.title, i.vars)}</span>
                  <span className="block text-fg-2">{t(i.detail, i.vars)}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center gap-2">
            <button onClick={() => setOpen((o) => !o)} className="flex cursor-pointer items-center gap-1 text-xs text-fg-3 hover:text-fg" aria-expanded={open}>
              <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} /> {open ? t('Hide the extracted text') : t('Show the extracted text')}
            </button>
            {open && <CopyButton text={text} label={t('Copy')} />}
          </div>
          {open && <pre className="mt-2 max-h-96 overflow-auto rounded-lg bg-surface-2 p-3 font-mono text-xs leading-5 whitespace-pre-wrap text-fg-2">{text}</pre>}
        </>
      )}
    </section>
  );
}
