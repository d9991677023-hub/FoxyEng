import { describe, expect, it } from 'vitest';
import { loadAllPacks, loadPackById } from '../src/content/loader';
import { DialogueSchema } from '../src/content/schemas';
import { checkDialogueGap } from '../src/core/evaluator/checker';
import { createNewStoredCard } from '../src/core/fsrs/scheduler';
import {
  buildDailySession,
  enqueueRetryItem,
  selectSessionDialogue,
} from '../src/core/session/builder';

describe('dialogues schema, session integration, and checker', () => {
  it('validates DialogueSchema and rejects gaps without ___ or invalid choice count', async () => {
    const core = await loadPackById('core-tenses-a2');
    expect(core.dialogues.length).toBeGreaterThanOrEqual(1);
    expect(() => DialogueSchema.parse(core.dialogues[0])).not.toThrow();

    const missingMarker = structuredClone(core.dialogues[0]!);
    const gapTurn = missingMarker.turns.find((t) => t.gap);
    if (gapTurn) {
      gapTurn.textEn = 'No gap placeholder here.';
    }
    expect(() => DialogueSchema.parse(missingMarker)).toThrow(/___/);

    const badChoice = structuredClone(core.dialogues[0]!);
    const choiceTurn = badChoice.turns.find((t) => t.gap?.mode === 'choice');
    if (choiceTurn?.gap?.mode === 'choice') {
      for (const opt of choiceTurn.gap.options) {
        opt.isCorrect = true;
      }
    }
    expect(() => DialogueSchema.parse(badChoice)).toThrow();
  });

  it('picks the least-recently-seen matching dialogue and keeps retries before it', async () => {
    const catalog = await loadAllPacks();
    const first = catalog.dialogues[0]!;
    const second = catalog.dialogues[1]!;

    const pickedNeverSeen = selectSessionDialogue(
      [first, second],
      new Set([...first.grammarNodeIds, ...second.grammarNodeIds]),
      { [first.id]: '2026-12-25T08:00:00.000Z' }
    );
    expect(pickedNeverSeen?.id).toBe(second.id);

    const session = buildDailySession({
      grammarNodes: catalog.grammarNodes,
      drills: catalog.drills,
      dialogues: catalog.dialogues,
      lastSeenDialogueIds: { [first.id]: '2026-12-25T08:00:00.000Z' },
      cards: catalog.grammarNodes.map((g) => createNewStoredCard('grammar', g.id)),
      maxWarmup: 1,
      maxDrills: 4,
    });

    expect(session.dialogueCount).toBe(1);
    const lastItem = session.items[session.items.length - 1];
    expect(lastItem?.stage).toBe('dialogue');

    const withRetry = enqueueRetryItem(session.items, catalog.drills[0]!, 1);
    expect(withRetry[withRetry.length - 1]?.stage).toBe('dialogue');
    expect(withRetry[withRetry.length - 2]?.stage).toBe('retry');
  });

  it('checks choice and input dialogue gaps using the normalizer and diff checker', async () => {
    const core = await loadPackById('core-tenses-a2');
    const dlg = core.dialogues[0]!;
    const choiceTurn = dlg.turns.find((t) => t.gap?.mode === 'choice')!;
    const inputTurn = dlg.turns.find((t) => t.gap?.mode === 'input')!;

    if (choiceTurn.gap?.mode === 'choice') {
      const okOpt = choiceTurn.gap.options.find((o) => o.isCorrect)!;
      const failOpt = choiceTurn.gap.options.find((o) => !o.isCorrect)!;
      expect(checkDialogueGap(choiceTurn.gap, { mode: 'choice', optionId: okOpt.id }).isCorrect).toBe(
        true
      );
      expect(
        checkDialogueGap(choiceTurn.gap, { mode: 'choice', optionId: failOpt.id }).isCorrect
      ).toBe(false);
    }

    if (inputTurn.gap?.mode === 'input') {
      const ok = checkDialogueGap(inputTurn.gap, { mode: 'input', text: '  AM MAKING! ' });
      expect(ok.isCorrect).toBe(true);

      const fail = checkDialogueGap(inputTurn.gap, { mode: 'input', text: 'make' });
      expect(fail.isCorrect).toBe(false);
      expect(fail.diff && fail.diff.length > 0).toBe(true);
    }
  });
});
