import { Marked } from 'marked';
import { z } from 'zod';
import {
  PublisherWorkspaceInputSchema,
  PublisherIdentitySchema,
  PublisherProtectionStatusSchema,
  type PublisherQuizRules,
} from './publisher';
import {
  QUIZ_UPLOAD_MAX_PAYLOAD_BYTES,
  QUIZ_UPLOAD_MAX_QUESTIONS,
  QuizExportV2Schema,
  QuizImportSchema,
  QuizUploadInputSchema,
  type QuizExport,
} from './schemas';

const markdown = new Marked();

/** Only for the built-in showcase. Publisher documents require absolute HTTPS image URLs. */
export function publisherDemoDocument(payload: unknown, domain: string) {
  const document = QuizImportSchema.parse(payload);
  const base = 'https://' + domain;
  const quiz = document.quiz;
  if (quiz.motifImageUrl?.startsWith('/assets/demo/'))
    quiz.motifImageUrl = base + quiz.motifImageUrl;
  for (const q of quiz.questions)
    q.text = q.text.replaceAll('](/assets/demo/', '](' + base + '/assets/demo/');
  quiz.description = quiz.description?.replaceAll('arsnova.eu', domain);
  quiz.enableLearningDebrief = true;
  return document;
}

function httpsImage(href: string) {
  if (!/^https:\/\//i.test(href) || /[\s\\]/.test(href) || !URL.canParse(href)) return false;
  const url = new URL(href);
  return !url.username && !url.password;
}

function validMedia(text: string) {
  if (!text.includes('![') && !text.includes('<')) return true;
  let valid = true;
  // Auch Referenzbilder, Tabellen und verschachtelte Formatierung prüfen.
  // Codebeispiele bleiben Text. Niemals eine Bildquelle vom Server abrufen.
  markdown.walkTokens(markdown.lexer(text), (token) => {
    if (
      token.type === 'image' &&
      (!token.text.replace(/&(?:nbsp|#0*160|#x0*a0);|[\u200b-\u200d]/gi, '').trim() ||
        !httpsImage(token.href))
    )
      valid = false;
    if (
      token.type === 'html' &&
      /<\s*(?:img|picture|source|video|audio|svg|iframe|object|embed)\b/i.test(token.raw)
    )
      valid = false;
  });
  return valid;
}

function validateDraft({ quiz }: QuizExport, ctx: z.RefinementCtx) {
  const issue = (path: (number | string)[], message: string) =>
    ctx.addIssue({ code: 'custom', path: ['quiz', ...path], message });
  if (
    quiz.questions.length > QUIZ_UPLOAD_MAX_QUESTIONS ||
    new TextEncoder().encode(JSON.stringify(quiz)).byteLength > QUIZ_UPLOAD_MAX_PAYLOAD_BYTES
  ) {
    issue([], 'Quiz exceeds publisher limits');
    return;
  }
  // Nur die Prüfprojektion normalisieren. Das gespeicherte Dokument behält
  // null, deaktivierte Fragen, Quell-IDs und alle Export-Einstellungen.
  const checked = QuizUploadInputSchema.safeParse({
    ...quiz,
    questions: quiz.questions.map((q) =>
      Object.fromEntries(Object.entries(q).filter(([, value]) => value !== null)),
    ),
  });
  if (!checked.success) {
    for (const error of checked.error.issues)
      ctx.addIssue({ code: 'custom', path: ['quiz', ...error.path], message: error.message });
    return;
  }
  if (!quiz.name.trim()) issue(['name'], 'Missing quiz name');
  if (quiz.motifImageUrl && !httpsImage(quiz.motifImageUrl))
    issue(['motifImageUrl'], 'Expected HTTPS image');
  if (![quiz.name, quiz.description, quiz.motifImageCredit].every((v) => !v || validMedia(v)))
    issue([], 'Invalid quiz media');
  if ('learningObjectives' in quiz) {
    const ids = [
      quiz.sourceQuizId,
      ...quiz.questions.map((q) => q.sourceQuestionId),
      ...quiz.learningObjectives.objectives.map((o) => o.id),
    ];
    if (new Set(ids.map((id) => id.toLowerCase())).size !== ids.length)
      issue([], 'Duplicate source identity');
    for (const [i, objective] of quiz.learningObjectives.objectives.entries())
      if (!validMedia(objective.text))
        issue(['learningObjectives', 'objectives', i, 'text'], 'Invalid media');
  }
  checked.data.questions.forEach((q, index) => {
    const path = ['questions', index];
    const fields = [
      q.text,
      ...q.answers.map((a) => a.text),
      ...(q.matchingPairs ?? []).flatMap((p) => [p.left, p.right]),
      ...(q.orderingItems ?? []).map((item) => item.text),
      ...(q.categories ?? []).map((category) => category.name),
      ...(q.categorizationItems ?? []).map((item) => item.text),
    ];
    if (fields.some((text) => !text.trim())) issue(path, 'Missing content');
    if (
      ![
        ...fields,
        q.ratingLabelMin,
        q.ratingLabelMax,
        q.confidenceLabelLow,
        q.confidenceLabelHigh,
      ].every((text) => !text || validMedia(text))
    )
      issue(path, 'Expected HTTPS image with alternative text');

    // Zusätzliche Editorregeln für Formate ohne eigene Upload-Prüfung.
    if (q.type === 'FREETEXT' || q.type === 'RATING') {
      if (q.answers.length) issue([...path, 'answers'], 'Unexpected answers');
    }
    if (q.type === 'RATING') {
      if ((q.ratingMin ?? 1) !== 1 || ![5, 10].includes(q.ratingMax ?? 5))
        issue(path, 'Invalid rating scale');
    } else if (
      [q.ratingMin, q.ratingMax, q.ratingLabelMin, q.ratingLabelMax].some((v) => v !== undefined)
    ) {
      issue(path, 'Unexpected rating scale');
    }
    if (q.type === 'SURVEY' || q.type === 'SINGLE_CHOICE' || q.type === 'MULTIPLE_CHOICE') {
      const correct = q.answers.filter((a) => a.isCorrect).length;
      if (
        q.answers.length < 2 ||
        (q.type === 'SURVEY' && correct !== 0) ||
        (q.type === 'SINGLE_CHOICE' && correct !== 1) ||
        (q.type === 'MULTIPLE_CHOICE' && correct === 0)
      )
        issue([...path, 'answers'], 'Invalid choice answers');
    }
  });
}

const revision = z.int().positive().max(2147483647);
export const PublisherQuizStatusSchema = z.enum([
  'active',
  'draft',
  'published',
  'changed',
  'archived',
  'all',
]);
export const PublisherQuizSortSchema = z.enum([
  'updated-desc',
  'created-desc',
  'published-desc',
  'title-asc',
  'title-desc',
  'questions-asc',
  'questions-desc',
]);
export const PublisherListQuizzesSchema = PublisherWorkspaceInputSchema.extend({
  limit: z.int().min(1).max(50).default(20),
  cursor: z.uuid().optional(),
  includeArchived: z.boolean().optional(),
  status: PublisherQuizStatusSchema.optional(),
  sort: PublisherQuizSortSchema.optional(),
  search: z.string().trim().min(1).max(200).optional(),
}).refine(({ status, includeArchived }) => status === undefined || includeArchived === undefined, {
  message: 'Use either status or includeArchived',
});
export const PublisherGetQuizSchema = PublisherWorkspaceInputSchema.extend({ quizId: z.uuid() });
export const PublisherSecretSchema = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('NONE') }),
  z.strictObject({
    mode: z.literal('PASSWORD'),
    secret: z
      .string()
      .min(12)
      .max(256)
      .refine((v) => v.trim().length >= 12),
  }),
  z.strictObject({ mode: z.literal('TOKEN'), secret: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/) }),
]);

