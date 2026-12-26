import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
const { quiz } = JSON.parse(
  await readFile('docs/examples/quiz-import/quiz-lernziel-v2.json', 'utf8'),
);
export function upload(name = 'Versuch', settings = {}) {
  return {
    ...structuredClone(quiz),
    historyScopeId: randomUUID(),
    name,
    enableSessionFeedback: true,
    readingPhaseEnabled: false,
    defaultTimer: null,
    ...settings,
  };
}
export function start(client, copy = upload()) {
  return client.session.create.mutate({
    type: 'FREE_QUIZ',
    operationId: randomUUID(),
    retryProof: randomUUID(),
    upload: copy,
  });
}
export async function activate(db, enabled = true) {
  await db.query('UPDATE "QuizRunControl" SET enabled=$1 WHERE id=1', [enabled]);
}
export const reject = (promise, ...codes) =>
  assert.rejects(promise, (error) => codes.includes(error.data?.code));
export const join = (client, code, nickname = 'Gast') =>
  client.session.join.mutate({
    code,
    nickname,
    anonymousClientId: randomUUID(),
    joinIdempotencyKey: randomUUID(),
  });
export const member = (room, person) => ({
  code: room.code,
  quizRunId: room.quizRunId,
  participantId: person.participantId,
});
export const enter = (client, room, person) =>
  client.session.enterQuizRun.mutate(member(room, person));
export const row = async (db, sql, params = []) => (await db.query(sql, params)).rows[0];
export const ref = (room) => ({ code: room.code, quizRunId: room.quizRunId });
export const next = async (host, room) => {
  const status = await host.session.nextQuestion.mutate(ref(room));
  if (status.status === 'QUESTION_OPEN') return host.session.revealAnswers.mutate(ref(room));
  return status;
};
export function attach(room, copy, revision = 0) {
  return {
    ...ref(room),
    upload: copy,
    learningContextOperationId: randomUUID(),
    expectedLearningContextRevision: revision,
  };
}
export async function finish(host, room) {
  for (let i = 0; i < 20; i++) {
    const current = await host.session.getInfo.query({ code: room.code });
    if (current.status === 'FINISHED') return;
    if (current.status === 'ACTIVE') await host.session.revealResults.mutate(ref(room));
    else if (current.status === 'QUESTION_OPEN') await host.session.revealAnswers.mutate(ref(room));
    else if ((await next(host, room)).status === 'FINISHED') return;
  }
  throw new Error('Quizende fehlt');
}
export async function openQa(hostTrpc, code) {
  const selection = { kind: 'UNTIL_SESSION_END' };
  const preview = await hostTrpc.session.previewQaConfiguration.query({
    code,
    mode: 'INITIAL',
    selection,
  });
  return hostTrpc.session.configureQaChannel.mutate({
    code,
    mode: preview.mode,
    selection,
    expectedLifecycleRevision: preview.expectedLifecycleRevision,
    previewServerNow: preview.serverNow,
    confirmedQaClosesAt: preview.newQaClosesAt,
    confirmedExpiresAt: preview.newExpiresAt,
    confirmSessionExtension: preview.requiresSessionExtension,
    qaTitle: 'Artillery Q&A',
    moderationMode: false,
  });
}
