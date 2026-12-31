import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { Prisma } from '@prisma/client';
import { TRPCError } from '@trpc/server';
import {
  PublisherPublicationDocumentSchema,
  PublisherBindingSchema,
  PublisherGameOptionsSchema,
  QuizUploadInputSchema,
  liveObjectiveReferences,
  publisherDemoDocument,
  type PublisherDemoStart,
  type PublisherPreviewInput,
  type PublisherStartInput,
  type PublisherPreview,
  type QuizExportV2,
} from '@arsnova/shared-types';
import type { Context } from '../trpc';
import { checkSharedSecretLoginAttempt } from './adminLoginProtection';
import { matchesPassword } from './publisherAuth';
import { activePublisherProfile, publisherContent, publisherDemoMode } from './publisherProfile';
import { checkPublisherRules, copyForImport } from './publisherQuiz';
import { resolveLaunchTarget } from './publisherPublication';
import { capabilityHashesEqual, hashCapabilityIndex } from './capabilityCrypto';
import { chargeFreeQuizStorage, writeQuizSnapshot } from './freeQuiz';
import { resumeFreeQuizStart, rememberFreeQuizStart } from './freeQuizStart';
import { runReplica } from './quizRuns';
import { productionRuns } from './publisherRuntime';
import { createCredentialBoundHostToken } from './hostAuth';

type Tx = Prisma.TransactionClient;
type Target = NonNullable<Awaited<ReturnType<typeof resolveLaunchTarget>>>;
type Receipt = NonNullable<Awaited<ReturnType<typeof resumeFreeQuizStart>>>;
function deny(): never {
  throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Publisher launch denied' });
}
function changed(): never {
  throw new TRPCError({ code: 'CONFLICT', message: 'Publisher launch changed' });
}

async function requireLaunchRuntime(tx: Tx) {
  if (!runReplica) deny();
  const [state] = productionRuns
    ? await tx.$queryRaw<
        { ready: boolean }[]
      >`SELECT public.arsnova_run_contract()=1 AND public.arsnova_publisher_ready() AS ready`
    : await tx.$queryRaw<
        { ready: boolean }[]
      >`SELECT arsnova_run_contract()=1 AND phase0a_ready() AS ready`;
  if (!state?.ready) throw new TRPCError({ code: 'SERVICE_UNAVAILABLE' });
}

async function reservePreview(slug: string) {
  // Schutz vor teuren Prüfungen über beide Apps, ohne die Schul-IP als Identität zu verwenden.
  for (const [key, limit] of [
    [slug.toLowerCase(), 60],
    ['total', 240],
  ] as const) {
    const permit = await checkSharedSecretLoginAttempt('publisher:preview:' + key, {
      windowSeconds: 60,
      globalAttemptsPerWindow: limit,
      delayBaseMs: 0,
      delayMaxMs: 0,
    });
    if (!permit.allowed)
      throw new TRPCError({
        code: 'TOO_MANY_REQUESTS',
        cause: { retryAfterSeconds: permit.retryAfterSeconds },
      });
  }
}
function proofHash({ operationId, retryProof, slug, version }: PublisherPreview['attempt']) {
  return hashCapabilityIndex(
    JSON.stringify({ operationId, retryProof, slug, version }),
    'publisher-preview-v1',
  );
}

async function publication(tx: Tx, target: Target) {
  const { row, version } = target;
  const record = await tx.publisherPublication.findUnique({
    where: { id: version.publishedVersionId, quizId: row.id },
    select: { revision: true, document: true },
  });
  if (!record) changed();
  const parsed = PublisherPublicationDocumentSchema.safeParse(record.document);
  if (!parsed.success) throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT' });
  checkPublisherRules(target.profile, parsed.data);
  const quiz = parsed.data.quiz;
  const questions = quiz.questions.filter((q) => q.enabled).sort((a, b) => a.order - b.order);
  const adjustments = {
    selection: row.allowSelection,
    order: row.allowOrder,
    timer: row.allowTimer,
    presentation: row.allowPresentation,
    ...(row.allowGameOptions && { gameOptions: true }),
  };
  return { document: parsed.data, quiz, questions, adjustments, revision: record.revision };
}

