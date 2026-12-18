import { getRedis } from '../redis';
import { logger } from './logger';
import { markQaPresenceGap, markQaPresenceObservation } from './qaTelemetry';
import {
  buildSessionPresenceKey,
  buildSessionPresenceViewsKey,
  buildSessionRuntimeDataPurgeFenceKey,
} from './sessionRuntimeDataPurge';

const PRESENCE_TTL_SECONDS = 180;
const PRESENCE_TTL_MS = PRESENCE_TTL_SECONDS * 1000;
const PAGE_HIDE_GRACE_MS = 3_000;
const PRESENCE_KEY_TTL_SECONDS = PRESENCE_TTL_SECONDS + 30;

let touchWarned = false;
let countWarned = false;

// Pro Teilnahme auch HTTP-Ansichten ohne Socket führen. Die serverseitige Abo-ID
// unterscheidet überlappende Reconnects derselben Seite auch über Replikate hinweg.
const PRESENCE_SOCKETS_LUA = `
local function activeSockets(key, field, cutoff)
  local raw = redis.call('HGET', key, field)
  local sockets = raw and cjson.decode(raw) or {}
  local count = 0
  for view, socket in pairs(sockets) do
    if socket.seen <= cutoff then sockets[view] = nil else count = count + 1 end
  end
  return sockets, count
end
`;

const TOUCH_PARTICIPANT_PRESENCE_LUA = `
-- participant_presence_touch_v2
${PRESENCE_SOCKETS_LUA}
if redis.call('EXISTS', KEYS[2]) == 1 then
  return 0
end
if ARGV[5] ~= '' then
  local closed = redis.call('HGET', KEYS[3], 'closed:' .. ARGV[2])
  if closed then
    for _, entry in ipairs(cjson.decode(closed)) do
      if entry.view == ARGV[5] and entry.at > tonumber(ARGV[3]) then return 0 end
    end
  end
  local field = 'ws:' .. ARGV[2]
  local sockets, count = activeSockets(KEYS[3], field, tonumber(ARGV[3]))
  local view = ARGV[5]
  if sockets[view] or count < 10 then
    sockets[view] = sockets[view] or {}
    if ARGV[6] ~= '' then sockets[view].id = ARGV[6] end
    sockets[view].seen = tonumber(ARGV[1])
    redis.call('HSET', KEYS[3], field, cjson.encode(sockets))
  end
  redis.call('HSET', KEYS[3], ARGV[2], view)
  redis.call('EXPIRE', KEYS[3], tonumber(ARGV[4]))
end
redis.call('ZADD', KEYS[1], ARGV[1], ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, ARGV[3])
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[4]))
return 1
`;

export async function touchParticipantPresence(
  sessionId: string,
  participantId: string,
  nowMs: number = Date.now(),
  viewId?: string,
  subscriptionId?: string,
): Promise<void> {
  if (process.env['NODE_ENV'] === 'test') return;
  if (!sessionId || !participantId) return;

  try {
    const cutoff = nowMs - PRESENCE_TTL_MS;
    const redis = getRedis();
    const result = Number(
      await redis.eval(
        TOUCH_PARTICIPANT_PRESENCE_LUA,
        3,
        buildSessionPresenceKey(sessionId),
        buildSessionRuntimeDataPurgeFenceKey(sessionId),
        buildSessionPresenceViewsKey(sessionId),
        String(nowMs),
        participantId,
        String(cutoff),
        String(PRESENCE_KEY_TTL_SECONDS),
        viewId ?? '',
        subscriptionId ?? '',
      ),
    );
    if (result === 0) return;
    if (result !== 1) throw new Error('PARTICIPANT_PRESENCE_WRITE_FAILED');
    await markQaPresenceObservation(nowMs);
  } catch (err) {
    markQaPresenceGap();
    if (!touchWarned) {
      touchWarned = true;
      logger.warn(
        'presence.touch: Redis nicht erreichbar, Presence-Update wird übersprungen.',
        err,
      );
    }
  }
}

// Die letzte Seite prüfen und die Presence im selben Redis-Schritt ändern.
// Bei pagehide verkürzen wir die Restlaufzeit. Der nächste Heartbeat beim
// Reload erneuert sie, ohne dass der Host kurzzeitig eine Person weniger sieht.
const REMOVE_PARTICIPANT_PRESENCE_LUA = `
${PRESENCE_SOCKETS_LUA}
local field = 'ws:' .. ARGV[1]
local sockets = activeSockets(KEYS[2], field, tonumber(ARGV[5]))
local view = ARGV[2]
if ARGV[4] ~= '' then
  -- Ein Transportabbruch lässt die Ansicht für HTTP-Heartbeats und Reconnects offen.
  if sockets[view] and sockets[view].id == ARGV[4] then
    sockets[view].id = nil
    redis.call('HSET', KEYS[2], field, cjson.encode(sockets))
  end
  return 0
end
if view ~= '' then
  if redis.call('EXISTS', KEYS[3]) == 1 then return 0 end
  -- Auch ein vor pagehide gestarteter Request kann erst nach der Abmeldung eintreffen.
  local closedField = 'closed:' .. ARGV[1]
  local raw = redis.call('HGET', KEYS[2], closedField)
  local closed = {{ view = view, at = tonumber(ARGV[6]) }}
  if raw then
    for _, entry in ipairs(cjson.decode(raw)) do
      if entry.view ~= view and entry.at > tonumber(ARGV[5]) and #closed < 64 then
        table.insert(closed, entry)
      end
    end
  end
  redis.call('HSET', KEYS[2], closedField, cjson.encode(closed))
  redis.call('EXPIRE', KEYS[2], tonumber(ARGV[7]))
end
local current = redis.call('HGET', KEYS[2], ARGV[1])
sockets[view] = nil
local remaining = next(sockets)
if remaining then
  redis.call('HSET', KEYS[2], field, cjson.encode(sockets))
  if current == view then redis.call('HSET', KEYS[2], ARGV[1], remaining) end
  return 0
end
redis.call('HDEL', KEYS[2], field)
if current and current ~= view then return 0 end
if ARGV[3] ~= '' then
  return redis.call('ZADD', KEYS[1], 'XX', 'LT', ARGV[3], ARGV[1])
end
redis.call('HDEL', KEYS[2], ARGV[1])
return redis.call('ZREM', KEYS[1], ARGV[1])
`;

