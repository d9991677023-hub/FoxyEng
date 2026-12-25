import {
  CheckCircle2,
  XCircle,
  Lightbulb,
  X,
  ArrowRight,
  RotateCcw,
  Trophy,
} from 'lucide-react';
import type { DrillType } from '../../content/schemas';
import { GrammarRuleCard } from '../grammar/GrammarView';
import { useAppStore } from '../../store/useAppStore';
import { DiffPreview, DrillRenderer } from './DrillRenderers';

const STAGE_LABELS = {
  warmup: 'FSRS-разминка',
  micro_rule: 'Микро-правило',
  drill: 'Активный дрилл',
  retry: 'Повтор ошибки',
} as const;

const DRILL_TYPE_LABELS: Record<DrillType, string> = {
  contrast_cloze: 'Контрастный выбор',
  morph_drill: 'Трансформация',
  tile_builder: 'Сборка фразы',
  error_spotting: 'Поиск ошибки',
  micro_translate: 'Перевод RU → EN',
};

export function SessionView() {
  const session = useAppStore((s) => s.session);
  const revealHint = useAppStore((s) => s.revealHint);
  const submitDrillAnswer = useAppStore((s) => s.submitDrillAnswer);
  const nextSessionStep = useAppStore((s) => s.nextSessionStep);
  const exitSession = useAppStore((s) => s.exitSession);
  const startSession = useAppStore((s) => s.startSession);

  if (!session) return null;

  if (session.completed) {
    const totalAttempts = session.correctCount + session.mistakeCount;
    const accuracy =
      totalAttempts > 0 ? Math.round((session.correctCount / totalAttempts) * 100) : 100;

    return (
      <div className="flex min-h-[75dvh] flex-col items-center justify-center px-2 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-orange-100 text-orange-600 dark:bg-orange-950/70 dark:text-orange-400">
          <Trophy className="h-8 w-8" />
        </div>
        <h1 className="mt-4 text-2xl font-bold tracking-tight">Сессия завершена!</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          FSRS обновил интервалы по темам и глаголам.
        </p>

        <div className="mt-6 grid w-full grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {session.correctCount}
            </div>
            <div className="text-[11px] text-slate-500">верно</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xl font-bold text-rose-600 dark:text-rose-400">
              {session.mistakeCount}
            </div>
            <div className="text-[11px] text-slate-500">ошибок</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xl font-bold">{accuracy}%</div>
            <div className="text-[11px] text-slate-500">точность</div>
          </div>
        </div>

        <div className="mt-6 flex w-full flex-col gap-2.5">
          <button
            type="button"
            onClick={exitSession}
            className="min-h-12 w-full rounded-2xl bg-orange-500 font-bold text-white transition hover:bg-orange-600"
          >
            На главный экран
          </button>
          <button
            type="button"
            onClick={() => startSession()}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            <RotateCcw className="h-4 w-4" />
            Пройти ещё раз
          </button>
        </div>
      </div>
    );
  }

  const currentItem = session.items[session.currentIndex];
  if (!currentItem) return null;

  const progressPct = Math.round(((session.currentIndex + 1) / session.items.length) * 100);

  return (
    <div className="space-y-4">
      {/* Top session bar */}
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={exitSession}
          aria-label="Выйти из сессии"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="flex-1">
          <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span>{STAGE_LABELS[currentItem.stage]}</span>
            <span>
              {session.currentIndex + 1} / {session.items.length}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-orange-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </header>

      {/* Micro-rule stage */}
      {currentItem.stage === 'micro_rule' ? (
        <div className="space-y-4">
          <GrammarRuleCard node={currentItem.grammarNode} />
          <button
            type="button"
            onClick={() => void nextSessionStep()}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 font-bold text-white transition hover:bg-orange-600"
          >
            Понятно, к упражнениям
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                currentItem.stage === 'retry'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                  : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {DRILL_TYPE_LABELS[currentItem.drill.type]}
            </span>
            {currentItem.isRetry && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                Повтор из хвоста
              </span>
            )}
          </div>

          <h2 className="text-lg font-bold leading-snug">{currentItem.drill.promptRu}</h2>

          {currentItem.drill.hintRu && !session.lastResult && (
            <div>
              {session.hintVisible ? (
                <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{currentItem.drill.hintRu}</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={revealHint}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 hover:underline dark:text-amber-400"
                >
                  <Lightbulb className="h-3.5 w-3.5" />
                  Показать подсказку
                </button>
              )}
            </div>
          )}

          <DrillRenderer
            key={currentItem.uid}
            drill={currentItem.drill}
            disabled={Boolean(session.lastResult)}
            result={session.lastResult}
            onSubmit={(answer) => void submitDrillAnswer(answer)}
          />

          {session.lastResult && (
            <div
              className={`rounded-2xl border p-4 ${
                session.lastResult.isCorrect
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
              }`}
            >
              <div className="flex items-center gap-2 font-bold">
                {session.lastResult.isCorrect ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    Отлично!
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                    Есть ошибка — вернём в хвост очереди
                  </>
                )}
              </div>

              {!session.lastResult.isCorrect && (
                <div className="mt-2 text-xs">
                  <div className="opacity-75">Правильный ответ:</div>
                  <div className="mt-0.5 text-sm font-bold">
                    {session.lastResult.expectedDisplay}
                  </div>
                </div>
              )}

              {session.lastResult.diff && session.lastResult.diff.length > 0 && (
                <DiffPreview diff={session.lastResult.diff} />
              )}

              <p className="mt-2.5 text-xs leading-relaxed opacity-90">
                {session.lastResult.feedbackRu}
              </p>

              <button
                type="button"
                onClick={() => void nextSessionStep()}
                className={`mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl font-bold text-white transition ${
                  session.lastResult.isCorrect
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                Далее
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
