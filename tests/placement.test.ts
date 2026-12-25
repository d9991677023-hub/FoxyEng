import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadAllPacks } from '../src/content/loader';
import { PACK_REGISTRY } from '../src/content/registry';
import { exportDatabaseBackup, importDatabaseBackup } from '../src/core/db/backup';
import { db, getAppSettings, saveAppSettings } from '../src/core/db/database';
import {
  buildSelfAssessmentSummary,
  evaluatePlacement,
  getNextPlacementStep,
  MAX_RECOMMENDED_PACKS,
  SELF_ASSESSMENT_PRESETS,
  shouldPromptInitialOnboarding,
  type PlacementAnswer,
} from '../src/core/placement/evaluator';
import {
  formatPlacementSentence,
  PLACEMENT_QUESTIONS,
  type PlacementQuestion,
} from '../src/core/placement/questions';

function answerFor(q: PlacementQuestion, outcome: 'correct' | 'wrong' | 'idk'): PlacementAnswer {
  if (outcome === 'idk') {
    return { questionId: q.id, selectedOptionId: null };
  }
  const opt = q.options.find((o) => (outcome === 'correct' ? o.isCorrect : !o.isCorrect))!;
  return { questionId: q.id, selectedOptionId: opt.id };
}

describe('adaptive placement diagnostic, self-assessment presets, and persistence', () => {
  beforeEach(async () => {
    await db.settings.clear();
    await db.cards.clear();
    await db.reviewLogs.clear();
    await db.dailyStats.clear();
    await db.writingEntries.clear();
  });

  it('validates all 12 placement questions and self-assessment presets against real packs and grammar nodes', async () => {
    const catalog = await loadAllPacks();
    const packIds = new Set(PACK_REGISTRY.map((p) => p.packId));

    expect(PLACEMENT_QUESTIONS.length).toBe(12);
    expect(PLACEMENT_QUESTIONS.filter((q) => q.tier === 'A2').length).toBe(4);
    expect(PLACEMENT_QUESTIONS.filter((q) => q.tier === 'B1').length).toBe(4);
    expect(PLACEMENT_QUESTIONS.filter((q) => q.tier === 'B2').length).toBe(4);

    const seenIds = new Set<string>();
    for (const q of PLACEMENT_QUESTIONS) {
      expect(seenIds.has(q.id)).toBe(false);
      seenIds.add(q.id);
      expect(packIds.has(q.packId), `Unknown packId ${q.packId} in ${q.id}`).toBe(true);
      expect(
        catalog.grammarById.has(q.grammarNodeId),
        `Unknown grammarNodeId ${q.grammarNodeId} in ${q.id}`
      ).toBe(true);
      expect(q.options.filter((o) => o.isCorrect).length).toBe(1);
      expect(q.explanationRu.length).toBeGreaterThan(15);
      expect(formatPlacementSentence(q, '___')).toContain('___');
    }

    for (const preset of SELF_ASSESSMENT_PRESETS) {
      for (const pid of preset.packIds) {
        expect(packIds.has(pid), `Preset ${preset.id} has unknown pack ${pid}`).toBe(true);
      }
      expect(catalog.grammarById.has(preset.primaryGrammarNodeId)).toBe(true);
    }
  });

  it('stops early right after A2 when A2 score is below 2/4 and builds A2 starter plan with mistake details', () => {
    const a2Questions = PLACEMENT_QUESTIONS.filter((q) => q.tier === 'A2');
    const answers: PlacementAnswer[] = [
      answerFor(a2Questions[0]!, 'correct'),
      answerFor(a2Questions[1]!, 'wrong'),
      answerFor(a2Questions[2]!, 'idk'),
      answerFor(a2Questions[3]!, 'idk'),
    ];

    const step = getNextPlacementStep(answers);
    expect(step.done).toBe(true);
    expect(step.stoppedEarlyAt).toBe('A2');
    expect(step.nextQuestion).toBeNull();

    const evalRes = evaluatePlacement(answers, new Date('2026-12-25T12:00:00.000Z'));
    expect(evalRes.recommendedLevel).toBe('A2');
    expect(evalRes.stoppedEarlyAt).toBe('A2');
    expect(evalRes.earlyStopReasonRu).toBeTruthy();
    expect(evalRes.totalAnswered).toBe(4);
    expect(evalRes.totalCorrect).toBe(1);
    expect(evalRes.tierScores.B1.skipped).toBe(true);
    expect(evalRes.tierScores.B2.skipped).toBe(true);
    expect(evalRes.mistakes.length).toBe(3);
    expect(evalRes.mistakes[0]?.userAnswerText).not.toBeNull();
    expect(evalRes.mistakes[1]?.userAnswerText).toBeNull(); // "Не знаю"
    expect(evalRes.recommendedPackIds.length).toBeLessThanOrEqual(MAX_RECOMMENDED_PACKS);
    expect(evalRes.recommendedPackIds).toContain('core-tenses-a2');
  });

  it('continues to B1 when A2 >= 2/4, then stops early after B1 when B1 < 2/4', () => {
    const a2 = PLACEMENT_QUESTIONS.filter((q) => q.tier === 'A2');
    const b1 = PLACEMENT_QUESTIONS.filter((q) => q.tier === 'B1');

    const afterA2: PlacementAnswer[] = [
      answerFor(a2[0]!, 'correct'),
      answerFor(a2[1]!, 'correct'),
      answerFor(a2[2]!, 'correct'),
      answerFor(a2[3]!, 'wrong'),
    ];
    const midStep = getNextPlacementStep(afterA2);
    expect(midStep.done).toBe(false);
    expect(midStep.currentTier).toBe('B1');
    expect(midStep.nextQuestion?.id).toBe(b1[0]!.id);

    const afterB1: PlacementAnswer[] = [
      ...afterA2,
      answerFor(b1[0]!, 'correct'),
      answerFor(b1[1]!, 'wrong'),
      answerFor(b1[2]!, 'idk'),
      answerFor(b1[3]!, 'wrong'),
    ];
    const stopStep = getNextPlacementStep(afterB1);
    expect(stopStep.done).toBe(true);
    expect(stopStep.stoppedEarlyAt).toBe('B1');

    const evalRes = evaluatePlacement(afterB1);
    expect(evalRes.recommendedLevel).toBe('A2-B1');
    expect(evalRes.tierScores.B2.skipped).toBe(true);
    expect(evalRes.totalAnswered).toBe(8);
    expect(evalRes.totalCorrect).toBe(4);
    expect(evalRes.recommendedPackIds.length).toBeLessThanOrEqual(MAX_RECOMMENDED_PACKS);
    expect(evalRes.earlyStopReasonRu).toContain('B2');
  });

  it('completes all 12 questions for strong learners and assigns B1 / B1-B2 / B2 accurately', () => {
    const allCorrect = PLACEMENT_QUESTIONS.map((q) => answerFor(q, 'correct'));
    expect(getNextPlacementStep(allCorrect).done).toBe(true);
    expect(getNextPlacementStep(allCorrect).stoppedEarlyAt).toBeNull();

    const perfectEval = evaluatePlacement(allCorrect);
    expect(perfectEval.recommendedLevel).toBe('B2');
    expect(perfectEval.mistakes.length).toBe(0);
    expect(perfectEval.recommendedPackIds).toContain('b2-perfect-reported');
    expect(perfectEval.recommendedPackIds).toContain('b2-hypotheticals-wishes');

    // Strong A2 + B1, 2/4 on B2 -> B1-B2
    const b1b2Answers = PLACEMENT_QUESTIONS.map((q, idx) =>
      answerFor(q, idx >= 10 ? 'wrong' : 'correct')
    );
    const b1b2Eval = evaluatePlacement(b1b2Answers);
    expect(b1b2Eval.recommendedLevel).toBe('B1-B2');
    expect(b1b2Eval.mistakes.length).toBe(2);
    expect(b1b2Eval.primaryWeakGrammarNodeId).toBe(PLACEMENT_QUESTIONS[10]!.grammarNodeId);
  });

  it('only prompts initial onboarding for brand-new users with zero review history', () => {
    expect(shouldPromptInitialOnboarding({ onboardingCompleted: false, totalReviewLogs: 0 })).toBe(
      true
    );
    expect(shouldPromptInitialOnboarding({ onboardingCompleted: true, totalReviewLogs: 0 })).toBe(
      false
    );
    expect(shouldPromptInitialOnboarding({ onboardingCompleted: false, totalReviewLogs: 5 })).toBe(
      false
    );
  });

  it('persists onboardingCompleted and placementResult across Dexie save and JSON backup round-trip', async () => {
    const summary = buildSelfAssessmentSummary('b1', undefined, new Date('2026-12-25T14:00:00.000Z'));
    await saveAppSettings({
      onboardingCompleted: true,
      placementResult: summary,
      activePackIds: summary.recommendedPackIds,
      sessionLength: 'deep',
    });

    const exported = await exportDatabaseBackup();
    await db.settings.clear();
    expect((await getAppSettings()).onboardingCompleted).toBe(false);
    expect((await getAppSettings()).placementResult).toBeNull();

    await importDatabaseBackup(exported.json);
    const restored = await getAppSettings();
    expect(restored.onboardingCompleted).toBe(true);
    expect(restored.placementResult).toEqual(summary);
    expect(restored.activePackIds).toEqual(summary.recommendedPackIds);
    expect(restored.sessionLength).toBe('deep');
  });
});
