/**
 * tRPC-Initialisierung (Story 0.5: Context mit req für Rate-Limit-IP).
 */
import { GetSessionInfoInputSchema } from '@arsnova/shared-types';
import { checkDelivery } from './lib/publisherResults';
import { initTRPC, TRPCError } from '@trpc/server';
import type { IncomingMessage } from 'node:http';
import { authenticatePublisherSession } from './lib/publisherAuth';
import { requireEditorialAccess } from './lib/publisherProfile';
import { extractAdminToken, isAdminSessionTokenValid } from './lib/adminAuth';
import {
  consumeDiagnosticAuthFailure,
  extractAdminDiagnosticSecret,
  verifyAdminDiagnosticSecret,
} from './lib/diagnosticAuth';
import {
  extractHostTokenFromContext,
  isHostSessionTokenValid,
  isOriginalHostSessionToken,
} from './lib/hostAuth';
import { includesContactProcedure, TRPC_MAX_BODY_SIZE_LABEL } from './lib/requestLimits';
import {
  coreActionGroupForProcedure,
  isTrackedLiveProcedure,
  recordLiveRequestTelemetry,
} from './lib/sloTelemetry';
import {
  logRateLimitRejection,
  recordRateLimitRejection,
  recordSessionCreateCompleted,
  type RateLimitCategory,
} from './lib/abuseTelemetry';
import { checkQuizUploadAttemptRate } from './lib/rateLimit';
import { InstanceCreateAccessRequired } from './lib/instanceCreateAccess';
import { isSessionLifecycleDatabaseError } from './lib/sessionLifecycle';
import { recordQaApiDiagnostic } from './lib/qaApiDiagnostics';

export type Context = {
  req?: IncomingMessage;
  connectionParams?: unknown;
  adminToken?: string;
  hostToken?: string;
  hostSessionCode?: string;
  hostRole?: 'ORIGINAL_HOST' | 'PAIRED_HOST';
};

const t = initTRPC.context<Context>().create({
  errorFormatter({ shape, error, path }) {
    if (error.cause instanceof InstanceCreateAccessRequired) {
      return { ...shape, data: { ...shape.data, instanceCreateAccessRequired: true as const } };
    }
    const cause =
      error.cause && typeof error.cause === 'object'
        ? (error.cause as unknown as Record<string, unknown>)
        : null;
    const retryAfterSeconds = cause?.['retryAfterSeconds'];
    const safeRetryAfterSeconds =
      error.code === 'TOO_MANY_REQUESTS' &&
      typeof retryAfterSeconds === 'number' &&
      Number.isFinite(retryAfterSeconds) &&
      retryAfterSeconds > 0
        ? Math.ceil(retryAfterSeconds)
        : null;
    const formattedShape =
      safeRetryAfterSeconds === null
        ? shape
        : {
            ...shape,
            data: {
              ...shape.data,
              retryAfterSeconds: safeRetryAfterSeconds,
            },
          };

    if (error.code !== 'PAYLOAD_TOO_LARGE') {
      return formattedShape;
    }

    return {
      ...formattedShape,
      message: `Die Anfrage ist zu groß. Maximal ${path && includesContactProcedure(path) ? '36 KiB' : TRPC_MAX_BODY_SIZE_LABEL} sind erlaubt.`,
    };
  },
});
/** Pfade, die serverseitig als `pollReconnect` markiert werden (kein Alarm-429). */
const SESSION_CODE_RECONNECT_PATHS = new Set<string>([
  'session.getInfoForReconnect',
  'session.onStatusChanged',
  'session.getParticipantSelf',
  'session.getCurrentQuestionForStudent',
  'session.getLeaderboard',
  'session.getTeamLeaderboard',
  'session.getPersonalScorecard',
  'session.getPersonalResult',
  'session.getHasSubmittedFeedback',
  'session.getSessionConfidenceSummary',
  'session.getSessionFeedbackSummary',
  'quickFeedback.isActiveForReconnect',
  'quickFeedback.results',
  'quickFeedback.onResults',
]);

/** Explizite Join-/Lookup- und Nutzeraktions-Pfade mit Session-Code-Cap. */
const SESSION_CODE_PATHS = new Set<string>([
  'session.join',
  'session.getInfo',
  'session.getParticipantNicknames',
  'session.confirmReadingReady',
  'session.getTeams',
  'session.submitSessionFeedback',
  'quickFeedback.isActive',
  'quickFeedback.vote',
]);

