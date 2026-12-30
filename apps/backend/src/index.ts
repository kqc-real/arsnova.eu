/**
 * Backend-Einstieg: Express + tRPC WebSocket + Yjs WebSocket (Story 0.1, 0.2, 0.3)
 */
import './load-env';
import path from 'path';
import fs from 'fs';
import compression from 'compression';
import express from 'express';
import {
  getLearningObjectiveJobQueue,
  learningObjectiveJobsEnabled,
  shutdownLearningObjectiveJobs,
} from './lib/learningObjectiveJobs';
import { createExpressMiddleware } from '@trpc/server/adapters/express';
import { applyWSSHandler } from '@trpc/server/adapters/ws';
import { APP_LOCALES, CONTACT_MAX_BODY_BYTES } from '@arsnova/shared-types';
import { appRouter } from './routers';
import { beginRedisShutdown, getRedis, closeRedis } from './redis';
import { disconnectDatabase } from './db';
import { logger } from './lib/logger';
import { shutdownAbuseTelemetry } from './lib/abuseTelemetry';
import { shutdownPdfTelemetry } from './lib/pdfTelemetry';
import { shutdownQaApiDiagnostics } from './lib/qaApiDiagnostics';
import { closeQaSummaryStateRedis } from './lib/qaSummaryStateStore';
import { pickLocaleFromAcceptLanguage } from './lib/pick-locale-from-accept-language';
import { includesContactProcedure, TRPC_MAX_BODY_SIZE_BYTES } from './lib/requestLimits';
import { runReplica } from './lib/quizRuns';
import { productionRuns } from './lib/publisherRuntime';
import { createPublisherHomeRouter } from './lib/publisherHome';
import { publisherHomePresentation } from './lib/publisherProfile';
import { startSessionCleanupScheduler, stopSessionCleanupScheduler } from './lib/sessionCleanup';
import {
  startSessionPurgeInvalidationSubscriber,
  stopSessionPurgeInvalidationSubscriber,
} from './lib/sessionPurgeInvalidation';
import {
  isSessionPubSubEnabled,
  startSessionPubSub,
  stopSessionPubSub,
} from './lib/sessionStatusPubSub';
import {
  invalidateLocalJoinCachesForCode,
  invalidateRemoteSessionStatusForCode,
  invalidateRemoteVoteProgressForCode,
} from './routers/session';
import { invalidateLocalQaQuestionsForSession } from './routers/qa';
import { attachTrustedClientIp, createTrustProxyFunction } from './lib/trustedProxy';
import { resolveTrpcWebSocketConfig, TrpcWebSocketServer } from './lib/trpcWebSocketServer';
import { resolveYjsRelayConfig, YjsRelayServer } from './lib/yjsRelay';
import { createCspReportRouter } from './lib/cspReportIngest';
import { createCspReportOnlyMiddleware } from './lib/cspReportOnly';
import { createHttpCorsMiddleware } from './lib/httpCors';
import {
  createFrontendStaticFilesRouter,
  createPublisherAssetsRouter,
} from './lib/frontendStaticFiles';
import { prepareFrontendInstanceDist } from './lib/frontendInstanceDist';
import { createFrontendInstanceMediaRouter } from './lib/frontendInstanceMedia';
import { beginWordCloudAnalysisCacheShutdown } from './lib/wordCloudAnalysisCache';
import {
  assertYjsShareTokenSecretConfigured,
  getYjsShareLegacyUuidCutoffAt,
  usesExternalYjsRelay,
} from './lib/yjsShareToken';
import { assertCapabilityEnvelopeKeyConfigured } from './lib/capabilityCrypto';
import { assertInstanceCreateConfiguration } from './lib/instanceCreateAccess';
import { assertQaSummaryReplicaStateConfigured } from './lib/qaSummaryConfig';
import {
  startQaPlatformProjectionScheduler,
  stopQaPlatformProjectionScheduler,
} from './lib/qaPlatformProjection';
import {
  startWebSocketTelemetryClusterPublisher,
  stopWebSocketTelemetryClusterPublisher,
} from './lib/websocketTelemetry';
import {
  startUsageStatisticOutboxScheduler,
  stopUsageStatisticOutboxScheduler,
} from './lib/usageStatistic';
import { flushParticipantMaximaUpdates } from './lib/platformStatistic';
import {
  startQaContributionLabelWorker,
  stopQaContributionLabelWorker,
} from './lib/qaContributionLabels';

