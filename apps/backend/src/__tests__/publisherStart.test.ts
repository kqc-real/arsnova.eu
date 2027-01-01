import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, expect, it, vi } from 'vitest';
import {
  APP_LOCALES,
  PublisherProfileV2Schema,
  QuizExportV2Schema,
  type PublisherPreview,
} from '@arsnova/shared-types';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const db = vi.hoisted(() => ({
  $executeRaw: vi.fn(),
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
  publisherQuiz: { findFirst: vi.fn() },
  publisherPublication: { findUnique: vi.fn() },
  publisherLaunchAttempt: {
    create: vi.fn(),
    findUnique: vi.fn(),
    deleteMany: vi.fn(),
    update: vi.fn(),
  },
  freeQuizStartReplay: { findUnique: vi.fn(), create: vi.fn() },
  quiz: { create: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
  quizLearningObjectiveBundle: { create: vi.fn() },
}));
const controls = vi.hoisted(() => ({
  reserve: vi.fn(),
  room: vi.fn(),
  charge: vi.fn(),
  attempt: vi.fn(),
  storage: vi.fn(),
  runReplica: true,
  demoProfile: vi.fn(),
}));
vi.mock('../db', () => ({ prisma: db }));
vi.mock('../lib/quizRuns', () => controls);
vi.mock('../lib/hostAuth', () => ({
  createCredentialBoundHostToken: async () => ({ token: 'host' }),
}));
vi.mock('../lib/adminLoginProtection', () => ({ checkSharedSecretLoginAttempt: controls.reserve }));
vi.mock('../lib/rateLimit', () => ({
  checkQuizUploadAttemptRate: controls.attempt,
  checkQuizUploadStorageRate: controls.storage,
}));
vi.mock('../routers/session', () => ({
  chargeRoomCreation: controls.charge,
  createRoom: controls.room,
}));
vi.mock('../lib/publisherProfile', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/publisherProfile')>()),
  activePublisherProfile: async () =>
    controls.demoProfile() ?? {
      schemaVersion: 1,
      version: 1,
      startProtection: 'OPEN',
      creation: 'EDITORIAL',
      features: { editorialAccess: true, peerInstruction: false },
      reveal: 'HOST',
      results: { retention: 'NONE', laterExport: false },
      resumeAfterClose: { teacher: false, participant: false },
    },
  publisherContent: (fn: (tx: typeof db) => unknown) => fn(db),
}));
import { publisherRouter } from '../routers/publisher';
import { createOpaqueCapability, createHostSupportId } from '../lib/capabilityCrypto';

const api = publisherRouter.createCaller({});
const slug = randomUUID(),
  quizId = randomUUID(),
  sessionId = randomUUID(),
  quizRunId = randomUUID();