function classifyRateLimitPath(path: string): RateLimitCategory {
  if (path === 'admin.login') return 'adminLogin';
  if (path === 'session.create') return 'sessionCreate';
  if (path === 'quiz.upload') return 'quizUpload';
  if (path === 'quickFeedback.create') return 'quickFeedback';
  if (SESSION_CODE_RECONNECT_PATHS.has(path)) return 'sessionCodeReconnect';
  if (SESSION_CODE_PATHS.has(path)) return 'sessionCode';
  if (path === 'vote.submit') return 'vote';
  if (path === 'session.getSessionExportPdf' || path === 'session.getLastSessionExportPdfForQuiz') {
    return 'pdf';
  }
  if (path.startsWith('motd.')) return 'motd';
  return 'other';
}

const telemetryProcedure = t.procedure.use(async ({ ctx, path, type, next }) => {
  const trackLiveRequest = type !== 'subscription' && isTrackedLiveProcedure(path);
  const startedAt = Date.now();
  const result = await next();
  const lifecycleRejection =
    !result.ok && isSessionLifecycleDatabaseError(result.error.cause ?? result.error);
  recordQaApiDiagnostic({
    path,
    durationMs: Date.now() - startedAt,
    errorCode: result.ok ? undefined : lifecycleRejection ? 'BAD_REQUEST' : result.error.code,
    errorMessage: result.ok ? undefined : result.error.message,
  });
  if (lifecycleRejection) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Die Session ist beendet. Die Aktion wurde nicht gespeichert.',
      cause: result.error,
    });
  }
  const errorCode = result.ok ? undefined : result.error.code;

  if (result.ok && path === 'session.create') {
    void recordSessionCreateCompleted();
  }
  if (!result.ok) {
    if (errorCode === 'TOO_MANY_REQUESTS') {
      const category = classifyRateLimitPath(path);
      const resolved = resolveClientIp(ctx.req);
      logRateLimitRejection({
        path,
        category,
        ipSource: resolved.source,
      });
      void recordRateLimitRejection(category);
    }
  }
  if (trackLiveRequest) {
    void recordLiveRequestTelemetry({
      durationMs: Date.now() - startedAt,
      errorCode,
      groupId: coreActionGroupForProcedure(path),
    });
  }
  return result;
});

/** Nach der Ausgabevalidierung noch einmal den Zugriff prüfen. */
export const verifyResultDelivery = t.middleware(async ({ input, next }) => {
  const result = await next();
  if (result.ok) await checkDelivery(GetSessionInfoInputSchema.parse(input));
  return result;
});

export const router = t.router;
export const mergeRouters = t.mergeRouters;

/** Öffentliche Procedure (kein Auth nötig) */
export const publicProcedure = telemetryProcedure;

/** Nur für die eigene Abmeldung. Redaktionsaktionen verwenden publisherProcedure. */
export const publisherSessionProcedure = telemetryProcedure.use(async ({ ctx, next }) => {
  const publisher = await authenticatePublisherSession(ctx.req);
  return next({ ctx: { ...ctx, publisher } });
});

export const publisherProcedure = publisherSessionProcedure.use(({ ctx, next }) => {
  requireEditorialAccess(ctx.publisher.profile);
  return next();
});

/**
 * Grobes Upload-Versuchslimit vor fachlicher Zod-Validierung.
 * Die Reihenfolge ist absichtlich: telemetry -> attempt budget -> input parser.
 */
async function checkUploadAttempt(ctx: Context) {
  const limit = await checkQuizUploadAttemptRate(resolveClientIp(ctx.req).ip);
  if (!limit.allowed) {
    throw new TRPCError({
      code: 'TOO_MANY_REQUESTS',
      message: 'Zu viele Quiz-Upload-Versuche. Bitte später erneut versuchen.',
      cause: { retryAfterSeconds: limit.retryAfterSeconds },
    });
  }
}

export const quizUploadAttemptProcedure = publicProcedure.use(async ({ ctx, next }) => {
  await checkUploadAttempt(ctx);
  return next();
});

/** Keep the pre-parser budget on both atomic upload paths, without charging empty rooms. */
export const budgetPreparedUpload = t.middleware(async ({ ctx, getRawInput, next }) => {
  const raw = await getRawInput();
  if (raw && typeof raw === 'object' && 'upload' in raw) await checkUploadAttempt(ctx);
  return next();
});

/** Admin-geschützte Procedure (Token via Authorization oder x-admin-token). */
export const adminProcedure = telemetryProcedure.use(async ({ ctx, next }) => {
  const token = extractAdminToken(ctx.req);
  if (!token) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Admin-Authentifizierung erforderlich.' });
  }

  const valid = await isAdminSessionTokenValid(token);
  if (!valid) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'Admin-Session ungültig oder abgelaufen.',
    });
  }

  return next({
    ctx: {
      ...ctx,
      adminToken: token,
    },
  });
});

