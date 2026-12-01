import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AiProviderId,
  Application,
  ApplicationInput,
  ApplicationCheck,
  CheckResult,
  CountryRules,
  MatchScore,
  Task,
  TaskInput,
  CvCheckInput,
  CvCheckResult,
  CvConvertInput,
  CvReview,
  InterviewPrep,
  TemplateCatalog,
  TemplateOptions,
  DashboardStats,
  EmailExample,
  GenerateEmailInput,
  GeneratedEmail,
  JobAnalysis,
  Language,
  Profile,
  Cv,
  CvEditInput,
  CvEditResult,
  CvSummary,
  ApiKeyInfo,
  LoginInput,
  RegisterInput,
  ResearchRequest,
  ResearchResult,
  ResearchSummary,
  User,
  AiUsage,
  CvShare,
  CvSnapshot,
  DuplicateMatch,
  FetchedJob,
  GapDecision,
  GapReport,
  Insights,
  MockTurn,
  ProfileItem,
  ProfileItemInput,
} from '@/lib/contracts';
import { api, ApiError } from './api';
import { useRecoveryCodes } from './recovery-store';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Never retry auth or validation errors; retry network blips once.
      retry: (count, err) => !(err instanceof ApiError && err.status > 0 && err.status < 500) && count < 1,
    },
  },
});

export const qk = {
  me: ['me'] as const,
  keys: ['keys'] as const,
  research: ['research'] as const,
  researchItem: (id: string) => ['research', id] as const,
  cvs: ['cvs'] as const,
  cv: (id: string) => ['cvs', id] as const,
  latexStatus: ['latex-status'] as const,
};

/* ---------------------------------------------------------------- accounts */
export function useMe() {
  return useQuery({
    queryKey: qk.me,
    queryFn: async () => {
      try {
        return (await api<{ user: User }>('/auth/me')).user;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null; // logged out
        throw e;
      }
    },
    staleTime: Infinity,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => api<{ user: User }>('/auth/login', { method: 'POST', json: input }),
    onSuccess: ({ user }) => qc.setQueryData(qk.me, user),
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => api<{ user: User; recoveryCodes: string[] }>('/auth/register', { method: 'POST', json: input }),
    onSuccess: ({ user, recoveryCodes }) => {
      // Shown once, right after sign-up (see RecoveryCodesDialog in the app shell).
      useRecoveryCodes.getState().show(recoveryCodes);
      qc.setQueryData(qk.me, user);
    },
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST', json: {} }),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(qk.me, null);
    },
  });
}

export function useUpdateAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string }) => api<{ user: User }>('/account', { method: 'PATCH', json: input }),
    onSuccess: ({ user }) => qc.setQueryData(qk.me, user),
  });
}

/* ---------------------------------------------------------------- API keys */
export function useKeys() {
  return useQuery({
    queryKey: qk.keys,
    queryFn: async () => (await api<{ keys: ApiKeyInfo[] }>('/keys')).keys,
  });
}

export function useSaveKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ provider, key }: { provider: AiProviderId; key: string }) =>
      api<{ key: ApiKeyInfo }>(`/keys/${provider}`, { method: 'PUT', json: { key } }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

export function useTestKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (provider: AiProviderId) =>
      api<{ key: ApiKeyInfo }>(`/keys/${provider}/test`, { method: 'POST', json: {} }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

export function useDeleteKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (provider: AiProviderId) => api(`/keys/${provider}`, { method: 'DELETE' }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

/** Summary used by the reminder banner and the dashboard checklist. */
export function useKeyHealth() {
  const { data: keys, isLoading } = useKeys();
  const usable = (keys ?? []).filter((k) => k.status === 'valid' || k.status === 'unchecked' || k.status === 'rate_limited');
  const broken = (keys ?? []).filter((k) => k.status === 'invalid' || k.status === 'quota_exceeded');
  const limited = (keys ?? []).filter((k) => k.status === 'rate_limited');
  return { keys: keys ?? [], isLoading, hasUsable: usable.length > 0, broken, limited };
}

/* ---------------------------------------------------------------- research */
export function useResearchList() {
  return useQuery({
    queryKey: qk.research,
    queryFn: async () => (await api<{ items: ResearchSummary[] }>('/research')).items,
  });
}

export function useResearchItem(id: string | null) {
  return useQuery({
    queryKey: qk.researchItem(id ?? ''),
    queryFn: async () => (await api<{ result: ResearchResult }>(`/research/${id}`)).result,
    enabled: Boolean(id),
    staleTime: Infinity,
  });
}

export function useRunResearch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ResearchRequest & { force?: boolean }) =>
      api<{ result: ResearchResult; cached?: boolean }>('/research', { method: 'POST', json: input }),
    onSuccess: ({ result }) => {
      qc.setQueryData(qk.researchItem(result.id), result);
      qc.invalidateQueries({ queryKey: qk.research });
    },
    // AI calls update key statuses on the server: refresh the banner either way.
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

export function useDeleteResearch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/research/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.research }),
  });
}

