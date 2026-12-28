import { TRPCError } from '@trpc/server';
import {
  AdminDeleteAllSessionsInputSchema,
  AdminDeleteAllSessionsOutputSchema,
  AdminResetMaxParticipantsRecordInputSchema,
  AdminResetMaxParticipantsRecordOutputSchema,
  AdminResetSessionHostAccessInputSchema,
  AdminResetSessionHostAccessOutputSchema,
  AdminDeleteSessionInputSchema,
  AdminDeleteSessionOutputSchema,
  AdminExportInputSchema,
  AdminExportOutputSchema,
  AdminGetSessionDetailInputSchema,
  AdminListSessionsInputSchema,
  AdminLoginInputSchema,
  AdminLoginOutputSchema,
  AdminRetentionStateDTO,
  AdminRetentionStateDTOSchema,
  AdminSessionDetailDTO,
  AdminSessionDetailDTOSchema,
  AdminSessionListDTOSchema,
  AdminSessionLookupInput,
  AdminSessionLookupInputSchema,
  AdminSessionSummaryDTO,
  AdminQuizRunProtectionInputSchema,
  AdminQuizRunProtectionOutputSchema,
  AdminSetLegalHoldInputSchema,
  AdminWhoAmIOutputSchema,
  HealthSecurityStatsDTOSchema,
  QuestionType,
  QUIZ_EXPORT_LEGACY_VERSION,
  QuizExportV1Schema,
  SESSION_POST_PROCESSING_HOURS,
  resolveShortTextMaxLength,
  questionShufflesParticipantChoiceAnswers,
} from '@arsnova/shared-types';
import { adminProcedure, publicProcedure, router } from '../trpc';
import { createHash, randomUUID } from 'crypto';
import PDFDocument from 'pdfkit';
import katex from 'katex';
import { marked } from 'marked';
import {
  createAdminSessionToken,
  invalidateAdminSessionToken,
  verifyAdminSecret,
} from '../lib/adminAuth';
import {
  checkAdminLoginAttempt,
  rejectInvalidAdminLogin,
  requireAdminLoginAttemptPermit,
} from '../lib/adminLoginProtection';
import { logAdminLoginFailure, recordAdminLoginFailure } from '../lib/abuseTelemetry';
import { prisma } from '../db';
import { adminMotdRouter } from './adminMotd';
import { adminProductFeedbackRouter } from './adminProductFeedback';
import { fetchSecurityStats } from './health';
import {
  getIncludedSessionQuestionIds,
  parseSessionQuestionProgress,
} from '../lib/sessionQuestionProgress';
import { buildSessionRetentionTimeline } from '../lib/sessionLifecycle';
import { invalidateHostSessionToken } from '../lib/hostAuth';
import { invalidateHostPairingForSession } from '../lib/hostPairing';
import { logger } from '../lib/logger';
import {
  lockSessionDeletionQuizParents,
  lockSessionDeletionTargets,
  runSessionBoundWrite,
  runSerializableSessionDeletion,
} from '../lib/sessionDeletion';
import {
  publishSessionPurgeInvalidation,
  publishSessionPurgeInvalidations,
} from '../lib/sessionPurgeInvalidation';
import { protectQuizRun, deleteBoundRoom, holdBoundRoom } from '../lib/quizRunRetention';
import { rejectPublisherRoom } from '../lib/publisherResults';
import { runReplica } from '../lib/quizRuns';
import { resetSessionHostAccess } from '../lib/hostCredentialRecovery';

const DEFAULT_LEGAL_HOLD_DAYS = 30;
const MIN_LEGAL_HOLD_DAYS = 1;
const MAX_LEGAL_HOLD_DAYS = 365;
const ADMIN_EXPORT_SCHEMA_VERSION = 1;
const ADMIN_BULK_DELETE_CONFIRMATION = 'ALLE SESSIONS LOESCHEN';
const ADMIN_RESET_RECORD_CONFIRMATION = 'REKORD RESETZEN';
const ADMIN_SESSION_PURGE_BATCH_SIZE = 25;

async function runAdminSessionBatches<T>(
  values: readonly T[],
  operation: (value: T) => Promise<void>,
): Promise<void> {
  for (let offset = 0; offset < values.length; offset += ADMIN_SESSION_PURGE_BATCH_SIZE) {
    const results = await Promise.allSettled(
      values
        .slice(offset, offset + ADMIN_SESSION_PURGE_BATCH_SIZE)
        .map((value) => Promise.resolve().then(() => operation(value))),
    );
    const failed = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );
    if (failed) throw failed.reason;
  }
}

function rejectHeldDeletion(hasActiveHold: boolean): void {
  if (hasActiveHold) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Ein aktiver Legal Hold verhindert die Löschung.',
    });
  }
}

function resolveDefaultLegalHoldDays(): number {
  const raw = process.env['ADMIN_LEGAL_HOLD_DEFAULT_DAYS'];
  if (!raw) return DEFAULT_LEGAL_HOLD_DAYS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return DEFAULT_LEGAL_HOLD_DAYS;
  return Math.max(MIN_LEGAL_HOLD_DAYS, Math.min(MAX_LEGAL_HOLD_DAYS, parsed));
}

function resolveRetentionState(session: {
  status: 'LOBBY' | 'QUESTION_OPEN' | 'ACTIVE' | 'PAUSED' | 'RESULTS' | 'DISCUSSION' | 'FINISHED';
  endedAt: Date | null;
  expiresAt?: Date | null;
  legalHoldUntil: Date | null;
  legalHoldReason: string | null;
}): AdminRetentionStateDTO {
  const now = new Date();
  const timeline = buildSessionRetentionTimeline(session, now);
  if (!timeline.endedAt) {
    return {
      window: 'RUNNING',
      legalHoldUntil: session.legalHoldUntil?.toISOString() ?? null,
      legalHoldReason: session.legalHoldReason ?? null,
      postProcessingEndsAt: timeline.postProcessingEndsAt?.toISOString() ?? null,
      purgeEligibleAt: timeline.purgeEligibleAt?.toISOString() ?? null,
      expectedDeletionAt: timeline.expectedDeletionAt?.toISOString() ?? null,
      deletionDelayedByLegalHold: timeline.deletionDelayedByLegalHold,
    };
  }
  const purgeOverdue =
    timeline.postProcessingEndsAt !== null &&
    now.getTime() >= timeline.postProcessingEndsAt.getTime() &&
    !timeline.deletionDelayedByLegalHold;
  return {
    // Historischer Wire-Wert; siehe Shared-Contract. PURGED ist fail-closed,
    // solange ein überfälliger Datensatz noch auf den Cleanup wartet.
    window: purgeOverdue ? 'PURGED' : 'POST_SESSION_24H',
    legalHoldUntil: session.legalHoldUntil?.toISOString() ?? null,
    legalHoldReason: session.legalHoldReason ?? null,
    postProcessingEndsAt: timeline.postProcessingEndsAt?.toISOString() ?? null,
    purgeEligibleAt: timeline.purgeEligibleAt?.toISOString() ?? null,
    expectedDeletionAt: timeline.expectedDeletionAt?.toISOString() ?? null,
    deletionDelayedByLegalHold: timeline.deletionDelayedByLegalHold,
  };
}

