import { z } from 'zod';

export const CefrLevelSchema = z.enum(['A1', 'A2', 'B1', 'B2', 'C1']);
export type CefrLevel = z.infer<typeof CefrLevelSchema>;

export const PackLevelSchema = z.enum(['A1', 'A2', 'A2-B1', 'B1', 'B1-B2', 'B2', 'C1']);
export type PackLevel = z.infer<typeof PackLevelSchema>;

export const LexemePosSchema = z.enum(['verb', 'noun', 'adj', 'adv', 'phrase']);
export type LexemePos = z.infer<typeof LexemePosSchema>;

export const VerbPatternSchema = z.enum(['AAA', 'ABB', 'ABC', 'IAU', 'OTHER']);
export type VerbPattern = z.infer<typeof VerbPatternSchema>;

export const LexemeFormsSchema = z.object({
  past: z.string().min(1).optional(),
  pastParticiple: z.string().min(1).optional(),
  presentParticiple: z.string().min(1).optional(),
  thirdPerson: z.string().min(1).optional(),
});

export const VerbContextExampleSchema = z.object({
  sentence: z.string().min(1),
  translationRu: z.string().min(1),
  tense: z.enum(['v2', 'v3']),
  gapSentence: z.string().min(1).optional(),
  expectedForm: z.string().min(1).optional(),
});
export type VerbContextExample = z.infer<typeof VerbContextExampleSchema>;

export const LexemeSchema = z.object({
  id: z.string().min(1),
  lemma: z.string().min(1),
  pos: LexemePosSchema,
  translationRu: z.string().min(1),
  transcription: z.string().min(1).optional(),
  ipa: z.string().min(1).optional(),
  audioKey: z.string().min(1).optional(),
  forms: LexemeFormsSchema.optional(),
  acceptedV2: z.array(z.string().min(1)).optional(),
  acceptedV3: z.array(z.string().min(1)).optional(),
  verbPattern: VerbPatternSchema.optional(),
  collocations: z.array(z.string().min(1)).optional(),
  contextExamples: z.array(VerbContextExampleSchema).optional(),
  exampleEn: z.string().min(1),
  exampleRu: z.string().min(1),
  cefr: CefrLevelSchema,
  tags: z.array(z.string().min(1)).default([]),
});
export type Lexeme = z.infer<typeof LexemeSchema>;

export const ContrastSideSchema = z.object({
  label: z.string().min(1),
  formula: z.string().min(1),
  usageRu: z.string().min(1),
  exampleEn: z.string().min(1),
  exampleRu: z.string().min(1),
});

export const GrammarPitfallSchema = z.object({
  wrong: z.string().min(1),
  right: z.string().min(1),
  noteRu: z.string().min(1),
});

export const GrammarFormRowSchema = z.object({
  kind: z.enum(['+', '-', '?', 'short']),
  labelRu: z.string().min(1),
  pattern: z.string().min(1),
  exampleEn: z.string().min(1),
  exampleRu: z.string().min(1),
});
export type GrammarFormRow = z.infer<typeof GrammarFormRowSchema>;

export const GrammarMinimalPairSchema = z.object({
  leftEn: z.string().min(1),
  leftRu: z.string().min(1),
  rightEn: z.string().min(1),
  rightRu: z.string().min(1),
  diffRu: z.string().min(1),
});
export type GrammarMinimalPair = z.infer<typeof GrammarMinimalPairSchema>;

export const GrammarAnnotatedExampleSchema = z.object({
  sentenceEn: z.string().min(1),
  translationRu: z.string().min(1),
  highlight: z.string().min(1),
  whyRu: z.string().min(1),
  contextTag: z.string().min(1).optional(),
});
export type GrammarAnnotatedExample = z.infer<typeof GrammarAnnotatedExampleSchema>;

export const GrammarDeepTheorySchema = z.object({
  intuitionRu: z.string().min(1),
  formsTable: z.array(GrammarFormRowSchema).min(2),
  minimalPairs: z.array(GrammarMinimalPairSchema).min(2),
  annotatedExamples: z.array(GrammarAnnotatedExampleSchema).min(4),
});
export type GrammarDeepTheory = z.infer<typeof GrammarDeepTheorySchema>;

export const GrammarNodeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  cefr: CefrLevelSchema,
  summaryRu: z.string().min(1),
  formula: z.string().min(1),
  markers: z.array(z.string().min(1)).min(1),
  ruTrap: z.string().min(1),
  contrast: z.object({
    left: ContrastSideSchema,
    right: ContrastSideSchema,
  }),
  signalWords: z.object({
    left: z.array(z.string().min(1)).min(1),
    right: z.array(z.string().min(1)).min(1),
  }),
  ruleStepsRu: z.array(z.string().min(1)).min(1),
  pitfalls: z.array(GrammarPitfallSchema).default([]),
  deepTheory: GrammarDeepTheorySchema.optional(),
});
export type GrammarNode = z.infer<typeof GrammarNodeSchema>;

const DrillBaseSchema = z.object({
  id: z.string().min(1),
  grammarNodeId: z.string().min(1),
  lexemeIds: z.array(z.string().min(1)).min(1),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  promptRu: z.string().min(1),
  hintRu: z.string().min(1).optional(),
  explanationRu: z.string().min(1),
});

export const ContrastClozeOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  isCorrect: z.boolean(),
  explanationRu: z.string().min(1),
});

