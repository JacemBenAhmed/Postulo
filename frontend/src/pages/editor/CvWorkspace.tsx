import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import Editor, { DiffEditor, type OnMount } from '@monaco-editor/react';
import { toast } from 'sonner';
import {
  AlertCircle,
  Bold,
  Check,
  ChevronDown,
  Download,
  FileCode2,
  FilePlus2,
  FileText,
  FileUp,
  History,
  ImageIcon,
  Link2,
  MessagesSquare,
  TrendingUp,
  UserRound,
  LayoutTemplate,
  Loader2,
  Pencil,
  Play,
  ScrollText,
  SendHorizontal,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  templateOptionsSchema,
  type CountryId,
  type Cv,
  type CvEditResult,
  type LatexFontFix,
  type LatexProblem,
  type TemplateOptions,
} from '@/lib/contracts';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Field, Textarea } from '@/components/ui/Input';
import { Panel, PanelGroup, ResizeHandle } from '@/components/ui/Resizable';
import { PaneTabsList, PaneTabsTrigger, Tabs, TabsContent } from '@/components/ui/Tabs';
import { Tooltip } from '@/components/ui/Tooltip';
import { showAiError } from '@/lib/ai-errors';
import { api, apiBlob, ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { t as tt, useLocale, useT } from '@/lib/i18n';
import { editorFontReady, monaco } from '@/lib/monaco';
import { PdfViewer, type PdfPoint } from '@/components/PdfViewer';
import { modKey } from '@/lib/platform';
import { useConvertCv, useRestyleCv, useCreateCv, useCvAiEdit, useCvs, useDeleteCv, useLatexStatus, useProfileItems, useUpdateCv } from '@/lib/queries';
import { useQuery } from '@tanstack/react-query';
import { useUi } from '@/lib/ui-store';
import { ChangeTemplateDialog, readTemplateOptions } from './ChangeTemplateDialog';
import { CheckPanel } from './CheckPanel';
import { useImportTex } from './EditorPage';
import { PhotoDialog } from './PhotoDialog';
import { ShareDialog } from './ShareDialog';
import { ImportCvDialog } from '@/components/ImportCvDialog';
import { VersionsDialog } from './VersionsDialog';

type SaveState = 'saved' | 'saving' | 'unsaved' | 'error';
type CompileState =
  | { status: 'idle' }
  | { status: 'running' }
  | { status: 'ok'; ms: number }
  | { status: 'error'; message: string; problems: LatexProblem[]; log: string; code: string };

const slug = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'CV';

function useMonacoTheme() {
  const theme = useUi((s) => s.theme);
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(document.documentElement.dataset.theme === 'dark'));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, [theme]);
  return dark ? 'postulo-dark' : 'postulo-light';
}

function download(href: string, filename: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  a.click();
}

/** The template options of a CV (from its first line), completed with defaults. */
function templateOf(source: string, country: CountryId): TemplateOptions {
  const parsed = templateOptionsSchema.safeParse({ country, ...(readTemplateOptions(source) ?? {}) });
  return parsed.success ? parsed.data : templateOptionsSchema.parse({ country });
}

const EDITOR_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
  fontFamily: "'JetBrains Mono', ui-monospace, monospace",
  fontSize: 13.5,
  lineHeight: 22,
  minimap: { enabled: false },
  wordWrap: 'on',
  wrappingIndent: 'same',
  scrollBeyondLastLine: false,
  renderLineHighlight: 'line',
  padding: { top: 14, bottom: 14 },
  smoothScrolling: true,
  automaticLayout: true,
  tabSize: 2,
  fixedOverflowWidgets: true,
};

