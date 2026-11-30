import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  enqueueProductFeedbackOutbox,
  flushProductFeedbackOutbox,
  isProductFeedbackInCooldown,
  isProductFeedbackOutboxPaused,
  loadProductFeedbackOutbox,
  markProductFeedbackCooldown,
  nextProductFeedbackOutboxRetryAt,
  resumePausedProductFeedbackOutboxItems,
  PRODUCT_FEEDBACK_OUTBOX_MAX_AGE_MS,
  sendProductFeedback,
  rememberPendingHostInvite,
  consumePendingHostInvite,
  suppressProductFeedbackSurvey,
  isProductFeedbackSuppressed,
  removeProductFeedbackOutboxItem,
  storeClaimedProductFeedbackInvite,
  peekClaimedProductFeedbackInvite,
  clearClaimedProductFeedbackInvite,
} from './product-feedback-storage';

describe('product-feedback-storage', () => {
  it('behält V2 bei einem älteren Server und hält abgelaufenen Text lokal verfügbar', async () => {
    const item = {
      id: 'v2',
      kind: 'submitV2' as const,
      createdAt: Date.now(),
      payload: { message: 'Eine Beobachtung im Entwurf.' },
    };
    enqueueProductFeedbackOutbox(item);
    const submitV2 = vi
      .fn()
      .mockRejectedValueOnce({ data: { code: 'NOT_FOUND' } })
      .mockRejectedValueOnce({ data: { code: 'PRECONDITION_FAILED' } });
    const sender = { submit: vi.fn(), followUp: vi.fn(), submitV2 };
    await flushProductFeedbackOutbox(sender);
    expect(loadProductFeedbackOutbox()).toMatchObject([{ ...item, retryAttempts: 1 }]);
    expect(localStorage.getItem('productFeedback:outbox:v1')).toBeNull();
    await flushProductFeedbackOutbox(sender);
    expect(submitV2).toHaveBeenCalledTimes(1);
    await flushProductFeedbackOutbox(sender, { retryNow: true });
    expect(loadProductFeedbackOutbox()).toMatchObject([{ ...item, expired: true, failed: true }]);
    await flushProductFeedbackOutbox(sender);
    expect(submitV2).toHaveBeenCalledTimes(2);
  });

  it('respektiert Retry-After auch bei manueller erneuter Zustellung', async () => {
    vi.useFakeTimers();
    const item = {
      id: 'rate-limited',
      kind: 'inAppSubmitV2' as const,
      createdAt: Date.now(),
      payload: { message: 'Mein Feedback' },
    };
    const error = {
      data: { code: 'TOO_MANY_REQUESTS' },
      meta: {
        response: new Response(null, {
          status: 429,
          headers: { 'Retry-After': '17' },
        }),
      },
    };
    expect(await sendProductFeedback(item, vi.fn().mockRejectedValue(error))).toBe('queued');
    expect(nextProductFeedbackOutboxRetryAt()).toBe(Date.now() + 17_000);
    const inAppSubmitV2 = vi.fn().mockResolvedValue({ ok: true });
    const sender = { submit: vi.fn(), followUp: vi.fn(), inAppSubmitV2 };
    await flushProductFeedbackOutbox(sender, { retryNow: true });
    expect(inAppSubmitV2).not.toHaveBeenCalled();
    vi.advanceTimersByTime(17_000);
    await Promise.all([flushProductFeedbackOutbox(sender), flushProductFeedbackOutbox(sender)]);
    expect(inAppSubmitV2).toHaveBeenCalledTimes(1);
    expect(loadProductFeedbackOutbox()).toEqual([]);
    expect(nextProductFeedbackOutboxRetryAt()).toBeUndefined();
  });

  it('startet pausierte Zyklen gezielt neu und erhält Retry-After, ID und Aufbewahrungsfrist', async () => {
    vi.useFakeTimers();
    const createdAt = Date.now() - 30_000;
    const rateLimitedUntil = Date.now() + 17_000;
    const paused = {
      id: 'paused',
      kind: 'inAppSubmitV2' as const,
      createdAt,
      payload: { idempotencyKey: 'paused', message: 'Ein noch nicht gesendeter Text' },
      retryAttempts: 30,
      retryAt: Date.now() + 60_000,
      rateLimitedUntil,
    };
    const other = { ...paused, id: 'other' };
    const rejected = { ...paused, id: 'rejected', failed: true as const };
    [paused, other, rejected].forEach(enqueueProductFeedbackOutbox);
    const inAppSubmitV2 = vi.fn().mockResolvedValue({ ok: true });
    const sender = { submit: vi.fn(), followUp: vi.fn(), inAppSubmitV2 };

    expect(isProductFeedbackOutboxPaused(paused)).toBe(true);
    expect(isProductFeedbackOutboxPaused(rejected)).toBe(false);
    expect(nextProductFeedbackOutboxRetryAt()).toBeUndefined();
    await flushProductFeedbackOutbox(sender, { retryNow: true });
    expect(inAppSubmitV2).not.toHaveBeenCalled();

    resumePausedProductFeedbackOutboxItems(paused.id);
    expect(nextProductFeedbackOutboxRetryAt()).toBe(rateLimitedUntil);
    expect(loadProductFeedbackOutbox()).toEqual([
      { ...paused, retryAt: rateLimitedUntil, retryAttempts: 0 },
      other,
      rejected,
    ]);
    await flushProductFeedbackOutbox(sender, { retryNow: true });
    expect(inAppSubmitV2).not.toHaveBeenCalled();

    vi.advanceTimersByTime(17_000);
    await Promise.all([flushProductFeedbackOutbox(sender), flushProductFeedbackOutbox(sender)]);
    expect(inAppSubmitV2).toHaveBeenCalledExactlyOnceWith(paused.payload);
    expect(loadProductFeedbackOutbox()).toEqual([other, rejected]);
    expect(nextProductFeedbackOutboxRetryAt()).toBeUndefined();
  });

  it('wendet nach einer fehlgeschlagenen Wiederaufnahme frischen Backoff an', async () => {
    vi.useFakeTimers();
    const paused = {
      id: 'paused',
      kind: 'submitV2' as const,
      createdAt: Date.now(),
      payload: { inviteToken: 'unbenutzte Einladung' },
      retryAttempts: 20,
      retryAt: Date.now() + 60_000,
    };
    enqueueProductFeedbackOutbox(paused);
    const submitV2 = vi.fn().mockRejectedValue(new Error('vorübergehende Nichterreichbarkeit'));
    const sender = { submit: vi.fn(), followUp: vi.fn(), submitV2 };
    resumePausedProductFeedbackOutboxItems();
    await flushProductFeedbackOutbox(sender);
    expect(loadProductFeedbackOutbox()).toMatchObject([{ retryAttempts: 1 }]);
    expect(nextProductFeedbackOutboxRetryAt()).toBe(Date.now() + 5_000);
    await flushProductFeedbackOutbox(sender);
    expect(submitV2).toHaveBeenCalledOnce();
  });

  it.each(['BAD_REQUEST', 'FORBIDDEN', 'CONFLICT'])(
    'erhält Text bei endgültiger Ablehnung %s bis zur Aufbewahrungsfrist',
    async (code) => {
      vi.useFakeTimers();
      const item = {
        id: 'failed',
        kind: 'submitV2' as const,
        createdAt: Date.now(),
        payload: { message: 'Ein Text bleibt kopierbar' },
      };
      enqueueProductFeedbackOutbox(item);
      const submitV2 = vi.fn().mockRejectedValue({ data: { code } });
      const sender = { submit: vi.fn(), followUp: vi.fn(), submitV2 };
      await flushProductFeedbackOutbox(sender);
      await flushProductFeedbackOutbox(sender, { retryNow: true });
      expect(submitV2).toHaveBeenCalledTimes(1);
      expect(loadProductFeedbackOutbox()).toMatchObject([{ ...item, failed: true }]);
      expect(nextProductFeedbackOutboxRetryAt()).toBeUndefined();
      vi.advanceTimersByTime(PRODUCT_FEEDBACK_OUTBOX_MAX_AGE_MS);
      expect(loadProductFeedbackOutbox()).toEqual([]);
    },
  );

  it('erhält beim Flush neu eingereihte Rückmeldungen', async () => {
    enqueueProductFeedbackOutbox({
      id: 'first',
      kind: 'submit',
      createdAt: Date.now(),
      payload: {},
    });
    const second = {
      id: 'second',
      kind: 'inAppSubmitV2' as const,
      createdAt: Date.now(),
      payload: { message: 'Zweite Beobachtung' },
    };
    await flushProductFeedbackOutbox({
      submit: async () => enqueueProductFeedbackOutbox(second),
      followUp: vi.fn(),
    });
    expect(loadProductFeedbackOutbox()).toEqual([second]);
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('bewahrt eine geclaimte Einladung tab-lokal für Reload', () => {
    const survey = {
      surveyKey: 'POST_SESSION_EASE_PARTICIPANT_V1' as const,
      surveyVersion: 1,
      role: 'PARTICIPANT' as const,
      primaryQuestionKey: 'productFeedback.ease.participant.primary',
      primaryAnswers: ['EASY', 'MINOR_FRICTION', 'HARD'] as Array<
        'EASY' | 'MINOR_FRICTION' | 'HARD'
      >,
      areaPromptKind: 'hurdle' as const,
      areas: ['JOIN', 'ANSWER', 'TECH'] as Array<'JOIN' | 'ANSWER' | 'TECH'>,
    };
    expect(peekClaimedProductFeedbackInvite('abc123', 'PARTICIPANT')).toBeNull();
    storeClaimedProductFeedbackInvite('abc123', 'PARTICIPANT', {
      inviteToken: 'invite-token-value-123456789012345',
      survey,
    });
    expect(peekClaimedProductFeedbackInvite('ABC123', 'PARTICIPANT')?.inviteToken).toBe(
      'invite-token-value-123456789012345',
    );
    expect(peekClaimedProductFeedbackInvite('ABC123', 'HOST')).toBeNull();
    clearClaimedProductFeedbackInvite('ABC123', 'PARTICIPANT');
    expect(peekClaimedProductFeedbackInvite('ABC123', 'PARTICIPANT')).toBeNull();
  });

  it('merkt Cooldown und Suppress lokal', () => {
    expect(isProductFeedbackInCooldown('POST_SESSION_V1:HOST', 1000)).toBe(false);
    markProductFeedbackCooldown('POST_SESSION_V1:HOST');
    expect(isProductFeedbackInCooldown('POST_SESSION_V1:HOST', 60_000)).toBe(true);
    expect(isProductFeedbackInCooldown('POST_SESSION_VALUE_HOST_V1', 60_000)).toBe(false);
    suppressProductFeedbackSurvey('POST_SESSION_VALUE_HOST_V1');
    expect(isProductFeedbackSuppressed('POST_SESSION_VALUE_HOST_V1')).toBe(true);
  });

  it('konsumiert Pending-Host-Invite einmalig', () => {
    rememberPendingHostInvite('abc123');
    const first = consumePendingHostInvite();
    expect(first?.sessionCode).toBe('ABC123');
    expect(consumePendingHostInvite()).toBeNull();
  });

  it('flusht Outbox und behält fehlgeschlagene Einträge', async () => {
    enqueueProductFeedbackOutbox({
      id: 'ok-1',
      kind: 'submit',
      payload: { a: 1 },
      createdAt: Date.now(),
    });
    enqueueProductFeedbackOutbox({
      id: 'fail-1',
      kind: 'followUp',
      payload: { b: 2 },
      createdAt: Date.now(),
    });
    const submit = vi.fn().mockResolvedValue({ ok: true });
    const followUp = vi.fn().mockRejectedValue(new Error('offline'));
    await flushProductFeedbackOutbox({ submit, followUp });
    expect(submit).toHaveBeenCalledTimes(1);
    expect(followUp).toHaveBeenCalledTimes(1);
    const left = loadProductFeedbackOutbox();
    expect(left).toHaveLength(1);
    expect(left[0]?.id).toBe('fail-1');
  });

  it('flusht IN_APP-Submit und Follow-up über getrennte Sender', async () => {
    enqueueProductFeedbackOutbox({
      id: 'in-app-submit',
      kind: 'inAppSubmit',
      payload: { idempotencyKey: 'same-key' },
      createdAt: Date.now(),
    });
    enqueueProductFeedbackOutbox({
      id: 'in-app-follow-up',
      kind: 'inAppFollowUp',
      payload: { idempotencyKey: 'follow-up-key' },
      createdAt: Date.now(),
    });
    const inAppSubmit = vi.fn().mockResolvedValue({ ok: true });
    const inAppFollowUp = vi.fn().mockResolvedValue({ ok: true });

    await flushProductFeedbackOutbox({
      submit: vi.fn(),
      followUp: vi.fn(),
      inAppSubmit,
      inAppFollowUp,
    });

    expect(inAppSubmit).toHaveBeenCalledWith({ idempotencyKey: 'same-key' });
    expect(inAppFollowUp).toHaveBeenCalledWith({ idempotencyKey: 'follow-up-key' });
    expect(loadProductFeedbackOutbox()).toEqual([]);
  });

  it('dedupliziert nach Id und erlaubt gerätelokales Löschen', () => {
    enqueueProductFeedbackOutbox({
      id: 'same',
      kind: 'inAppSubmit',
      payload: { attempt: 1 },
      createdAt: Date.now(),
    });
    enqueueProductFeedbackOutbox({
      id: 'same',
      kind: 'inAppSubmit',
      payload: { attempt: 2 },
      createdAt: Date.now(),
    });
    expect(loadProductFeedbackOutbox()).toHaveLength(1);
    expect(loadProductFeedbackOutbox()[0]?.payload).toEqual({ attempt: 2 });
    removeProductFeedbackOutboxItem('same');
    expect(loadProductFeedbackOutbox()).toEqual([]);
  });

  it('überträgt bei zwei gleichzeitigen Flushes denselben Eintrag nur einmal', async () => {
    enqueueProductFeedbackOutbox({
      id: 'pending',
      kind: 'submit',
      payload: { a: 1 },
      createdAt: Date.now(),
    });
    const sender = { submit: vi.fn().mockResolvedValue({ ok: true }), followUp: vi.fn() };
    await Promise.all([flushProductFeedbackOutbox(sender), flushProductFeedbackOutbox(sender)]);
    expect(sender.submit).toHaveBeenCalledOnce();
    expect(loadProductFeedbackOutbox()).toEqual([]);
  });

  it('verwirft fachlich endgültig abgelehnte Outbox-Einträge', async () => {
    enqueueProductFeedbackOutbox({
      id: 'expired-1',
      kind: 'submit',
      payload: {},
      createdAt: Date.now(),
    });
    await flushProductFeedbackOutbox({
      submit: vi.fn().mockRejectedValue({ data: { code: 'NOT_FOUND' } }),
      followUp: vi.fn(),
    });
    expect(loadProductFeedbackOutbox()).toEqual([]);
  });
});

it('entfernt abgelaufene Outbox-Einträge aus localStorage', () => {
  const old = Date.now() - 8 * 24 * 60 * 60 * 1000;
  localStorage.setItem(
    'productFeedback:outbox:v1',
    JSON.stringify([
      { id: 'aged', kind: 'submit', payload: {}, createdAt: old },
      { id: 'fresh', kind: 'submit', payload: {}, createdAt: Date.now() },
    ]),
  );
  const left = loadProductFeedbackOutbox();
  expect(left).toHaveLength(1);
  expect(left[0]?.id).toBe('fresh');
  const raw = JSON.parse(localStorage.getItem('productFeedback:outbox:v1')!);
  expect(raw).toHaveLength(1);
  expect(raw[0]?.id).toBe('fresh');
});