export const ContrastClozeDrillSchema = DrillBaseSchema.extend({
  type: z.literal('contrast_cloze'),
  sentenceBefore: z.string(),
  sentenceAfter: z.string(),
  options: z.array(ContrastClozeOptionSchema).min(2),
}).refine((drill) => drill.options.filter((opt) => opt.isCorrect).length === 1, {
  message: 'contrast_cloze должен содержать ровно один правильный вариант (isCorrect: true)',
});

export const MorphDrillSchema = DrillBaseSchema.extend({
  type: z.literal('morph_drill'),
  sourceSentence: z.string().min(1),
  instructionRu: z.string().min(1),
  canonicalAnswer: z.string().min(1),
  acceptedAnswers: z.array(z.string().min(1)).min(1),
});

export const TileBuilderDrillSchema = DrillBaseSchema.extend({
  type: z.literal('tile_builder'),
  correctSequence: z.array(z.string().min(1)).min(2),
  distractors: z.array(z.string().min(1)).default([]),
});

export const ErrorSpottingDrillSchema = DrillBaseSchema.extend({
  type: z.literal('error_spotting'),
  tokens: z.array(z.string().min(1)).min(2),
  errorIndex: z.number().int().min(0),
  errorEndIndex: z.number().int().min(0).optional(),
  correctionOptions: z.array(z.string().min(1)).min(2),
  correctCorrection: z.string().min(1),
  correctionExplanations: z.record(z.string(), z.string().min(1)).optional(),
})
  .refine((drill) => drill.errorIndex < drill.tokens.length, {
    message: 'errorIndex должен быть меньше длины массива tokens',
  })
  .refine(
    (drill) =>
      drill.errorEndIndex === undefined ||
      (drill.errorEndIndex >= drill.errorIndex && drill.errorEndIndex < drill.tokens.length),
    {
      message: 'errorEndIndex должен находиться в пределах [errorIndex, tokens.length - 1]',
    }
  )
  .refine((drill) => drill.correctionOptions.includes(drill.correctCorrection), {
    message: 'correctCorrection должен присутствовать в correctionOptions',
  });

export const MicroTranslateDrillSchema = DrillBaseSchema.extend({
  type: z.literal('micro_translate'),
  sourceRu: z.string().min(1),
  canonicalAnswer: z.string().min(1),
  acceptedAnswers: z.array(z.string().min(1)).min(1),
});

export const DrillTemplateSchema = z.discriminatedUnion('type', [
  ContrastClozeDrillSchema,
  MorphDrillSchema,
  TileBuilderDrillSchema,
  ErrorSpottingDrillSchema,
  MicroTranslateDrillSchema,
]);

export type DrillTemplate = z.infer<typeof DrillTemplateSchema>;
export type DrillType = DrillTemplate['type'];
export type ContrastClozeDrill = z.infer<typeof ContrastClozeDrillSchema>;
export type MorphDrill = z.infer<typeof MorphDrillSchema>;
export type TileBuilderDrill = z.infer<typeof TileBuilderDrillSchema>;
export type ErrorSpottingDrill = z.infer<typeof ErrorSpottingDrillSchema>;
export type MicroTranslateDrill = z.infer<typeof MicroTranslateDrillSchema>;

export const DialogueGapOptionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  isCorrect: z.boolean(),
  feedbackRu: z.string().min(1),
});

export const DialogueChoiceGapSchema = z
  .object({
    mode: z.literal('choice'),
    options: z.array(DialogueGapOptionSchema).min(2),
    hintRu: z.string().min(1).optional(),
  })
  .refine((gap) => gap.options.filter((opt) => opt.isCorrect).length === 1, {
    message: 'dialogue choice gap должен содержать ровно один правильный вариант',
  });

export const DialogueInputGapSchema = z.object({
  mode: z.literal('input'),
  canonicalAnswer: z.string().min(1),
  acceptedAnswers: z.array(z.string().min(1)).min(1),
  hintRu: z.string().min(1).optional(),
  explanationRu: z.string().min(1),
});

export const DialogueGapSchema = z.discriminatedUnion('mode', [
  DialogueChoiceGapSchema,
  DialogueInputGapSchema,
]);
export type DialogueGap = z.infer<typeof DialogueGapSchema>;

export const DialogueTurnSchema = z
  .object({
    id: z.string().min(1),
    speaker: z.enum(['A', 'B']),
    speakerName: z.string().min(1),
    textEn: z.string().min(1),
    textRu: z.string().min(1),
    audioKey: z.string().min(1).optional(),
    gap: DialogueGapSchema.optional(),
  })
  .refine((turn) => !turn.gap || turn.textEn.includes('___'), {
    message: 'Реплика с полем gap обязана содержать маркер пропуска ___ в textEn',
  });
export type DialogueTurn = z.infer<typeof DialogueTurnSchema>;

export const DialogueSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  contextRu: z.string().min(1),
  grammarNodeIds: z.array(z.string().min(1)).min(1),
  lexemeIds: z.array(z.string().min(1)).min(1),
  turns: z.array(DialogueTurnSchema).min(3).max(6),
});
export type Dialogue = z.infer<typeof DialogueSchema>;

export const ContentPackSchema = z.object({
  id: z.string().min(1),
  version: z.string().min(1),
  title: z.string().min(1),
  descriptionRu: z.string().min(1),
  level: PackLevelSchema,
  grammarNodes: z.array(GrammarNodeSchema).min(1),
  lexemes: z.array(LexemeSchema).min(1),
  drills: z.array(DrillTemplateSchema).min(1),
  dialogues: z.array(DialogueSchema).default([]),
});

export type ContentPack = z.infer<typeof ContentPackSchema>;
