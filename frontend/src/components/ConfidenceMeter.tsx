import { cn } from '@/lib/cn';

export function confidenceLevel(score: number) {
  if (score >= 7) return { label: 'High', text: 'text-success', bar: 'bg-success' };
  if (score >= 4) return { label: 'Medium', text: 'text-warning', bar: 'bg-warning' };
  return { label: 'Low', text: 'text-danger', bar: 'bg-danger' };
}

/** 0–10 confidence as ten small bars plus "7/10 · High". */
export function ConfidenceMeter({ score, compact }: { score: number; compact?: boolean }) {
  const lvl = confidenceLevel(score);
  return (
    <div
      className="flex items-center gap-2.5"
      role="meter"
      aria-label="Confidence"
      aria-valuenow={score}
      aria-valuemin={0}
      aria-valuemax={10}
    >
      <div className="flex items-end gap-[3px]">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={cn('w-[5px] rounded-full', i < score ? lvl.bar : 'bg-surface-3', compact ? 'h-3' : 'h-4')}
          />
        ))}
      </div>
      <span className="tabular text-sm whitespace-nowrap">
        <span className={cn('font-semibold', lvl.text)}>{score}</span>
        <span className="text-fg-3">/10</span>
        {!compact && <span className={cn('ml-1.5 text-xs font-medium', lvl.text)}>{lvl.label}</span>}
      </span>
    </div>
  );
}
