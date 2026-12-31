import { PublisherDesignSchema } from './publisher-branding';
export * from './publisher-branding';
import { z } from 'zod';
import { QuestionTypeEnum } from './question-type';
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
export const PublisherProtectionSchema = z.enum(['OPEN', 'PASSWORD', 'TOKEN']);
export type PublisherProtection = z.infer<typeof PublisherProtectionSchema>;
export const PublisherProtectionRuleSchema = z
  .strictObject({
    allowed: z.array(PublisherProtectionSchema).min(1).max(3).refine(unique),
    default: PublisherProtectionSchema,
  })
  .refine((rule) => rule.allowed.includes(rule.default), { path: ['default'] });
export type PublisherProtectionRule = z.infer<typeof PublisherProtectionRuleSchema>;

const switchRule = z.discriminatedUnion('state', [
  z.strictObject({ state: z.literal('BLOCKED') }),
  z.strictObject({ state: z.literal('DEFAULT'), value: z.boolean() }),
  z.strictObject({ state: z.literal('REQUIRED'), value: z.boolean() }),
]);
export const PublisherQuizRulesSchema = z.strictObject({
  questionTypes: z.array(QuestionTypeEnum).nonempty().refine(unique).optional(),
  switches: z
    .strictObject({
      showLeaderboard: switchRule.optional(),
      allowCustomNicknames: switchRule.optional(),
      enableSoundEffects: switchRule.optional(),
      enableRewardEffects: switchRule.optional(),
      enableMotivationMessages: switchRule.optional(),
      enableEmojiReactions: switchRule.optional(),
      anonymousMode: switchRule.optional(),
      teamMode: switchRule.optional(),
    })
    .optional(),
  backgroundMusic: z.literal('BLOCKED').optional(),
  bonusTokenCount: z.literal('BLOCKED').optional(),
});
export type PublisherQuizRules = z.infer<typeof PublisherQuizRulesSchema>;