export async function previewLaunch(input: PublisherPreviewInput): Promise<PublisherPreview> {
  if (!runReplica) deny();
  await reservePreview(input.slug);
  const first = await publisherContent((tx) => resolveLaunchTarget(tx, input.slug));
  if (!first) deny();
  // scrypt läuft außerhalb der Transaktion. Danach auch den Hash erneut vergleichen.
  if (
    first.version.mode !== 'NONE' &&
    (!input.secret ||
      !(await matchesPassword(input.secret, first.row.launchSecretHash ?? undefined)))
  )
    deny();
  return publisherContent(async (tx) => {
    await requireLaunchRuntime(tx);
    const target = await resolveLaunchTarget(tx, input.slug);
    if (
      !target ||
      !isDeepStrictEqual(first.version, target.version) ||
      first.row.launchSecretHash !== target.row.launchSecretHash
    )
      changed();
    const { quiz, questions, adjustments } = await publication(tx, target);
    const attempt = {
      slug: input.slug,
      version: target.version,
      operationId: randomUUID(),
      retryProof: randomUUID(),
    };
    await tx.publisherLaunchAttempt.deleteMany({ where: { expiresAt: { lte: new Date() } } });
    await tx.publisherLaunchAttempt.create({
      data: {
        operationId: attempt.operationId,
        proofHash: proofHash(attempt),
        expiresAt: new Date(Date.now() + 15 * 60_000),
      },
    });
    return {
      attempt,
      adjustments,
      name: quiz.name,
      preset: 'PLAYFUL',
      ...(adjustments.gameOptions && {
        gameOptions: PublisherGameOptionsSchema.strip().parse({
          ...quiz,
          teamCount: quiz.teamCount ?? undefined,
        }),
      }),
      questions: questions.map((q) => ({
        id: q.sourceQuestionId,
        text: q.text,
        timer: q.timer ?? quiz.defaultTimer ?? null,
      })),
      objectives: quiz.learningObjectives.objectives.map((o) => ({
        id: o.id,
        revision: o.revision,
        references: liveObjectiveReferences(o),
      })),
    };
  });
}

export function preparePublisherUpload(
  {
    quiz,
    questions,
    adjustments,
  }: {
    quiz: QuizExportV2['quiz'];
    questions: QuizExportV2['quiz']['questions'];
    adjustments: PublisherPreview['adjustments'];
  },
  options: PublisherStartInput['options'],
  peerInstruction: boolean,
) {
  const { selection, timer, preset } = options;
  const chosen = new Set(selection);
  const ordered = questions.filter((q) => chosen.has(q.sourceQuestionId));
  if (
    !selection.length ||
    ordered.length !== selection.length ||
    (!adjustments.selection && ordered.length !== questions.length) ||
    (!adjustments.order && ordered.some((q, i) => q.sourceQuestionId !== selection[i])) ||
    (!adjustments.timer && timer !== undefined) ||
    (!adjustments.gameOptions && options.gameOptions !== undefined) ||
    (!adjustments.presentation &&
      (preset !== undefined || options.hidePresenterVotes || options.hideParticipantVotes))
  ) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid publisher selection' });
  }
  const byId = new Map(ordered.map((q) => [q.sourceQuestionId, q]));
  const objectives = quiz.learningObjectives.objectives.filter((o) =>
    liveObjectiveReferences(o).every((id) => chosen.has(id)),
  );
  const result = QuizUploadInputSchema.safeParse({
    ...quiz,
    ...options.gameOptions,
    historyScopeId: randomUUID(),
    preset: preset ?? 'PLAYFUL',
    enablePeerInstruction: peerInstruction && (quiz.enablePeerInstruction ?? true),
    learningObjectives: { ...quiz.learningObjectives, objectives },
    ...(timer !== undefined && { defaultTimer: timer, timerScaleByDifficulty: false }),
    questions: selection.map((id, order) => {
      const q = byId.get(id)!;
      const fields = Object.fromEntries(
        Object.entries(q).filter(([key, value]) => key !== 'enabled' && value !== null),
      );
      return { ...fields, order, ...(timer !== undefined && { timer }) };
    }),
  });
  if (!result.success) throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT' });
  return result.data;
}

async function grant(tx: Tx, receipt: Receipt) {
  const { hostRecoveryCard, ...room } = receipt;
  if (!room.quizRunId || room.resumeAfterClose === undefined) deny();
  // Kein Wechsel zwischen Wiederholungsprüfung und Ausstellung des Host-Zugangs.
  const { token } = await createCredentialBoundHostToken(
    { sessionCode: room.code, credentialVersion: 1 },
    tx,
  );
  return {
    ...room,
    quizRunId: room.quizRunId,
    resumeAfterClose: room.resumeAfterClose,
    hostToken: token,
    ...(room.resumeAfterClose && { hostRecoveryCard }),
  };
}

