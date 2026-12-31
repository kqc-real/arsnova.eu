import { z } from 'zod';
import { PublisherProtectionSchema, PublisherProtectionStatusSchema } from './publisher';
import { PublisherDraftSchema, PublisherGetQuizSchema } from './publisher-quiz';

// Ein Entwurf darf vorübergehend keine aktiven Fragen enthalten.
// Eine freigegebene Fassung muss die Live-Auswahl dagegen überstehen.
export const PublisherPublicationDocumentSchema = PublisherDraftSchema.refine(
  ({ quiz }) => quiz.questions.some((question) => question.enabled !== false),
  { path: ['quiz', 'questions'], message: 'Publication requires an active question' },
);

const revision = z.int().positive().max(2147483647);
const version = z.uuid().nullable();
const mode = z.enum(['NONE', 'PASSWORD', 'TOKEN']);
const adjustments = z.strictObject({
  selection: z.boolean(),
  order: z.boolean(),
  timer: z.boolean(),
  presentation: z.boolean(),
  gameOptions: z.boolean().optional(),
});

// Der Auftrag bezeichnet den geprüften Entwurf und den bisherigen Zeiger.
// Aktivieren und Regeln setzen sind immer eigene, separat autorisierte Aktionen.
const expected = PublisherGetQuizSchema.extend({
  expectedRevision: revision,
  expectedPublishedVersionId: version,
});
export const PublisherPublishQuizSchema = expected.extend({ requestId: z.uuid() });
export const PublisherRepublishVersionSchema = PublisherPublishQuizSchema.extend({
  sourceVersionId: z.uuid(),
  expectedPublishedVersionId: z.uuid(),
});
const policy = PublisherGetQuizSchema.extend({
  expectedProfileVersion: revision,
  expectedPolicyRevision: revision,
});
export const PublisherLinkEnabledSchema = policy.extend({
  enabled: z.boolean(),
  expectedPublishedVersionId: z.uuid(),
});
export const PublisherArchiveQuizSchema = expected.extend({
  expectedPolicyRevision: revision,
  archived: z.boolean(),
});
export const PublisherDeleteQuizSchema = expected.extend({ expectedPolicyRevision: revision });

// Ein ausgelassener Schutz lässt das aktuelle Geheimnis unverändert.
// Widerruf löscht es und sperrt den Link in derselben Transaktion.
export const PublisherLaunchPolicySchema = policy.extend({
  adjustments,
  // undefined behält die Wahl, null übernimmt den aktuellen Instanzstandard.
  choice: PublisherProtectionSchema.nullable().optional(),
  protection: z
    .discriminatedUnion('mode', [
      z.strictObject({ mode: z.literal('NONE') }),
      z.strictObject({
        mode: z.literal('PASSWORD'),
        secret: z
          .string()
          .min(12)
          .max(256)
          .refine((v) => v.trim().length >= 12),
      }),
      z.strictObject({
        mode: z.literal('TOKEN'),
        secret: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/),
      }),
      z.strictObject({ mode: z.literal('REVOKE') }),
    ])
    .optional(),
});

export const PublisherPublicationSchema = z.strictObject({
  id: z.uuid(),
  number: revision,
  revision,
  sourceVersionId: version,
  publishedAt: z.iso.datetime(),
  publishedByAccountId: z.uuid(),
  publishedByName: z.string().min(1).max(100),
  name: z.string().min(1).max(200),
});
export const PublisherPublicationsSchema = PublisherGetQuizSchema.extend({
  name: z.string().min(1).max(200),
  revision,
  publishedVersionId: version,
  history: z.array(PublisherPublicationSchema),
  archived: z.boolean(),
  policyRevision: revision,
  address: z.url({ protocol: /^https$/ }).nullable(),
  linkEnabled: z.boolean(),
  profileVersion: revision,
  requiredMode: mode,
  startProtection: PublisherProtectionStatusSchema.optional(),
  protectionReady: z.boolean(),
  adjustments,
});
export const PublisherLaunchInputSchema = z.strictObject({ slug: z.uuid() });
// Die Adresse verleiht weder Inhaltszugriff noch Startrecht.
export const PublisherLaunchVersionSchema = z.strictObject({
  publishedVersionId: z.uuid(),
  policyRevision: revision,
  profileVersion: revision,
  mode,
});
export const PublisherLaunchInfoSchema = PublisherLaunchVersionSchema.extend({
  canPreview: z.literal(true).optional(),
}).nullable();

export type PublisherPublishQuiz = z.infer<typeof PublisherPublishQuizSchema>;
export type PublisherRepublishVersion = z.infer<typeof PublisherRepublishVersionSchema>;
export type PublisherLinkEnabled = z.infer<typeof PublisherLinkEnabledSchema>;
export type PublisherArchiveQuiz = z.infer<typeof PublisherArchiveQuizSchema>;
export type PublisherDeleteQuiz = z.infer<typeof PublisherDeleteQuizSchema>;
export type PublisherLaunchPolicy = z.infer<typeof PublisherLaunchPolicySchema>;
export type PublisherPublication = z.infer<typeof PublisherPublicationSchema>;
export type PublisherPublications = z.infer<typeof PublisherPublicationsSchema>;
export type PublisherLaunchInfo = z.infer<typeof PublisherLaunchInfoSchema>;