export const PublisherProfileV1Schema = z.strictObject({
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
  startProtection: PublisherProtectionSchema,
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
const operatorTexts = z.partialRecord(
  z.enum(APP_LOCALES),
  z.strictObject({
    operator: z.string().trim().min(1).max(200),
    support: z.string().trim().min(1).max(250),
    legal: z.url({ protocol: /^https$/ }),
    privacy: z.url({ protocol: /^https$/ }),
    terms: z.url({ protocol: /^https$/ }),
  }),
);
// Die Betreiberfreigabe gilt auch im Raum, unabhängig von der Menüauswahl.
const liveChannels = z.strictObject({ qa: z.boolean(), quickFeedback: z.boolean() });
export type PublisherLiveChannels = z.infer<typeof liveChannels>;
const editorialMode = z.enum(['ADVANCED', 'SIMPLE']);
export const PublisherProfileV2Schema = PublisherProfileV1Schema.extend({
  schemaVersion: z.literal(2),
  editorialMode: editorialMode.optional(),
  branding: PublisherProfileV1Schema.shape.branding.extend({
    design: PublisherDesignSchema.optional(),
  }),
  features: PublisherProfileV1Schema.shape.features.extend(liveChannels.partial().shape),
  startProtection: PublisherProtectionRuleSchema,
  // Explicit opt-in for the bundled, public teaching example. No book link is implied.
  classroomDemo: z.literal(true).optional(),
  quizRules: PublisherQuizRulesSchema.optional(),
  operatorTexts: operatorTexts.optional(),
  appearance: z.enum(['STANDARD', 'SCHOOLBOOK']).optional(),
})
  .refine(
    (p) =>
      p.editorialMode !== 'SIMPLE' ||
      (p.templateExport === 'ACCOUNT' && p.creation === 'EDITORIAL'),
    { path: ['editorialMode'] },
  )
  .refine(
    (p) =>
      !p.branding.design?.texts || p.locales.every((locale) => p.branding.design?.texts?.[locale]),
    { path: ['branding', 'design', 'texts'] },
  )
  .refine(
    (p) => {
      const design = p.branding.design;
      if (!design?.texts || !Object.values(design.texts).some((t) => t?.learner)) return true;
      return (
        p.creation === 'EDITORIAL' &&
        design.navigation?.channels.includes('CLASSROOM') === true &&
        p.locales.every((locale) => design.texts?.[locale]?.learner) &&
        (!Object.values(design.texts).some((t) => t?.learner?.live) ||
          p.locales.every((locale) => design.texts?.[locale]?.learner?.live))
      );
    },
    { path: ['branding', 'design', 'texts'] },
  )
  .refine(
    (p) => {
      const menu = p.branding.design?.navigation;
      return (
        !menu ||
        menu.channels.some(
          (id) =>
            id === 'CLASSROOM' ||
            (id === 'EVENT' ? p.features.qa : p.features.quickFeedback) !== false,
        )
      );
    },
    { path: ['branding', 'design', 'navigation', 'channels'] },
  )
  .refine((p) => !p.branding.design?.logoDarkPath || !!p.branding.logoPath, {
    path: ['branding', 'logoPath'],
  })
  .refine(
    (p) =>
      !p.branding.design?.colors ||
      p.branding.primaryColor.toLowerCase() ===
        p.branding.design.colors.light.primary.toLowerCase(),
    { path: ['branding', 'primaryColor'] },
  )
  .refine((p) => !p.operatorTexts || p.locales.every((locale) => p.operatorTexts?.[locale]), {
    path: ['operatorTexts'],
  });
export const PublisherProfileSchema = z.discriminatedUnion('schemaVersion', [
  PublisherProfileV1Schema,
  PublisherProfileV2Schema,
]);
export type PublisherProfile = z.infer<typeof PublisherProfileSchema>;

export function simpleEditorial(profile: PublisherProfile) {
  return profile.schemaVersion === 2 && profile.editorialMode === 'SIMPLE';
}

export function publisherLiveChannels(profile: PublisherProfile | null): PublisherLiveChannels {
  const features = profile?.schemaVersion === 2 ? profile.features : undefined;
  return { qa: features?.qa ?? true, quickFeedback: features?.quickFeedback ?? true };
}

export function publisherProtectionRule(profile: PublisherProfile): PublisherProtectionRule {
  return profile.schemaVersion === 1
    ? { allowed: [profile.startProtection], default: profile.startProtection }
    : profile.startProtection;
}
export function publisherLaunchMode(value: PublisherProtection) {
  return value === 'OPEN' ? ('NONE' as const) : value;
}

export const PublisherProtectionStatusSchema = z.strictObject({
  rule: PublisherProtectionRuleSchema,
  choice: PublisherProtectionSchema.nullable(),
  blocked: z.boolean(),
});
export type PublisherProtectionStatus = z.infer<typeof PublisherProtectionStatusSchema>;

export const PublisherIdentitySchema = z.strictObject({
  name: label,
  domain: PublisherProfileV1Schema.shape.domain,
});
export const PublisherResultWindowSchema = z.strictObject({
  policy: PublisherProfileV1Schema.shape.results,
  endsAt: z.iso.datetime().nullable(),
});
export type PublisherResultWindow = z.infer<typeof PublisherResultWindowSchema>;

// Öffentliche Oberfläche ohne Zugangsdaten, interne Regeln oder Rechte.
export const PublisherPresentationSchema = PublisherProfileV1Schema.pick({
  version: true,
  branding: true,
  locales: true,
  creation: true,
})
  .extend({
    branding: PublisherProfileV2Schema.shape.branding,
    editorialAccess: z.boolean(),
    // Bisherige Server melden nur die Profilrevision. Der Modus verrät keine Kontorechte.
    editorialMode: editorialMode.optional(),
    liveChannels: liveChannels.optional(),
    demoMode: z.enum(['PREVIEW', 'LIVE']).optional(),
    operatorTexts: operatorTexts.optional(),
    appearance: PublisherProfileV2Schema.shape.appearance,
    importFields: importFields.optional(),
  })
  .nullable();
export type PublisherPresentation = NonNullable<z.infer<typeof PublisherPresentationSchema>>;

/** Gemeinsame Angaben für die lokalisierte HTML-Startseite und den Browser nach dem Profilabruf. */
export function publisherHomeMetadata(
  profile: PublisherPresentation | null,
  locale: (typeof APP_LOCALES)[number],
  origin: string,
) {
  const design = profile?.branding.design;
  const copy = design?.seo?.[locale];
  if (!profile || !design || (!copy && !design.shareImagePath)) return null;
  const siteName = profile.branding.name;
  const texts = design.texts?.[locale] ?? design.texts?.[profile.locales[0]!];
  const image =
    design.shareImagePath ??
    (design.whiteLabel ? (design.pwa?.icon512 ?? profile.branding.logoPath) : undefined);
  return {
    siteName,
    title:
      copy?.title ??
      (design.whiteLabel ? (texts?.title ? texts.title + ' · ' : '') + siteName : undefined),
    description:
      copy?.description ?? (design.whiteLabel ? (texts?.subtitle ?? siteName) : undefined),
    image: image && origin + image,
  };
}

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
export function publisherActions(
  rights: PublisherRights,
  profile?: PublisherProfile,
): PublisherAction[] {
  // Bestehende Lesezugänge erhalten bei einem Profilwechsel niemals Schreibrechte.
  if (profile && simpleEditorial(profile)) {
    return rights.role === 'READER' ? [] : ['VIEW', 'EDIT', 'EXPORT_QUIZ', 'EXPORT_WORKSPACE'];
  }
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
  editorialMode: editorialMode.optional(),
  quizRules: PublisherQuizRulesSchema.optional(),
  protectionRule: PublisherProtectionRuleSchema.optional(),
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
    expectedActiveVersion: PublisherProfileV1Schema.shape.version,
  }),
  z.strictObject({
    operation: z.literal('activate'),
    profile: PublisherProfileSchema,
    // null bestätigt die erstmalige Einrichtung. Alte Betriebsaufträge haben keine Vorbedingung.
    expectedActiveVersion: PublisherProfileV1Schema.shape.version.nullable().optional(),
  }),
  z.strictObject({
    operation: z.enum(['activateIfLinksUnchanged', 'activateIfEnabledLinksUnchanged']),
    profile: PublisherProfileV2Schema,
    expectedActiveVersion: PublisherProfileV1Schema.shape.version,
  }),
  PublisherProvisionSchema.extend({ operation: z.literal('provision') }),
  account.extend({ operation: z.literal('resetPassword'), newPassword: newPublisherPassword }),
  account.extend({ operation: z.literal('link'), workspace: label, rights: PublisherRightsSchema }),
  account.extend({ operation: z.literal('account'), active: z.boolean() }),
  z.strictObject({ operation: z.literal('workspace'), workspace: label, active: z.boolean() }),
]);
