import {
  Flame,
  Play,
  Clock,
  BookOpenCheck,
  Layers,
  ShieldAlert,
  Download,
  Check,
  Loader2,
  PenLine,
  ArrowRightLeft,
} from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { useAppStore } from '../../store/useAppStore';

export function TodayView() {
  const streak = useAppStore((s) => s.streak);
  const dueCardsCount = useAppStore((s) => s.dueCardsCount);
  const todayCompletedDrills = useAppStore((s) => s.todayCompletedDrills);
  const dailyGoal = useAppStore((s) => s.settings.dailyGoal);
  const grammarNodesCount = useAppStore((s) => s.catalog.grammarNodes.length);
  const lexemesCount = useAppStore((s) => s.catalog.lexemes.length);
  const drillsCount = useAppStore((s) => s.catalog.drills.length);
  const packRegistry = useAppStore((s) => s.packRegistry);
  const activePackIds = useAppStore((s) => s.activePackIds);
  const isSwitchingPacks = useAppStore((s) => s.isSwitchingPacks);
  const backupReminder = useAppStore((s) => s.backupReminder);
  const startSession = useAppStore((s) => s.startSession);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const openVerbsTrainer = useAppStore((s) => s.openVerbsTrainer);
  const openWriting = useAppStore((s) => s.openWriting);
  const togglePack = useAppStore((s) => s.togglePack);
  const exportBackup = useAppStore((s) => s.exportBackup);

  const goalRatio = Math.min(1, todayCompletedDrills / Math.max(1, dailyGoal));
  const goalReached = todayCompletedDrills >= dailyGoal;
  const sessionDrillLabel = Math.min(drillsCount, 10);

  return (
    <div className="space-y-4">
      {/* Backup reminder banner */}
      {backupReminder.shouldRemind && (
        <section className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--warning-border)] bg-[var(--warning-soft)] px-3.5 py-2.5 text-[var(--warning-text)]">
          <div className="flex min-w-0 items-center gap-2.5">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--warning)]" />
            <div className="min-w-0 text-xs">
              <div className="font-semibold leading-snug">
                {backupReminder.reason === 'never'
                  ? 'Сохрани первую резервную копию'
                  : `Бэкап не обновлялся ${backupReminder.daysSinceBackup ?? 7}+ дн.`}
              </div>
              <div className="text-[11px] opacity-85">Защита данных iOS Safari</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void exportBackup()}
            className="pressable inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-[var(--warning)] px-3.5 text-xs font-semibold text-white"
          >
            <Download className="h-3.5 w-3.5" />
            JSON
          </button>
        </section>
      )}

      {/* Calm editorial Hero */}
      <section className="surface-card rounded-3xl p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div>
              <h1 className="text-[26px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
                Сегодня
              </h1>
              <p className="mt-1 text-sm leading-snug text-[var(--text-secondary)]">
                {goalReached
                  ? 'Цель дня выполнена!'
                  : 'Разминка, правило, дрилл 5 типов и диалог'}
              </p>
            </div>
            <div className="surface-subtle inline-flex items-center gap-1.5 rounded-2xl px-3 py-1.5">
              <Flame className="h-4 w-4 text-[var(--accent)]" strokeWidth={2.2} />
              <span className="tabular-nums text-base font-bold leading-none text-[var(--text-primary)]">
                {streak}
              </span>
              <span className="text-xs font-medium leading-none text-[var(--text-muted)]">
                дн. подряд
              </span>
            </div>
          </div>

          <Mascot
            mood={goalReached ? 'celebrate' : 'idle'}
            size="lg"
            alt={goalReached ? 'Foxy празднует выполнение цели дня' : 'Лисичка Foxy'}
          />
        </div>

        {/* Daily goal bar (GPU scaleX) */}
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-secondary)]">Цель дня</span>
            <span className="tabular-nums font-semibold text-[var(--text-primary)]">
              {todayCompletedDrills} / {dailyGoal}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--surface-subtle)]">
            <div
              className="progress-fill h-full w-full rounded-full bg-[var(--accent)]"
              style={{ transform: `scaleX(${goalRatio})` }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={isSwitchingPacks || drillsCount === 0}
          onClick={() => startSession()}
          className="pressable btn-accent mt-5 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold disabled:opacity-55"
        >
          <Play className="h-4 w-4 fill-current" />
          Начать сессию ({sessionDrillLabel})
        </button>
      </section>

      {/* Compact status row */}
      <section className="surface-card grid grid-cols-2 divide-x divide-[var(--border-subtle)] rounded-2xl">
        <div className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
            К повтору
          </div>
          <div className="tabular-nums mt-1.5 text-2xl font-bold leading-none text-[var(--text-primary)]">
            {dueCardsCount}
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            {dueCardsCount > 0 ? 'готовы к разминке' : 'всё повторено'}
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            <Layers className="h-3.5 w-3.5 text-[var(--info)]" />
            В паках
          </div>
          <div className="tabular-nums mt-1.5 text-2xl font-bold leading-none text-[var(--text-primary)]">
            {drillsCount}
          </div>
          <p className="tabular-nums mt-1 text-xs text-[var(--text-secondary)]">
            {grammarNodesCount} тем • {lexemesCount} слов
          </p>
        </div>
      </section>

      {/* Quick launchers */}
      <section className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={openVerbsTrainer}
          className="pressable surface-card hover-lift flex min-h-22 flex-col items-start justify-between rounded-2xl p-3.5 text-left"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--info-soft)] text-[var(--info-text)]">
            <ArrowRightLeft className="h-4 w-4" />
          </span>
          <div className="mt-2.5">
            <div className="text-sm font-semibold leading-tight text-[var(--text-primary)]">
              Глаголы V1–V3
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)]">3 мин • 4 паттерна</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => openWriting()}
          className="pressable surface-card hover-lift flex min-h-22 flex-col items-start justify-between rounded-2xl p-3.5 text-left"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--success-soft)] text-[var(--success-text)]">
            <PenLine className="h-4 w-4" />
          </span>
          <div className="mt-2.5">
            <div className="text-sm font-semibold leading-tight text-[var(--text-primary)]">
              Свободное письмо
            </div>
            <div className="mt-0.5 text-xs text-[var(--text-muted)]">3–5 предложений</div>
          </div>
        </button>
      </section>

      {/* Content packs switcher (flattened with hairline dividers) */}
      <section className="surface-card overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Активные паки</h2>
          {isSwitchingPacks ? (
            <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
          ) : (
            <span className="tabular-nums text-xs text-[var(--text-muted)]">
              {activePackIds.length} из {packRegistry.length}
            </span>
          )}
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {packRegistry.map((pack) => {
            const active = activePackIds.includes(pack.packId);
            const isLastActive = active && activePackIds.length === 1;
            return (
              <button
                key={pack.packId}
                type="button"
                disabled={isSwitchingPacks || isLastActive}
                onClick={() => void togglePack(pack.packId)}
                className={`pressable flex min-h-14 w-full items-center justify-between gap-3 px-4 py-3 text-left disabled:opacity-75 ${
                  active ? 'bg-[var(--accent-soft)]/45' : 'bg-transparent hover:bg-[var(--surface-subtle)]/60'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {pack.title}
                    </span>
                    <span className="surface-subtle rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                      {pack.level}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                    {pack.topicsPreview.join(' • ')}
                  </p>
                </div>
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition-colors duration-150 ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface-card)]'
                  }`}
                >
                  {active && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Session roadmap */}
      <section className="surface-card rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Как строится сессия</h2>
          <button
            type="button"
            onClick={() => setActiveTab('grammar')}
            className="pressable inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-[var(--accent-soft-text)]"
          >
            <BookOpenCheck className="h-4 w-4" />
            Правила
          </button>
        </div>
        <ol className="mt-2 divide-y divide-[var(--border-subtle)] text-sm">
          {[
            { step: '1', title: 'FSRS-разминка', desc: 'Короткое повторение просроченных тем и слов' },
            { step: '2', title: 'Микро-правило', desc: 'Контраст двух конструкций на одном экране' },
            { step: '3', title: 'Активный дрилл', desc: 'Выбор, трансформация, сборка, ошибка, перевод' },
            { step: '4', title: 'Повтор в хвосте', desc: 'Промахи возвращаются до конца сессии' },
            { step: '5', title: 'Мини-диалог', desc: 'Закрепление в живой переписке' },
          ].map((item) => (
            <li key={item.step} className="flex items-center gap-3 py-2.5 first:pt-1 last:pb-0">
              <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--text-secondary)]">
                {item.step}
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold leading-tight text-[var(--text-primary)]">
                  {item.title}
                </div>
                <div className="mt-0.5 text-xs text-[var(--text-muted)]">{item.desc}</div>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