const ADMIN_SESSION_STATUS_PRIORITY: Record<
  'ACTIVE' | 'QUESTION_OPEN' | 'DISCUSSION' | 'RESULTS' | 'PAUSED' | 'LOBBY' | 'FINISHED',
  number
> = {
  ACTIVE: 0,
  QUESTION_OPEN: 1,
  DISCUSSION: 2,
  RESULTS: 3,
  PAUSED: 4,
  LOBBY: 5,
  FINISHED: 6,
};

function factualSessionStartedAt(session: { createdAt?: Date | null; startedAt: Date }): Date {
  return session.createdAt ?? session.startedAt;
}

function compareAdminSessionsByActivity(
  left: {
    status: keyof typeof ADMIN_SESSION_STATUS_PRIORITY;
    statusChangedAt: Date;
    createdAt?: Date | null;
    startedAt: Date;
    id: string;
  },
  right: {
    status: keyof typeof ADMIN_SESSION_STATUS_PRIORITY;
    statusChangedAt: Date;
    createdAt?: Date | null;
    startedAt: Date;
    id: string;
  },
): number {
  const statusDelta =
    ADMIN_SESSION_STATUS_PRIORITY[left.status] - ADMIN_SESSION_STATUS_PRIORITY[right.status];
  if (statusDelta !== 0) {
    return statusDelta;
  }

  const activityDelta = right.statusChangedAt.getTime() - left.statusChangedAt.getTime();
  if (activityDelta !== 0) {
    return activityDelta;
  }

  const startedDelta =
    factualSessionStartedAt(right).getTime() - factualSessionStartedAt(left).getTime();
  if (startedDelta !== 0) {
    return startedDelta;
  }

  return left.id.localeCompare(right.id);
}

function toSessionSummary(session: {
  id: string;
  code: string;
  type: 'QUIZ' | 'Q_AND_A';
  status: 'LOBBY' | 'QUESTION_OPEN' | 'ACTIVE' | 'PAUSED' | 'RESULTS' | 'DISCUSSION' | 'FINISHED';
  quiz: { name: string } | null;
  _count: { participants: number };
  createdAt?: Date | null;
  startedAt: Date;
  statusChangedAt: Date;
  endedAt: Date | null;
  legalHoldUntil: Date | null;
  legalHoldReason: string | null;
}): AdminSessionSummaryDTO {
  return {
    sessionId: session.id,
    sessionCode: session.code,
    type: session.type,
    status: session.status,
    quizName: session.quiz?.name ?? null,
    participantCount: session._count.participants,
    startedAt: factualSessionStartedAt(session).toISOString(),
    endedAt: session.endedAt?.toISOString() ?? null,
    lastActivityAt: session.statusChangedAt.toISOString(),
    retention: resolveRetentionState(session),
  };
}

function adminSessionLookupWhere(input: AdminSessionLookupInput):
  | {
      code: string;
    }
  | {
      hostSupportId: string;
    } {
  if (input.supportId) {
    return { hostSupportId: input.supportId };
  }
  return { code: (input.code ?? '').toUpperCase() };
}

function toSessionDetail(session: {
  id: string;
  code: string;
  type: 'QUIZ' | 'Q_AND_A';
  status: 'LOBBY' | 'QUESTION_OPEN' | 'ACTIVE' | 'PAUSED' | 'RESULTS' | 'DISCUSSION' | 'FINISHED';
  title?: string | null;
  hostSupportId?: string | null;
  quiz: {
    name: string;
    questions: Array<{
      id: string;
      order: number;
      text: string;
      type: QuestionType;
      answers: Array<{ id: string; text: string; isCorrect: boolean }>;
    }>;
  } | null;
  _count: { participants: number };
  createdAt?: Date | null;
  startedAt: Date;
  statusChangedAt: Date;
  endedAt: Date | null;
  legalHoldUntil: Date | null;
  legalHoldReason: string | null;
}): AdminSessionDetailDTO {
  return {
    session: toSessionSummary(session),
    supportId: session.hostSupportId ?? null,
    title: session.title ?? null,
    questions: session.quiz?.questions.map((question) => ({
      id: question.id,
      order: question.order,
      text: question.text,
      type: question.type,
      answers: question.answers,
    })),
  };
}

type AuthorityQuestionAggregate = {
  order: number;
  type: string;
  totalResponses: number;
  optionDistribution?: Array<{ text: string; textRaw: string; count: number; isCorrect: boolean }>;
  ratingDistribution?: Record<string, number>;
  freeTextResponseCount?: number;
};