/**
 * Read-only Betriebsdiagnose mit separatem ADMIN_DIAGNOSTIC_SECRET.
 * Bewusst unabhängig von Redis, damit health.securityStats im Redis-Incident erreichbar bleibt.
 */
export const diagnosticProcedure = telemetryProcedure.use(async ({ ctx, next }) => {
  const secret = extractAdminDiagnosticSecret(ctx.req);
  if (secret && verifyAdminDiagnosticSecret(secret)) {
    return next();
  }
  if (!consumeDiagnosticAuthFailure()) {
    throw new TRPCError({
      code: 'TOO_MANY_REQUESTS',
      message: 'Zu viele fehlgeschlagene Diagnose-Authentifizierungen.',
    });
  }
  throw new TRPCError({
    code: 'UNAUTHORIZED',
    message: 'Diagnose-Authentifizierung erforderlich.',
  });
});

function extractSessionCodeFromInput(input: unknown): string | null {
  if (!input || typeof input !== 'object') {
    return null;
  }

  const candidate = input as Record<string, unknown>;
  const codes = ['code', 'sessionCode']
    .map((key) => candidate[key])
    .filter((raw): raw is string => typeof raw === 'string' && raw.trim().length > 0)
    .map((raw) => raw.trim().toUpperCase());
  if (codes.length === 0) {
    return null;
  }
  if (new Set(codes).size > 1) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Session-Code im Request ist widersprüchlich.',
    });
  }
  return codes[0] ?? null;
}

/** Host-geschützte Procedure (Token via x-host-token). */
export const hostProcedure = telemetryProcedure.use(async ({ ctx, getRawInput, next }) => {
  const rawInput = await getRawInput();
  const sessionCode = extractSessionCodeFromInput(rawInput);
  if (!sessionCode) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Host-Authentifizierung ohne Session-Code konfiguriert.',
    });
  }

  const token = extractHostTokenFromContext(ctx);
  if (!token) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Host-Authentifizierung erforderlich.' });
  }

  const valid = await isHostSessionTokenValid(sessionCode, token);
  if (!valid) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'Host-Session ungültig oder abgelaufen.',
    });
  }

  return next({
    ctx: {
      ...ctx,
      hostToken: token,
      hostSessionCode: sessionCode,
    },
  });
});

/** Pairing-Administration: nur der ursprüngliche Host, nie ein PAIRED_HOST. */
export const originalHostProcedure = hostProcedure.use(async ({ ctx, next }) => {
  const sessionCode = ctx.hostSessionCode;
  const token = ctx.hostToken;
  if (!sessionCode || !token) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Host-Authentifizierung erforderlich.' });
  }

  const original = await isOriginalHostSessionToken(sessionCode, token);
  if (!original) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Nur die ursprüngliche Lehrperson kann weitere Geräte verbinden.',
    });
  }

  return next({
    ctx: {
      ...ctx,
      hostRole: 'ORIGINAL_HOST' as const,
    },
  });
});

/** Woher die IP für Rate-Limiting stammt (nur Server-Logs / Diagnose). */
export type ClientIpSource = 'express-req-ip' | 'socket' | 'missing-req';

export type ResolvedClientIp = { ip: string; source: ClientIpSource };

/**
 * Vertrauenswürdige Client-IP für Rate-Limits, Telemetrie und Logs.
 * Verwendet ausschließlich Express' nach `trust proxy` berechnetes `req.ip`;
 * Header wie CF-/True-Client-IP oder X-Forwarded-For werden nie direkt gelesen.
 * Ohne Express-Kontext dient nur die direkte Socket-Adresse als Fallback.
 */
export function resolveClientIp(req: IncomingMessage | undefined): ResolvedClientIp {
  if (!req) {
    return { ip: '0.0.0.0', source: 'missing-req' };
  }

  const expressIp = (req as IncomingMessage & { ip?: string }).ip;
  if (typeof expressIp === 'string' && expressIp.trim()) {
    return { ip: expressIp.trim(), source: 'express-req-ip' };
  }

  const remoteAddress = req.socket?.remoteAddress?.trim();
  return remoteAddress
    ? { ip: remoteAddress, source: 'socket' }
    : { ip: '0.0.0.0', source: 'missing-req' };
}

/** Client-IP für Rate-Limiting (siehe `resolveClientIp` für Quelle). */
export function getClientIp(ctx: Context): string {
  return resolveClientIp(ctx.req).ip;
}