/* ========================================================================== */
export function CvWorkspace({ cv }: { cv: Cv }) {
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useMonacoTheme();
  const locale = useLocale((s) => s.locale);
  const { data: cvs } = useCvs();
  const { data: latex } = useLatexStatus();
  const update = useUpdateCv(cv.id);
  const create = useCreateCv();
  const del = useDeleteCv();
  const aiEdit = useCvAiEdit();
  const convert = useConvertCv();
  const restyle = useRestyleCv();
  const imp = useImportTex();

  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const sourceRef = useRef(cv.source);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pdfUrlRef = useRef<string | null>(null);

  const [title, setTitle] = useState(cv.title);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [compile, setCompile] = useState<CompileState>({ status: 'idle' });
  const [compileCount, setCompileCount] = useState(0);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfData, setPdfData] = useState<ArrayBuffer | null>(null);
  const [pages, setPages] = useState<number | null>(null);
  const [fixes, setFixes] = useState<LatexFontFix[]>([]);
  const compileIdRef = useRef<string | null>(null);
  const flashRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const [tab, setTab] = useState('preview');
  const [review, setReview] = useState<Review | null>(null);
  /** Accepted AI requests in this session: sent back so the AI keeps the conversation's context. */
  const [history, setHistory] = useState<{ instruction: string; changes: string[] }[]>([]);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { data: profileItems } = useProfileItems();
  const hasProfile = Boolean(profileItems?.length);
  const [instruction, setInstruction] = useState('');
  const navState = location.state as { jobDescription?: string; convertTo?: TemplateOptions } | null;
  const initialJob = navState?.jobDescription ?? '';
  const [tailorOpen, setTailorOpen] = useState(Boolean(initialJob));
  const [templateOpen, setTemplateOpen] = useState(Boolean(navState?.convertTo));
  // The dialog starts from the CV's current template (read when it opens), or the one picked on the Templates page.
  const [templateStart, setTemplateStart] = useState<TemplateOptions | null>(navState?.convertTo ?? null);
  // Postulo-format CVs (its macros) can switch template instantly, without AI.
  const isPostulo = (src: string) => /\\cvsection\{/.test(src) && /\\newcommand\{\\cventry\}/.test(src);
  const [instant, setInstant] = useState(() => isPostulo(cv.source));
  const openTemplate = () => {
    setTemplateStart(templateOf(sourceRef.current, country));
    setInstant(isPostulo(sourceRef.current));
    setTemplateOpen(true);
  };
  const [photoOpen, setPhotoOpen] = useState(false);
  const [country, setCountry] = useState<CountryId>(
    () => (readTemplateOptions(cv.source)?.country as CountryId | undefined) ?? (locale === 'fr' ? 'fr' : 'uk'),
  );

  /* ------------------------------------------------------------ save */
  const save = useCallback(async () => {
    clearTimeout(saveTimer.current);
    setSaveState('saving');
    try {
      await update.mutateAsync({ source: sourceRef.current });
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  }, [update]);

  const scheduleSave = useCallback(() => {
    setSaveState('unsaved');
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(save, 900);
  }, [save]);

  // Leaving the page (or closing the tab) with an unsaved edit: send it anyway.
  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = saveState === 'unsaved';
  }, [saveState]);
  useEffect(() => {
    const flush = () => {
      if (!dirtyRef.current) return;
      clearTimeout(saveTimer.current);
      void fetch(`/api/cvs/${cv.id}`, {
        method: 'PATCH',
        keepalive: true,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: sourceRef.current }),
      });
      dirtyRef.current = false;
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [cv.id]);

  /** Replaces the whole text as one undoable edit. */
  const replaceAll = (text: string) => {
    const ed = editorRef.current;
    const model = ed?.getModel();
    if (ed && model) {
      ed.pushUndoStop();
      ed.executeEdits('ai', [{ range: model.getFullModelRange(), text }]);
      ed.pushUndoStop();
    }
    sourceRef.current = text;
  };

  /* ------------------------------------------------------------ compile */
  const setMarkers = (problems: LatexProblem[]) => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    monaco.editor.setModelMarkers(
      model,
      'latex',
      problems
        .filter((p) => p.line)
        .map((p) => ({
          severity: monaco.MarkerSeverity.Error,
          message: p.message,
          startLineNumber: p.line!,
          endLineNumber: p.line!,
          startColumn: 1,
          endColumn: model.getLineMaxColumn(Math.min(p.line!, model.getLineCount())),
        })),
    );
  };

  const runCompile = useCallback(async () => {
    if (saveState !== 'saved') void save();
    setCompile({ status: 'running' });
    try {
      const { blob, headers } = await apiBlob('/latex/compile', { source: sourceRef.current, cvId: cv.id });
      compileIdRef.current = headers.get('X-Compile-Id') || null;
      try {
        setFixes(JSON.parse(decodeURIComponent(headers.get('X-Latex-Fixes') ?? '[]')) as LatexFontFix[]);
      } catch {
        setFixes([]);
      }
      setPdfData(await blob.arrayBuffer());
      const url = URL.createObjectURL(blob);
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
      pdfUrlRef.current = url;
      setPdfUrl(url);
      setMarkers([]);
      setCompile({ status: 'ok', ms: Number(headers.get('X-Compile-Ms') ?? 0) });
      setCompileCount((n) => n + 1);
      setTab((cur) => (cur === 'problems' || cur === 'log' ? 'preview' : cur));
    } catch (err) {
      const e = err instanceof ApiError ? err : new ApiError(0, 'internal', tt('Compile failed'));
      const d = (e.details ?? {}) as { problems?: LatexProblem[]; log?: string };
      setMarkers(d.problems ?? []);
      setCompile({ status: 'error', message: e.message, problems: d.problems ?? [], log: d.log ?? '', code: e.code });
      if (e.code === 'latex_error') setTab('problems');
    }
  }, [save, saveState, cv.id]);

  const compileRef = useRef(runCompile);
  useEffect(() => {
    compileRef.current = runCompile;
  }, [runCompile]);

  // First compile when the CV opens (if an engine is installed).
  const compiledOnce = useRef(false);
  useEffect(() => {
    if (latex?.engine && !compiledOnce.current) {
      compiledOnce.current = true;
      void compileRef.current();
    }
  }, [latex?.engine]);

  // Ctrl/⌘+S anywhere on the page compiles.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void compileRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(
    () => () => {
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
    },
    [],
  );

  const onMount: OnMount = (editor) => {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => void compileRef.current());
    // Re-measure once the real font has loaded, so the cursor sits exactly where you click.
    void editorFontReady.then(() => monaco.editor.remeasureFonts());
    editor.focus();
  };

  /** Moves the cursor to a line, scrolls it into view and briefly highlights it. */
  const goToLine = (line: number | null) => {
    const ed = editorRef.current;
    const model = ed?.getModel();
    if (!ed || !model || !line) return;
    const n = Math.min(line, model.getLineCount());
    ed.revealLineInCenter(n);
    ed.setPosition({ lineNumber: n, column: model.getLineFirstNonWhitespaceColumn(n) || 1 });
    flashRef.current?.clear();
    flashRef.current = ed.createDecorationsCollection([
      { range: new monaco.Range(n, 1, n, 1), options: { isWholeLine: true, className: 'postulo-line-flash' } },
    ]);
    setTimeout(() => flashRef.current?.clear(), 1600);
    ed.focus();
  };

  /** Click in the PDF → ask the server which line produced that spot (SyncTeX) → jump there. */
  const locateFromPdf = async (p: PdfPoint) => {
    if (!compileIdRef.current) return;
    try {
      const { line } = await api<{ line: number | null }>('/latex/synctex', {
        method: 'POST',
        json: { compileId: compileIdRef.current, page: p.page, x: p.x, y: p.y },
      });
      if (line) goToLine(line);
      else toast(t('No code at that spot'), { description: t('Click on some text in the PDF.') });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Could not find that spot in the code.'));
    }
  };

  /** Writes the compiler's font fixes into the source, so the .tex works the same everywhere. */
  const applyFixes = () => {
    let text = sourceRef.current;
    for (const f of fixes) text = text.replace(f.original, f.replacement);
    replaceAll(text);
    setFixes([]);
    void save();
    toast.success(t('Font fix written into your LaTeX'), { description: t('Press {key}+Z in the editor to undo.', { key: modKey }) });
  };

  /* ------------------------------------------------------------ AI */
  const askAi = (input: { instruction?: string; jobDescription?: string }) => {
    const original = sourceRef.current;
    aiEdit.mutate(
      { source: original, ...input, useProfile: true, history },
      {
        onSuccess: ({ result }) => {
          if (result.unchanged) {
            toast.info(t('The AI found nothing to change for that request.'));
            return;
          }
          setReview({
            original,
            result,
            kind: 'edit',
            jobDescription: input.jobDescription,
            instruction: input.instruction ?? (input.jobDescription ? t('Tailor to the job') : ''),
          });
          setTailorOpen(false);
          setInstruction('');
        },
        onError: (err) => showAiError(err, navigate),
      },
    );
  };

  const moveToTemplate = (options: TemplateOptions, translate: boolean, extra: string) => {
    const original = sourceRef.current;
    convert.mutate(
      { source: original, options, translate, instruction: extra || undefined },
      {
        onSuccess: ({ result }) => {
          setReview({ original, result, kind: 'convert' });
          setTemplateOpen(false);
          setCountry(options.country);
          if (options.photo) toast.info(t('This template shows a photo'), { description: t('Add yours with CV menu → Photo.') });
        },
        onError: (err) => showAiError(err, navigate),
      },
    );
  };

  const acceptReview = () => {
    if (!review) return;
    if (review.kind === 'edit' && review.instruction) {
      setHistory((h) => [...h.slice(-5), { instruction: review.instruction!.slice(0, 2000), changes: review.result.changes.slice(0, 10).map((c) => c.slice(0, 300)) }]);
    }
    replaceAll(review.result.latex);
    setReview(null);
    void save().then(() => compileRef.current());
    toast.success(t('AI changes applied'), { description: t('Press {key}+Z in the editor to undo.', { key: modKey }) });
  };

  /* ------------------------------------------------------------ title */
  const rename = () => {
    const next = prompt(t('Rename this CV'), title)?.trim();
    if (next && next !== title) {
      setTitle(next);
      update.mutate({ title: next });
    }
  };

  const problems = compile.status === 'error' ? compile.problems : [];

  return (
    <div className="flex h-full flex-col">
      {/* ---------------------------------------------------------- toolbar */}
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-surface px-3 sm:px-4">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex min-w-0 cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-2">
              <FileText className="size-4 shrink-0 text-brand" />
              <span className="truncate font-semibold">{title}</span>
              <ChevronDown className="size-4 shrink-0 text-fg-3" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-72">
            <DropdownMenuLabel>{t('Your CVs')}</DropdownMenuLabel>
            {cvs?.map((c) => (
              <DropdownMenuItem key={c.id} icon={c.kind === 'letter' ? <ScrollText /> : <FileText />} onSelect={() => navigate(`/editor/${c.id}`)}>
                <span className="flex-1 truncate">{c.title}</span>
                {c.id === cv.id && <Check className="!text-brand" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={<FilePlus2 />} onSelect={() => navigate('/templates')}>
              {t('New CV from a template…')}
            </DropdownMenuItem>
            <DropdownMenuItem
              icon={<FileCode2 />}
              onSelect={() =>
                create.mutate(
                  { title: `${title} (${t('copy')})`, source: sourceRef.current },
                  { onSuccess: ({ cv: n }) => navigate(`/editor/${n.id}`) },
                )
              }
            >
              {t('Duplicate this CV')}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<FileUp />} onSelect={() => setImportOpen(true)}>
              {t('Import my CV (PDF or Word)…')}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<FileCode2 />} onSelect={imp.open}>
              {t('Import .tex file…')}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<ImageIcon />} onSelect={() => setPhotoOpen(true)}>
              {t('Photo…')}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<History />} onSelect={() => setVersionsOpen(true)}>
              {t('Versions…')}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<Link2 />} onSelect={() => setShareOpen(true)}>
              {t('Share a link…')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={<Pencil />} onSelect={rename}>
              {t('Rename')}
            </DropdownMenuItem>
            <DropdownMenuItem
              icon={<Trash2 />}
              className="data-[highlighted]:text-danger"
              onSelect={() => {
                if (confirm(t('Delete "{title}"? This cannot be undone.', { title }))) {
                  del.mutate(cv.id, { onSuccess: () => navigate('/editor', { replace: true }) });
                }
              }}
            >
              {t('Delete')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {imp.input}

        <span className="hidden items-center gap-1.5 text-xs text-fg-3 sm:flex" aria-live="polite">
          {saveState === 'saving' && (
            <>
              <Loader2 className="size-3.5 animate-spin" /> {t('Saving…')}
            </>
          )}
          {saveState === 'saved' && (
            <>
              <Check className="size-3.5 text-success" /> {t('Saved')}
            </>
          )}
          {saveState === 'unsaved' && t('Editing…')}
          {saveState === 'error' && (
            <button onClick={save} className="cursor-pointer text-danger hover:underline">
              {t('Not saved. Retry')}
            </button>
          )}
        </span>

        <div className="ml-auto flex items-center gap-2">
          <Tooltip content={t('Change layout, country or language (AI)')}>
            <Button size="sm" onClick={openTemplate} disabled={Boolean(review)}>
              <LayoutTemplate /> <span className="hidden lg:inline">{t('Template')}</span>
            </Button>
          </Tooltip>
          <Button size="sm" variant="soft" onClick={() => setTailorOpen(true)} disabled={Boolean(review)}>
            <Wand2 /> <span className="hidden md:inline">{t('Tailor to a job')}</span>
          </Button>
          <Tooltip content={t('Compile to PDF')} shortcut={[modKey, 'S']}>
            <Button
              size="sm"
              variant="primary"
              onClick={() => void runCompile()}
              loading={compile.status === 'running'}
              disabled={!latex?.engine || Boolean(review)}
            >
              {compile.status !== 'running' && <Play />} {t('Compile')}
            </Button>
          </Tooltip>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" aria-label={t('Download')}>
                <Download /> <ChevronDown className="!size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem icon={<FileText />} disabled={!pdfUrl} onSelect={() => pdfUrl && download(pdfUrl, `${slug(title)}.pdf`)}>
                PDF {!pdfUrl && <span className="ml-auto text-xs text-fg-3">{t('compile first')}</span>}
              </DropdownMenuItem>
              <DropdownMenuItem
                icon={<FileCode2 />}
                onSelect={() => {
                  const url = URL.createObjectURL(new Blob([sourceRef.current], { type: 'text/x-tex' }));
                  download(url, `${slug(title)}.tex`);
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                {t('LaTeX source (.tex)')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* ---------------------------------------------------------- panes */}
      <PanelGroup direction="horizontal" autoSaveId="postulo-cv-editor" className="min-h-0 flex-1">
        <Panel defaultSize={55} minSize={30} className="flex flex-col bg-surface">
          {review && (
            <ReviewPane
              review={review}
              theme={theme}
              onAccept={acceptReview}
              onReject={() => {
                setReview(null);
                toast(t('AI suggestion discarded'));
              }}
            />
          )}
          {/* The editor stays mounted during review so its undo history survives. */}
          <div className={cn('flex min-h-0 flex-1 flex-col', review && 'hidden')}>
            <div className="min-h-0 flex-1">
              <Editor
                path={`cv-${cv.id}.tex`}
                defaultLanguage="latex"
                defaultValue={cv.source}
                theme={theme}
                options={EDITOR_OPTIONS}
                onMount={onMount}
                onChange={(v) => {
                  sourceRef.current = v ?? '';
                  scheduleSave();
                }}
                loading={<Loader2 className="size-5 animate-spin text-fg-3" />}
              />
            </div>
            <AiBar
              value={instruction}
              onChange={setInstruction}
              pending={aiEdit.isPending && !tailorOpen}
              onSubmit={() => instruction.trim() && askAi({ instruction: instruction.trim() })}
              turns={history.length}
              onResetTurns={() => setHistory([])}
              hasProfile={hasProfile}
            />
          </div>
        </Panel>
        <ResizeHandle />
        <Panel defaultSize={45} minSize={25} className="bg-surface">
          <Tabs value={tab} onValueChange={setTab} className="flex h-full flex-col">
            <PaneTabsList>
              <PaneTabsTrigger value="preview">
                <FileText /> {t('Preview')}
              </PaneTabsTrigger>
              <PaneTabsTrigger value="check">
                <ShieldCheck /> {t('Check')}
              </PaneTabsTrigger>
              <PaneTabsTrigger value="problems">
                <AlertCircle /> {t('Problems')}
                {problems.length > 0 && (
                  <Badge tone="danger" className="h-5 px-1.5">
                    {problems.length}
                  </Badge>
                )}
              </PaneTabsTrigger>
              <PaneTabsTrigger value="log">
                <Terminal /> {t('Log')}
              </PaneTabsTrigger>
              <span className="ml-auto hidden self-center text-xs text-fg-3 xl:inline">
                {compile.status === 'ok' && t('Compiled in {s} s', { s: (compile.ms / 1000).toFixed(1) })}
                {compile.status === 'ok' && pages ? ` · ${t('{n} page(s)', { n: pages })}` : ''}
                {compile.status === 'running' && t('Compiling…')}
              </span>
            </PaneTabsList>
            <TabsContent value="preview" className="relative min-h-0 flex-1 bg-surface-2">
              <Preview
                pdfData={pdfData}
                onLocate={review ? undefined : locateFromPdf}
                onPages={setPages}
                compile={compile}
                engineMissing={latex !== undefined && !latex.engine}
                onShowProblems={() => setTab('problems')}
                fixes={fixes}
                onApplyFixes={applyFixes}
                onDismissFixes={() => setFixes([])}
              />
            </TabsContent>
            <TabsContent value="check" className="min-h-0 flex-1 overflow-auto">
              <CheckPanel
                source={() => sourceRef.current}
                pdfData={pdfData}
                pages={pages}
                compileCount={compileCount}
                country={country}
                onCountry={setCountry}
                onGoToLine={goToLine}
              />
            </TabsContent>
            <TabsContent value="problems" className="min-h-0 flex-1 overflow-auto">
              <ProblemsList compile={compile} onGo={goToLine} />
            </TabsContent>
            <TabsContent value="log" className="min-h-0 flex-1 overflow-auto">
              <pre className="p-4 font-mono text-xs leading-5 whitespace-pre-wrap text-fg-2">
                {compile.status === 'error' && compile.log ? compile.log : t('The LaTeX log appears here when a compile fails.')}
              </pre>
            </TabsContent>
          </Tabs>
        </Panel>
      </PanelGroup>

      <TailorDialog
        open={tailorOpen}
        onOpenChange={setTailorOpen}
        initialJob={initialJob}
        pending={aiEdit.isPending}
        hasProfile={hasProfile}
        onSubmit={(jobDescription, extra) => askAi({ jobDescription, instruction: extra || undefined })}
      />
      {templateOpen && templateStart && (
        <ChangeTemplateDialog
          open={templateOpen}
          onOpenChange={setTemplateOpen}
          initial={templateStart}
          pending={convert.isPending}
          onSubmit={moveToTemplate}
          instant={instant}
          instantPending={restyle.isPending}
          onInstant={(options) => {
            const original = sourceRef.current;
            restyle.mutate(
              { source: original, options, translate: false },
              {
                onSuccess: ({ result }) => {
                  setReview({ original, result, kind: 'convert' });
                  setTemplateOpen(false);
                  setCountry(options.country);
                },
                onError: (err) => toast.error(err.message),
              },
            );
          }}
        />
      )}
      <PhotoDialog cvId={cv.id} open={photoOpen} onOpenChange={setPhotoOpen} onChanged={() => void compileRef.current()} />
      <VersionsDialog
        cvId={cv.id}
        open={versionsOpen}
        onOpenChange={setVersionsOpen}
        onRestore={(source, label) => {
          const original = sourceRef.current;
          if (source.trim() === original.trim()) {
            toast.info(t('This version is the same as your CV now.'));
            return;
          }
          setReview({
            original,
            kind: 'restore',
            result: { latex: source, changes: [t('Back to the version "{label}"', { label })], unchanged: false, provider: 'gemini', model: 'version' },
          });
        }}
      />
      <ShareDialog cvId={cv.id} open={shareOpen} onOpenChange={setShareOpen} />
      <ImportCvDialog open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}

/* ========================================================================== */
function AiBar({
  value,
  onChange,
  onSubmit,
  pending,
  turns,
  onResetTurns,
  hasProfile,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  pending: boolean;
  turns: number;
  onResetTurns: () => void;
  hasProfile: boolean;
}) {
  const t = useT();
  const examples = [
    t('Make it fit on one page'),
    t('Translate to French'),
    t('Stronger action verbs'),
    t('Add numbers to my bullets'),
    t('Emphasise backend work'),
  ];
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSubmit();
      }}
      className="border-t border-border bg-surface p-3"
    >
      <div className="flex items-center gap-2.5 rounded-xl border border-border bg-bg px-3.5 focus-within:border-brand focus-within:shadow-[var(--ring)]">
        <Sparkles className="size-[18px] shrink-0 text-brand" />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          disabled={pending}
          placeholder={turns ? t('Continue the conversation…') : t('Ask the AI to edit your CV…')}
          className="h-11 flex-1 bg-transparent text-sm outline-none placeholder:text-fg-3"
          aria-label={t('Instruction for the AI')}
        />
        <Button type="submit" size="sm" variant="primary" loading={pending} disabled={!value.trim()} aria-label={t('Send')}>
          {!pending && <SendHorizontal />}
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {(turns > 0 || hasProfile) && !pending && (
          <span className="mr-1 flex items-center gap-2 text-xs text-fg-3">
            {turns > 0 && (
              <span className="flex items-center gap-1">
                <MessagesSquare className="size-3.5" /> {t('Remembers {n} earlier request(s)', { n: turns })}
                <button type="button" onClick={onResetTurns} className="cursor-pointer text-brand hover:underline">
                  {t('New conversation')}
                </button>
              </span>
            )}
            {hasProfile && (
              <Tooltip content={t('The AI may bring in experiences, projects and skills from your master profile, never anything else.')}>
                <span className="flex items-center gap-1">
                  <UserRound className="size-3.5" /> {t('Uses your profile')}
                </span>
              </Tooltip>
            )}
          </span>
        )}
        {pending ? (
          <span className="text-xs text-fg-3">{t('The AI is editing your CV… (10–40 s)')}</span>
        ) : (
          examples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => onChange(ex)}
              className="cursor-pointer rounded-full bg-surface-2 px-2.5 py-1 text-xs text-fg-2 hover:bg-surface-3 hover:text-fg"
            >
              {ex}
            </button>
          ))
        )}
      </div>
    </form>
  );
}

