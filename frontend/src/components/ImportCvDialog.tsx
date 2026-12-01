import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { FileUp, Sparkles } from 'lucide-react';
import { templateOptionsSchema, type TemplateOptions } from '@/lib/contracts';
import { TemplateControls } from '@/components/TemplateDesigner';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Field, Input, Textarea } from '@/components/ui/Input';
import { showAiError } from '@/lib/ai-errors';
import { useLocale, useT } from '@/lib/i18n';
import { useCountries, useDocxText, useImportCv, useTemplateCatalog } from '@/lib/queries';

const readDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

/**
 * Bring an existing CV (PDF, Word or text) into Postulo: its text is read in the browser (PDF) or on
 * the server (Word), then the AI rebuilds it in a Postulo template, without changing any fact. With
 * an empty master profile, its experiences and skills are saved there too.
 */
export function ImportCvDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useT();
  const navigate = useNavigate();
  const locale = useLocale((s) => s.locale);
  const { data: catalog } = useTemplateCatalog();
  const { data: countries } = useCountries();
  const docx = useDocxText();
  const importCv = useImportCv();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [title, setTitle] = useState(t('My CV'));
  const [reading, setReading] = useState(false);
  const [fillProfile, setFillProfile] = useState(true);
  const [options, setOptions] = useState<TemplateOptions>(() => templateOptionsSchema.parse({ country: locale === 'fr' ? 'fr' : 'uk', language: locale === 'fr' ? 'fr' : 'en' }));

  const onFile = async (file: File) => {
    setTitle(file.name.replace(/\.[^.]+$/, ''));
    setReading(true);
    try {
      if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
        const { pdfToText } = await import('@/lib/pdf-text');
        setText((await pdfToText(await file.arrayBuffer())).text);
      } else if (/\.docx$/i.test(file.name)) {
        if (file.size > 10_000_000) throw new Error(t('That file is too large (max 10 MB).'));
        setText((await docx.mutateAsync(await readDataUrl(file))).text);
      } else if (/\.(txt|md)$/i.test(file.name) || file.type.startsWith('text/')) {
        setText(await file.text());
      } else {
        throw new Error(t('Choose a PDF, Word (.docx) or text file. For .doc, save it as .docx first.'));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('Could not read this file.'));
    } finally {
      setReading(false);
    }
  };

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <Dialog open={open} onOpenChange={(o) => !importCv.isPending && onOpenChange(o)}>
      <DialogContent
        title={t('Import my CV (PDF or Word)')}
        description={t('The AI rebuilds it in a Postulo template, keeping every fact. Then you can edit, check and tailor it like any other CV.')}
        className="w-[min(760px,calc(100vw-32px))]"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => fileRef.current?.click()} loading={reading}>
              {!reading && <FileUp />} {t('Choose a file')}
            </Button>
            <span className="text-xs text-fg-3">{t('PDF, Word (.docx) or text. Scanned images cannot be read.')}</span>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void onFile(f);
              }}
            />
          </div>
          <Field id="imp-cv-text" label={t('Text of your CV')} hint={words ? t('{n} words read. Fix anything that came out wrong.', { n: words }) : t('…or paste it here.')}>
            <Textarea id="imp-cv-text" value={text} onChange={(e) => setText(e.target.value)} className="h-40 font-mono text-xs" />
          </Field>
          <Field id="imp-cv-title" label={t('Name')}>
            <Input id="imp-cv-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          {catalog && countries && <TemplateControls catalog={catalog} countries={countries} value={options} onChange={setOptions} />}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-[var(--brand)]" checked={fillProfile} onChange={(e) => setFillProfile(e.target.checked)} />
            {t('Also fill my master profile with its experiences and skills (if it is empty)')}
          </label>
          <div className="flex justify-end gap-2">
            {importCv.isPending && <span className="mr-auto self-center text-xs text-fg-3">{t('Rebuilding your CV… (20–60 s)')}</span>}
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={importCv.isPending}>
              {t('Cancel')}
            </Button>
            <Button
              variant="primary"
              loading={importCv.isPending}
              disabled={text.trim().length < 80 || !title.trim()}
              onClick={() =>
                importCv.mutate(
                  { title: title.trim(), text: text.trim(), options, fillProfile },
                  {
                    onSuccess: ({ cv, profileItems }) => {
                      toast.success(t('CV imported'), { description: profileItems ? t('{n} entries added to your profile.', { n: profileItems }) : t('Review it, then compile.') });
                      onOpenChange(false);
                      navigate(`/editor/${cv.id}`);
                    },
                    onError: (e) => showAiError(e, navigate),
                  },
                )
              }
            >
              {!importCv.isPending && <Sparkles />} {t('Import')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
