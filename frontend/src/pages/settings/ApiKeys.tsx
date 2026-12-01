import { useState, type FormEvent } from 'react';
import { UsageCard } from '@/components/UsageCard';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { CheckCircle2, ExternalLink, Eye, EyeOff, Lock, PartyPopper, RefreshCw, Trash2 } from 'lucide-react';
import { AI_PROVIDERS, PROVIDER_INFO, type AiProviderId, type ApiKeyInfo, type KeyStatus } from '@/lib/contracts';
import { Card } from '@/components/Page';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useDeleteKey, useKeys, useSaveKey, useTestKey } from '@/lib/queries';
import { tk, useT } from '@/lib/i18n';

const STATUS: Record<KeyStatus, { label: string; tone: Tone }> = {
  valid: { label: tk('Working'), tone: 'success' },
  unchecked: { label: tk('Not verified'), tone: 'neutral' },
  rate_limited: { label: tk('Rate limited'), tone: 'warning' },
  quota_exceeded: { label: tk('Quota used up'), tone: 'danger' },
  invalid: { label: tk('Rejected'), tone: 'danger' },
};

const ago = (iso: string | null) => {
  if (!iso) return 'never';
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
};

function KeyForm({ provider, onDone, replacing }: { provider: AiProviderId; onDone?: () => void; replacing?: boolean }) {
  const t = useT();
  const save = useSaveKey();
  const [value, setValue] = useState('');
  const [show, setShow] = useState(false);
  const info = PROVIDER_INFO[provider];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(
      { provider, key: value.trim() },
      {
        onSuccess: ({ key }) => {
          setValue('');
          if (key.status === 'valid') toast.success(`${info.name} key saved and working`);
          else toast.warning(`${info.name} key saved`, { description: key.statusMessage ?? undefined });
          onDone?.();
        },
      },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Input
            type={show ? 'text' : 'password'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={t('Paste your {provider} key (starts with {prefix}…)', { provider: info.name, prefix: info.keyPrefix })}
            autoComplete="off"
            spellCheck={false}
            className="pr-10 font-mono text-[13px]"
            aria-label={`${info.name} API key`}
            aria-invalid={Boolean(save.error)}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute top-2.5 right-3 cursor-pointer text-fg-3 hover:text-fg"
            aria-label={show ? t('Hide key') : t('Show key')}
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" loading={save.isPending} disabled={value.trim().length < 10}>
            {save.isPending ? t('Testing…') : replacing ? t('Replace') : t('Save & test')}
          </Button>
          {onDone && (
            <Button type="button" variant="ghost" onClick={onDone}>
              {t('Cancel')}
            </Button>
          )}
        </div>
      </div>
      {save.error && <p className="text-sm text-danger">{save.error.message}</p>}
    </form>
  );
}

function ProviderCard({ provider, saved }: { provider: AiProviderId; saved?: ApiKeyInfo }) {
  const t = useT();
  const info = PROVIDER_INFO[provider];
  const test = useTestKey();
  const remove = useDeleteKey();
  const [replacing, setReplacing] = useState(false);
  const status = saved ? STATUS[saved.status] : null;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-surface-2 text-base font-semibold text-fg-2">
            {info.name[0]}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold">{info.name}</h3>
              {status && <Badge tone={status.tone}>{t(status.label)}</Badge>}
            </div>
            <p className="text-sm text-fg-2">{info.usedFor}</p>
          </div>
        </div>
        <a
          href={info.keyUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline"
        >
          Get a free key <ExternalLink className="size-3.5" />
        </a>
      </div>

      <div className="mt-5">
        {!saved || replacing ? (
          <KeyForm provider={provider} replacing={replacing} onDone={replacing ? () => setReplacing(false) : undefined} />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-2 px-4 py-3">
              <div className="flex items-center gap-3">
                <Lock className="size-4 text-fg-3" />
                <span className="font-mono text-sm tracking-wider text-fg-2">
                  {info.keyPrefix}••••••••{saved.last4}
                </span>
                <span className="text-xs text-fg-3">checked {ago(saved.checkedAt)}</span>
              </div>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" loading={test.isPending} onClick={() => test.mutate(provider)}>
                  {!test.isPending && <RefreshCw />} Test
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setReplacing(true)}>
                  {t('Replace')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="hover:text-danger"
                  loading={remove.isPending}
                  onClick={() => {
                    if (confirm(t('Remove your {provider} key? AI features using it will stop.', { provider: info.name }))) remove.mutate(provider);
                  }}
                  aria-label={t('Remove {provider} key', { provider: info.name })}
                >
                  {!remove.isPending && <Trash2 />}
                </Button>
              </div>
            </div>
            {saved.statusMessage && saved.status !== 'valid' && (
              <p className={saved.status === 'rate_limited' ? 'text-sm text-warning' : 'text-sm text-danger'}>
                {saved.statusMessage}
              </p>
            )}
            {test.error && <p className="text-sm text-danger">{test.error.message}</p>}
          </div>
        )}
      </div>
    </Card>
  );
}

export default function ApiKeys() {
  const t = useT();
  const { data: keys, isLoading } = useKeys();
  const [params] = useSearchParams();
  const welcome = params.get('welcome') === '1' && !keys?.length;

  return (
    <div className="space-y-5">
      {welcome ? (
        <div className="flex gap-4 rounded-xl border border-brand-line bg-brand-soft p-5">
          <PartyPopper className="size-6 shrink-0 text-brand" />
          <div>
            <p className="font-semibold text-brand-ink">{t('Your account is ready. One last step: add a free AI key.')}</p>
            <p className="mt-1 text-sm text-brand-ink/80">
              {t('Postulo runs AI on your own key, so you control the cost (both have free tiers). Add at least one; adding both gives automatic fallback when one hits its limit.')}
            </p>
          </div>
        </div>
      ) : (
        <p className="text-sm text-fg-2">
          {t('AI features run on your own keys. Add at least one; with both, Postulo switches automatically when one hits its limit.')}
        </p>
      )}

      {isLoading ? (
        <div className="h-40 animate-pulse rounded-xl bg-surface-2" />
      ) : (
        AI_PROVIDERS.map((p) => <ProviderCard key={p} provider={p} saved={keys?.find((k) => k.provider === p)} />)
      )}

      <div className="flex gap-3 rounded-xl border border-border px-5 py-4 text-sm text-fg-2">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand" />
        <p>
          {t("Keys are tested before saving, then stored encrypted on the server. Only the last 4 characters are ever shown again. If a key stops working or hits its limit, you'll see a reminder at the top of every page.")}
        </p>
      </div>
      {Boolean(keys?.length) && <UsageCard />}
    </div>
  );
}