/* ========================================================================== */
interface Review {
  original: string;
  result: CvEditResult;
  kind: 'edit' | 'convert' | 'restore';
  /** Set when tailoring to a job: the match score is shown before → after. */
  jobDescription?: string;
  /** What was asked (kept in the conversation once accepted). */
  instruction?: string;
}

/** Small string hash (FNV-1a) for query keys. */
const hash = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
};

/** Job-keyword match of the CV before and after the AI's change (deterministic, no AI). */
function useScoreDelta(review: Review) {
  return useQuery({
    queryKey: ['score-delta', hash(review.original), hash(review.result.latex), hash(review.jobDescription ?? '')],
    enabled: Boolean(review.jobDescription && review.jobDescription.length > 40),
    staleTime: Infinity,
    queryFn: async () => {
      const score = async (source: string) =>
        (await api<{ result: { ats: { score: number } | null } }>('/cvs/check', { method: 'POST', json: { source, country: 'eu', jobDescription: review.jobDescription } })).result.ats?.score ?? null;
      const [before, after] = await Promise.all([score(review.original), score(review.result.latex)]);
      return before === null || after === null ? null : { before, after };
    },
  });
}

function ReviewPane({
  review,
  theme,
  onAccept,
  onReject,
}: {
  review: Review;
  theme: string;
  onAccept: () => void;
  onReject: () => void;
}) {
  const t = useT();
  const { data: delta } = useScoreDelta(review);
  const fromProfile = /^from profile:\s*/i;
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border bg-brand-soft/60 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Sparkles className="size-4 text-brand" />
          <p className="font-semibold text-brand-ink">
            {review.kind === 'convert' ? t('Review your CV in the new template') : review.kind === 'restore' ? t('Review the restored version') : t("Review the AI's changes")}
          </p>
          {review.kind !== 'restore' && (
            <Badge tone="neutral" title={review.result.model}>
              {t('via {provider}', { provider: review.result.provider === 'groq' ? 'Groq' : 'Gemini' })}
            </Badge>
          )}
          {delta && (
            <Tooltip content={t('Share of the job\'s keywords your CV contains, before and after this change.')}>
              <Badge tone={delta.after > delta.before ? 'success' : delta.after < delta.before ? 'danger' : 'neutral'}>
                <TrendingUp /> {t('Match {before} → {after}', { before: delta.before, after: delta.after })}
              </Badge>
            </Tooltip>
          )}
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="ghost" onClick={onReject}>
              <X /> {t('Discard')}
            </Button>
            <Button size="sm" variant="primary" onClick={onAccept}>
              <Check /> {t('Accept changes')}
            </Button>
          </div>
        </div>
        <ul className="mt-2 space-y-0.5 pl-6 text-sm text-fg-2">
          {review.result.changes.map((c, i) => (
            <li key={i} className="list-disc">
              {fromProfile.test(c) ? (
                <>
                  <Badge tone="brand" className="mr-1.5 h-5">
                    <UserRound /> {t('From your profile')}
                  </Badge>
                  {c.replace(fromProfile, '')}
                </>
              ) : (
                c
              )}
            </li>
          ))}
        </ul>
        {review.kind === 'convert' && <p className="mt-2 text-xs text-fg-3">{t('Placeholders in [brackets] mark details this country expects: replace them or remove the line.')}</p>}
      </div>
      <p className="border-b border-border px-4 py-1.5 text-xs text-fg-3">
        {review.kind === 'restore' ? t('Left: your CV now · Right: the saved version') : t('Left: your CV now · Right: AI version')}
      </p>
      <div className="min-h-0 flex-1">
        <DiffEditor
          original={review.original}
          modified={review.result.latex}
          language="latex"
          theme={theme}
          options={{ ...EDITOR_OPTIONS, readOnly: true, renderSideBySide: true, originalEditable: false }}
        />
      </div>
    </div>
  );
}

