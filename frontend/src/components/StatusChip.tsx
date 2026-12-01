import type { ApplicationStatus } from '@/lib/contracts';
import { useT } from '@/lib/i18n';
import { Badge, type Tone } from './ui/Badge';

/** Labels are English keys: render them with t(). */
export const statusMeta: Record<ApplicationStatus, { label: string; tone: Tone; dot: string }> = {
  saved: { label: 'Saved', tone: 'neutral', dot: 'bg-fg-3' },
  applied: { label: 'Applied', tone: 'info', dot: 'bg-info' },
  interview: { label: 'Interview', tone: 'warning', dot: 'bg-warning' },
  offer: { label: 'Offer', tone: 'success', dot: 'bg-success' },
  rejected: { label: 'Rejected', tone: 'danger', dot: 'bg-danger' },
};

export function StatusChip({ status }: { status: ApplicationStatus }) {
  const t = useT();
  const m = statusMeta[status];
  return (
    <Badge tone={m.tone}>
      <span className={`size-1.5 rounded-full ${m.dot}`} />
      {t(m.label)}
    </Badge>
  );
}
