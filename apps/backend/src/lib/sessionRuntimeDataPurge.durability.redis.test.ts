import { afterAll, describe, expect, it } from 'vitest';
import { closeRedis, getRedis } from '../redis';
import {
  getActiveParticipantCountForSession,
  removeParticipantPresence,
  touchParticipantPresence,
} from './presence';
import { markParticipantReadingReady } from './readingReady';
import {
  buildReadingReadyKey,
  buildSessionPresenceKey,
  buildSessionPresenceViewsKey,
  buildSessionRuntimeDataPurgeFenceKey,
  purgeSessionRuntimeDataForSessions,
} from './sessionRuntimeDataPurge';

const PHASE = process.env['SESSION_RUNTIME_DATA_DURABILITY_TEST_PHASE'];
const SESSION_ID = '60000000-0000-4000-8000-000000000001';
const QUESTION_ID = '60000000-0000-4000-8000-000000000002';
const PARTICIPANT_ID = '60000000-0000-4000-8000-000000000003';
const VIEWS_KEY = buildSessionPresenceViewsKey(SESSION_ID);
const PRESENCE_KEY = buildSessionPresenceKey(SESSION_ID);
const READING_READY_KEY = buildReadingReadyKey(SESSION_ID, QUESTION_ID);
const FENCE_KEY = buildSessionRuntimeDataPurgeFenceKey(SESSION_ID);
const DURABILITY_MARKER_PATTERN = 'session:runtime-data:purge-durability:v1:*';

async function attemptLateWrites(): Promise<void> {
  const previousNodeEnv = process.env['NODE_ENV'];
  process.env['NODE_ENV'] = 'development';
  try {
    await touchParticipantPresence(SESSION_ID, PARTICIPANT_ID, Date.now(), 'late-view');
    await markParticipantReadingReady(SESSION_ID, QUESTION_ID, PARTICIPANT_ID);
  } finally {
    process.env['NODE_ENV'] = previousNodeEnv;
  }
}

afterAll(async () => {
  if (PHASE === 'prepare' || PHASE === 'verify') {
    await closeRedis();
  }
});

