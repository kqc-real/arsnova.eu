import { z } from 'zod';
import {
  PublisherIdentitySchema,
  PublisherProtectionSchema,
  PublisherWorkspaceInputSchema,
} from './publisher';
import { PublisherDraftSchema, PublisherLegacyWorkspaceExportSchema } from './publisher-quiz';
import {
  PublisherLaunchPolicySchema,
  PublisherPublicationDocumentSchema,
} from './publisher-publication';

// The workspace file keeps the original documents array for content-only imports.
// Link provenance is authenticated independently for each selected quiz.
const revision = z.int().positive().max(2147483647);
const publication = z.strictObject({
  number: revision,
  revision,
  publishedAt: z.iso.datetime(),
  sourceNumber: revision.nullable(),
  document: PublisherPublicationDocumentSchema,
});
export const PublisherSnapshotSchema = z
  .strictObject({
    sourceQuizId: z.uuid(),
    revision,
    archivedAt: z.iso.datetime().nullable(),
    bookLink: z
      .strictObject({
        address: z.url({ protocol: /^https$/ }),
        enabled: z.boolean(),
        currentNumber: revision,
        protection: PublisherProtectionSchema.nullable(),
        effective: PublisherProtectionSchema,
        adjustments: PublisherLaunchPolicySchema.shape.adjustments,
      })
      .nullable(),
    publications: z.array(publication),
  })
  .superRefine((entry, ctx) => {
    const { bookLink, publications } = entry;
    if (
      (bookLink?.currentNumber ?? 0) !== publications.length ||
      (entry.archivedAt && bookLink?.enabled)
    )
      ctx.addIssue({ code: 'custom', message: 'Inconsistent publication target' });
    publications.forEach((v, i) => {
      if (
        v.number !== i + 1 ||
        v.revision > entry.revision ||
        v.document.quiz.sourceQuizId !== entry.sourceQuizId ||
        (v.sourceNumber !== null && v.sourceNumber >= v.number)
      )
        ctx.addIssue({
          code: 'custom',
          path: ['publications', i],
          message: 'Invalid publication history',
        });
    });
  });
const sealed = z.strictObject({
  snapshot: PublisherSnapshotSchema,
  proof: z.string().min(1),
});
export const PublisherRestoreEntrySchema = sealed
  .extend({ document: PublisherDraftSchema })
  .refine((v) => v.document.quiz.sourceQuizId === v.snapshot.sourceQuizId);
export const PublisherWorkspaceExportSchema = z
  .strictObject({
    formatVersion: z.literal(2),
    publisher: PublisherIdentitySchema,
    exportedAt: z.iso.datetime(),
    documents: z.array(PublisherDraftSchema),
    restorations: z.array(sealed),
  })
  .superRefine((file, ctx) => {
    const ids = new Set<string>();
    if (file.restorations.length !== file.documents.length)
      ctx.addIssue({ code: 'custom', message: 'Incomplete workspace archive' });
    for (const [index, doc] of file.documents.entries()) {
      const id = doc.quiz.sourceQuizId;
      if (
        ids.has(id) ||
        doc.exportedAt !== file.exportedAt ||
        file.restorations[index]?.snapshot.sourceQuizId !== id
      )
        ctx.addIssue({
          code: 'custom',
          path: ['documents', index],
          message: 'Inconsistent archive entry',
        });
      ids.add(id);
    }
  });

// Only a workspace administrator may reconstruct published content and live addresses.
export const PUBLISHER_RESTORE_ACTIONS = [
  'EDIT',
  'EXPORT_WORKSPACE',
  'PUBLISH',
  'REPUBLISH',
  'CHANGE_PROTECTION',
  'MANAGE_LINK',
  'ARCHIVE',
  'MANAGE_MEMBERS',
] as const;

// Keep the 2 MiB tRPC ceiling, including JSON escaping, for long publication histories.
export const PUBLISHER_RESTORE_PART_LENGTH = 300_000;
export const PUBLISHER_RESTORE_MAX_PARTS = 100;
export const PublisherRestoreQuizSchema = PublisherWorkspaceInputSchema.extend({
  expectedProfileVersion: revision,
  transferId: z.uuid(),
  index: z
    .int()
    .min(0)
    .max(PUBLISHER_RESTORE_MAX_PARTS - 1),
  total: z.int().min(1).max(PUBLISHER_RESTORE_MAX_PARTS),
  part: z.string().min(1).max(PUBLISHER_RESTORE_PART_LENGTH),
}).refine(
  (v) =>
    v.index < v.total &&
    (v.index === v.total - 1 || v.part.length === PUBLISHER_RESTORE_PART_LENGTH),
);
export const PublisherRestoreResultSchema = z.strictObject({
  status: z.enum(['NEXT', 'EXISTING', 'RESTORED', 'RELEASE_REQUIRED', 'PROTECTION_REQUIRED']),
});
export const PublisherWorkspaceFileSchema = z.union([
  PublisherWorkspaceExportSchema,
  PublisherLegacyWorkspaceExportSchema,
]);
export type PublisherWorkspaceFile = z.infer<typeof PublisherWorkspaceFileSchema>;
export type PublisherSnapshot = z.infer<typeof PublisherSnapshotSchema>;
export type PublisherRestoreEntry = z.infer<typeof PublisherRestoreEntrySchema>;
export type PublisherWorkspaceExport = z.infer<typeof PublisherWorkspaceExportSchema>;
export type PublisherRestoreQuiz = z.infer<typeof PublisherRestoreQuizSchema>;
export type PublisherRestoreResult = z.infer<typeof PublisherRestoreResultSchema>;