const PORT = Number(process.env['PORT']) || 3000;

// Produktion: Yjs-Share-HMAC ohne starkes Secret hart abbrechen (W3.4).
assertYjsShareTokenSecretConfigured();
assertCapabilityEnvelopeKeyConfigured();
assertInstanceCreateConfiguration();
assertQaSummaryReplicaStateConfigured();
getYjsShareLegacyUuidCutoffAt();

// Redis beim Start initialisieren (Story 0.1)
getRedis();
startQaPlatformProjectionScheduler();
startWebSocketTelemetryClusterPublisher();
startQaContributionLabelWorker();
void startSessionPurgeInvalidationSubscriber().catch((error: unknown) => {
  logger.warn(
    'Session-Purge-Invalidierungs-Subscriber konnte nicht starten:',
    (error as Error).message,
  );
});

if (isSessionPubSubEnabled()) {
  startSessionPubSub({
    status: invalidateRemoteSessionStatusForCode,
    voteProgress: invalidateRemoteVoteProgressForCode,
    participants: invalidateLocalJoinCachesForCode,
    qaQuestions: invalidateLocalQaQuestionsForSession,
  });
}

const app = express();
app.disable('x-powered-by');
/** Hinter Nginx/Proxy: `X-Forwarded-For` / `req.ip` korrekt (Rate-Limit pro echtem Client). */
const trustProxyHops = Number(process.env['TRUST_PROXY_HOPS'] ?? 0);
const trustProxy = createTrustProxyFunction(trustProxyHops);
if (Number.isFinite(trustProxyHops) && trustProxyHops > 0) {
  app.set('trust proxy', trustProxy);
}
// Browser-Reporting-Ausnahme vom tRPC-only-Grundsatz: Raw-Body-Cap, eigenes RL,
// keine Auth- oder Antwort-Payload. Muss vor CORS, tRPC und SPA-Fallback liegen.
app.use('/csp-report', createCspReportRouter());
// Nur erfolgreiche HTML-Dokumentantworten erhalten die optionale Beobachtungspolicy.
// Der Report-Ingest liegt davor und kann daher nie rekursiv einen CSP-Header ausliefern.
app.use(createCspReportOnlyMiddleware());
app.use(
  compression({
    filter: (req, res) =>
      req.originalUrl.split('?', 1)[0] !== '/trpc/session.join' && compression.filter(req, res),
  }),
);
const httpCorsMiddleware = createHttpCorsMiddleware(process.env['NODE_ENV']);
if (httpCorsMiddleware) {
  app.use(httpCorsMiddleware);
}
function createTrpcMiddleware(maxBodySize: number) {
  return createExpressMiddleware({
    router: appRouter,
    createContext: async ({ req }) => ({ req }),
    responseMeta: ({ paths }) =>
      paths?.some((path) => path.startsWith('publisher.'))
        ? { headers: { 'cache-control': 'private, no-store' } }
        : {},
    maxBodySize,
  });
}
const trpcMiddleware = createTrpcMiddleware(TRPC_MAX_BODY_SIZE_BYTES);
const contactMiddleware = createTrpcMiddleware(CONTACT_MAX_BODY_BYTES);
app.use('/trpc', (req, res, next) => {
  const path = req.path.slice(req.path.lastIndexOf('/') + 1);
  const handler = includesContactProcedure(path) ? contactMiddleware : trpcMiddleware;
  return handler(req, res, next);
});

// In Production: Angular-Build als statische Dateien ausliefern (Docker / lokaler Prod-Build)
app.use(createPublisherAssetsRouter());
const frontendDistBase = path.resolve(__dirname, '../../frontend/dist');
const frontendDist = fs.existsSync(path.join(frontendDistBase, 'browser'))
  ? path.join(frontendDistBase, 'browser')
  : frontendDistBase;
