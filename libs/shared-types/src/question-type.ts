import { z } from 'zod';

export const QuestionTypeEnum = z.enum([
  'MULTIPLE_CHOICE',
  'SINGLE_CHOICE',
  'FREETEXT',
  'SHORT_TEXT',
  'SURVEY',
  'RATING',
  'NUMERIC_ESTIMATE',
  'MATCHING',
  'ORDERING',
  'CATEGORIZATION',
]);
export type QuestionType = z.infer<typeof QuestionTypeEnum>;