/* ========================================================================== */
function Preview({
  pdfData,
  onLocate,
  onPages,
  compile,
  engineMissing,
  onShowProblems,
  fixes,
  onApplyFixes,
  onDismissFixes,
}: {
  pdfData: ArrayBuffer | null;
  onLocate?: (p: PdfPoint) => void;
  onPages: (n: number) => void;
  compile: CompileState;
  engineMissing: boolean;
  onShowProblems: () => void;
  fixes: LatexFontFix[];
  onApplyFixes: () => void;
  onDismissFixes: () => void;
}) {
  const t = useT();
  if (engineMissing) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-sm rounded-xl border border-border bg-surface p-5 text-sm shadow-card">
          <p className="font-semibold">{t('No LaTeX engine installed')}</p>
          <p className="mt-1.5 text-fg-2">{t('You can still edit and save. To compile to PDF, run this once in the project folder, then restart:')}</p>
          <pre className="mt-3 rounded-lg bg-surface-2 px-3 py-2 font-mono text-xs">npm run setup:latex</pre>
        </div>
      </div>
    );
  }
  return (
    <>
      {pdfData ? (
        <PdfViewer data={pdfData} onLocate={onLocate} onPages={onPages} />
      ) : (
        <div className="flex h-full items-center justify-center text-sm text-fg-3">
          {compile.status === 'running' ? (
            <span className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" /> {t('Compiling your CV… the very first time takes about a minute.')}
            </span>
          ) : (
            <span>{t('Press Compile ({key}+S) to see your PDF.', { key: modKey })}</span>
          )}
        </div>
      )}
      {compile.status === 'error' && (
        <div className="absolute inset-x-3 top-3 flex items-start gap-2.5 rounded-lg border border-danger/20 bg-danger-soft p-3 text-sm shadow-card">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-fg">{compile.code === 'latex_error' ? t('Your LaTeX has an error') : t('Compile failed')}</p>
            <p className="truncate text-fg-2">{compile.message}</p>
          </div>
          {compile.problems.length > 0 && (
            <Button size="sm" variant="secondary" onClick={onShowProblems}>
              <ScrollText /> {t('Show')}
            </Button>
          )}
        </div>
      )}
      {compile.status !== 'error' && fixes.length > 0 && (
        <div className="absolute inset-x-3 top-3 flex items-start gap-2.5 rounded-lg border border-info/20 bg-info-soft p-3 text-sm shadow-card">
          <Bold className="mt-0.5 size-4 shrink-0 text-info" />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-fg">{t('Bold text restored')}</p>
            <p className="text-fg-2">
              {fixes[0]!.kind === 'font_swap'
                ? t('{font} has no bold with the XeTeX engine, so everything came out regular. Postulo compiled it with an equivalent font that has bold (line {line}).', {
                    font: `\\usepackage{${fixes[0]!.font}}`,
                    line: fixes[0]!.line,
                  })
                : t('Your font had no bold in Unicode mode; Postulo compiled it in T1 encoding (line {line}).', { line: fixes[0]!.line })}
            </p>
          </div>
          <div className="flex shrink-0 gap-1">
            <Button size="sm" variant="secondary" onClick={onApplyFixes}>
              {t('Apply to my LaTeX')}
            </Button>
            <button onClick={onDismissFixes} className="cursor-pointer rounded-md p-1.5 text-fg-3 hover:bg-surface hover:text-fg" aria-label={t('Dismiss')}>
              <X className="size-4" />
            </button>
          </div>
        </div>
      )}
      {compile.status === 'running' && pdfData && (
        <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-surface-3">
          <div className="h-full w-2/5 bg-brand [animation:indeterminate_1.2s_ease-in-out_infinite]" />
        </div>
      )}
    </>
  );
}

