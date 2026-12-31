import { z } from 'zod';
import { APP_LOCALES } from './app-locale';
import {
  PublisherLaunchVersionSchema,
  PublisherLaunchInputSchema,
  PublisherLaunchPolicySchema,
} from './publisher-publication';
import { PublisherProfileV1Schema, PublisherProfileV2Schema } from './publisher';
import {
  CreateSessionOutputSchema,
  CreateQuizInputSchema,
  QUIZ_UPLOAD_MAX_QUESTIONS,
  QuizPresetEnum,
  SessionTimeZoneSchema,
} from './schemas';

const version = PublisherLaunchVersionSchema;
const adjustments = PublisherLaunchPolicySchema.shape.adjustments;
const ids = z.array(z.uuid()).max(QUIZ_UPLOAD_MAX_QUESTIONS);
const selection = ids.min(1).refine((values) => new Set(values).size === values.length);
const timer = z.int().min(5).max(300).nullable();

// Only these published settings can be overridden for a single classroom.
// Timer, presentation, answer keys and scoring rules have no place in this object.
export const PublisherGameOptionsSchema = CreateQuizInputSchema.pick({
  showLeaderboard: true,
  enableRewardEffects: true,
  enableMotivationMessages: true,
  enableEmojiReactions: true,
  enableSoundEffects: true,
  readingPhaseEnabled: true,
  allowCustomNicknames: true,
  anonymousMode: true,
  nicknameTheme: true,
  teamMode: true,
  teamCount: true,
  teamAssignment: true,
  bonusTokenCount: true,
}).strict();
export type PublisherGameOptions = z.infer<typeof PublisherGameOptionsSchema>;

export const PublisherPreviewInputSchema = PublisherLaunchInputSchema.extend({
  secret: z.string().min(1).max(256).optional(),
});

// Nur der Server stellt nach Prüfung des aktuellen Schutzes einen Versuch aus.
// Das Quizgeheimnis gehört weder in die Quittung noch in eine URL.
const attempt = PublisherLaunchInputSchema.extend({
  version,
  operationId: z.uuidv4(),
  retryProof: z.uuidv4(),
});
export const PublisherPreviewSchema = z.strictObject({
  attempt,
  name: z.string().min(1).max(200),
  adjustments,
  preset: QuizPresetEnum,
  gameOptions: PublisherGameOptionsSchema.optional(),
  questions: z
    .array(z.strictObject({ id: z.uuid(), text: z.string(), timer }))
    .min(1)
    .max(QUIZ_UPLOAD_MAX_QUESTIONS),
  objectives: z.array(
    z.strictObject({ id: z.uuid(), revision: z.int().nonnegative(), references: ids }),
  ),
});
export const PublisherOptionsSchema = z.strictObject({
  selection,
  timer: timer.optional(),
  preset: QuizPresetEnum.optional(),
  gameOptions: PublisherGameOptionsSchema.optional(),
  hidePresenterVotes: z.literal(true).optional(),
  hideParticipantVotes: z.literal(true).optional(),
});
export const PublisherStartInputSchema = attempt
  .extend({
    options: PublisherOptionsSchema,
    timeZone: SessionTimeZoneSchema,
  })
  .refine((value) => value.operationId !== value.retryProof);
export const PublisherDemoStartSchema = z
  .strictObject({
    operationId: z.uuidv4(),
    retryProof: z.uuidv4(),
    profileVersion: z.int().positive(),
    locale: z.enum(APP_LOCALES),
    timeZone: SessionTimeZoneSchema,
  })
  .refine((value) => value.operationId !== value.retryProof);
export type PublisherDemoStart = z.infer<typeof PublisherDemoStartSchema>;

export const PublisherStartOutputSchema = CreateSessionOutputSchema.extend({
  quizRunId: z.uuid(),
  resumeAfterClose: z.boolean(),
  hostRecoveryCard: CreateSessionOutputSchema.shape.hostRecoveryCard.optional(),
});
const publicationBinding = z.strictObject({
  ...version.shape,
  workspaceId: z.uuid(),
  quizId: z.uuid(),
  revision: z.int().positive(),
  rules: PublisherProfileV1Schema.pick({
    resumeAfterClose: true,
    results: true,
    reveal: true,
    creation: true,
  }).extend({ features: PublisherProfileV2Schema.shape.features }),
  adjustments,
  options: PublisherOptionsSchema,
});
// The immutable run records its demo origin without inventing a publication or workspace.
export const PublisherBindingSchema = z.union([
  publicationBinding,
  publicationBinding.extend({
    demoLocale: z.enum(APP_LOCALES),
    workspaceId: z.null(),
    publishedVersionId: z.null(),
    mode: z.literal('NONE'),
  }),
]);
export type PublisherPreviewInput = z.infer<typeof PublisherPreviewInputSchema>;
export type PublisherPreview = z.infer<typeof PublisherPreviewSchema>;
export type PublisherStartInput = z.infer<typeof PublisherStartInputSchema>;
export type PublisherBinding = z.infer<typeof PublisherBindingSchema>;