/* ---------------------------------------------------------------- CVs */
export function useCvs() {
  return useQuery({
    queryKey: qk.cvs,
    queryFn: async () => (await api<{ items: CvSummary[] }>('/cvs')).items,
  });
}

export function useCv(id: string | undefined) {
  return useQuery({
    queryKey: qk.cv(id ?? ''),
    queryFn: async () => (await api<{ cv: Cv }>(`/cvs/${id}`)).cv,
    enabled: Boolean(id),
    staleTime: Infinity, // the editor owns the text once loaded
  });
}

export function useCreateCv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { title?: string; source?: string; templateId?: string; template?: TemplateOptions }) =>
      api<{ cv: Cv }>('/cvs', { method: 'POST', json: input }),
    onSuccess: ({ cv }) => {
      qc.setQueryData(qk.cv(cv.id), cv);
      qc.invalidateQueries({ queryKey: qk.cvs, exact: true });
    },
  });
}

export function useUpdateCv(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { title?: string; source?: string }) =>
      api<{ cv: { id: string; title: string; updatedAt: string } }>(`/cvs/${id}`, { method: 'PATCH', json: input }),
    onSuccess: ({ cv }, input) => {
      qc.setQueryData<Cv>(qk.cv(id), (old) => (old ? { ...old, ...input, updatedAt: cv.updatedAt } : old));
      if (input.title) qc.invalidateQueries({ queryKey: qk.cvs, exact: true });
    },
  });
}

export function useDeleteCv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/cvs/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.cvs, exact: true }),
  });
}

export function useLatexStatus() {
  return useQuery({
    queryKey: qk.latexStatus,
    queryFn: () => api<{ engine: 'tectonic' | 'pdflatex' | null }>('/latex/status'),
    staleTime: 60_000,
  });
}

export function useCvAiEdit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CvEditInput) => api<{ result: CvEditResult }>('/cvs/ai-edit', { method: 'POST', json: input }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

/* ---------------------------------------------------------------- applications */
export function useApplications() {
  return useQuery({
    queryKey: ['applications'],
    queryFn: async () => (await api<{ items: Application[] }>('/applications')).items,
  });
}

export function useApplication(id: string | undefined) {
  return useQuery({
    queryKey: ['applications', id],
    queryFn: async () => (await api<{ application: Application }>(`/applications/${id}`)).application,
    enabled: Boolean(id),
  });
}

export function useCreateApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<ApplicationInput>) =>
      api<{ application: Application }>('/applications', { method: 'POST', json: input }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['applications'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useUpdateApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<ApplicationInput> & { id: string }) =>
      api<{ application: Application }>(`/applications/${id}`, { method: 'PATCH', json: input }),
    onSuccess: ({ application }) => {
      qc.setQueryData(['applications', application.id], application);
      qc.invalidateQueries({ queryKey: ['applications'], exact: true });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useDeleteApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/applications/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['applications'] });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useStats() {
  return useQuery({ queryKey: ['stats'], queryFn: () => api<DashboardStats>('/stats') });
}

