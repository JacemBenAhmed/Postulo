import { toast } from 'sonner';
import { PROVIDER_INFO } from '@/lib/contracts';
import { ApiError } from './api';
import { t } from './i18n';

/**
 * Shows an AI failure the same way everywhere: the server's message, plus a button
 * straight to the API keys settings when the key is the problem.
 */
export function showAiError(err: unknown, navigate: (to: string) => void) {
  if (!(err instanceof ApiError)) {
    toast.error(t('Something went wrong. Try again.'));
    return;
  }
  const title =
    err.code === 'ai_no_key'
      ? t('No API key yet')
      : err.code === 'ai_invalid_key'
        ? t('{provider} key rejected', { provider: err.provider ? PROVIDER_INFO[err.provider].name : 'AI' })
        : err.code === 'ai_rate_limited'
          ? t('Rate limit reached')
          : err.code === 'ai_quota_exceeded'
            ? t('Daily quota used up')
            : t('AI request failed');
  toast.error(title, {
    description: err.message,
    duration: err.isKeyProblem ? 10_000 : 6_000,
    action: err.isKeyProblem ? { label: t('Open API keys'), onClick: () => navigate('/settings/keys') } : undefined,
  });
}
