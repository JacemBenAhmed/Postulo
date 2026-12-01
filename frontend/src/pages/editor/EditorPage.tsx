import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { FilePlus2, FileText, FileUp } from 'lucide-react';
import { toast } from 'sonner';
import { Card, EmptyState, Page } from '@/components/Page';
import { Button } from '@/components/ui/Button';
import { FullScreenLoader } from '@/layout/AppShell';
import { useCreateCv, useCv, useCvs } from '@/lib/queries';
import { CvWorkspace } from './CvWorkspace';
import { ImportCvDialog } from '@/components/ImportCvDialog';
import { t as tt, useT } from '@/lib/i18n';

/** Reads a .tex file chosen by the user and creates a CV from it. */
export function useImportTex() {
  const create = useCreateCv();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept=".tex,text/x-tex,text/plain"
      className="hidden"
      onChange={async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (file.size > 200_000) return toast.error(tt('That file is too large for a CV (max 200 KB).'));
        const source = await file.text();
        if (!source.includes('\\documentclass')) {
          toast.warning(tt('This file has no \\documentclass. It was imported, but may not compile on its own.'));
        }
        create.mutate(
          { title: file.name.replace(/\.tex$/i, ''), source },
          { onSuccess: ({ cv }) => navigate(`/editor/${cv.id}`) },
        );
      }}
    />
  );
  return { input, open: () => inputRef.current?.click(), isPending: create.isPending };
}

/** /editor → opens your most recent CV, or offers to create the first one. */
function EditorHome() {
  const t = useT();
  const { data: cvs, isLoading } = useCvs();
  const create = useCreateCv();
  const navigate = useNavigate();
  const imp = useImportTex();
  const [importOpen, setImportOpen] = useState(false);
  // Arriving from "New application" with a job description: keep it for the tailor dialog.
  const state = useLocation().state;

  if (isLoading) return <FullScreenLoader />;
  const firstCv = cvs?.find((c) => c.kind === 'cv') ?? cvs?.[0];
  if (firstCv) return <Navigate to={`/editor/${firstCv.id}`} replace state={state} />;

  return (
    <Page className="max-w-3xl">
      <Card>
        <EmptyState icon={<FileText />} title={t('Create your CV')}>
          {t('Pick the country you apply to: Postulo builds an ATS-friendly LaTeX CV that follows its rules. Or import the .tex file you already have. You can edit it, compile it to PDF, check it and let the AI tailor it to each job.')}
        </EmptyState>
        <div className="flex flex-col justify-center gap-3 pb-6 sm:flex-row">
          <Button
            variant="primary"
            size="lg"
            loading={create.isPending}
            onClick={() => navigate('/templates')}
          >
            <FilePlus2 /> {t('Choose a template')}
          </Button>
          <Button size="lg" onClick={() => setImportOpen(true)}>
            <FileUp /> {t('Import my CV (PDF or Word)')}
          </Button>
          <Button size="lg" variant="ghost" loading={imp.isPending} onClick={imp.open}>
            {t('Import .tex file')}
          </Button>
          {imp.input}
          <ImportCvDialog open={importOpen} onOpenChange={setImportOpen} />
        </div>
        <p className="pb-6 text-center text-sm text-fg-2">
          {t('Or')}{' '}
          <button
            className="cursor-pointer font-medium text-brand hover:underline"
            onClick={() => create.mutate({ title: t('My CV') }, { onSuccess: ({ cv }) => navigate(`/editor/${cv.id}`, { state }) })}
          >
            {t('start from the classic template')}
          </button>
        </p>
      </Card>
    </Page>
  );
}

function EditorById({ id }: { id: string }) {
  const { data: cv, isLoading, error } = useCv(id);
  const navigate = useNavigate();
  useEffect(() => {
    if (error) navigate('/editor', { replace: true });
  }, [error, navigate]);
  if (isLoading || !cv) return <FullScreenLoader />;
  // key: a fresh workspace (and Monaco model) per CV
  return <CvWorkspace key={cv.id} cv={cv} />;
}

export default function EditorPage() {
  const { id } = useParams();
  return id ? <EditorById id={id} /> : <EditorHome />;
}
