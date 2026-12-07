import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { claim, lock, update, writeSession, transaction, infer, notify } = vi.hoisted(() => ({
  claim: vi.fn(),
  lock: vi.fn(),
  update: vi.fn(),
  writeSession: vi.fn(),
  transaction: vi.fn(),
  infer: vi.fn(),
  notify: vi.fn(),
}));

vi.mock('../db', () => ({
  prisma: {
    $queryRaw: claim,
    $transaction: transaction,
    qaQuestion: { updateMany: update },
  },
}));
vi.mock('./openWeightLlmClient', () => ({ runOpenWeightLlm: infer }));
vi.mock('./sessionStatusPubSub', () => ({ notifyQaQuestionsChanged: notify }));

import { processOneQaContributionLabel } from './qaContributionLabels';

const job = {
  id: 'question',
  sessionId: 'session',
  text: 'Welche Studie stützt das?',
  profile: 'panel',
  failures: 0,
  deferrals: 0,
};
const signal = () => new AbortController().signal;

describe('processOneQaContributionLabel', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('QA_MODERATION_HINTS_ENABLED', 'true');
    vi.stubEnv('OPEN_WEIGHT_LLM_ENABLED', 'true');
    claim.mockResolvedValue([job]);
    lock.mockResolvedValue([{ id: job.sessionId }]);
    update.mockResolvedValue({ count: 1 });
    transaction.mockImplementation((fn) =>
      fn({
        $queryRaw: lock,
        qaQuestion: { updateMany: update },
        session: { update: writeSession },
      }),
    );
    infer.mockResolvedValue({
      status: 'completed',
      output: {
        taskType: 'moderation_hints',
        analysis: {
          profile: 'panel',
          hints: { nachfrage: false, belegfrage: true, gegenposition: true, praxisfrage: false },
        },
      },
    });
  });
  afterEach(() => vi.unstubAllEnvs());

  it('beansprucht einen fälligen Auftrag und speichert nur den ersten passenden Hinweis', async () => {
    await expect(processOneQaContributionLabel(signal())).resolves.toBe(true);
    expect(String(claim.mock.calls[0]?.[0])).toContain('SKIP LOCKED');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ text: job.text, moderationLabelByAuthor: false }),
        data: expect.objectContaining({
          moderationLabel: 'belegfrage',
          moderationLabelState: 'READY',
        }),
      }),
    );
    expect(writeSession).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(job.sessionId);
  });

  it('überschreibt keine inzwischen getroffene Autorentscheidung und veröffentlicht dadurch keine Revision', async () => {
    update.mockResolvedValue({ count: 0 });
    await processOneQaContributionLabel(signal());
    expect(update.mock.calls[0]?.[0].where.moderationLabelClaim).toEqual(expect.any(String));
    expect(writeSession).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('stellt bei belegter Inferenz den Auftrag erneut zurück', async () => {
    infer.mockResolvedValue({ status: 'busy', retry: 'manual' });
    await processOneQaContributionLabel(signal());
    expect(transaction).not.toHaveBeenCalled();
    expect(update.mock.calls[0]?.[0].data).toEqual({
      moderationLabelClaim: null,
      moderationLabelNextAt: expect.any(Date),
      moderationLabelDeferrals: 1,
    });
  });
});
