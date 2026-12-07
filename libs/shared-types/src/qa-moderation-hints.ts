import { z } from 'zod';
import {
  GetSessionInfoInputSchema,
  QaContributionLabelSchema,
  QaCustomLabelNameSchema,
  QaCustomLabelsSchema,
  QaLabelCatalogProfileSchema,
  QaModerationProfileSchema,
  UpvoteQaQuestionInputSchema,
  type QaContributionLabel,
  type QaLabelCatalogProfile,
} from './schemas';

export const QaWorkshopHintsSchema = z
  .object({
    aufgabenklaerung: z.boolean(),
    bearbeitungszeit: z.boolean(),
    teilnahme_blockiert: z.boolean(),
  })
  .strict();
export const QaPanelHintsSchema = z
  .object({
    nachfrage: z.boolean(),
    belegfrage: z.boolean(),
    gegenposition: z.boolean(),
    praxisfrage: z.boolean(),
  })
  .strict();

export const QA_MODERATION_HINT_SCHEMAS = {
  workshop: QaWorkshopHintsSchema,
  panel: QaPanelHintsSchema,
} as const;
export type QaModerationHint =
  keyof z.infer<typeof QaWorkshopHintsSchema> | keyof z.infer<typeof QaPanelHintsSchema>;

export const QA_COMMON_LABELS = ['inhalt', 'ablauf', 'technik', 'barrierefreiheit'] as const;
export const QA_LABEL_CATALOG: Readonly<
  Record<QaLabelCatalogProfile, readonly QaContributionLabel[]>
> = {
  general: [
    'klaerungsbedarf',
    'belegfrage',
    'praxisfrage',
    'diskussionsimpuls',
    ...QA_COMMON_LABELS,
  ],
  teaching: [
    'klaerungsbedarf',
    'wiederholung',
    'tempo',
    'aufgabenklaerung',
    'materialfehler',
    'pruefung',
    'vertiefungsfrage',
    ...QA_COMMON_LABELS,
  ],
  talk: [
    'klaerungsbedarf',
    'vertiefungsfrage',
    'belegfrage',
    'materialfehler',
    'praxisfrage',
    'folien',
    ...QA_COMMON_LABELS,
  ],
  workshop: [
    'aufgabenklaerung',
    'bearbeitungszeit',
    'teilnahme_blockiert',
    'methodenfrage',
    'feedback_erbeten',
    'ergebnis',
    'praxisfrage',
    ...QA_COMMON_LABELS,
  ],
  seminar: [
    'thesenbeitrag',
    'gegenposition',
    'belegfrage',
    'diskussionsimpuls',
    'feedback_erbeten',
    'vertiefungsfrage',
    ...QA_COMMON_LABELS,
  ],
  webinar: [
    'klaerungsbedarf',
    'zugang',
    'audio_video',
    'aufzeichnung',
    'teilnahme_blockiert',
    'tempo',
    ...QA_COMMON_LABELS,
  ],
  conference: [
    'programm',
    'raumwechsel',
    'austausch',
    'belegfrage',
    'praxisfrage',
    'diskussionsimpuls',
    ...QA_COMMON_LABELS,
  ],
  panel: [
    'nachfrage',
    'belegfrage',
    'gegenposition',
    'praxisfrage',
    'frage_an_alle',
    'perspektive',
    'diskussionsimpuls',
    ...QA_COMMON_LABELS,
  ],
};

export function isQaLabelForProfile(
  profile: QaLabelCatalogProfile,
  label: QaContributionLabel,
): boolean {
  return QA_LABEL_CATALOG[profile].includes(label);
}

export const QaModerationAnalysisSchema = z.discriminatedUnion('profile', [
  z.object({ profile: z.literal('workshop'), hints: QaWorkshopHintsSchema }).strict(),
  z.object({ profile: z.literal('panel'), hints: QaPanelHintsSchema }).strict(),
]);

export const QaModerationHintsAvailabilitySchema = z.object({ enabled: z.boolean() });
export const QaModerationHintsSettingsSchema = QaModerationHintsAvailabilitySchema.extend({
  autoLabelProfile: QaModerationProfileSchema.nullable(),
  labelCatalogProfile: QaLabelCatalogProfileSchema,
  manualLabelsDisabled: z.literal(true).optional(),
});
export const SetQaLabelCatalogProfileInputSchema = GetSessionInfoInputSchema.extend({
  profile: QaLabelCatalogProfileSchema.or(z.literal('none')),
});
export const SetQaAutoLabelProfileInputSchema = GetSessionInfoInputSchema.extend({
  profile: QaModerationProfileSchema.nullable(),
});
export const QaLabelSelectionSchema = z.object({
  label: QaContributionLabelSchema.nullable(),
  customLabel: QaCustomLabelNameSchema.optional(),
});
export type QaLabelSelection = z.infer<typeof QaLabelSelectionSchema>;

export const SetOwnQaLabelInputSchema = UpvoteQaQuestionInputSchema.extend(
  QaLabelSelectionSchema.shape,
).refine(({ label, customLabel }) => !label || !customLabel);
export const SetHostQaLabelInputSchema = GetSessionInfoInputSchema.extend({
  questionId: z.uuid(),
  ...QaLabelSelectionSchema.shape,
}).refine(({ label, customLabel }) => !label || !customLabel);
export const AddQaCustomLabelInputSchema = GetSessionInfoInputSchema.extend({
  name: QaCustomLabelNameSchema,
});
export const AddQaCustomLabelOutputSchema = z.object({ customLabels: QaCustomLabelsSchema });

export const AnalyzeQaWorkshopHintsInputSchema = GetSessionInfoInputSchema.extend({
  questionId: z.uuid(),
  expectedTextVersion: z.string().min(1).max(80),
});

const unavailable = z.object({ status: z.enum(['disabled', 'busy', 'stale', 'unavailable']) });

export const AnalyzeQaModerationHintsInputSchema = AnalyzeQaWorkshopHintsInputSchema.extend({
  profile: QaModerationProfileSchema,
});
export type AnalyzeQaModerationHintsInput = z.infer<typeof AnalyzeQaModerationHintsInputSchema>;
export const AnalyzeQaModerationHintsOutputSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ready'), analysis: QaModerationAnalysisSchema }),
  unavailable,
]);
export type AnalyzeQaModerationHintsOutput = z.infer<typeof AnalyzeQaModerationHintsOutputSchema>;

export const AnalyzeQaWorkshopHintsOutputSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('ready'), hints: QaWorkshopHintsSchema }),
  unavailable,
]);