export function startProtectedSession(
  ctx: Context,
  input: PublisherStartInput,
  chargeRoom: (ctx: Context) => Promise<void>,
  create: (tx: Tx, quizId: string, preset: 'PLAYFUL' | 'SERIOUS') => Promise<Receipt>,
) {
  if (!runReplica) deny();
  return publisherContent(async (tx) => {
    // Serialisierung je Versuch vor jeder neuen Buchung. Eine verbrauchte
    // Vorschau bleibt auch nach Löschung oder Quarantäne der Quittung gesperrt.
    const replay = await resumeFreeQuizStart(tx, input);
    if (replay) return grant(tx, replay);
    await requireLaunchRuntime(tx);
    const where = { operationId: input.operationId };
    const attempt = await tx.publisherLaunchAttempt.findUnique({ where });
    if (
      !attempt ||
      attempt.consumed ||
      attempt.expiresAt <= new Date() ||
      !capabilityHashesEqual(attempt.proofHash, proofHash(input))
    )
      deny();
    const target = await resolveLaunchTarget(tx, input.slug);
    if (!target || !isDeepStrictEqual(input.version, target.version)) changed();
    const source = await publication(tx, target);
    const { profile, row } = target;
    const { resumeAfterClose, results, features, reveal, creation } = profile;
    const upload = preparePublisherUpload(source, input.options, features.peerInstruction);
    if (input.options.gameOptions) {
      // Eine Freigabe am Buchlink kann Instanzregeln nicht lockern.
      checkPublisherRules(profile, {
        ...source.document,
        quiz: { ...source.quiz, ...input.options.gameOptions },
      });
    }
    const binding = PublisherBindingSchema.parse({
      ...target.version,
      workspaceId: row.workspaceId,
      quizId: row.id,
      revision: source.revision,
      rules: { resumeAfterClose, results, features, reveal, creation },
      adjustments: source.adjustments,
      options: input.options,
    });
    return createPublisherRoom(tx, ctx, input, upload, binding, chargeRoom, create);
  });
}

async function createPublisherRoom(
  tx: Tx,
  ctx: Context,
  input: PublisherStartInput | PublisherDemoStart,
  upload: ReturnType<typeof preparePublisherUpload>,
  binding: ReturnType<typeof PublisherBindingSchema.parse>,
  chargeRoom: Parameters<typeof startProtectedSession>[2],
  create: Parameters<typeof startProtectedSession>[3],
) {
  await chargeFreeQuizStorage(ctx, upload);
  await chargeRoom(ctx);
  const quiz = await writeQuizSnapshot(tx, upload, undefined, binding);
  const receipt = {
    ...(await create(tx, quiz.id, upload.preset ?? 'PLAYFUL')),
    resumeAfterClose: binding.rules.resumeAfterClose.teacher,
  };
  if ('slug' in input) {
    await tx.publisherLaunchAttempt.update({
      where: { operationId: input.operationId },
      data: { consumed: true },
    });
  }
  await rememberFreeQuizStart(tx, input, receipt);
  return grant(tx, receipt);
}

// Only trusted, bundled teaching material. Neither the browser nor a book link supplies content.
export async function startPublisherDemo(
  ctx: Context,
  input: PublisherDemoStart,
  chargeRoom: Parameters<typeof startProtectedSession>[2],
  create: Parameters<typeof startProtectedSession>[3],
) {
  if (!runReplica) deny();
  return publisherContent(async (tx) => {
    const replay = await resumeFreeQuizStart(tx, input);
    if (replay) return grant(tx, replay);
    await requireLaunchRuntime(tx);
    const profile = await activePublisherProfile(tx);
    if (publisherDemoMode(profile) !== 'LIVE' || !profile.locales.includes(input.locale)) deny();
    if (profile.version !== input.profileVersion) changed();
    const root = join(__dirname, '../../../frontend');
    const assets = existsSync(join(root, 'src/assets/demo'))
      ? join(root, 'src')
      : join(root, 'dist', input.locale);
    const file = join(assets, 'assets/demo', 'quiz-demo-showcase.' + input.locale + '.json');
    const source = publisherDemoDocument(JSON.parse(await readFile(file, 'utf8')), profile.domain);
    const document = copyForImport(source);
    checkPublisherRules(profile, document);
    const { quiz } = document;
    const adjustments = { selection: false, order: false, timer: false, presentation: false };
    const options = { selection: quiz.questions.map((q) => q.sourceQuestionId) };
    const { resumeAfterClose, results, features, reveal, creation } = profile;
    const upload = preparePublisherUpload(
      { quiz, questions: quiz.questions, adjustments },
      options,
      features.peerInstruction,
    );
    const binding = PublisherBindingSchema.parse({
      demoLocale: input.locale,
      profileVersion: profile.version,
      mode: 'NONE',
      quizId: quiz.sourceQuizId,
      workspaceId: null,
      publishedVersionId: null,
      revision: 1,
      policyRevision: 1,
      rules: { resumeAfterClose, results, features, reveal, creation },
      adjustments,
      options,
    });
    return createPublisherRoom(tx, ctx, input, upload, binding, chargeRoom, create);
  });
}