// Ohne ausdrücklichen Auftrag bleibt auch ein Import immer ein Entwurf.
const release = z.strictObject({
  requestId: z.uuid(),
  expectedProfileVersion: revision,
  expectedPolicyRevision: revision.nullable(),
  protection: z.union([PublisherSecretSchema, z.strictObject({ mode: z.literal('KEEP') })]),
});
export type PublisherSimpleRelease = z.infer<typeof release>;
export const PublisherCreateQuizSchema = PublisherWorkspaceInputSchema.extend({
  document: QuizImportSchema.superRefine(validateDraft),
  release: release.optional(),
});
export const PublisherDraftSchema = QuizExportV2Schema.superRefine(validateDraft);
export const PublisherSaveQuizSchema = PublisherGetQuizSchema.extend({
  expectedRevision: revision,
  document: PublisherDraftSchema,
  release: release.optional(),
});

export const PublisherLegacyWorkspaceExportSchema = z.strictObject({
  publisher: PublisherIdentitySchema,
  exportedAt: z.iso.datetime(),
  documents: z.array(QuizExportV2Schema),
});

export const PublisherExportQuizSchema = PublisherGetQuizSchema.extend({
  expectedRevision: revision,
});
export type PublisherExportQuiz = z.infer<typeof PublisherExportQuizSchema>;