const row = {
  id: randomUUID(),
  workspaceId: randomUUID(),
  publishedVersionId: randomUUID(),
  linkEnabled: true,
  launchSecretHash: null,
  launchAccessMode: 'NONE',
  policyRevision: 1,
  allowSelection: true,
  allowOrder: true,
  allowTimer: true,
  allowPresentation: true,
};
const document = QuizExportV2Schema.parse(
  JSON.parse(readFileSync('../../scripts/phase-0b/fixtures/quiz-v2.json', 'utf8')),
);
document.quiz.questions[3]!.enabled = false;
const start = (view: PublisherPreview) => ({
  ...view.attempt,
  options: { selection: view.questions.map((q) => q.id) },
  timeZone: 'UTC',
});
const preview = () => api.previewLaunch({ slug });
beforeEach(() => {
  vi.resetAllMocks();
  controls.runReplica = true;
  controls.reserve.mockResolvedValue({ allowed: true });
  controls.attempt.mockResolvedValue({ allowed: true });
  controls.storage.mockResolvedValue({ allowed: true });
  db.$queryRaw.mockResolvedValue([{ ready: true }]);
  db.publisherQuiz.findFirst.mockResolvedValue(row);
  db.publisherPublication.findUnique.mockResolvedValue({ revision: 2, document });
  db.publisherLaunchAttempt.create.mockImplementation(({ data }) =>
    db.publisherLaunchAttempt.findUnique.mockResolvedValue(data),
  );
  db.quiz.create.mockResolvedValue({ id: quizId });
  controls.room.mockResolvedValue({
    quizId,
    sessionId,
    quizRunId,
    code: 'ABCDEF',
    status: 'LOBBY',
    quizName: 'Test',
    hostBrowserCapability: createOpaqueCapability(),
    hostRecoveryCard: { supportId: createHostSupportId(), recoveryCode: createOpaqueCapability() },
  });
});
trpcDodIt(
  {
    procedure: 'publisher.previewLaunch',
    case: 'happy',
    mode: 'direct',
    title: 'liefert nur aktive Aufgaben ohne Lösungen und ohne Quellgeheimnisse',
  },
  async () => {
    const view = await preview();
    expect(view.questions).toHaveLength(3);
    expect(JSON.stringify(view)).not.toMatch(/isCorrect|answers|launchSecret|Gelb"|sourceQuizId/);
    expect(JSON.stringify(db.publisherLaunchAttempt.create.mock.calls)).not.toContain(
      view.attempt.retryProof,
    );
  },
);
trpcDodIt(
  {
    procedure: 'publisher.previewLaunch',
    case: 'error',
    mode: 'direct',
    contract: 'TOO_MANY_REQUESTS',
    title: 'stoppt beim gemeinsamen Budget vor der Inhaltsabfrage',
  },
  async () => {
    controls.reserve.mockResolvedValueOnce({ allowed: false });
    await expect(preview()).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(db.publisherPublication.findUnique).not.toHaveBeenCalled();
  },
);
it('bleibt außerhalb des Labors oder bei unklarer Freigabe gesperrt', async () => {
  controls.runReplica = false;
  await expect(preview()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  controls.runReplica = true;
  db.$queryRaw.mockResolvedValue([]);
  await expect(preview()).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  expect(db.publisherPublication.findUnique).not.toHaveBeenCalled();
});
trpcDodIt(
  {
    procedure: 'publisher.startProtectedSession',
    case: 'happy',
    mode: 'direct',
    title: 'bindet Auswahl, Zeiten und Regeln ohne Legacy-Abgleich oder dauerhafte Karte',
  },
  async () => {
    const input = start(await preview());
    const [a, b] = input.options.selection;
    const result = await api.startProtectedSession({
      ...input,
      options: { selection: [b!, a!], timer: 45, preset: 'SERIOUS' },
    });
    expect(result.quizRunId).toBe(quizRunId);
    expect(result.hostRecoveryCard).toBeUndefined();
    expect(controls.attempt).toHaveBeenCalledOnce();
    expect(controls.storage).toHaveBeenCalledBefore(db.quiz.create);
    expect(controls.charge).toHaveBeenCalledBefore(db.quiz.create);
    expect(db.quiz.create.mock.calls[0]![0].data).toMatchObject({
      origin: 'PUBLISHER',
      publisherBinding: { policyRevision: 1, profileVersion: 1, revision: 2 },
      enablePeerInstruction: false,
      preset: 'SERIOUS',
      questions: {
        create: [
          { sourceQuestionId: b, timer: 45, order: 0 },
          { sourceQuestionId: a, timer: 45, order: 1 },
        ],
      },
    });
    expect(db.quiz.findMany).not.toHaveBeenCalled();
    expect(db.quiz.updateMany).not.toHaveBeenCalled();
  },
);
trpcDodIt(
  {
    procedure: 'publisher.startProtectedSession',
    case: 'error',
    mode: 'direct',
    contract: 'CONFLICT',
    title: 'prüft den Stand vor Anlage erneut',
  },
  async () => {
    const input = start(await preview());
    db.publisherQuiz.findFirst.mockResolvedValue({ ...row, policyRevision: 2 });
    await expect(api.startProtectedSession(input)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(db.quiz.create).not.toHaveBeenCalled();
  },
);
it('bindet Spieloptionen nur an die freigegebene Klasse, unabhängig von Präsentation und Timer', async () => {
  const locked = await preview();
  expect(locked.gameOptions).toBeUndefined();
  db.publisherQuiz.findFirst.mockResolvedValue({
    ...row,
    allowGameOptions: true,
    allowTimer: false,
    allowPresentation: false,
  });
  const view = await preview();
  const options = {
    ...view.gameOptions!,
    showLeaderboard: !document.quiz.showLeaderboard,
    enableSoundEffects: !document.quiz.enableSoundEffects,
  };
  expect(view.gameOptions?.showLeaderboard).toBe(document.quiz.showLeaderboard);
  const input = start(view);
  const send = () =>
    api.startProtectedSession({ ...input, options: { ...input.options, gameOptions: options } });
  db.publisherQuiz.findFirst.mockResolvedValue(row);
  await expect(send()).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  db.publisherQuiz.findFirst.mockResolvedValue({
    ...row,
    allowGameOptions: true,
    allowTimer: false,
    allowPresentation: false,
  });
  for (const field of [
    { defaultTimer: 40 },
    { preset: 'SERIOUS' },
    { enablePeerInstruction: true },
  ]) {
    await expect(
      api.startProtectedSession({
        ...input,
        options: { ...input.options, gameOptions: { ...options, ...field } },
      }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  }
  expect(db.quiz.create).not.toHaveBeenCalled();
  await send();
  expect(db.quiz.create.mock.calls[0]![0].data).toMatchObject({
    showLeaderboard: options.showLeaderboard,
    enableSoundEffects: options.enableSoundEffects,
    publisherBinding: {
      adjustments: { gameOptions: true, presentation: false, timer: false },
      options: { gameOptions: options },
    },
  });
  expect((await preview()).gameOptions).toEqual(view.gameOptions);
});

it('weist erfundene Stände, fremde Fragen und nicht freigegebene Änderungen ab', async () => {
  db.publisherQuiz.findFirst.mockResolvedValue({
    ...row,
    allowTimer: false,
    allowPresentation: false,
    allowOrder: false,
    allowSelection: false,
  });
  const input = start(await preview());
  const { selection } = input.options;
  for (const options of [
    { selection: [randomUUID()] },
    { selection: [...selection].reverse() },
    { selection: selection.slice(1) },
    { selection, timer: null },
    { selection, preset: 'SERIOUS' as const },
  ]) {
    await expect(api.startProtectedSession({ ...input, options })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
    });
  }
  await expect(
    api.startProtectedSession({ ...input, version: { ...input.version, policyRevision: 2 } }),
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  expect(db.quiz.create).not.toHaveBeenCalled();
});
it('prüft beide Uploadbudgets und die Gültigkeit vor jeder neuen Kopie', async () => {
  const input = start(await preview());
  controls.attempt.mockResolvedValueOnce({ allowed: false });
  await expect(api.startProtectedSession(input)).rejects.toMatchObject({
    code: 'TOO_MANY_REQUESTS',
  });
  controls.storage.mockResolvedValueOnce({ allowed: false });
  await expect(api.startProtectedSession(input)).rejects.toMatchObject({
    code: 'TOO_MANY_REQUESTS',
  });
  db.publisherLaunchAttempt.findUnique.mockResolvedValue({ expiresAt: new Date(0) });
  await expect(api.startProtectedSession(input)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  expect(db.quiz.create).not.toHaveBeenCalled();
});

const schoolbook = PublisherProfileV2Schema.parse(
  JSON.parse(readFileSync('../../deploy/production/profiles/arsnova.click.json', 'utf8')),
);
const demoRequest = () => ({
  operationId: randomUUID(),
  retryProof: randomUUID(),
  profileVersion: schoolbook.version,
  timeZone: 'Europe/Berlin',
  locale: 'de' as const,
});

trpcDodIt(
  {
    procedure: 'publisher.startDemo',
    case: 'happy',
    mode: 'direct',
    title: 'bindet nur die mitgelieferte Demo aller Sprachen an getrennte Probeläufe',
  },
  async () => {
    controls.demoProfile.mockReturnValue(schoolbook);
    for (const locale of APP_LOCALES) {
      const room = await api.startDemo({ ...demoRequest(), locale });
      expect(room.hostToken).toBe('host');
      expect(room.hostRecoveryCard).toBeUndefined();
      const snapshot = db.quiz.create.mock.lastCall![0].data;
      expect(snapshot.publisherBinding).toMatchObject({
        workspaceId: null,
        publishedVersionId: null,
        demoLocale: locale,
        rules: { results: schoolbook.results },
      });
      expect(snapshot.questions.create).toHaveLength(13);
      expect(snapshot.enableLearningDebrief).toBe(true);
      const report = JSON.parse(
        readFileSync('assets/instance-branding/reports/' + locale + '.json', 'utf8'),
      );
      expect(report.questions[5]).toMatchObject({
        questionOrder: 5,
        participantCount: 30,
        correctCount: 12,
        correctPercentage: 40,
        aggregationRound: 1,
        optionDistribution: [
          { text: '19', isCorrect: false, count: 3 },
          { text: '27', isCorrect: false, count: 12 },
          { text: '26', isCorrect: true, count: 12 },
          { text: '54', isCorrect: false, count: 3 },
        ],
        confidenceResult: {
          highConfidenceWrongCount: 9,
          highConfidenceWrongOptions: [expect.objectContaining({ text: '27', count: 9 })],
        },
      });
      expect(snapshot.motifImageUrl).toContain('https://arsnova.click/assets/demo/');
    }
    expect(new Set(db.quiz.create.mock.calls.map(([q]) => q.data.historyScopeId)).size).toBe(5);
    expect(controls.charge).toHaveBeenCalledTimes(5);
    expect(controls.storage).toHaveBeenCalledTimes(5);
    expect(db.publisherQuiz.findFirst).not.toHaveBeenCalled();
    expect(db.publisherPublication.findUnique).not.toHaveBeenCalled();
    expect(db.freeQuizStartReplay.create).toHaveBeenCalledTimes(5);
  },
);
trpcDodIt(
  {
    procedure: 'publisher.startDemo',
    case: 'error',
    mode: 'direct',
    contract: 'UNAUTHORIZED',
    title: 'sperrt den Probelauf bei fehlender Freigabe und geänderten Profilen',
  },
  async () => {
    const request = demoRequest();
    await expect(api.startDemo(request)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    for (const override of [
      { classroomDemo: undefined },
      { locales: ['en'] },
      { startProtection: { allowed: ['PASSWORD'] } },
    ]) {
      controls.demoProfile.mockReturnValue({ ...schoolbook, ...override });
      await expect(api.startDemo(request)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    }
    controls.demoProfile.mockReturnValue(schoolbook);
    await expect(api.startDemo({ ...request, profileVersion: 1 })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    await expect(
      api.startDemo(Object.assign({}, request, { upload: document })),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    controls.demoProfile.mockReturnValue({
      ...schoolbook,
      quizRules: { questionTypes: ['SURVEY'] },
    });
    await expect(api.startDemo(request)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(db.quiz.create).not.toHaveBeenCalled();
  },
);
