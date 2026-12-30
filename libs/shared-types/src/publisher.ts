import { z } from 'zod';
import { APP_LOCALES } from './app-locale';

const label = z.string().trim().min(1).max(100);
const key = z.string().regex(/^[a-z][a-z0-9-]{0,62}$/);
const unique = (values: string[]) => new Set(values).size === values.length;

// Nur explizite Zusatzfelder im JSON-Quiz, keine Pfade oder ausführbaren Ausdrücke.
const alias = z.string().regex(/^x-[a-z][a-z0-9-]{0,62}$/);
const importFields = z
  .strictObject({ name: alias, description: alias.optional() })
  .refine((fields) => fields.name !== fields.description);

// Profilrevision und Schemaformat sind unabhängig. V1 beschreibt die beiden
// synchronen Referenzfälle. Weitere Varianten erst mit ihrer Umsetzung zulassen.
export const PublisherProfileSchema = z.strictObject({
  schemaVersion: z.literal(1),
  version: z.int().positive(),
  domain: z.hostname().toLowerCase(),
  branding: z.strictObject({
    name: label,
    logoKey: key,
    // Instanzlokale Bilddatei, auch bei einem Profilwechsel ohne Frontend-Build.
    logoPath: z
      .string()
      .regex(/^\/publisher-assets\/[a-z0-9-]{1,64}\.(?:png|webp)$/)
      .optional(),
    primaryColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  }),
  locales: z.array(z.enum(APP_LOCALES)).nonempty().refine(unique),
  creation: z.enum(['EDITORIAL', 'LOCAL_AND_EDITORIAL']),
  modes: z.tuple([z.literal('LIVE')]),
  startProtection: z.enum(['OPEN', 'PASSWORD', 'TOKEN']),
  reveal: z.literal('HOST'),
  features: z.strictObject({ editorialAccess: z.boolean(), peerInstruction: z.boolean() }),
  results: z.discriminatedUnion('retention', [
    z.strictObject({ retention: z.literal('NONE'), laterExport: z.literal(false) }),
    z.strictObject({ retention: z.literal('24H'), laterExport: z.boolean() }),
  ]),
  resumeAfterClose: z.strictObject({ teacher: z.boolean(), participant: z.boolean() }),
  templateExport: z.enum(['ACCOUNT', 'WORKSPACE']),
  integrations: z.strictObject({ importFields: importFields.optional() }),
});
export type PublisherProfile = z.infer<typeof PublisherProfileSchema>;

export const PublisherIdentitySchema = z.strictObject({
  name: label,
  domain: PublisherProfileSchema.shape.domain,
});
export const PublisherResultWindowSchema = z.strictObject({
  policy: PublisherProfileSchema.shape.results,
  endsAt: z.iso.datetime().nullable(),
});
export type PublisherResultWindow = z.infer<typeof PublisherResultWindowSchema>;

// Öffentliche Oberfläche ohne Zugangsdaten, interne Regeln oder Rechte.
export const PublisherPresentationSchema = PublisherProfileSchema.pick({
  version: true,
  branding: true,
  locales: true,
  creation: true,
})
  .extend({
    editorialAccess: z.boolean(),
    importFields: importFields.optional(),
  })
  .nullable();
export type PublisherPresentation = NonNullable<z.infer<typeof PublisherPresentationSchema>>;

export const PublisherRoleSchema = z.enum(['ADMIN', 'EDITOR', 'READER']);
export const PublisherGrantSchema = z.enum([
  'PUBLISH',
  'REPUBLISH',
  'CHANGE_PROTECTION',
  'MANAGE_LINK',
  'ARCHIVE',
  'EXPORT_QUIZ',
  'EXPORT_WORKSPACE',
]);
export const PublisherActionSchema = z.enum([
  'VIEW',
  'EDIT',
  ...PublisherGrantSchema.options,
  'DELETE',
  'MANAGE_MEMBERS',
]);
export type PublisherAction = z.infer<typeof PublisherActionSchema>;
export const PublisherRightsSchema = z
  .strictObject({
    role: PublisherRoleSchema,
    grants: z.array(PublisherGrantSchema).refine(unique),
  })
  .refine(({ role, grants }) => role === 'EDITOR' || grants.length === 0);
export type PublisherRights = z.infer<typeof PublisherRightsSchema>;

/** M10. Gilt erst nach der serverseitigen Prüfung der aktiven Mitgliedschaft. */
export function publisherActions(rights: PublisherRights): PublisherAction[] {
  switch (rights.role) {
    case 'ADMIN':
      return [...PublisherActionSchema.options];
    case 'EDITOR':
      return ['VIEW', 'EDIT', ...rights.grants];
    case 'READER':
      return ['VIEW'];
  }
}