export async function removeParticipantPresence(
  sessionId: string,
  participantId: string,
  viewId?: string,
  pageHide = false,
  subscriptionId?: string,
): Promise<void> {
  if (process.env['NODE_ENV'] === 'test') return;
  if (!sessionId || !participantId) return;

  try {
    const now = Date.now();
    const cutoff = now - PRESENCE_TTL_MS;
    await getRedis().eval(
      REMOVE_PARTICIPANT_PRESENCE_LUA,
      3,
      buildSessionPresenceKey(sessionId),
      buildSessionPresenceViewsKey(sessionId),
      buildSessionRuntimeDataPurgeFenceKey(sessionId),
      participantId,
      viewId ?? '',
      pageHide ? String(cutoff + PAGE_HIDE_GRACE_MS) : '',
      subscriptionId ?? '',
      String(cutoff),
      String(now),
      String(PRESENCE_KEY_TTL_SECONDS),
    );
  } catch (err) {
    markQaPresenceGap();
    if (!touchWarned) {
      touchWarned = true;
      logger.warn(
        'presence.remove: Redis nicht erreichbar, Presence-Entfernung wird übersprungen.',
        err,
      );
    }
  }
}

export async function countActiveParticipantsForSessions(
  sessionIds: readonly string[],
  nowMs: number = Date.now(),
): Promise<number> {
  const counts = await getActiveParticipantCountsForSessions(sessionIds, nowMs);
  let sum = 0;
  for (const count of counts.values()) {
    if (count > 0) {
      sum += count;
    }
  }
  return sum;
}

export async function getActiveParticipantCountForSession(
  sessionId: string,
  nowMs: number = Date.now(),
): Promise<number> {
  if (process.env['NODE_ENV'] === 'test') return 0;
  if (!sessionId) return 0;

  const counts = await getActiveParticipantCountsForSessions([sessionId], nowMs);
  return counts.get(sessionId) ?? 0;
}

export async function getActiveParticipantIdsForSession(
  sessionId: string,
  nowMs: number = Date.now(),
): Promise<Set<string>> {
  if (process.env['NODE_ENV'] === 'test') return new Set();
  if (!sessionId) return new Set();

  const cutoff = nowMs - PRESENCE_TTL_MS;
  const redis = getRedis();

  try {
    const key = buildSessionPresenceKey(sessionId);
    await redis.zremrangebyscore(key, 0, cutoff);
    const ids = await redis.zrangebyscore(key, cutoff, '+inf');
    return new Set(ids.filter((id) => typeof id === 'string' && id.length > 0));
  } catch (err) {
    markQaPresenceGap();
    if (!countWarned) {
      countWarned = true;
      logger.warn(
        'presence.list: Redis nicht erreichbar, aktive Teilnahmen können nicht exakt berechnet werden.',
        err,
      );
    }
    return new Set();
  }
}

export async function getActiveParticipantCountsForSessions(
  sessionIds: readonly string[],
  nowMs: number = Date.now(),
): Promise<Map<string, number>> {
  if (process.env['NODE_ENV'] === 'test') return new Map();
  if (sessionIds.length === 0) return new Map();

  const cutoff = nowMs - PRESENCE_TTL_MS;
  const redis = getRedis();
  const multi = redis.multi();
  for (const sessionId of sessionIds) {
    const key = buildSessionPresenceKey(sessionId);
    multi.zremrangebyscore(key, 0, cutoff);
    multi.zcount(key, cutoff, '+inf');
  }

  try {
    const execResult = await multi.exec();
    if (!execResult) return new Map();

    const counts = new Map<string, number>();
    for (let i = 0; i < sessionIds.length; i++) {
      const countTuple = execResult[i * 2 + 1];
      const countResult = countTuple?.[1];
      const count =
        typeof countResult === 'number'
          ? countResult
          : typeof countResult === 'string'
            ? Number.parseInt(countResult, 10)
            : 0;
      counts.set(sessionIds[i]!, Number.isFinite(count) && count > 0 ? count : 0);
    }
    return counts;
  } catch (err) {
    markQaPresenceGap();
    if (!countWarned) {
      countWarned = true;
      logger.warn(
        'presence.count: Redis nicht erreichbar, aktive Teilnahmen können nicht exakt berechnet werden.',
        err,
      );
    }
    return new Map();
  }
}