type AuthorityExportPayload = {
  schemaVersion: number;
  exportId: string;
  generatedAt: string;
  caseReference: string | null;
  session: {
    id: string;
    code: string;
    type: string;
    status: string;
    title: string | null;
    startedAt: string;
    endedAt: string | null;
    participantCount: number;
  };
  quiz: {
    name: string | null;
    questions: Array<{
      order: number;
      text: string;
      textRaw: string;
      type: string;
      answers: Array<{ text: string; textRaw: string; isCorrect: boolean }>;
    }>;
  };
  aggregates: AuthorityQuestionAggregate[];
  legalHold: {
    until: string | null;
    reason: string | null;
  };
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function mathPlaceholder(index: number): string {
  return `KATEXAUTHPLACEHOLDER${index}`;
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h[1-6]|tr|div|section|article)>/gi, '\n')
    .replace(/<\/(td|th)>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replaceAll('&nbsp;', ' ')
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_match, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16)),
    )
    .replace(/&#([0-9]+);/g, (_match, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10)),
    )
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([)\],.;:!?])/g, '$1')
    .replace(/([([])\s+/g, '$1')
    .trim();
}

function renderMarkdownKatexToPlainText(input: string | null | undefined): string {
  const source = input?.trim() ?? '';
  if (!source) return '';

  const renderedMath: string[] = [];
  const storeRenderedMath = (html: string): string => {
    const index = renderedMath.push(html) - 1;
    return mathPlaceholder(index);
  };

  const normalizeKatexExpression = (expression: string): string => {
    return expression
      .trim()
      .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '$1 durch $2')
      .replace(/\\sqrt\s*\{([^{}]+)\}/g, 'Wurzel aus $1')
      .replace(/\\cdot/g, '*')
      .replace(/\\times/g, 'x')
      .replace(/\\geq/g, '>=')
      .replace(/\\leq/g, '<=')
      .replace(/\\neq/g, '!=')
      .replace(/\\pm/g, '+/-')
      .replace(/\\approx/g, 'ungefähr')
      .replace(/\\infty/g, 'unendlich')
      .replace(/\^\{([^{}]+)\}/g, ' hoch $1')
      .replace(/\^([A-Za-z0-9]+)/g, ' hoch $1')
      .replace(/_\{([^{}]+)\}/g, ' Index $1')
      .replace(/_([A-Za-z0-9]+)/g, ' Index $1')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const renderExpression = (expression: string, displayMode: boolean): string => {
    try {
      // Validierung via KaTeX; für Behördenexport danach in lesbare Textform normalisieren.
      katex.renderToString(expression.trim(), {
        displayMode,
        throwOnError: true,
        strict: 'ignore',
        output: 'html',
      });
      return storeRenderedMath(escapeHtml(normalizeKatexExpression(expression)));
    } catch {
      // Fallback: Ausdruck ohne Delimiter erhalten, statt roh mit $...$ zu exportieren.
      return storeRenderedMath(escapeHtml(normalizeKatexExpression(expression)));
    }
  };

  const withBlockMath = source.replace(/\$\$([\s\S]+?)\$\$/g, (_, expression: string) =>
    renderExpression(expression, true),
  );
  const withInlineMath = withBlockMath.replace(/\$([^$\n]+?)\$/g, (_, expression: string) =>
    renderExpression(expression, false),
  );

  const renderer = new marked.Renderer();
  renderer.html = ({ text }) => escapeHtml(text);
  const html = marked.parse(withInlineMath, { renderer, async: false }) as string;
  const htmlWithRenderedMath = renderedMath.reduce(
    (current, value, index) => current.replaceAll(mathPlaceholder(index), value),
    html,
  );

  return htmlToPlainText(htmlWithRenderedMath);
}

function toBufferFromPdf(doc: InstanceType<typeof PDFDocument>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (error: Error) => reject(error));
    doc.end();
  });
}

function hashSha256(input: Buffer | string): string {
  return createHash('sha256').update(input).digest('hex');
}

async function writeSessionBoundExportAudit(input: {
  sessionId: string;
  adminIdentifier: string;
  reason: string | null;
}): Promise<void> {
  const written = await runSessionBoundWrite(input.sessionId, async (tx, target) => {
    await tx.adminAuditLog.create({
      data: {
        action: 'EXPORT_FOR_AUTHORITIES',
        sessionId: target.id,
        sessionCode: target.code,
        adminIdentifier: input.adminIdentifier,
        reason: input.reason,
      },
    });
    return true;
  });
  if (written === null) {
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'Export abgebrochen: Die Session wurde zwischenzeitlich gelöscht.',
    });
  }
}

function pseudonymousAdminIdentifier(adminToken: string | undefined): string {
  return adminToken ? `admin-session:${hashSha256(adminToken).slice(0, 24)}` : 'admin';
}

function buildAuthorityPdf(payload: AuthorityExportPayload, payloadHash: string): Promise<Buffer> {
  const doc = new PDFDocument({ margin: 48, size: 'A4' });
  doc.info.Title = `Behördenauszug ${payload.session.code}`;
  doc.info.Author = 'arsnova.eu';
  doc.fontSize(18).text('Behoerdenauszug (Admin)', { underline: true });
  doc.moveDown(0.5);
  doc
    .fontSize(10)
    .text(`Export-ID: ${payload.exportId}`)
    .text(`Erzeugt am: ${payload.generatedAt}`)
    .text(`Schema-Version: ${payload.schemaVersion}`)
    .text(`Referenz-Hash (JSON): ${payloadHash}`);
  doc.moveDown(0.8);
  doc.fontSize(13).text('Session');
  doc
    .fontSize(10)
    .text(`Code: ${payload.session.code}`)
    .text(`ID: ${payload.session.id}`)
    .text(`Typ: ${payload.session.type}`)
    .text(`Status: ${payload.session.status}`)
    .text(`Titel: ${payload.session.title || '-'}`)
    .text(`Gestartet: ${payload.session.startedAt}`)
    .text(`Beendet: ${payload.session.endedAt ?? '-'}`)
    .text(`Teilnehmende (gesamt): ${payload.session.participantCount}`);
  doc.moveDown(0.8);
  doc.fontSize(13).text('Quiz-Inhalt');
  doc.fontSize(10).text(`Quizname: ${payload.quiz.name ?? '-'}`);
  for (const question of payload.quiz.questions) {
    doc.moveDown(0.4);
    doc.fontSize(11).text(`Frage ${question.order + 1} (${question.type})`);
    doc.fontSize(10).text(question.text);
    if (question.answers.length > 0) {
      for (const answer of question.answers) {
        doc.fontSize(10).text(`- ${answer.text} ${answer.isCorrect ? '(korrekt)' : ''}`);
      }
    }
  }
  doc.moveDown(0.8);
  doc.fontSize(13).text('Aggregierte Ergebnisse');
  for (const aggregate of payload.aggregates) {
    doc.moveDown(0.4);
    doc.fontSize(11).text(`Frage ${aggregate.order + 1} (${aggregate.type})`);
    doc.fontSize(10).text(`Antworten gesamt: ${aggregate.totalResponses}`);
    if (aggregate.optionDistribution) {
      for (const option of aggregate.optionDistribution) {
        doc.text(`- ${option.text}: ${option.count} ${option.isCorrect ? '(korrekt)' : ''}`);
      }
    }
    if (aggregate.ratingDistribution) {
      const entries = Object.entries(aggregate.ratingDistribution).sort(
        (a, b) => Number(a[0]) - Number(b[0]),
      );
      for (const [rating, count] of entries) {
        doc.text(`- Rating ${rating}: ${count}`);
      }
    }
    if (typeof aggregate.freeTextResponseCount === 'number') {
      doc.text(`- Freitext-Antworten: ${aggregate.freeTextResponseCount}`);
    }
  }
  doc.moveDown(0.8);
  doc
    .fontSize(9)
    .text(
      'Datensparsamkeit: Dieser Auszug enthaelt keine Nicknames, IP-Adressen oder andere personenbezogene Daten.',
    );
  return toBufferFromPdf(doc);
}