if (fs.existsSync(frontendDist)) {
  const publicUrl = process.env['PUBLIC_FRONTEND_URL'];
  const instanceDist = prepareFrontendInstanceDist(
    frontendDist,
    publicUrl,
    process.env['PUBLIC_INFO_LANDING_URL'],
  );
  app.use(createFrontendInstanceMediaRouter(frontendDist, publicUrl));
  const resolveFrontendDocument = (...segments: string[]): string => {
    const variant = path.join(instanceDist, ...segments);
    return fs.existsSync(variant) ? variant : path.join(frontendDist, ...segments);
  };
  const rootIndexPath = resolveFrontendDocument('index.html');
  const csrPath = resolveFrontendDocument('index.csr.html');
  const availableLocales = APP_LOCALES.filter((locale) =>
    fs.existsSync(path.join(frontendDist, locale, 'index.html')),
  );
  const fallbackLocale = availableLocales.includes('en') ? 'en' : (availableLocales[0] ?? null);
  const fallbackIndexPath = fallbackLocale
    ? resolveFrontendDocument(fallbackLocale, 'index.html')
    : null;
  const hasLocalizedBuild = availableLocales.length > 0;
  const readFirstAvailableHtml = (...candidates: Array<string | null>): string | null => {
    const filePath = candidates.find((candidate) => candidate && fs.existsSync(candidate));
    return filePath ? fs.readFileSync(filePath, 'utf8') : null;
  };

  // PWA-Update: ngsw.json und index.html nicht cachen, damit der Service Worker neue Versionen erkennt.
  app.use((req, res, next) => {
    if (req.path.endsWith('/ngsw.json') || req.path.endsWith('/index.html')) {
      res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
    next();
  });

  // Discovery-Probes erwarten für fehlende Dateien einen 404 vor dem SPA-Fallback.
  app.use(
    '/.well-known',
    express.static(path.join(frontendDist, '.well-known'), { index: false, redirect: false }),
    (_req, res) => res.sendStatus(404),
  );

  if (hasLocalizedBuild) {
    // i18n-Build legt Root-Metadateien nur unter /<locale>/ ab; ohne eigene Route liefert SPA-Fallback HTML.
    const metaFileLocaleOrder = [
      ...(fallbackLocale ? [fallbackLocale] : []),
      ...availableLocales.filter((l) => l !== fallbackLocale),
    ];

    const resolveRootMetaFile = (fileName: string): string | null => {
      for (const locale of metaFileLocaleOrder) {
        const candidate = resolveFrontendDocument(locale, fileName);
        if (fs.existsSync(candidate)) {
          return path.resolve(candidate);
        }
      }
      const rootFile = resolveFrontendDocument(fileName);
      return fs.existsSync(rootFile) ? path.resolve(rootFile) : null;
    };

    const robotsFile = resolveRootMetaFile('robots.txt');
    if (robotsFile) {
      const robotsPath = robotsFile;
      app.get('/robots.txt', (_req, res) => {
        res.type('text/plain; charset=utf-8');
        res.sendFile(robotsPath);
      });
    }

    const sitemapFile = resolveRootMetaFile('sitemap.xml');
    if (sitemapFile) {
      const sitemapPath = sitemapFile;
      app.get('/sitemap.xml', (_req, res) => {
        res.type('application/xml; charset=utf-8');
        res.sendFile(sitemapPath);
      });
    }

    const llmsFile = resolveRootMetaFile('llms.txt');
    if (llmsFile) {
      const llmsPath = llmsFile;
      app.get('/llms.txt', (_req, res) => {
        res.type('text/markdown; charset=utf-8');
        res.sendFile(llmsPath);
      });
    }

    app.use(
      createPublisherHomeRouter(
        (locale) => readFirstAvailableHtml(resolveFrontendDocument(locale, 'index.html')),
        publicUrl,
        publisherHomePresentation,
      ),
    );
    // Manifest-Icons werden in lokalisierten Builds auch unter /assets referenziert.
    app.use(createFrontendStaticFilesRouter(frontendDist, fallbackLocale ?? 'en', instanceDist));

    for (const locale of availableLocales) {
      const localeIndexPath = resolveFrontendDocument(locale, 'index.html');
      app.get(`/${locale}`, (_, res) => res.sendFile(localeIndexPath));
      app.get(`/${locale}/`, (_, res) => res.sendFile(localeIndexPath));
      app.get(new RegExp(`^/${locale}/.+`), (_, res) => res.sendFile(localeIndexPath));
    }

    app.get('/', (req, res) => {
      const chosen = pickLocaleFromAcceptLanguage(
        req.headers['accept-language'],
        availableLocales,
        fallbackLocale ?? 'en',
      );
      const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
      res.set('Vary', 'Accept-Language');
      res.set('Cache-Control', 'private, no-cache');
      res.redirect(302, `/${chosen}/${query}`);
    });
    // Fallback für nicht-lokalisierte SPA-Routen → Root-Index (Client-Sprachwahl / Noscript-Links)
    const spaFallbackHtml = readFirstAvailableHtml(rootIndexPath, fallbackIndexPath);
    app.get(/.*/, (_, res) => {
      if (spaFallbackHtml) {
        res.type('html').send(spaFallbackHtml);
      } else {
        res.status(404).send('Frontend not built');
      }
    });
  } else {
    app.use(createFrontendStaticFilesRouter(frontendDist, undefined, instanceDist));
    const spaFallbackHtml = readFirstAvailableHtml(rootIndexPath, csrPath);
    app.get(/.*/, (_req, res, next) => {
      if (spaFallbackHtml) {
        res.type('html').send(spaFallbackHtml);
      } else {
        next();
      }
    });
  }
}

const server = app.listen(PORT, () => {
  logger.info(`🚀 Backend HTTP auf http://localhost:${PORT}`);
  logger.info(`   tRPC: http://localhost:${PORT}/trpc`);
  startUsageStatisticOutboxScheduler();
  getLearningObjectiveJobQueue().startScheduler(learningObjectiveJobsEnabled());
  if (process.env['SESSION_CLEANUP_SCHEDULER_ENABLED'] !== 'false') {
    startSessionCleanupScheduler();
  } else if (productionRuns || (runReplica && process.env['PUBLISHER_RESULT_SWEEP'] === 'true')) {
    // Die zweite App übernimmt nur die durch die Datenbank koordinierten Fristen.
    startSessionCleanupScheduler('runs');
  }
});

// Der Reverse-Proxy räumt seinen Upstream-Pool nach 20 s auf, bevor Node die Verbindung beendet.
if (isSessionPubSubEnabled()) server.keepAliveTimeout = 25_000;

// WebSocket-Server für tRPC-Subscriptions (Story 0.2 / W2.3a)
const trpcWebSocketConfig = resolveTrpcWebSocketConfig();
const trpcWebSocketServer = new TrpcWebSocketServer(trpcWebSocketConfig);
const wsHandler = applyWSSHandler({
  wss: trpcWebSocketServer.webSocketServer,
  router: appRouter,
  createContext: async ({ req, info }) => ({
    req: attachTrustedClientIp(req, trustProxy),
    connectionParams: info.connectionParams,
  }),
});
trpcWebSocketServer.listen(() => {
  logger.info(`   WebSocket (tRPC): ws://${trpcWebSocketConfig.host}:${trpcWebSocketConfig.port}`);
});

// Story 0.3 / W2.2: gehärteter Yjs-Relay für geteilte Quiz-Sammlungen.
const yjsRelayConfig = resolveYjsRelayConfig();
const yjsRelay = usesExternalYjsRelay() ? null : new YjsRelayServer(yjsRelayConfig);
yjsRelay?.listen(() => {
  logger.info(`   Yjs WebSocket: ws://${yjsRelayConfig.host}:${yjsRelayConfig.port}`);
});

let shuttingDown = false;

function closeHttpServer(): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

async function shutdown(): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  // Ab jetzt darf kein nachlaufender Encoder-/Normalizer-Request mehr einen
  // persistierten Snapshot schreiben. HTTP wird sofort für neue Requests
  // geschlossen; bestehende Requests drainen vor Redis/DB-Shutdown.
  beginWordCloudAnalysisCacheShutdown();
  const httpDrain = closeHttpServer();
  await stopQaContributionLabelWorker();
  stopSessionCleanupScheduler();
  stopQaPlatformProjectionScheduler();
  await stopWebSocketTelemetryClusterPublisher();
  await stopUsageStatisticOutboxScheduler();
  wsHandler.broadcastReconnectNotification();
  await Promise.all([
    httpDrain,
    trpcWebSocketServer.close(),
    yjsRelay?.close(),
    shutdownAbuseTelemetry(),
    shutdownLearningObjectiveJobs(),
    shutdownPdfTelemetry(),
    shutdownQaApiDiagnostics(),
    stopSessionPurgeInvalidationSubscriber(),
  ]);
  stopSessionPubSub();
  beginRedisShutdown();
  closeQaSummaryStateRedis();
  await closeRedis();
  await flushParticipantMaximaUpdates();
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown());
process.on('SIGINT', () => void shutdown());
