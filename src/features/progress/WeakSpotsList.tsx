import { Play } from 'lucide-react';
import type { WeakSpotItem, WeakSpotStatus } from '../../core/analytics/metrics';

interface WeakSpotsListProps {
  items: WeakSpotItem[];
  onPracticeTopic: (grammarNodeId: string) => void;
}

const STATUS_META: Readonly<Record<WeakSpotStatus, { label: string; className: string }>> = {
  critical: {
    label: 'Критично',
    className: 'bg-[var(--danger-soft)] text-[var(--danger-text)]',
  },
  needs_work: {
    label: 'Закрепить',
    className: 'bg-[var(--warning-soft)] text-[var(--warning-text)]',
  },
  solid: {
    label: 'Уверенно',
    className: 'bg-[var(--success-soft)] text-[var(--success-text)]',
  },
};

export function WeakSpotsList({ items, onPracticeTopic }: WeakSpotsListProps) {
  return (
    <section className="surface-card overflow-hidden rounded-2xl">
      <div className="border-b border-[var(--border-subtle)] px-4 py-3">
        <h3 className="text-sm font-bold text-[var(--text-primary)]">Карта слабых мест</h3>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          От самых проблемных тем к уверенным
        </p>
      </div>

      <div className="divide-y divide-[var(--border-subtle)]">
        {items.map((item) => {
          const badge = STATUS_META[item.status];
          return (
            <div key={item.grammarNodeId} className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="surface-subtle rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                    {item.cefr}
                  </span>
                  <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${badge.className}`}>
                    {badge.label}
                  </span>
                </div>
                <div className="mt-1 text-sm font-semibold leading-snug text-[var(--text-primary)]">
                  {item.title}
                </div>
                <div className="tabular-nums mt-0.5 flex flex-wrap gap-x-2.5 text-xs text-[var(--text-muted)]">
                  <span>{item.accuracyPct !== null ? `${item.accuracyPct}%` : '—'} точность</span>
                  <span>{item.lapses} срыв.</span>
                  <span>S: {item.stability} дн</span>
                </div>
              </div>
              <button
                type="button"
                disabled={item.drillIds.length === 0}
                onClick={() => onPracticeTopic(item.grammarNodeId)}
                className="pressable btn-accent inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold disabled:opacity-40"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Отработать
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