function buildAuthorityAggregates(
  questions: Array<{
    id: string;
    order: number;
    type: string;
    answers: Array<{ id: string; text: string; isCorrect: boolean }>;
  }>,
  votes: Array<{
    questionId: string;
    ratingValue: number | null;
    freeText: string | null;
    selectedAnswers: Array<{ answerOptionId: string }>;
  }>,
): AuthorityQuestionAggregate[] {
  return questions.map((question) => {
    const votesForQuestion = votes.filter((vote) => vote.questionId === question.id);
    const base: AuthorityQuestionAggregate = {
      order: question.order,
      type: question.type,
      totalResponses: votesForQuestion.length,
    };

    if (
      question.type === 'SINGLE_CHOICE' ||
      question.type === 'MULTIPLE_CHOICE' ||
      question.type === 'SURVEY'
    ) {
      const counts = new Map<string, number>();
      for (const answer of question.answers) {
        counts.set(answer.id, 0);
      }
      for (const vote of votesForQuestion) {
        for (const selected of vote.selectedAnswers) {
          counts.set(selected.answerOptionId, (counts.get(selected.answerOptionId) ?? 0) + 1);
        }
      }
      base.optionDistribution = question.answers.map((answer) => ({
        text: renderMarkdownKatexToPlainText(answer.text),
        textRaw: answer.text,
        count: counts.get(answer.id) ?? 0,
        isCorrect: answer.isCorrect,
      }));
    }

    if (question.type === 'RATING') {
      const dist: Record<string, number> = {};
      for (const vote of votesForQuestion) {
        if (typeof vote.ratingValue === 'number') {
          const key = String(vote.ratingValue);
          dist[key] = (dist[key] ?? 0) + 1;
        }
      }
      base.ratingDistribution = dist;
    }

    if (question.type === 'FREETEXT') {
      base.freeTextResponseCount = votesForQuestion.filter(
        (vote) => (vote.freeText?.trim() ?? '').length > 0,
      ).length;
    }

    return base;
  });
}