describe.skipIf(PHASE !== 'prepare')('Session runtime data AOF crash regression (prepare)', () => {
  it('zählt überlappende Tabs und Reconnects einmal und verkürzt erst bei der letzten Abmeldung die Restzeit', async () => {
    const sessionId = '60000000-0000-4000-8000-000000000004';
    const redis = getRedis();
    const previousNodeEnv = process.env['NODE_ENV'];
    process.env['NODE_ENV'] = 'development';
    const count = (offset: number) =>
      getActiveParticipantCountForSession(sessionId, Date.now() + offset);
    const open = (view: string, socket: string) =>
      touchParticipantPresence(sessionId, PARTICIPANT_ID, Date.now(), view, socket);
    const close = (view: string, socket: string) =>
      removeParticipantPresence(sessionId, PARTICIPANT_ID, view, false, socket);
    try {
      await open('A', 'first');
      await open('A', 'reconnected');
      await close('A', 'first');
      expect(await count(5000)).toBe(1);
      await open('B', 'second-tab');
      await close('B', 'second-tab');
      await removeParticipantPresence(sessionId, PARTICIPANT_ID, 'B', true);
      expect(await count(5000)).toBe(1);
      await close('A', 'reconnected');
      expect(await count(61000)).toBe(1);
      await touchParticipantPresence(sessionId, PARTICIPANT_ID, Date.now(), 'A');
      await open('A', 'after-http');
      await close('A', 'reconnected');
      await removeParticipantPresence(sessionId, PARTICIPANT_ID, 'A', true);
      await close('A', 'after-http');
      expect(await count(0)).toBe(1);
      await open('C', 'reload');
      await close('A', 'reconnected');
      expect(await count(5000)).toBe(1);
      await close('C', 'reload');
      await removeParticipantPresence(sessionId, PARTICIPANT_ID, 'C', true);
      expect(await count(0)).toBe(1);
      expect(await count(5000)).toBe(0);
    } finally {
      process.env['NODE_ENV'] = previousNodeEnv;
      await redis.unlink(
        buildSessionPresenceKey(sessionId),
        buildSessionPresenceViewsKey(sessionId),
      );
    }
  });

  it.each([false, true])(
    'ignoriert verspätete Heartbeats nach pagehide (neue Ansicht %s)',
    async (reload) => {
      const sessionId = '60000000-0000-4000-8000-000000000005';
      const redis = getRedis();
      const previousNodeEnv = process.env['NODE_ENV'];
      process.env['NODE_ENV'] = 'development';
      try {
        await touchParticipantPresence(sessionId, PARTICIPANT_ID, Date.now(), 'A', 'first');
        await removeParticipantPresence(sessionId, PARTICIPANT_ID, 'A', true);
        await removeParticipantPresence(sessionId, PARTICIPANT_ID, 'A', false, 'first');
        if (reload)
          await touchParticipantPresence(sessionId, PARTICIPANT_ID, Date.now(), 'B', 'second');
        await touchParticipantPresence(sessionId, PARTICIPANT_ID, Date.now(), 'A');
        const count = () => getActiveParticipantCountForSession(sessionId, Date.now() + 5000);
        expect(await count()).toBe(reload ? 1 : 0);
        if (reload) {
          await removeParticipantPresence(sessionId, PARTICIPANT_ID, 'B', true);
          expect(await count()).toBe(0);
        }
      } finally {
        process.env['NODE_ENV'] = previousNodeEnv;
        await redis.unlink(
          buildSessionPresenceKey(sessionId),
          buildSessionPresenceViewsKey(sessionId),
        );
      }
    },
  );

  it('bestätigt Participant-Daten-Purge und Fence vor dem SIGKILL', async () => {
    process.env['SESSION_RUNTIME_DATA_PURGE_REQUIRE_DURABILITY'] = '1';
    const redis = getRedis();
    expect(await redis.config('GET', 'appendonly')).toEqual(['appendonly', 'yes']);
    const oldMarkers = await redis.keys(DURABILITY_MARKER_PATTERN);
    if (oldMarkers.length > 0) await redis.unlink(...oldMarkers);
    await redis.unlink(VIEWS_KEY, PRESENCE_KEY, READING_READY_KEY, FENCE_KEY);
    await redis.zadd(PRESENCE_KEY, Date.now(), PARTICIPANT_ID);
    await redis.expire(PRESENCE_KEY, 210);
    await redis.hset(VIEWS_KEY, PARTICIPANT_ID, 'view');
    await redis.expire(VIEWS_KEY, 210);
    await redis.sadd(READING_READY_KEY, PARTICIPANT_ID);
    await redis.expire(READING_READY_KEY, 6 * 60 * 60);

    await expect(purgeSessionRuntimeDataForSessions([SESSION_ID])).resolves.toBe(3);

    expect(await redis.exists(VIEWS_KEY)).toBe(0);
    expect(await redis.zrange(PRESENCE_KEY, 0, -1)).toEqual([]);
    expect(await redis.smembers(READING_READY_KEY)).toEqual([]);
    expect(await redis.get(FENCE_KEY)).toBe('1');
    expect(await redis.keys(DURABILITY_MARKER_PATTERN)).toHaveLength(1);

    await attemptLateWrites();
    expect(await redis.exists(VIEWS_KEY)).toBe(0);
    expect(await redis.zrange(PRESENCE_KEY, 0, -1)).toEqual([]);
    expect(await redis.smembers(READING_READY_KEY)).toEqual([]);
  });
});

describe.skipIf(PHASE !== 'verify')('Session runtime data AOF crash regression (verify)', () => {
  it('restauriert nach Redis-SIGKILL weder Participant-Daten noch Schreibrecht', async () => {
    const redis = getRedis();
    expect(await redis.exists(VIEWS_KEY)).toBe(0);
    expect(await redis.zrange(PRESENCE_KEY, 0, -1)).toEqual([]);
    expect(await redis.smembers(READING_READY_KEY)).toEqual([]);
    expect(await redis.get(FENCE_KEY)).toBe('1');
    expect(await redis.keys(DURABILITY_MARKER_PATTERN)).toHaveLength(1);

    await attemptLateWrites();
    expect(await redis.exists(VIEWS_KEY)).toBe(0);
    expect(await redis.zrange(PRESENCE_KEY, 0, -1)).toEqual([]);
    expect(await redis.smembers(READING_READY_KEY)).toEqual([]);
  });
});