export function useAnalyzeJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobDescription: string) => api<{ analysis: JobAnalysis }>('/jobs/analyze', { method: 'POST', json: { jobDescription } }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

/* ---------------------------------------------------------------- profile & templates */
export function useProfile() {
  return useQuery({ queryKey: ['profile'], queryFn: async () => (await api<{ profile: Profile }>('/profile')).profile });
}

export function useSaveProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (profile: Profile) => api<{ profile: Profile }>('/profile', { method: 'PUT', json: profile }),
    onSuccess: ({ profile }) => {
      qc.setQueryData(['profile'], profile);
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useTemplateCatalog() {
  return useQuery({ queryKey: ['templates'], queryFn: () => api<TemplateCatalog>('/templates'), staleTime: Infinity });
}

export function useCountries() {
  return useQuery({
    queryKey: ['countries'],
    queryFn: async () => (await api<{ items: CountryRules[] }>('/countries')).items,
    staleTime: Infinity,
  });
}

/* ---------------------------------------------------------------- CV checks, convert, photo */
export function useCheckCv() {
  return useMutation({
    mutationFn: (input: CvCheckInput) => api<{ result: CvCheckResult }>('/cvs/check', { method: 'POST', json: input }),
  });
}

export function useReviewCv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { source: string; country: CvCheckInput['country']; jobDescription?: string; language: Language }) =>
      api<{ result: CvReview }>('/cvs/review', { method: 'POST', json: input }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

export function useConvertCv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CvConvertInput) => api<{ result: CvEditResult }>('/cvs/convert', { method: 'POST', json: input }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

/** Object URL of the CV's photo, or null. */
export function useCvPhoto(cvId: string) {
  return useQuery({
    queryKey: ['cv-photo', cvId],
    queryFn: async () => {
      const res = await fetch(`/api/cvs/${cvId}/photo`, { credentials: 'same-origin' });
      return res.ok ? URL.createObjectURL(await res.blob()) : null;
    },
    staleTime: Infinity,
  });
}

export function useSetCvPhoto(cvId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dataUrl: string | null) =>
      dataUrl ? api(`/cvs/${cvId}/photo`, { method: 'PUT', json: { dataUrl } }) : api(`/cvs/${cvId}/photo`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cv-photo', cvId] }),
  });
}

export function useInterviewPrep() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, language }: { id: string; language: Language }) =>
      api<{ result: InterviewPrep }>(`/applications/${id}/interview-prep`, { method: 'POST', json: { language } }),
    onSuccess: ({ result }, { id }) => qc.setQueryData(['interview-prep', id], result),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

/* ---------------------------------------------------------------- emails */
export function useEmailExamples() {
  return useQuery({
    queryKey: ['email-examples'],
    queryFn: async () => (await api<{ items: EmailExample[] }>('/email-examples')).items,
  });
}

export function useCreateEmailExample() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; language: Language; body: string }) =>
      api<{ example: EmailExample }>('/email-examples', { method: 'POST', json: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['email-examples'] }),
  });
}

export function useDeleteEmailExample() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/email-examples/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['email-examples'] }),
  });
}

export function useEmails(applicationId?: string) {
  return useQuery({
    queryKey: ['emails', applicationId ?? 'all'],
    queryFn: async () =>
      (await api<{ items: GeneratedEmail[] }>(`/emails${applicationId ? `?applicationId=${applicationId}` : ''}`)).items,
  });
}

export function useGenerateEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<GenerateEmailInput> & { language: Language }) =>
      api<{ email: GeneratedEmail }>('/emails/generate', { method: 'POST', json: input }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['emails'] });
      qc.invalidateQueries({ queryKey: qk.keys });
    },
  });
}

/* ---------------------------------------------------------------- match score */
export function useMatch(applicationId: string | undefined) {
  return useQuery({
    queryKey: ['match', applicationId],
    queryFn: async () => (await api<{ match: MatchScore | null }>(`/applications/${applicationId}/match`)).match,
    enabled: Boolean(applicationId),
  });
}

/** applicationId → score, for lists. */
export function useMatchScores() {
  return useQuery({
    queryKey: ['match-scores'],
    queryFn: async () => {
      const { items } = await api<{ items: Omit<MatchScore, 'keywords'>[] }>('/applications/match-scores');
      return new Map(items.map((m) => [m.applicationId, m]));
    },
  });
}

/* ---------------------------------------------------------------- agenda */
const invalidateAgenda = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: ['tasks'] });
  qc.invalidateQueries({ queryKey: ['checks'] });
  qc.invalidateQueries({ queryKey: ['applications'] });
  qc.invalidateQueries({ queryKey: ['stats'] });
};

export function useTasks(range?: { from: string; to: string }) {
  return useQuery({
    queryKey: ['tasks', range?.from ?? 'open', range?.to ?? ''],
    queryFn: async () => (await api<{ items: Task[] }>(`/tasks${range ? `?from=${range.from}&to=${range.to}` : ''}`)).items,
  });
}

export function useSaveTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<TaskInput> & { id?: string; done?: boolean }) =>
      id
        ? api<{ task: Task }>(`/tasks/${id}`, { method: 'PATCH', json: input })
        : api<{ task: Task }>('/tasks', { method: 'POST', json: input }),
    onSuccess: () => invalidateAgenda(qc),
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateAgenda(qc),
  });
}

