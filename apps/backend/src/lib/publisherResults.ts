import { TRPCError } from '@trpc/server';
import {
  PublisherBindingSchema,
  PublisherProfileSchema,
  type PublisherResultWindow,
} from '@arsnova/shared-types';
import type { Prisma } from '@prisma/client';
import { prisma } from '../db';
import { runReplica } from './quizRuns';

type Binding = {
  origin: string;
  publisherBinding?: unknown;
  endedAt: Date | null;
  awardState?: string;
};
const forbidden = () => new TRPCError({ code: 'FORBIDDEN' });

export function publisherWindow(run?: Binding | null): PublisherResultWindow | undefined {
  if (!run || run.origin === 'OWN') return;
  const parsed = PublisherBindingSchema.safeParse(run.publisherBinding);
  if (run.origin !== 'PUBLISHER' || !parsed.success) throw forbidden();
  const policy = parsed.data.rules.results;
  return {
    policy,
    endsAt: run.endedAt
      ? new Date(run.endedAt.getTime() + (policy.retention === '24H' ? 86400000 : 0)).toISOString()
      : null,
  };
}

export async function assertPublisherWindow(
  db: Prisma.TransactionClient,
  run: Binding,
  exporting = false,
) {
  const window = publisherWindow(run);
  if (!window) return;
  if (run.awardState === 'PURGED' || (exporting && !window.policy.laterExport)) throw forbidden();
  if (!window.endsAt) return;
  const [clock] = await db.$queryRaw<{ now: Date }[]>`SELECT arsnova_result_now() AS now`;
  if (
    !clock ||
    window.policy.retention === 'NONE' ||
    clock.now.getTime() >= Date.parse(window.endsAt)
  )
    throw forbidden();
}

// Auch nach langen Render-, Cache- oder Aggregationsarbeiten die laufende
// Transaktion verlassen und Sperre und Zeit gegen die Primärdaten prüfen.
export async function checkDelivery(input: { code: string; quizRunId?: string }) {
  if (!runReplica || !input.quizRunId) return;
  const run = await prisma.quizRun.findFirst({
    where: { id: input.quizRunId, session: { code: input.code.toUpperCase(), quizRunContract: 1 } },
    select: { origin: true, endedAt: true, publisherBinding: true, awardState: true },
  });
  if (!run) throw forbidden();
  await assertPublisherWindow(prisma, run);
}

export async function reportIdentity(db: Prisma.TransactionClient, binding: unknown) {
  const { profileVersion } = PublisherBindingSchema.parse(binding);
  const stored = await db.publisherProfile.findUnique({
    where: { version: profileVersion },
    select: { configuration: true },
  });
  const profile = PublisherProfileSchema.safeParse(stored?.configuration);
  if (!profile.success || profile.data.version !== profileVersion) throw forbidden();
  return { name: profile.data.branding.name, domain: profile.data.domain };
}

// Der bisherige Behördenexport liest alle Stimmen der Session. Solange er
// keinen zweckgebundenen Hold-Zugriff kennt, keine Mischbestände exportieren.
export async function rejectPublisherRoom(sessionId: string) {
  if (
    runReplica &&
    (await prisma.quizRun.findFirst({
      where: { sessionId, origin: { not: 'OWN' } },
      select: { id: true },
    }))
  )
    throw forbidden();
}