export const PublisherQuizSummarySchema = PublisherGetQuizSchema.extend({
  archived: z.boolean(),
  name: z.string().min(1).max(200),
  description: z.string().max(5000).nullable(),
  questionCount: z.int().min(1).max(QUIZ_UPLOAD_MAX_QUESTIONS),
  revision,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  createdByAccountId: z.uuid(),
  updatedByAccountId: z.uuid(),
});
export const PublisherQuizPageSchema = z.strictObject({
  total: z.int().nonnegative(),
  items: z
    .array(
      PublisherQuizSummarySchema.extend({
        publishedRevision: revision.nullable(),
        address: z
          .url({ protocol: /^https$/ })
          .nullable()
          .optional(),
        publishedAt: z.iso.datetime().nullable(),
      }),
    )
    .max(50),
  nextCursor: z.uuid().nullable(),
});
export const PublisherQuizDetailSchema = PublisherQuizSummarySchema.extend({
  document: QuizExportV2Schema,
  startProtection: PublisherProtectionStatusSchema.optional(),
  simple: z
    .strictObject({
      policyRevision: revision,
      address: z.url({ protocol: /^https$/ }).nullable(),
    })
    .optional(),
});

export type PublisherQuizStatus = z.infer<typeof PublisherQuizStatusSchema>;
export type PublisherQuizSort = z.infer<typeof PublisherQuizSortSchema>;
export type PublisherListQuizzes = z.infer<typeof PublisherListQuizzesSchema>;
export type PublisherGetQuiz = z.infer<typeof PublisherGetQuizSchema>;
export type PublisherCreateQuiz = z.infer<typeof PublisherCreateQuizSchema>;
export type PublisherSaveQuiz = z.infer<typeof PublisherSaveQuizSchema>;
export type PublisherQuizDetail = z.infer<typeof PublisherQuizDetailSchema>;
export type PublisherQuizPage = z.infer<typeof PublisherQuizPageSchema>;

// Dieselben Feldpfade bei Dateiübernahme, Bearbeitung, Veröffentlichung und Buchstart.
export function publisherQuizConflicts(
  quiz: Pick<
    QuizExport['quiz'],
    keyof NonNullable<PublisherQuizRules['switches']> | 'bonusTokenCount' | 'backgroundMusic'
  > & { questions: readonly { type: string }[] },
  rules?: PublisherQuizRules,
) {
  const conflicts: string[] = [];
  if (!rules) return conflicts;
  const types = rules.questionTypes;
  if (types)
    quiz.questions.forEach((question, index) => {
      if (!types.some((type) => type === question.type))
        conflicts.push('quiz.questions[' + index + '].type');
    });
  for (const [field, rule] of Object.entries(rules.switches ?? {})) {
    if (
      rule &&
      rule.state !== 'DEFAULT' &&
      quiz[field as keyof typeof quiz] !== (rule.state === 'BLOCKED' ? false : rule.value)
    )
      conflicts.push('quiz.' + field);
  }
  for (const field of ['backgroundMusic', 'bonusTokenCount'] as const) {
    if (rules[field] === 'BLOCKED' && quiz[field] !== undefined && quiz[field] !== null)
      conflicts.push('quiz.' + field);
  }
  return conflicts;
}