export function useChecks(range: { from: string; to: string }) {
  return useQuery({
    queryKey: ['checks', range.from, range.to],
    queryFn: async () => (await api<{ items: ApplicationCheck[] }>(`/checks?from=${range.from}&to=${range.to}`)).items,
  });
}

export function useCheckApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; result: CheckResult; nextInDays?: number; date?: string }) =>
      api<{ application: Application }>(`/applications/${id}/check`, { method: 'POST', json: input }),
    onSuccess: () => invalidateAgenda(qc),
  });
}

export function useRestyleCv() {
  return useMutation({
    mutationFn: (input: CvConvertInput) => api<{ result: CvEditResult }>('/cvs/restyle', { method: 'POST', json: input }),
  });
}

/* ---------------------------------------------------------------- account recovery & data */
export function useRecover() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; code: string; password: string }) =>
      api<{ user: User; codesLeft: number }>('/auth/recover', { method: 'POST', json: input }),
    onSuccess: ({ user }) => qc.setQueryData(qk.me, user),
  });
}

export function useRecoveryCodesLeft() {
  return useQuery({ queryKey: ['recovery-codes'], queryFn: async () => (await api<{ left: number }>('/account/recovery-codes')).left });
}

export function useRegenerateCodes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => api<{ recoveryCodes: string[] }>('/account/recovery-codes', { method: 'POST', json: { password } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['recovery-codes'] }),
  });
}

export function useChangePassword() {
  return useMutation({ mutationFn: (input: { current: string; password: string }) => api('/account/password', { method: 'POST', json: input }) });
}

export function useDeleteAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (password: string) => api('/account', { method: 'DELETE', json: { password } }),
    onSuccess: () => {
      qc.clear();
      qc.setQueryData(qk.me, null);
    },
  });
}

/* ---------------------------------------------------------------- master profile */
export function useProfileItems() {
  return useQuery({ queryKey: ['profile-items'], queryFn: async () => (await api<{ items: ProfileItem[] }>('/profile/items')).items });
}

const invalidateProfileItems = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: ['profile-items'] });
  qc.invalidateQueries({ queryKey: ['gaps'] });
};

export function useSaveProfileItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: Partial<ProfileItemInput> & { id?: string }) =>
      id
        ? api<{ item: ProfileItem }>(`/profile/items/${id}`, { method: 'PATCH', json: input })
        : api<{ item: ProfileItem }>('/profile/items', { method: 'POST', json: input }),
    onSuccess: () => invalidateProfileItems(qc),
  });
}

export function useDeleteProfileItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/profile/items/${id}`, { method: 'DELETE' }),
    onSuccess: () => invalidateProfileItems(qc),
  });
}

export function useReorderProfileItems() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api<{ items: ProfileItem[] }>('/profile/items/reorder', { method: 'POST', json: { ids } }),
    onSuccess: ({ items }) => qc.setQueryData(['profile-items'], items),
  });
}

export function useImportProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { cvId?: string; text?: string }) => api<{ items: ProfileItemInput[] }>('/profile/import', { method: 'POST', json: input }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

export function useBulkSaveProfileItems() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { items: ProfileItemInput[]; replace?: boolean }) => api<{ items: ProfileItem[] }>('/profile/items/bulk', { method: 'POST', json: input }),
    onSuccess: () => invalidateProfileItems(qc),
  });
}

/* ---------------------------------------------------------------- gap report */
export function useGaps(applicationId: string | undefined) {
  return useQuery({
    queryKey: ['gaps', applicationId],
    queryFn: async () => (await api<{ report: GapReport | null }>(`/applications/${applicationId}/gaps`)).report,
    enabled: Boolean(applicationId),
  });
}

export function useDecideGap() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { term: string; decision: GapDecision | null }) => api('/gaps/decision', { method: 'POST', json: input }),
    onSuccess: () => invalidateProfileItems(qc),
  });
}

/* ---------------------------------------------------------------- snapshots & shares */
export function useCvSnapshots(cvId: string | undefined) {
  return useQuery({
    queryKey: ['snapshots', 'cv', cvId],
    queryFn: async () => (await api<{ items: CvSnapshot[] }>(`/cvs/${cvId}/snapshots`)).items,
    enabled: Boolean(cvId),
  });
}

export function useApplicationSnapshots(applicationId: string | undefined) {
  return useQuery({
    queryKey: ['snapshots', 'application', applicationId],
    queryFn: async () => (await api<{ items: CvSnapshot[] }>(`/applications/${applicationId}/snapshots`)).items,
    enabled: Boolean(applicationId),
  });
}

export function useCreateSnapshot(cvId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { note?: string }) => api<{ snapshot: CvSnapshot }>(`/cvs/${cvId}/snapshots`, { method: 'POST', json: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['snapshots'] }),
  });
}

export function useDeleteSnapshot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/snapshots/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['snapshots'] }),
  });
}

export const fetchSnapshot = (id: string) => api<{ snapshot: CvSnapshot & { source: string } }>(`/snapshots/${id}`);

export function useCvShares(cvId: string | undefined) {
  return useQuery({
    queryKey: ['shares', cvId],
    queryFn: async () => (await api<{ items: CvShare[] }>(`/cvs/${cvId}/shares`)).items,
    enabled: Boolean(cvId),
  });
}

export function useCreateShare(cvId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ share: CvShare }>(`/cvs/${cvId}/shares`, { method: 'POST', json: {} }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shares', cvId] }),
  });
}

export function useRevokeShare(cvId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (token: string) => api(`/shares/${token}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['shares', cvId] }),
  });
}

