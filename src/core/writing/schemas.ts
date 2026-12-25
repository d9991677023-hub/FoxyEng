import { z } from 'zod';

export const WritingErrorCategorySchema = z.enum([
  'tense',
  'grammar',
  'article',
  'preposition',
  'word_choice',
  'spelling',
]);
export type WritingErrorCategory = z.infer<typeof WritingErrorCategorySchema>;

export const WritingErrorItemSchema = z.object({
  original: z.string(),
  correction: z.string(),
  explanationRu: z.string(),
  category: WritingErrorCategorySchema,
});
export type WritingErrorItem = z.infer<typeof WritingErrorItemSchema>;

export const WritingFeedbackSchema = z.object({
  correctedText: z.string(),
  naturalAlternative: z.string(),
  grammarScore: z.number().min(0).max(100),
  targetGrammarUsed: z.boolean(),
  errors: z.array(WritingErrorItemSchema),
  summaryRu: z.string(),
});
export type WritingFeedback = z.infer<typeof WritingFeedbackSchema>;