export const adminRouter = router({
  motd: adminMotdRouter,
  productFeedback: adminProductFeedbackRouter,

  /** Admin-Login (Shared Secret). */
  login: publicProcedure
    .input(AdminLoginInputSchema)
    .output(AdminLoginOutputSchema)
    .mutation(async ({ input }) => {
      const attempt = await checkAdminLoginAttempt();
      if (!attempt.allowed) {
        recordAdminLoginFailure();
        requireAdminLoginAttemptPermit(attempt);
      }

      if (!verifyAdminSecret(input.secret)) {
        recordAdminLoginFailure();
        logAdminLoginFailure(attempt.delayMs);
        return rejectInvalidAdminLogin(attempt.delayMs);
      }

      const session = await createAdminSessionToken();
      return {
        token: session.token,
        expiresAt: session.expiresAt.toISOString(),
      };
    }),

  /** Prüft, ob Admin-Session noch gültig ist. */
  whoami: adminProcedure
    .output(AdminWhoAmIOutputSchema)
    .query(() => ({ authenticated: true as const })),

  /** Aggregierte Live-Metriken für den geschützten Monitoring-Tab. */
  monitoringStats: adminProcedure
    .output(HealthSecurityStatsDTOSchema)
    .query(() => fetchSecurityStats()),

  /** Admin-Logout (Token invalidieren). */
  logout: adminProcedure.output(AdminWhoAmIOutputSchema).mutation(async ({ ctx }) => {
    if (ctx.adminToken) {
      await invalidateAdminSessionToken(ctx.adminToken);
    }
    return { authenticated: true as const };
  }),

  /** Session-Liste für Admin (nur Recherchefenster A/B). */
  listSessions: adminProcedure
    .input(AdminListSessionsInputSchema)
    .output(AdminSessionListDTOSchema)
    .query(async ({ input }) => {
      const now = new Date();
      const retentionCutoff = new Date(
        now.getTime() - SESSION_POST_PROCESSING_HOURS * 60 * 60 * 1000,
      );
      const page = input.page;
      const pageSize = input.pageSize;
      const skip = (page - 1) * pageSize;

      const where = {
        ...(input.status ? { status: input.status } : {}),
        ...(input.type ? { type: input.type } : {}),
        ...(input.code ? { code: input.code.toUpperCase() } : {}),
        OR: [
          { status: { not: 'FINISHED' as const } },
          {
            status: 'FINISHED' as const,
            OR: [
              { endedAt: null },
              { endedAt: { gte: retentionCutoff } },
              { legalHoldUntil: { gt: now } },
            ],
          },
        ],
      };

      const sessions = await prisma.session.findMany({
        where,
        include: {
          quiz: { select: { name: true } },
          _count: { select: { participants: true } },
        },
      });
      const total = sessions.length;
      const pagedSessions = sessions
        .sort(compareAdminSessionsByActivity)
        .slice(skip, skip + pageSize);

      return {
        sessions: pagedSessions.map((session) => toSessionSummary(session)),
        total,
        page,
        pageSize,
      };
    }),

  /** Session-Lookup per 6-stelligem Code oder Session-Kennung (nur Recherchefenster A/B). */
  getSessionByCode: adminProcedure
    .input(AdminSessionLookupInputSchema)
    .output(AdminSessionDetailDTOSchema)
    .query(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: adminSessionLookupWhere(input),
        include: {
          quiz: {
            select: {
              name: true,
              questions: {
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  order: true,
                  text: true,
                  type: true,
                  answers: {
                    orderBy: [{ order: 'asc' }, { id: 'asc' }],
                    select: { id: true, text: true, isCorrect: true },
                  },
                },
              },
            },
          },
          _count: { select: { participants: true } },
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const retention = resolveRetentionState(session);
      if (retention.window === 'PURGED') {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Sessiondaten wurden gemäß Aufbewahrungsregel bereinigt.',
        });
      }

      return toSessionDetail(session);
    }),

  /** Session-Detail per Session-ID (nur Recherchefenster A/B). */
  getSessionDetail: adminProcedure
    .input(AdminGetSessionDetailInputSchema)
    .output(AdminSessionDetailDTOSchema)
    .query(async ({ input }) => {
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        include: {
          quiz: {
            select: {
              name: true,
              questions: {
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  order: true,
                  text: true,
                  type: true,
                  answers: {
                    orderBy: [{ order: 'asc' }, { id: 'asc' }],
                    select: { id: true, text: true, isCorrect: true },
                  },
                },
              },
            },
          },
          _count: { select: { participants: true } },
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const retention = resolveRetentionState(session);
      if (retention.window === 'PURGED') {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Sessiondaten wurden gemäß Aufbewahrungsregel bereinigt.',
        });
      }

      return toSessionDetail(session);
    }),

  /** Administrative Maßnahmen für isolierte Durchläufe. */
  applyQuizRunProtection: adminProcedure
    .input(AdminQuizRunProtectionInputSchema)
    .output(AdminQuizRunProtectionOutputSchema)
    .mutation(({ ctx, input }) =>
      protectQuizRun(input, pseudonymousAdminIdentifier(ctx.adminToken)),
    ),

  /** Legal Hold setzen/lösen (Default 30 Tage). */
  setLegalHold: adminProcedure
    .input(AdminSetLegalHoldInputSchema)
    .output(AdminRetentionStateDTOSchema)
    .mutation(async ({ ctx, input }) => {
      const bound = await holdBoundRoom(
        input.sessionId,
        input.enabled ? (input.holdDays ?? resolveDefaultLegalHoldDays()) : null,
        input.reason,
        pseudonymousAdminIdentifier(ctx.adminToken),
      );
      if (bound) return resolveRetentionState(bound);
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: { id: true },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      if (input.enabled) {
        const holdDays = input.holdDays ?? resolveDefaultLegalHoldDays();
        const legalHoldUntil = new Date(Date.now() + holdDays * 24 * 60 * 60 * 1000);
        const reason = input.reason?.trim() || null;

        const updated = await prisma.session.update({
          where: { id: session.id },
          data: {
            legalHoldUntil,
            legalHoldReason: reason,
            legalHoldSetAt: new Date(),
          },
        });
        return resolveRetentionState(updated);
      }

      const updated = await prisma.session.update({
        where: { id: session.id },
        data: {
          legalHoldUntil: null,
          legalHoldReason: null,
          legalHoldSetAt: null,
        },
      });
      return resolveRetentionState(updated);
    }),

  /** Auditierter Operatorpfad für vollständig verlorene Host-Credentials. */
  resetSessionHostAccess: adminProcedure
    .input(AdminResetSessionHostAccessInputSchema)
    .output(AdminResetSessionHostAccessOutputSchema)
    .mutation(async ({ ctx, input }) => {
      const adminIdentifier = pseudonymousAdminIdentifier(ctx.adminToken);
      const result = await resetSessionHostAccess({
        input,
        adminIdentifier,
      });
      await Promise.allSettled([
        invalidateHostSessionToken(result.code),
        invalidateHostPairingForSession(result.code, result.sessionId),
      ]);
      return result;
    }),

  /** Session endgültig löschen (Story 9.2) inkl. Audit-Log. */
  deleteSession: adminProcedure
    .input(AdminDeleteSessionInputSchema)
    .output(AdminDeleteSessionOutputSchema)
    .mutation(async ({ ctx, input }) => {
      const deleted = await deleteBoundRoom(
        input.sessionId,
        pseudonymousAdminIdentifier(ctx.adminToken),
      );
      if (deleted) return deleted;
      const existing = await prisma.session.findUnique({
        where: { id: input.sessionId },
        select: {
          id: true,
          code: true,
          status: true,
          endedAt: true,
          legalHoldUntil: true,
          legalHoldReason: true,
        },
      });
      if (!existing) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      rejectHeldDeletion(
        !!existing.legalHoldUntil && existing.legalHoldUntil.getTime() > Date.now(),
      );
      const retention = resolveRetentionState(existing);
      if (retention.window === 'PURGED') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Sessiondaten wurden bereits bereinigt.',
        });
      }

      const reason = input.reason?.trim() || null;
      const adminIdentifier = pseudonymousAdminIdentifier(ctx.adminToken);
      try {
        await invalidateHostSessionToken(existing.code);
        await invalidateHostPairingForSession(existing.code, existing.id);
        await publishSessionPurgeInvalidation({
          sessionId: existing.id,
          sessionCode: existing.code,
        });
      } catch {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message:
            'Die sichere Löschvorbereitung für Session-Zugänge und Analysecache ist fehlgeschlagen. Die Löschung wurde nicht ausgeführt.',
        });
      }

      const deletedTarget = await runSerializableSessionDeletion(async (tx) => {
        const [target] = await lockSessionDeletionTargets(tx, [existing.id]);
        if (!target) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
        }
        rejectHeldDeletion(target.hasActiveHold);
        const quizIds = await lockSessionDeletionQuizParents(tx, [target.quizId]);
        await tx.adminAuditLog.updateMany({
          where: {
            OR: [{ sessionId: target.id }, { sessionCode: target.code }],
          },
          data: {
            sessionId: null,
            sessionCode: null,
            sessionReferenceHash: hashSha256(`arsnova-session-audit:${target.id}`),
          },
        });
        await tx.productFeedbackInviteJob.deleteMany({
          where: { sessionId: target.id },
        });
        await tx.session.delete({
          where: { id: target.id },
        });
        if (quizIds.length > 0) {
          await tx.quiz.deleteMany({
            where: {
              id: { in: [...quizIds] },
              sessions: { none: {} },
            },
          });
        }

        await tx.adminAuditLog.create({
          data: {
            action: 'SESSION_DELETE',
            sessionReferenceHash: hashSha256(`arsnova-session-audit:${target.id}`),
            adminIdentifier,
            reason,
          },
        });
        return target;
      });
      await publishSessionPurgeInvalidation({
        sessionId: deletedTarget.id,
        sessionCode: deletedTarget.code,
      }).catch((error: unknown) => {
        logger.warn(
          `Admin-Session-Nachinvalidierung für ${deletedTarget.id} fehlgeschlagen:`,
          (error as Error).message,
        );
      });

      return {
        deleted: true as const,
        sessionId: deletedTarget.id,
        sessionCode: deletedTarget.code,
      };
    }),

  /** Alle Sessions endgültig löschen (zusätzliche Sicherheitsphrase erforderlich). */
  deleteAllSessions: adminProcedure
    .input(AdminDeleteAllSessionsInputSchema)
    .output(AdminDeleteAllSessionsOutputSchema)
    .mutation(async ({ ctx, input }) => {
      const normalizedConfirmation = input.confirmationText.trim().toUpperCase();
      if (normalizedConfirmation !== ADMIN_BULK_DELETE_CONFIRMATION) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Sicherheitsabfrage fehlgeschlagen.',
        });
      }

      // A bulk confirmation cannot identify partial holds or isolated, revoked rooms.
      if (
        runReplica &&
        (await prisma.session.findFirst({ where: { quizRunContract: 1 }, select: { id: true } }))
      )
        throw new TRPCError({ code: 'PRECONDITION_FAILED' });
      const sessionsToDelete = await prisma.session.findMany({
        select: { id: true, code: true, legalHoldUntil: true },
        orderBy: { id: 'asc' },
      });
      if (sessionsToDelete.length !== input.expectedSessionCount) {
        throw new TRPCError({
          code: 'PRECONDITION_FAILED',
          message:
            'Session-Liste hat sich geändert. Bitte Ansicht aktualisieren und erneut bestätigen.',
        });
      }

      const now = Date.now();
      rejectHeldDeletion(
        sessionsToDelete.some(
          ({ legalHoldUntil }) => legalHoldUntil && legalHoldUntil.getTime() > now,
        ),
      );
      const reason = input.reason?.trim() || null;
      const adminIdentifier = pseudonymousAdminIdentifier(ctx.adminToken);
      try {
        await runAdminSessionBatches(sessionsToDelete, async (session) => {
          await Promise.all([
            invalidateHostSessionToken(session.code),
            invalidateHostPairingForSession(session.code, session.id),
          ]);
        });
        await publishSessionPurgeInvalidations(
          sessionsToDelete.map((session) => ({
            sessionId: session.id,
            sessionCode: session.code,
          })),
        );
      } catch {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message:
            'Die sichere Löschvorbereitung für Session-Zugänge und Analysecaches ist fehlgeschlagen. Die Massenlöschung wurde nicht ausgeführt.',
        });
      }

      const result = await runSerializableSessionDeletion(async (tx) => {
        const lockedTargets = await lockSessionDeletionTargets(
          tx,
          sessionsToDelete.map((session) => session.id),
        );
        if (lockedTargets.length !== sessionsToDelete.length) {
          throw new TRPCError({
            code: 'PRECONDITION_FAILED',
            message:
              'Session-Liste hat sich geändert. Bitte Ansicht aktualisieren und erneut bestätigen.',
          });
        }
        rejectHeldDeletion(lockedTargets.some((target) => target.hasActiveHold));
        const quizIds = await lockSessionDeletionQuizParents(
          tx,
          lockedTargets.map((session) => session.quizId),
        );
        for (const session of lockedTargets) {
          await tx.adminAuditLog.updateMany({
            where: {
              OR: [{ sessionId: session.id }, { sessionCode: session.code }],
            },
            data: {
              sessionId: null,
              sessionCode: null,
              sessionReferenceHash: hashSha256(`arsnova-session-audit:${session.id}`),
            },
          });
        }
        const sessionIds = lockedTargets.map((session) => session.id);
        await tx.productFeedbackInviteJob.deleteMany({
          where: { sessionId: { in: sessionIds } },
        });
        const deletedSessions = await tx.session.deleteMany({
          where: { id: { in: sessionIds } },
        });
        const deletedQuizzes =
          quizIds.length === 0
            ? { count: 0 }
            : await tx.quiz.deleteMany({
                where: {
                  id: { in: [...quizIds] },
                  sessions: { none: {} },
                },
              });

        await tx.adminAuditLog.create({
          data: {
            action: 'SESSION_DELETE',
            adminIdentifier,
            reason: reason ? `BULK_DELETE_ALL_SESSIONS: ${reason}` : 'BULK_DELETE_ALL_SESSIONS',
          },
        });

        return {
          deletedSessionCount: deletedSessions.count,
          deletedQuizCount: deletedQuizzes.count,
          deletedTargets: lockedTargets,
        };
      });
      await publishSessionPurgeInvalidations(
        result.deletedTargets.map((session) => ({
          sessionId: session.id,
          sessionCode: session.code,
        })),
      ).catch((error: unknown) => {
        logger.warn(
          'Admin-Session-Nachinvalidierung für Massenlöschung fehlgeschlagen:',
          (error as Error).message,
        );
      });

      return {
        deleted: true as const,
        deletedSessionCount: result.deletedSessionCount,
        deletedQuizCount: result.deletedQuizCount,
      };
    }),

  /** Rekord-Teilnehmerzahl zurücksetzen (Plattformstatistik). */
  resetMaxParticipantsRecord: adminProcedure
    .input(AdminResetMaxParticipantsRecordInputSchema)
    .output(AdminResetMaxParticipantsRecordOutputSchema)
    .mutation(async ({ input }) => {
      const normalizedConfirmation = input.confirmationText.trim().toUpperCase();
      if (normalizedConfirmation !== ADMIN_RESET_RECORD_CONFIRMATION) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Sicherheitsabfrage fehlgeschlagen.',
        });
      }

      const rows = await prisma.$queryRaw<Array<{ maxParticipantsSingleSession: number }>>`
        SELECT "maxParticipantsSingleSession"
        FROM "PlatformStatistic"
        WHERE "id" = 'default'
        LIMIT 1
      `;
      const previousMax = rows[0]?.maxParticipantsSingleSession ?? 0;

      const updatedRows = await prisma.$executeRaw`
        UPDATE "PlatformStatistic"
        SET "maxParticipantsSingleSession" = 0
        WHERE "id" = 'default'
      `;

      if (updatedRows === 0) {
        await prisma.$executeRaw`
          INSERT INTO "PlatformStatistic" ("id", "maxParticipantsSingleSession", "updatedAt")
          VALUES ('default', 0, NOW())
          ON CONFLICT ("id") DO UPDATE
          SET "maxParticipantsSingleSession" = 0
        `;
      }

      return {
        reset: true as const,
        previousMaxParticipantsSingleSession: previousMax,
        currentMaxParticipantsSingleSession: 0,
      };
    }),

  /** Behördenexport (Story 9.3): PDF primär, JSON optional. */
  exportForAuthorities: adminProcedure
    .input(AdminExportInputSchema)
    .output(AdminExportOutputSchema)
    .mutation(async ({ ctx, input }) => {
      await rejectPublisherRoom(input.sessionId);
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        include: {
          quiz: {
            select: {
              name: true,
              questions: {
                orderBy: { order: 'asc' },
                select: {
                  id: true,
                  order: true,
                  text: true,
                  type: true,
                  answers: {
                    orderBy: [{ order: 'asc' }, { id: 'asc' }],
                    select: { id: true, text: true, isCorrect: true },
                  },
                },
              },
            },
          },
          votes: {
            select: {
              questionId: true,
              ratingValue: true,
              freeText: true,
              selectedAnswers: { select: { answerOptionId: true } },
            },
          },
          _count: { select: { participants: true } },
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const retention = resolveRetentionState(session);
      if (retention.window === 'PURGED') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Export nicht mehr möglich: Sessiondaten wurden bereinigt.',
        });
      }

      const exportId = randomUUID();
      const generatedAt = new Date().toISOString();
      const allQuestions = session.quiz?.questions ?? [];
      const includedQuestionIds = getIncludedSessionQuestionIds(
        allQuestions,
        parseSessionQuestionProgress(session.questionProgress),
        session.questionProgressComplete,
      );
      const questions = allQuestions.filter((question) => includedQuestionIds.has(question.id));
      const votes = session.votes.filter((vote) => includedQuestionIds.has(vote.questionId));
      const payload: AuthorityExportPayload = {
        schemaVersion: ADMIN_EXPORT_SCHEMA_VERSION,
        exportId,
        generatedAt,
        caseReference: input.caseReference?.trim() || null,
        session: {
          id: session.id,
          code: session.code,
          type: session.type,
          status: session.status,
          title: renderMarkdownKatexToPlainText(session.title) || null,
          startedAt: factualSessionStartedAt(session).toISOString(),
          endedAt: session.endedAt?.toISOString() ?? null,
          participantCount: session._count.participants,
        },
        quiz: {
          name: renderMarkdownKatexToPlainText(session.quiz?.name) || null,
          questions: questions.map((question) => ({
            order: question.order,
            text: renderMarkdownKatexToPlainText(question.text),
            textRaw: question.text,
            type: question.type,
            answers: question.answers.map((answer) => ({
              text: renderMarkdownKatexToPlainText(answer.text),
              textRaw: answer.text,
              isCorrect: answer.isCorrect,
            })),
          })),
        },
        aggregates: buildAuthorityAggregates(questions, votes),
        legalHold: {
          until: session.legalHoldUntil?.toISOString() ?? null,
          reason: session.legalHoldReason ?? null,
        },
      };

      const payloadJson = JSON.stringify(payload, null, 2);
      const payloadHash = hashSha256(payloadJson);
      const reason = input.reason?.trim() || null;
      const adminIdentifier = pseudonymousAdminIdentifier(ctx.adminToken);

      let fileName = `authority-export-${session.code}-${generatedAt.slice(0, 10)}`;
      let mimeType: string;
      let fileBuffer: Buffer;

      if (input.format === 'JSON') {
        fileName = `${fileName}.json`;
        mimeType = 'application/json';
        fileBuffer = Buffer.from(payloadJson, 'utf8');
      } else {
        fileName = `${fileName}.pdf`;
        mimeType = 'application/pdf';
        fileBuffer = await buildAuthorityPdf(payload, payloadHash);
      }

      await writeSessionBoundExportAudit({
        sessionId: session.id,
        adminIdentifier,
        reason,
      });

      return {
        exportId,
        format: input.format,
        mimeType,
        fileName,
        contentBase64: fileBuffer.toString('base64'),
        sha256: hashSha256(fileBuffer),
        generatedAt,
      };
    }),

  /** Quiz-Export aus Session: Download im Import-Format der Quiz-Bibliothek. */
  exportSessionAsQuizImport: adminProcedure
    .input(AdminGetSessionDetailInputSchema)
    .output(AdminExportOutputSchema)
    .mutation(async ({ ctx, input }) => {
      await rejectPublisherRoom(input.sessionId);
      const session = await prisma.session.findUnique({
        where: { id: input.sessionId },
        include: {
          quiz: {
            select: {
              name: true,
              description: true,
              motifImageUrl: true,
              motifImageCredit: true,
              showLeaderboard: true,
              enableLearningDebrief: true,
              enablePeerInstruction: true,
              allowCustomNicknames: true,
              defaultTimer: true,
              enableSoundEffects: true,
              enableRewardEffects: true,
              enableMotivationMessages: true,
              enableEmojiReactions: true,
              showQuestionTypeIndicators: true,
              anonymousMode: true,
              teamMode: true,
              teamCount: true,
              teamAssignment: true,
              teamNames: true,
              backgroundMusic: true,
              nicknameTheme: true,
              bonusTokenCount: true,
              readingPhaseEnabled: true,
              questions: {
                orderBy: { order: 'asc' },
                select: {
                  text: true,
                  type: true,
                  timer: true,
                  difficulty: true,
                  order: true,
                  skipReadingPhase: true,
                  ratingMin: true,
                  ratingMax: true,
                  ratingLabelMin: true,
                  ratingLabelMax: true,
                  shortTextEvaluationKind: true,
                  shortTextMaxLength: true,
                  shortTextCaseSensitive: true,
                  shortTextEvaluationMode: true,
                  shortTextToleranceLevel: true,
                  shortTextAllowPartialCredit: true,
                  shortTextTrimWhitespace: true,
                  shortTextNormalizeWhitespace: true,
                  numericInputKind: true,
                  numericToleranceMode: true,
                  numericAbsoluteTolerance: true,
                  numericRelativeTolerancePercent: true,
                  numericUnitFamily: true,
                  numericRequireUnit: true,
                  numericAcceptEquivalentUnits: true,
                  matchingPairs: true,
                  matchingShuffleRight: true,
                  orderingItems: true,
                  categories: true,
                  categorizationItems: true,
                  categorizationShuffleItems: true,
                  shuffleAnswerOptions: true,
                  answers: {
                    orderBy: [{ order: 'asc' }, { id: 'asc' }],
                    select: { text: true, isCorrect: true },
                  },
                },
              },
            },
          },
        },
      });
      if (!session) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Session nicht gefunden.' });
      }

      const retention = resolveRetentionState(session);
      if (retention.window === 'PURGED') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Export nicht mehr möglich: Sessiondaten wurden bereinigt.',
        });
      }

      if (!session.quiz) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Diese Session enthält kein Quiz für den Import-Export.',
        });
      }

      const quizExportPayload = QuizExportV1Schema.parse({
        exportVersion: QUIZ_EXPORT_LEGACY_VERSION,
        exportedAt: new Date().toISOString(),
        quiz: {
          name: session.quiz.name,
          description: session.quiz.description ?? undefined,
          motifImageUrl: session.quiz.motifImageUrl ?? null,
          motifImageCredit: session.quiz.motifImageCredit ?? null,
          showLeaderboard: session.quiz.showLeaderboard,
          enableLearningDebrief: session.quiz.enableLearningDebrief,
          enablePeerInstruction: session.quiz.enablePeerInstruction,
          allowCustomNicknames: session.quiz.allowCustomNicknames,
          defaultTimer: session.quiz.defaultTimer ?? null,
          enableSoundEffects: session.quiz.enableSoundEffects,
          enableRewardEffects: session.quiz.enableRewardEffects,
          enableMotivationMessages: session.quiz.enableMotivationMessages,
          enableEmojiReactions: session.quiz.enableEmojiReactions,
          showQuestionTypeIndicators: session.quiz.showQuestionTypeIndicators,
          anonymousMode: session.quiz.anonymousMode,
          teamMode: session.quiz.teamMode,
          teamCount: session.quiz.teamCount ?? null,
          teamAssignment: session.quiz.teamAssignment,
          teamNames: session.quiz.teamNames,
          backgroundMusic: session.quiz.backgroundMusic ?? null,
          nicknameTheme: session.quiz.nicknameTheme,
          bonusTokenCount: session.quiz.bonusTokenCount ?? null,
          readingPhaseEnabled: session.quiz.readingPhaseEnabled,
          questions: session.quiz.questions.map((question, index) => ({
            text: question.text,
            type: question.type,
            timer: question.timer ?? null,
            difficulty: question.difficulty,
            order: Number.isInteger(question.order) ? question.order : index,
            skipReadingPhase: question.skipReadingPhase ?? false,
            answers: question.answers.map((answer) => ({
              text: answer.text,
              isCorrect: answer.isCorrect,
            })),
            ratingMin: question.ratingMin ?? null,
            ratingMax: question.ratingMax ?? null,
            ratingLabelMin: question.ratingLabelMin ?? null,
            ratingLabelMax: question.ratingLabelMax ?? null,
            ...(question.type === 'SHORT_TEXT'
              ? {
                  shortTextEvaluationKind: question.shortTextEvaluationKind ?? 'text',
                  shortTextMaxLength: resolveShortTextMaxLength(question.shortTextMaxLength),
                  shortTextCaseSensitive: question.shortTextCaseSensitive ?? false,
                  shortTextEvaluationMode: question.shortTextEvaluationMode,
                  shortTextToleranceLevel: question.shortTextToleranceLevel,
                  shortTextAllowPartialCredit: question.shortTextAllowPartialCredit,
                  shortTextTrimWhitespace: question.shortTextTrimWhitespace,
                  shortTextNormalizeWhitespace: question.shortTextNormalizeWhitespace,
                  numericInputKind: question.numericInputKind ?? 'decimal',
                  numericToleranceMode: question.numericToleranceMode ?? 'exact',
                  numericAbsoluteTolerance: question.numericAbsoluteTolerance ?? null,
                  numericRelativeTolerancePercent: question.numericRelativeTolerancePercent ?? null,
                  numericUnitFamily: question.numericUnitFamily ?? 'none',
                  numericRequireUnit: question.numericRequireUnit ?? false,
                  numericAcceptEquivalentUnits: question.numericAcceptEquivalentUnits ?? true,
                }
              : {}),
            ...(question.type === 'MATCHING'
              ? {
                  matchingPairs:
                    (question.matchingPairs as Array<{
                      leftId: string;
                      left: string;
                      rightId: string;
                      right: string;
                    }> | null) ?? [],
                  matchingShuffleRight: question.matchingShuffleRight,
                }
              : {}),
            ...(question.type === 'ORDERING'
              ? {
                  orderingItems:
                    (question.orderingItems as Array<{ id: string; text: string }> | null) ?? [],
                }
              : {}),
            ...(question.type === 'CATEGORIZATION'
              ? {
                  categories:
                    (question.categories as Array<{ id: string; name: string }> | null) ?? [],
                  categorizationItems:
                    (question.categorizationItems as Array<{
                      id: string;
                      text: string;
                      correctCategoryId: string;
                    }> | null) ?? [],
                  categorizationShuffleItems: question.categorizationShuffleItems,
                }
              : {}),
            ...(questionShufflesParticipantChoiceAnswers(question.type) &&
            question.shuffleAnswerOptions === false
              ? { shuffleAnswerOptions: false as const }
              : {}),
            enabled: true,
          })),
        },
      });

      const generatedAt = new Date().toISOString();
      const payloadJson = JSON.stringify(quizExportPayload, null, 2);
      const fileBuffer = Buffer.from(payloadJson, 'utf8');
      const exportId = randomUUID();
      const fileName = `quiz-import-${session.code}-${generatedAt.slice(0, 10)}.json`;
      const adminIdentifier = pseudonymousAdminIdentifier(ctx.adminToken);

      await writeSessionBoundExportAudit({
        sessionId: session.id,
        adminIdentifier,
        reason: 'QUIZ_IMPORT_EXPORT',
      });

      return {
        exportId,
        format: 'JSON',
        mimeType: 'application/json',
        fileName,
        contentBase64: fileBuffer.toString('base64'),
        sha256: hashSha256(fileBuffer),
        generatedAt,
      };
    }),
});
