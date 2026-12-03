import assert from 'node:assert/strict';

// Für einen separaten Backend-Prozess mit frisch migrierter Testdatenbank und leerem Redis.
const baseUrl = new URL(process.env.INSTANCE_CREATE_SMOKE_URL ?? 'http://127.0.0.1:3000');
const secret = process.env.INSTANCE_CREATE_SECRET;
const duration = Number(process.env.INSTANCE_CREATE_SESSION_TTL_SECONDS);
assert.equal(baseUrl.hostname, '127.0.0.1');
assert.ok(secret, 'Der HTTP-Smoke benötigt einen Test-Freigabecode.');
assert.ok(
  Number.isInteger(duration),
  'Der HTTP-Smoke benötigt eine konfigurierte Gültigkeitsdauer.',
);

async function request(path, { input, headers, batch = false, method = 'POST' } = {}) {
  const url = new URL(`/trpc/${path}`, baseUrl);
  if (batch) url.searchParams.set('batch', '1');
  if (method === 'GET' && input !== undefined) url.searchParams.set('input', JSON.stringify(input));
  const response = await fetch(url, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: method === 'POST' ? JSON.stringify(batch ? { 0: input } : input) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  const json = await response.json();
  return { status: response.status, envelope: batch ? json[0] : json };
}

async function succeed(path, options) {
  const { status, envelope } = await request(path, options);
  assert.equal(status, 200, path);
  assert.ok(envelope?.result?.data, `${path}: tRPC-Ergebnis fehlt`);
  return envelope.result.data;
}

async function reject(path, options, statusCode, errorCode) {
  const { status, envelope } = await request(path, options);
  assert.equal(status, statusCode, path);
  const data = envelope?.error?.data;
  assert.equal(data?.code, errorCode, path);
  assert.equal(data.httpStatus, statusCode, path);
  assert.equal(data.path, path);
  return data;
}

const quiz = {
  name: 'HTTP-Smoke Quiz',
  showLeaderboard: true,
  allowCustomNicknames: true,
  enableSoundEffects: true,
  enableRewardEffects: true,
  enableMotivationMessages: true,
  enableEmojiReactions: true,
  anonymousMode: false,
  teamMode: false,
  teamNames: [],
  nicknameTheme: 'HIGH_SCHOOL',
  questions: [
    {
      text: 'Was ist 2+2?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      order: 0,
      answers: [
        { text: '3', isCorrect: false },
        { text: '4', isCorrect: true },
      ],
    },
  ],
};
const qa = { qaEnabled: true, title: 'HTTP-Smoke Q&A' };
const standaloneFeedback = { type: 'TEMPO' };
const creates = [
  ['quiz.upload', quiz],
  ['session.create', qa],
  ['quickFeedback.create', standaloneFeedback],
];

assert.deepEqual(await succeed('instance.getCreatePolicy', { method: 'GET' }), {
  publicCreatesRequireUnlock: true,
  unlockDurationSeconds: duration,
});

for (const [path, input] of creates) {
  const error = await reject(path, { input, batch: true }, 401, 'UNAUTHORIZED');
  assert.equal(error.instanceCreateAccessRequired, true, path);
}

const wrongCode = await reject(
  'instance.unlockCreates',
  { input: { secret: 'falscher-code' } },
  401,
  'UNAUTHORIZED',
);
assert.equal(wrongCode.instanceCreateAccessRequired, undefined);
const { token, expiresAt } = await succeed('instance.unlockCreates', {
  input: { secret },
  batch: true,
});
assert.ok(typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token));
const remaining = Date.parse(expiresAt) - Date.now();
assert.ok(Math.abs(remaining - duration * 1_000) < 10_000, 'Unerwartete Gültigkeitsdauer');
const headers = { 'x-instance-create-token': token };

const { quizId } = await succeed('quiz.upload', { input: quiz, headers });
assert.equal(typeof quizId, 'string');
const session = await succeed('session.create', {
  input: { quizId, quickFeedbackEnabled: true },
  headers,
});
assert.equal(session.quizName, quiz.name);
assert.equal(session.status, 'LOBBY');
const qaSession = await succeed('session.create', { input: qa, headers });
assert.equal(qaSession.status, 'LOBBY');
assert.equal(qaSession.quizName, null);
const qaInfo = await succeed('session.getInfo', {
  input: { code: qaSession.code },
  method: 'GET',
});
assert.equal(qaInfo.channels?.qa.open, true);
assert.equal(qaInfo.channels?.qa.title, qa.title);
const standalone = await succeed('quickFeedback.create', { input: standaloneFeedback, headers });
assert.ok(standalone.hostToken);
assert.equal(standalone.sessionCode.length, 6);
const results = await succeed('quickFeedback.hostResults', {
  input: { sessionCode: standalone.sessionCode },
  headers: { 'x-feedback-host-token': standalone.hostToken },
  method: 'GET',
});
assert.equal(results.type, standaloneFeedback.type);

for (const [path, input] of creates) {
  const error = await reject(path, { input, headers }, 429, 'TOO_MANY_REQUESTS');
  assert.ok(error.retryAfterSeconds > 0, path);
  assert.equal(error.instanceCreateAccessRequired, undefined, path);
}

const boundFeedback = { type: 'TEMPO', sessionCode: session.code };
const missingHost = await reject(
  'quickFeedback.create',
  { input: boundFeedback, headers },
  401,
  'UNAUTHORIZED',
);
assert.equal(missingHost.instanceCreateAccessRequired, undefined);
const hostHeaders = { 'x-host-token': session.hostToken };
const round = await succeed('quickFeedback.create', {
  input: boundFeedback,
  headers: hostHeaders,
});
assert.equal(round.sessionCode, session.code);
assert.equal(round.hostToken, null);
const sessionResults = await succeed('quickFeedback.sessionHostResults', {
  input: { sessionCode: session.code },
  headers: hostHeaders,
  method: 'GET',
});
assert.equal(sessionResults.type, boundFeedback.type);
assert.equal(sessionResults.totalVotes, 0);

console.log(
  'HTTP-Smoke bestanden: Freigabe, Create-Mutationen, Kapazitätsgrenzen und Host-Blitzlicht.',
);