/* ---------------------------------------------------------------- imports */
export function useFetchJob() {
  return useMutation({ mutationFn: (url: string) => api<{ job: FetchedJob }>('/jobs/fetch', { method: 'POST', json: { url } }) });
}

export function useDocxText() {
  return useMutation({ mutationFn: (dataUrl: string) => api<{ text: string }>('/import/docx', { method: 'POST', json: { dataUrl } }) });
}

export function useImportCv() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { title: string; text: string; options: TemplateOptions; fillProfile: boolean }) =>
      api<{ cv: Cv; changes: string[]; profileItems: number }>('/cvs/import', { method: 'POST', json: input }),
    onSuccess: ({ cv }) => {
      qc.setQueryData(qk.cv(cv.id), cv);
      qc.invalidateQueries({ queryKey: qk.cvs, exact: true });
      qc.invalidateQueries({ queryKey: ['profile-items'] });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

export function useDuplicates(input: { company: string; role: string; url?: string; exclude?: string }) {
  const params = new URLSearchParams({ company: input.company, role: input.role, url: input.url ?? '', ...(input.exclude ? { exclude: input.exclude } : {}) });
  return useQuery({
    queryKey: ['duplicates', params.toString()],
    queryFn: async () => (await api<{ items: DuplicateMatch[] }>(`/applications/duplicates?${params}`)).items,
    enabled: input.company.trim().length >= 2 || Boolean(input.url),
    staleTime: 10_000,
  });
}

/* ---------------------------------------------------------------- applications: extras */
export function useFollowUpSent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<{ application: Application }>(`/applications/${id}/follow-up-sent`, { method: 'POST', json: {} }),
    onSuccess: ({ application }) => {
      qc.setQueryData(['applications', application.id], application);
      qc.invalidateQueries({ queryKey: ['applications'], exact: true });
      qc.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useCoverLetter() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; instructions?: string }) =>
      api<{ cv: Cv }>(`/applications/${id}/cover-letter`, { method: 'POST', json: input }),
    onSuccess: ({ cv }) => {
      qc.setQueryData(qk.cv(cv.id), cv);
      qc.invalidateQueries({ queryKey: qk.cvs, exact: true });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

export function useSavedInterviewPrep(id: string | undefined) {
  return useQuery({
    queryKey: ['interview-prep', id],
    queryFn: async () => (await api<{ result: InterviewPrep | null }>(`/applications/${id}/interview-prep`)).result,
    enabled: Boolean(id),
  });
}

export function useMockInterview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: { id: string; language: Language; history: { question: string; answer: string }[]; finish?: boolean }) =>
      api<{ result: MockTurn }>(`/applications/${id}/mock-interview`, { method: 'POST', json: input }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.keys }),
  });
}

export function useInsights() {
  return useQuery({ queryKey: ['insights'], queryFn: () => api<Insights>('/insights') });
}

/* ---------------------------------------------------------------- usage & calendar */
export function useAiUsage() {
  return useQuery({ queryKey: ['usage'], queryFn: () => api<AiUsage>('/usage') });
}

export function useCalendarFeed(enabled: boolean) {
  return useQuery({ queryKey: ['calendar-feed'], queryFn: () => api<{ url: string }>('/calendar'), enabled, staleTime: Infinity });
}

export function useRotateCalendarFeed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ url: string }>('/calendar/rotate', { method: 'POST', json: {} }),
    onSuccess: (data) => qc.setQueryData(['calendar-feed'], data),
  });
}