export const PUBLISHER_TOKEN_HEADER = 'x-publisher-token';
export const PublisherTokenSchema = z.string().regex(/^pub_[A-Za-z0-9_-]{43}$/);
export const PublisherLoginSchema = z.strictObject({
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,63}$/)
    .toLowerCase(),
  password: z.string().min(1).max(256),
});
const newPublisherPassword = z.string().min(15).max(256);
export const PublisherChangePasswordSchema = z
  .strictObject({
    currentPassword: PublisherLoginSchema.shape.password,
    newPassword: newPublisherPassword,
  })
  .refine((input) => input.currentPassword !== input.newPassword, { path: ['newPassword'] });
export type PublisherChangePassword = z.infer<typeof PublisherChangePasswordSchema>;

export const PublisherSessionSchema = z.strictObject({
  token: PublisherTokenSchema,
  expiresAt: z.iso.datetime(),
});
export const PublisherLogoutSchema = z.strictObject({ loggedOut: z.literal(true) });
export const PublisherWorkspaceInputSchema = z.strictObject({ workspaceId: z.uuid() });
export const PublisherWorkspaceSchema = PublisherWorkspaceInputSchema.extend({
  name: label,
  role: PublisherRoleSchema,
  actions: z.array(PublisherActionSchema),
});
export const PublisherWhoAmISchema = z.strictObject({
  accountId: z.uuid(),
  displayName: label,
  publisher: label,
  profileVersion: z.int().positive(),
  expiresAt: z.iso.datetime(),
  workspaces: z.array(PublisherWorkspaceSchema),
});
export type PublisherWhoAmI = z.infer<typeof PublisherWhoAmISchema>;
export type PublisherWorkspaceInfo = z.infer<typeof PublisherWorkspaceSchema>;

export const PublisherMembershipChangeSchema = PublisherWorkspaceInputSchema.extend({
  accountId: z.uuid(),
  // null widerruft nur diese Mitgliedschaft.
  rights: PublisherRightsSchema.nullable(),
});
export const PublisherHandoverSchema = PublisherWorkspaceInputSchema.extend({
  successorId: z.uuid(),
});
export const PublisherChangeResultSchema = z.strictObject({ changed: z.literal(true) });
export type PublisherMembershipChange = z.infer<typeof PublisherMembershipChangeSchema>;
export type PublisherHandover = z.infer<typeof PublisherHandoverSchema>;

// Nur für die Betriebskonsole. Keine öffentliche Registrierung.
export const PublisherProvisionSchema = PublisherLoginSchema.extend({
  password: newPublisherPassword,
  displayName: label,
  workspace: label,
  rights: PublisherRightsSchema,
});
export type PublisherProvision = z.infer<typeof PublisherProvisionSchema>;

export const PublisherMemberSchema = z.strictObject({
  accountId: z.uuid(),
  displayName: label,
  rights: PublisherRightsSchema,
});
export const PublisherMembersSchema = z.array(PublisherMemberSchema);
export type PublisherMember = z.infer<typeof PublisherMemberSchema>;

// Direkter Betrieb ausschließlich über die Konsole, keine tRPC-Eingabe.
const account = z.strictObject({ username: PublisherLoginSchema.shape.username });
export const PublisherOperationSchema = z.discriminatedUnion('operation', [
  z.strictObject({ operation: z.literal('preview'), profile: PublisherProfileSchema }),
  z.strictObject({ operation: z.literal('status') }),
  z.strictObject({
    operation: z.literal('deactivate'),
    expectedActiveVersion: PublisherProfileSchema.shape.version,
  }),
  z.strictObject({
    operation: z.literal('activate'),
    profile: PublisherProfileSchema,
    // null bestätigt die erstmalige Einrichtung. Alte Betriebsaufträge haben keine Vorbedingung.
    expectedActiveVersion: PublisherProfileSchema.shape.version.nullable().optional(),
  }),
  PublisherProvisionSchema.extend({ operation: z.literal('provision') }),
  account.extend({ operation: z.literal('resetPassword'), newPassword: newPublisherPassword }),
  account.extend({ operation: z.literal('link'), workspace: label, rights: PublisherRightsSchema }),
  account.extend({ operation: z.literal('account'), active: z.boolean() }),
  z.strictObject({ operation: z.literal('workspace'), workspace: label, active: z.boolean() }),
]);
