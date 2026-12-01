import { useState } from 'react';
import { Info, Languages, Wand2, Zap } from 'lucide-react';
import type { TemplateOptions } from '@/lib/contracts';
import { TemplateControls, TemplatePreview } from '@/components/TemplateDesigner';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { useT } from '@/lib/i18n';
import { useCountries, useTemplateCatalog } from '@/lib/queries';

/** Postulo templates start with "% Postulo template: layout=…; country=…": read it back. */
export function readTemplateOptions(source: string): Partial<TemplateOptions> | null {
  const m = /^% Postulo template: (.+)$/m.exec(source);
  if (!m) return null;
  const out: Record<string, string | boolean> = {};
  for (const part of m[1]!.split(';')) {
    const [k, v] = part.split('=').map((x) => x.trim());
    if (k && v) out[k] = k === 'photo' ? v === 'on' : v;
  }
  return out as Partial<TemplateOptions>;
}

/**
 * Pick a new layout / country / language for the CV being edited; the AI moves the content into it.
 * The result opens in the diff review, like every AI change.
 */
export function ChangeTemplateDialog({
  open,
  onOpenChange,
  initial,
  pending,
  onSubmit,
  instant,
  instantPending,
  onInstant,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial: TemplateOptions;
  pending: boolean;
  onSubmit: (options: TemplateOptions, translate: boolean, instruction: string) => void;
  /** The CV already uses Postulo's macros: the switch can be instant, without AI. */
  instant: boolean;
  instantPending: boolean;
  onInstant: (options: TemplateOptions) => void;
}) {
  const t = useT();
  const { data: catalog } = useTemplateCatalog();
  const { data: countries } = useCountries();
  const [options, setOptions] = useState(initial);
  const [translate, setTranslate] = useState(false);
  const [instruction, setInstruction] = useState('');

  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent
        title={t('Change template or country')}
        description={t('The AI moves all your content into the new layout and adapts it to the country: section order, headings, dates, personal details. Nothing is invented; you review every change.')}
        className="top-[4%] max-h-[92vh] w-[min(1180px,calc(100vw-32px))]"
      >
        {catalog && countries ? (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
            <div className="space-y-5">
              <TemplateControls catalog={catalog} countries={countries} value={options} onChange={setOptions} />
              {instant ? (
                <div className="flex items-start gap-3 rounded-lg border border-brand-line bg-brand-soft/60 p-3 text-sm">
                  <Zap className="mt-0.5 size-4 shrink-0 text-brand" />
                  <div className="flex-1">
                    <p className="font-medium text-brand-ink">{t('Instant switch: your text stays exactly the same')}</p>
                    <p className="text-fg-2">
                      {t('Layout, font, colour, paper and photo change at once; headings follow the new language and sections follow the new country\'s order. No AI, nothing rewritten.')}
                    </p>
                    <Button className="mt-2.5" variant="primary" loading={instantPending} disabled={pending} onClick={() => onInstant(options)}>
                      {!instantPending && <Zap />} {t('Apply instantly')}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="flex items-start gap-2 rounded-lg bg-info-soft p-3 text-sm text-info">
                  <Info className="mt-0.5 size-4 shrink-0" />
                  {t('Your CV is not in a Postulo template yet, so the AI moves it once. After that, switching template is instant and keeps your text exactly.')}
                </p>
              )}
              <p className="text-xs font-medium text-fg-3">{instant ? t('Or rewrite with AI (translate the content, adapt it to the country):') : t('Move with AI:')}</p>
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 text-sm">
                <input type="checkbox" checked={translate} onChange={(e) => setTranslate(e.target.checked)} className="mt-0.5 size-4 accent-[var(--brand)]" />
                <span>
                  <span className="flex items-center gap-1.5 font-medium">
                    <Languages className="size-4 text-brand" /> {t('Also translate the content')}
                  </span>
                  <span className="text-fg-2">{t('Otherwise only headings and labels change language; your sentences stay as they are.')}</span>
                </span>
              </label>
              <Input value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder={t('Anything else? e.g. "keep it to one page"')} aria-label={t('Extra instruction')} />
              <div className="flex items-center justify-end gap-2">
                {pending && <span className="mr-auto text-xs text-fg-3">{t('Moving your CV… this takes 20–60 seconds.')}</span>}
                <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
                  {t('Cancel')}
                </Button>
                <Button variant={instant ? 'secondary' : 'primary'} loading={pending} disabled={instantPending} onClick={() => onSubmit(options, translate, instruction.trim())}>
                  {!pending && <Wand2 />} {t('Move my CV into this template')}
                </Button>
              </div>
            </div>
            <TemplatePreview options={options} className="h-[560px]" />
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