function ProblemsList({ compile, onGo }: { compile: CompileState; onGo: (line: number | null) => void }) {
  const t = useT();
  if (compile.status !== 'error') {
    return <p className="p-5 text-sm text-fg-3">{compile.status === 'ok' ? t('No problems. Your CV compiled.') : t('No problems yet.')}</p>;
  }
  if (!compile.problems.length) return <p className="p-5 text-sm text-danger">{compile.message}</p>;
  return (
    <ul className="p-2">
      {compile.problems.map((p, i) => (
        <li key={i}>
          <button
            onClick={() => onGo(p.line)}
            className={cn('flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-surface-2', p.line && 'cursor-pointer')}
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" />
            <span className="flex-1">{p.message}</span>
            {p.line && <span className="tabular shrink-0 font-mono text-xs text-fg-3">{t('line {n}', { n: p.line })}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/* ========================================================================== */
function TailorDialog({
  open,
  onOpenChange,
  initialJob,
  pending,
  onSubmit,
  hasProfile,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initialJob: string;
  pending: boolean;
  onSubmit: (jobDescription: string, extra: string) => void;
  hasProfile: boolean;
}) {
  const navigate = useNavigate();
  const t = useT();
  const [job, setJob] = useState(initialJob);
  const [extra, setExtra] = useState('');
  return (
    <Dialog open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <DialogContent
        title={t('Tailor your CV to a job')}
        description={t(
          "Paste the job description. The AI rewrites your summary, reorders your experience and uses the job's wording, without inventing anything. You review every change before it's applied.",
        )}
        className="w-[min(640px,calc(100vw-32px))]"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (job.trim().length > 30) onSubmit(job.trim(), extra.trim());
          }}
        >
          <Field id="tailor-job" label={t('Job description')}>
            <Textarea
              id="tailor-job"
              value={job}
              onChange={(e) => setJob(e.target.value)}
              placeholder={t('Paste the full job posting…')}
              className="h-56 text-sm"
              autoFocus
            />
          </Field>
          <Field id="tailor-extra" label={t('Anything else?')} optional>
            <Textarea
              id="tailor-extra"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder={t('e.g. Keep it to one page. Write it in French.')}
              className="h-16 text-sm"
            />
          </Field>
          <p className="flex items-start gap-2 rounded-lg bg-surface-2 p-3 text-xs text-fg-2">
            <UserRound className="mt-0.5 size-3.5 shrink-0 text-brand" />
            {hasProfile ? (
              t('Your master profile is used: the AI can swap in a more relevant experience, project or skill you listed there.')
            ) : (
              <span>
                {t('Tip: fill in your master profile, and tailoring can bring in experiences and projects that are not on this CV.')}{' '}
                <button type="button" className="cursor-pointer text-brand hover:underline" onClick={() => navigate('/profile?tab=experience')}>
                  {t('Open my profile')}
                </button>
              </span>
            )}
          </p>
          <div className="flex items-center justify-end gap-2">
            {pending && <span className="mr-auto text-xs text-fg-3">{t('Tailoring… this takes 15–60 seconds.')}</span>}
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
              {t('Cancel')}
            </Button>
            <Button type="submit" variant="primary" loading={pending} disabled={job.trim().length <= 30}>
              <Wand2 /> {t('Tailor CV')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
