import { registerLocaleData } from '@angular/common';
import { signal } from '@angular/core';
import { PrivateInferenceService } from '../../../core/private-inference.service';
import localeDe from '@angular/common/locales/de';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { By } from '@angular/platform-browser';
import { FeedbackVoteComponent } from '../../feedback/feedback-vote.component';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatDialog } from '@angular/material/dialog';
import { SubmitVoteInputSchema, type QaQuestionDTO } from '@arsnova/shared-types';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VOTE_FINGER_PRELOAD_INTERVAL_MS } from '../../../shared/countdown-fingers/countdown-fingers-preload';
import {
  flushComponentAfterStable,
  flushMacroTask,
} from '../../../../testing/component-test-utils';
import {
  anchorCandidatesForPhase,
  focusTargetIdForAnchor,
  getNumericEstimateMotivation,
  SessionVoteComponent,
} from './session-vote.component';
import { NICKNAME_LISTS } from '../../join/nickname-themes';
import * as vpc from './session-vote-participant-copy';
import {
  hasParticipantJoinArrival,
  setParticipantJoinArrival,
} from '../../../core/participant-join-arrival';
import {
  peekConfirmedParticipantTeam,
  setConfirmedParticipantTeam,
} from '../../../core/participant-team-confirmation';
import { ThemePresetService } from '../../../core/theme-preset.service';
import { UpdateBannerSuppressionService } from '../../../core/update-banner-suppression.service';
import { recordServerTimeIso, resetServerClockSkew } from '../session-server-clock';

registerLocaleData(localeDe);

const {
  getInfoQueryMock,
  getInfoForReconnectQueryMock,
  statusChangedSubscribeMock,
  currentQuestionQueryMock,
  voteSubmitMutateMock,
  confirmReadingReadyMutateMock,
  quickFeedbackResultsQueryMock,
  quickFeedbackVoteMutateMock,
  quickFeedbackLeaveTempoMutateMock,
  quickFeedbackOnResultsSubscribeMock,
  getParticipantSelfQueryMock,
  setTimerAccommodationMutateMock,
  getTeamsQueryMock,
  getTeamLeaderboardQueryMock,
  getLeaderboardQueryMock,
  getPersonalScorecardQueryMock,
  getPersonalResultQueryMock,
  getHasSubmittedFeedbackQueryMock,
  getSessionFeedbackSummaryQueryMock,
  submitSessionFeedbackMutateMock,
  getParticipantNicknamesQueryMock,
  checkParticipantNicknameQueryMock,
  heartbeatParticipantPresenceMutateMock,
  markParticipantOfflineMutateMock,
  joinMutateMock,
  qaListQueryMock,
  qaSubmitMutateMock,
  qaSetOwnLabelMutateMock,
  qaUpvoteMutateMock,
  qaQuestionsUpdatedSubscribeMock,
  snackBarOpenMock,
  productFeedbackClaimInviteMutateMock,
} = vi.hoisted(() => ({
  getInfoQueryMock: vi.fn(),
  getInfoForReconnectQueryMock: vi.fn(),
  statusChangedSubscribeMock: vi.fn(),
  currentQuestionQueryMock: vi.fn(),
  voteSubmitMutateMock: vi.fn(),
  confirmReadingReadyMutateMock: vi.fn(),
  quickFeedbackResultsQueryMock: vi.fn(),
  quickFeedbackVoteMutateMock: vi.fn(),
  quickFeedbackLeaveTempoMutateMock: vi.fn(),
  quickFeedbackOnResultsSubscribeMock: vi.fn(),
  getParticipantSelfQueryMock: vi.fn(),
  setTimerAccommodationMutateMock: vi.fn(),
  getTeamsQueryMock: vi.fn(),
  getTeamLeaderboardQueryMock: vi.fn(),
  getLeaderboardQueryMock: vi.fn(),
  getPersonalScorecardQueryMock: vi.fn(),
  getPersonalResultQueryMock: vi.fn(),
  getHasSubmittedFeedbackQueryMock: vi.fn(),
  getSessionFeedbackSummaryQueryMock: vi.fn(),
  submitSessionFeedbackMutateMock: vi.fn(),
  getParticipantNicknamesQueryMock: vi.fn(),
  checkParticipantNicknameQueryMock: vi.fn(),
  heartbeatParticipantPresenceMutateMock: vi.fn(),
  markParticipantOfflineMutateMock: vi.fn(),
  joinMutateMock: vi.fn(),
  qaListQueryMock: vi.fn(),
  qaSubmitMutateMock: vi.fn(),
  qaSetOwnLabelMutateMock: vi.fn(),
  qaUpvoteMutateMock: vi.fn(),
  qaQuestionsUpdatedSubscribeMock: vi.fn(),
  snackBarOpenMock: vi.fn(),
  productFeedbackClaimInviteMutateMock: vi.fn(),
}));

vi.mock('../../../core/trpc.client', () => ({
  refreshTrpcWsBinding: vi.fn(),
  trpc: {
    vote: {
      submit: { mutate: voteSubmitMutateMock },
    },
    session: {
      getInfo: { query: getInfoQueryMock },
      getInfoForReconnect: { query: getInfoForReconnectQueryMock },
      onStatusChanged: { subscribe: statusChangedSubscribeMock },
      getCurrentQuestionForStudent: { query: currentQuestionQueryMock },
      confirmReadingReady: { mutate: confirmReadingReadyMutateMock },
      getParticipantSelf: { query: getParticipantSelfQueryMock },
      setTimerAccommodation: { mutate: setTimerAccommodationMutateMock },
      getTeams: { query: getTeamsQueryMock },
      getTeamLeaderboard: { query: getTeamLeaderboardQueryMock },
      getLeaderboard: { query: getLeaderboardQueryMock },
      getPersonalScorecard: { query: getPersonalScorecardQueryMock },
      getPersonalResult: { query: getPersonalResultQueryMock },
      getHasSubmittedFeedback: { query: getHasSubmittedFeedbackQueryMock },
      getSessionFeedbackSummary: { query: getSessionFeedbackSummaryQueryMock },
      submitSessionFeedback: { mutate: submitSessionFeedbackMutateMock },
      getParticipantNicknames: { query: getParticipantNicknamesQueryMock },
      checkParticipantNickname: { query: checkParticipantNicknameQueryMock },
      heartbeatParticipantPresence: { mutate: heartbeatParticipantPresenceMutateMock },
      markParticipantOffline: { mutate: markParticipantOfflineMutateMock },
      join: { mutate: joinMutateMock },
    },
    quickFeedback: {
      results: { query: quickFeedbackResultsQueryMock },
      vote: { mutate: quickFeedbackVoteMutateMock },
      leaveTempo: { mutate: quickFeedbackLeaveTempoMutateMock },
      onResults: { subscribe: quickFeedbackOnResultsSubscribeMock },
    },
    qa: {
      list: { query: qaListQueryMock },
      submit: { mutate: qaSubmitMutateMock },
      setOwnLabel: { mutate: qaSetOwnLabelMutateMock },
      upvote: { mutate: qaUpvoteMutateMock },
      onQuestionsUpdated: { subscribe: qaQuestionsUpdatedSubscribeMock },
    },
    productFeedback: {
      claimInvite: { mutate: productFeedbackClaimInviteMutateMock },
      getSurvey: { query: vi.fn().mockRejectedValue(new Error('no restored invite')) },
    },
  },
}));

const MOCK_SERVER_TIME = '2026-03-24T12:00:00.000Z';

async function findNumericEstimateInput(
  fixture: ComponentFixture<SessionVoteComponent>,
): Promise<HTMLInputElement> {
  let input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
    '#vote-numeric-input',
  );
  for (let attempt = 0; attempt < 10 && !input; attempt += 1) {
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();
    input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '#vote-numeric-input',
    );
  }
  expect(input).toBeTruthy();
  return input!;
}

describe('SessionVoteComponent', { timeout: 30_000 }, () => {
  afterEach(() => {
    vi.useRealTimers();
    resetServerClockSkew();
    localStorage.removeItem('arsnova-live-score-preview');
    localStorage.removeItem('arsnova-timer-accommodation');
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith('arsnova-vote-response-')) {
        localStorage.removeItem(key);
      }
    }
  });

  it('liefert phasenabhängige Einsprung-Anker mit korrekten Fallbacks', () => {
    expect(anchorCandidatesForPhase('read', false)).toEqual([
      'vote-question-anchor',
      'vote-options-start',
      'vote-top',
    ]);
    expect(anchorCandidatesForPhase('vote', true)).toEqual([
      'vote-option-0',
      'vote-options-start',
      'vote-question-anchor',
      'vote-top',
    ]);
    expect(anchorCandidatesForPhase('vote', true, true)).toEqual([
      'vote-question-anchor',
      'vote-options-start',
      'vote-option-0',
      'vote-top',
    ]);
    expect(anchorCandidatesForPhase('vote', false)).toEqual([
      'vote-question-anchor',
      'vote-options-start',
      'vote-option-0',
      'vote-top',
    ]);
    expect(anchorCandidatesForPhase('result', false)).toEqual([
      'vote-result-score',
      'vote-result-message',
      'vote-result-anchor',
      'vote-top',
      'vote-error',
    ]);
  });

  it('fokussiert im Abstimmungsflow keine Antwortoption als Scrollziel', () => {
    expect(focusTargetIdForAnchor('vote-option-0')).toBe('vote-question-anchor');
    expect(focusTargetIdForAnchor('vote-options-start')).toBe('vote-question-anchor');
    expect(focusTargetIdForAnchor('vote-result-message')).toBe('vote-result-message');
  });

  it('verwendet die aktualisierte Participant-Copy für Bonus, Singular und Frage', () => {
    expect(vpc.voteBonusTitle(true)).toBe('Dein Bonus-Code');
    expect(vpc.voteFeedbackDoneCount(true, 1)).toBe('1 Stimme insgesamt');
    expect(vpc.voteFeedbackDoneCount(true, 3)).toBe('3 Stimmen insgesamt');
    expect(vpc.voteQuestionLabel(true, 2)).toBe('Frage 2');
    expect(vpc.voteRound2Banner(true)).toBe('Nur Runde 2 zählt. Antworte erneut.');
    expect(vpc.voteRound2Banner(false)).toBe('Nur Runde 2 zählt. Antworte erneut.');
  });

  it('formuliert NUMERIC_ESTIMATE-Motivation nach Nähe statt binär richtig/falsch', () => {
    const toleranceBand = { left: 1700, right: 1900 };

    expect(getNumericEstimateMotivation({ value: 1789, referenceValue: 1789, toleranceBand })).toBe(
      'Volltreffer: genau am Referenzwert.',
    );
    expect(getNumericEstimateMotivation({ value: 1790, referenceValue: 1789, toleranceBand })).toBe(
      'Sehr nah am Referenzwert.',
    );
    expect(getNumericEstimateMotivation({ value: 1850, referenceValue: 1789, toleranceBand })).toBe(
      'Im akzeptierten Bereich.',
    );
    expect(getNumericEstimateMotivation({ value: 1901, referenceValue: 1789, toleranceBand })).toBe(
      'Außerhalb des Toleranzbands.',
    );
  });

  const routeQueryParams: Record<string, string> = {};

  beforeEach(() => {
    for (const key of Object.keys(routeQueryParams)) {
      delete routeQueryParams[key];
    }
    vi.clearAllMocks();
    getInfoForReconnectQueryMock.mockImplementation(() => getInfoQueryMock());
    localStorage.setItem('arsnova-participant-ABC123', '11111111-1111-4111-8111-111111111111');
    localStorage.removeItem('arsnova-nickname-ABC123');
    localStorage.removeItem('arsnova-participant-capability-ABC123');
    sessionStorage.clear();

    statusChangedSubscribeMock.mockReturnValue({ unsubscribe: vi.fn() });
    getParticipantSelfQueryMock.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      nickname: 'Ada',
      teamId: '22222222-2222-4222-8222-222222222222',
      teamName: 'Rot',
      timerAccommodation: 'DEFAULT',
    });
    setTimerAccommodationMutateMock.mockImplementation(
      async (input: { accommodation: 'DEFAULT' | 'EXTENDED' | 'OFF' }) => ({
        timerAccommodation: input.accommodation,
      }),
    );
    getTeamsQueryMock.mockResolvedValue({ teams: [], teamCount: 0 });
    getLeaderboardQueryMock.mockResolvedValue([]);
    getTeamLeaderboardQueryMock.mockResolvedValue([
      {
        rank: 1,
        teamName: 'Rot',
        teamColor: '#1E88E5',
        totalScore: 240,
        memberCount: 3,
        averageScore: 80,
      },
      {
        rank: 2,
        teamName: 'Blau',
        teamColor: '#43A047',
        totalScore: 190,
        memberCount: 3,
        averageScore: 63.3,
      },
    ]);
    getPersonalScorecardQueryMock.mockResolvedValue({
      questionOrder: 1,
      totalQuestions: 1,
      wasCorrect: null,
      questionScore: 0,
      baseScore: 0,
      streakCount: 0,
      streakMultiplier: 1,
      currentRank: 0,
      previousRank: null,
      rankChange: 0,
      totalScore: 0,
    });
    getPersonalResultQueryMock.mockResolvedValue({
      totalScore: 120,
      rank: 2,
      bonusToken: null,
    });
    getHasSubmittedFeedbackQueryMock.mockResolvedValue({ submitted: false });
    getSessionFeedbackSummaryQueryMock.mockResolvedValue({
      totalResponses: 0,
      overallAverage: 0,
      overallDistribution: {},
      questionQualityAverage: null,
      questionQualityDistribution: null,
      wouldRepeatYes: 0,
      wouldRepeatNo: 0,
    });
    submitSessionFeedbackMutateMock.mockResolvedValue({ success: true });
    getParticipantNicknamesQueryMock.mockResolvedValue({ nicknames: [], participantCount: 0 });
    checkParticipantNicknameQueryMock.mockResolvedValue({ available: true });
    heartbeatParticipantPresenceMutateMock.mockResolvedValue({
      connected: true,
      serverNow: MOCK_SERVER_TIME,
    });
    markParticipantOfflineMutateMock.mockResolvedValue({ ok: true });
    joinMutateMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '11111111-1111-4111-8111-111111111111',
      participantNickname: 'Roter Drache 1',
    });
    voteSubmitMutateMock.mockResolvedValue({});
    quickFeedbackResultsQueryMock.mockRejectedValue(new Error('not found'));
    quickFeedbackVoteMutateMock.mockResolvedValue({});
    quickFeedbackLeaveTempoMutateMock.mockResolvedValue({ ok: true });
    quickFeedbackOnResultsSubscribeMock.mockReturnValue({ unsubscribe: vi.fn() });
    qaListQueryMock.mockResolvedValue([]);
    qaSubmitMutateMock.mockResolvedValue({});
    qaUpvoteMutateMock.mockResolvedValue({});
    qaQuestionsUpdatedSubscribeMock.mockReturnValue({ unsubscribe: vi.fn() });
    productFeedbackClaimInviteMutateMock.mockResolvedValue({
      inviteToken: null,
      survey: null,
    });

    TestBed.configureTestingModule({
      imports: [SessionVoteComponent],
      providers: [
        provideRouter([]),
        { provide: PrivateInferenceService, useFactory: () => ({ available: signal(true) }) },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (key: string) => routeQueryParams[key] ?? null,
                has: (key: string) => Object.hasOwn(routeQueryParams, key),
                getAll: (key: string) =>
                  routeQueryParams[key] ? [routeQueryParams[key] as string] : [],
                keys: [] as string[],
              },
            },
            parent: {
              snapshot: {
                paramMap: convertToParamMap({ code: 'ABC123' }),
              },
            },
          },
        },
        {
          provide: MatSnackBar,
          useValue: {
            open: snackBarOpenMock,
          },
        },
      ],
    });
    TestBed.inject(ThemePresetService).setPreset('spielerisch', { silent: true });
  });

  it('bindet das Preset an die geladenen Sessiondaten und gibt es beim Verlassen frei', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const theme = TestBed.inject(ThemePresetService);
    component.sessionSettings.set({ preset: 'SERIOUS' });
    expect(component.isPlayfulPreset()).toBe(false);
    theme.setTheme('light');
    expect(theme.preset()).toBe('serious');
    component.sessionSettings.set({});
    expect(theme.presetLocked()).toBe(false);
    expect(component.isPlayfulPreset()).toBe(true);
    component.sessionSettings.set({ preset: 'SERIOUS' });
    fixture.destroy();
    expect(theme.preset()).toBe('spielerisch');
    expect(theme.theme()).toBe('light');
  });

  it('entfernt ohne Terminalevent am serverkalibrierten Ablauf Quiz-, Q&A- und Blitzlichtdaten', async () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.currentQuestion.set({
      id: 'question-1',
      text: 'Noch sichtbar',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      order: 0,
      totalQuestions: 1,
      answers: [],
      timer: null,
      currentRound: 1,
    } as never);
    component.qaQuestions.set([{ id: 'qa-1', text: 'Noch sichtbar' } as never]);
    component.quickFeedbackResult.set({ totalVotes: 1, options: [] } as never);

    expect(
      (
        component as unknown as {
          applySessionDeadlineSnapshot(snapshot: {
            status: string;
            serverNow: string;
            expiresAt: string;
            sessionLifecycleRevision: number;
          }): boolean;
        }
      ).applySessionDeadlineSnapshot({
        status: 'ACTIVE',
        serverNow: '2026-09-15T08:00:00.000Z',
        expiresAt: '2026-09-15T08:00:01.000Z',
        sessionLifecycleRevision: 2,
      }),
    ).toBe(true);

    vi.advanceTimersByTime(1_000);

    expect(component.status()).toBe('FINISHED');
    expect(component.currentQuestion()).toBeNull();
    expect(component.qaQuestions()).toEqual([]);
    expect(component.quickFeedbackResult()).toBeNull();
    expect(component.showSessionEndGate()).toBe(true);
    vi.useRealTimers();
    fixture.detectChanges();
    await fixture.whenStable();
    const endHeading = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '#vote-session-end-anchor',
    );
    expect(endHeading?.textContent).toContain('Session beendet');
    await vi.waitUntil(() => document.activeElement === endHeading, {
      timeout: 1000,
      interval: 10,
    });
    fixture.destroy();
  });

  it('wechselt bei terminaler Q&A-Invalidierung sofort in den fokussierten Endzustand', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.currentQuestion.set({
      id: 'question-1',
      text: 'Noch sichtbar',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      order: 0,
      totalQuestions: 1,
      answers: [],
      timer: null,
      currentRound: 1,
    } as never);
    component.qaQuestions.set([{ id: 'qa-1', text: 'Noch sichtbar' } as never]);
    component.quickFeedbackResult.set({ totalVotes: 1, options: [] } as never);

    (
      component as unknown as {
        handleQaQuestionsInvalidation(data: {
          kind: 'INVALIDATED';
          state: 'SESSION_ENDED';
          sessionLifecycleRevision: number;
          rankingRevision: number;
          participantRevision: number;
          serverNow: string;
          expiresAt: string;
          qaClosesAt: string | null;
          endedAt: string;
          postProcessingEndsAt: string;
        }): void;
      }
    ).handleQaQuestionsInvalidation({
      kind: 'INVALIDATED',
      state: 'SESSION_ENDED',
      sessionLifecycleRevision: 3,
      rankingRevision: 4,
      participantRevision: 5,
      serverNow: '2026-09-15T08:00:00.000Z',
      expiresAt: '2026-09-15T08:00:00.000Z',
      qaClosesAt: '2026-09-15T08:00:00.000Z',
      endedAt: '2026-09-15T08:00:00.000Z',
      postProcessingEndsAt: '2026-09-29T08:00:00.000Z',
    });

    expect(component.status()).toBe('FINISHED');
    expect(component.currentQuestion()).toBeNull();
    expect(component.qaQuestions()).toEqual([]);
    expect(component.quickFeedbackResult()).toBeNull();
    expect(component.showSessionEndGate()).toBe(true);
    fixture.detectChanges();
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const endHeading = host.querySelector<HTMLElement>('#vote-session-end-anchor');
    expect(host.querySelector('#qa-draft')).toBeNull();
    expect(endHeading?.textContent).toContain('Session beendet');
    await vi.waitUntil(() => document.activeElement === endHeading, {
      timeout: 1000,
      interval: 10,
    });
    fixture.destroy();
  });

  it('scrollt die Session-beendet-Ansicht an den Seitenanfang', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const scrollRoot = document.createElement('div');
    scrollRoot.className = 'app-main';
    Object.defineProperty(scrollRoot, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 640,
    });
    const scrollToSpy = vi.fn((options?: ScrollToOptions | number, y?: number) => {
      if (typeof options === 'object' && options && typeof options.top === 'number') {
        scrollRoot.scrollTop = options.top;
        return;
      }
      if (typeof y === 'number') {
        scrollRoot.scrollTop = y;
      }
    });
    scrollRoot.scrollTo = scrollToSpy as unknown as typeof scrollRoot.scrollTo;
    document.body.append(scrollRoot);
    scrollRoot.append(fixture.nativeElement);

    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.qaQuestions.set([{ id: 'qa-1', text: 'Noch sichtbar' } as never]);

    (
      component as unknown as {
        handleQaQuestionsInvalidation(data: {
          kind: 'INVALIDATED';
          state: 'SESSION_ENDED';
          sessionLifecycleRevision: number;
          rankingRevision: number;
          participantRevision: number;
          serverNow: string;
          expiresAt: string;
          qaClosesAt: string | null;
          endedAt: string;
          postProcessingEndsAt: string;
        }): void;
      }
    ).handleQaQuestionsInvalidation({
      kind: 'INVALIDATED',
      state: 'SESSION_ENDED',
      sessionLifecycleRevision: 3,
      rankingRevision: 4,
      participantRevision: 5,
      serverNow: '2026-09-15T08:00:00.000Z',
      expiresAt: '2026-09-15T08:00:00.000Z',
      qaClosesAt: '2026-09-15T08:00:00.000Z',
      endedAt: '2026-09-15T08:00:00.000Z',
      postProcessingEndsAt: '2026-09-29T08:00:00.000Z',
    });

    fixture.detectChanges();
    await fixture.whenStable();
    const endHeading = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '#vote-session-end-anchor',
    );
    await vi.waitUntil(() => document.activeElement === endHeading, {
      timeout: 1000,
      interval: 10,
    });
    expect(scrollToSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        top: 0,
        behavior: 'auto',
      }),
    );
    expect(scrollRoot.scrollTop).toBe(0);

    scrollRoot.remove();
    fixture.destroy();
  });

  it('beendet zwei verbundene Teilnehmerclients gleichzeitig inhaltsfrei', async () => {
    const payload = {
      kind: 'INVALIDATED' as const,
      state: 'SESSION_ENDED' as const,
      sessionLifecycleRevision: 3,
      rankingRevision: 4,
      participantRevision: 5,
      serverNow: '2026-09-15T08:00:00.000Z',
      expiresAt: '2026-09-15T08:00:00.000Z',
      qaClosesAt: '2026-09-15T08:00:00.000Z',
      endedAt: '2026-09-15T08:00:00.000Z',
      postProcessingEndsAt: '2026-09-29T08:00:00.000Z',
    };
    const seed = () => {
      const fixture = TestBed.createComponent(SessionVoteComponent);
      const component = fixture.componentInstance;
      component.status.set('ACTIVE');
      component.qaQuestions.set([{ id: 'qa-1', text: 'Noch sichtbar' } as never]);
      component.quickFeedbackResult.set({ totalVotes: 1, options: [] } as never);
      return { fixture, component };
    };
    const first = seed();
    const second = seed();

    (
      first.component as unknown as {
        handleQaQuestionsInvalidation(data: typeof payload): void;
      }
    ).handleQaQuestionsInvalidation(payload);
    (
      second.component as unknown as {
        handleQaQuestionsInvalidation(data: typeof payload): void;
      }
    ).handleQaQuestionsInvalidation(payload);

    for (const { fixture, component } of [first, second]) {
      expect(component.status()).toBe('FINISHED');
      expect(component.qaQuestions()).toEqual([]);
      expect(component.quickFeedbackResult()).toBeNull();
      expect(component.showSessionEndGate()).toBe(true);
      fixture.detectChanges();
      await fixture.whenStable();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('#qa-draft')).toBeNull();
      expect(host.querySelector('#vote-session-end-anchor')?.textContent).toContain(
        'Session beendet',
      );
      fixture.destroy();
    }
  });

  it('verwirft verspätete Q&A-Listen älterer Revision nach dem Terminalzustand', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.qaQuestions.set([{ id: 'qa-1', text: 'Noch sichtbar' } as never]);

    (
      component as unknown as {
        handleQaQuestionsInvalidation(data: {
          kind: 'INVALIDATED';
          state: 'SESSION_ENDED';
          sessionLifecycleRevision: number;
          rankingRevision: number;
          participantRevision: number;
          serverNow: string;
          expiresAt: string;
          qaClosesAt: string | null;
          endedAt: string;
          postProcessingEndsAt: string;
        }): void;
      }
    ).handleQaQuestionsInvalidation({
      kind: 'INVALIDATED',
      state: 'SESSION_ENDED',
      sessionLifecycleRevision: 4,
      rankingRevision: 8,
      participantRevision: 2,
      serverNow: '2026-09-15T08:00:00.000Z',
      expiresAt: '2026-09-15T08:00:00.000Z',
      qaClosesAt: '2026-09-15T08:00:00.000Z',
      endedAt: '2026-09-15T08:00:00.000Z',
      postProcessingEndsAt: '2026-09-29T08:00:00.000Z',
    });

    expect(component.showSessionEndGate()).toBe(true);
    expect(component.qaQuestions()).toEqual([]);

    const accepted = (
      component as unknown as {
        applyQaQuestionsSnapshot(snapshot: {
          questions: Array<{ id: string; text: string }>;
          state: 'ACTIVE';
          sessionLifecycleRevision: number;
          serverNow: string;
          expiresAt: string;
          qaClosesAt: string;
          endedAt: null;
          postProcessingEndsAt: null;
        }): boolean;
      }
    ).applyQaQuestionsSnapshot({
      questions: [{ id: 'qa-stale', text: 'Verspäteter Snapshot' }],
      state: 'ACTIVE',
      sessionLifecycleRevision: 3,
      serverNow: '2026-09-15T07:59:59.000Z',
      expiresAt: '2026-09-15T09:00:00.000Z',
      qaClosesAt: '2026-09-15T09:00:00.000Z',
      endedAt: null,
      postProcessingEndsAt: null,
    });

    expect(accepted).toBe(false);
    expect(component.qaQuestions()).toEqual([]);
    expect(component.showSessionEndGate()).toBe(true);
    fixture.destroy();
  });

  it('meldet pagehide nur einmal und erneuert die Kennung bei Rückkehr aus dem Seitencache', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const participantId = '11111111-1111-4111-8111-111111111111';
    component.participantId.set(participantId);
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('pagehide'));
    expect(markParticipantOfflineMutateMock).toHaveBeenCalledTimes(1);
    const [offline] = markParticipantOfflineMutateMock.mock.calls[0];
    expect(offline).toEqual({
      code: 'ABC123',
      participantId,
      viewId: expect.any(String),
      pageHide: true,
    });
    component.onPageShow({ persisted: false } as PageTransitionEvent);
    expect(heartbeatParticipantPresenceMutateMock).not.toHaveBeenCalled();
    component.onPageShow({ persisted: true } as PageTransitionEvent);
    expect(heartbeatParticipantPresenceMutateMock).toHaveBeenCalledTimes(1);
    const [heartbeat] = heartbeatParticipantPresenceMutateMock.mock.calls[0];
    expect(heartbeat.viewId).not.toBe(offline.viewId);
    expect(statusChangedSubscribeMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ code: 'ABC123', presenceViewId: heartbeat.viewId }),
      expect.any(Object),
    );
    fixture.destroy();
    expect(markParticipantOfflineMutateMock).toHaveBeenLastCalledWith({
      ...heartbeat,
      pageHide: false,
    });
  });

  it('markiert den Teilnehmer beim Verlassen der Session-Ansicht offline', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.participantId.set('11111111-1111-4111-8111-111111111111');

    component.ngOnDestroy();
    component.ngOnDestroy();

    expect(markParticipantOfflineMutateMock).toHaveBeenCalledTimes(1);
    expect(markParticipantOfflineMutateMock).toHaveBeenCalledWith({
      viewId: expect.any(String),
      pageHide: false,
      code: 'ABC123',
      participantId: '11111111-1111-4111-8111-111111111111',
    });
    fixture.destroy();
  });

  it('zeigt die persönliche Zeitanpassung bei aktivem Session-Timer und speichert EXTENDED', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'timer-a11y-question',
      text: 'Frage mit Timer',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
      activeAt: new Date().toISOString(),
      timer: 300,
      sessionTimer: 30,
      timerAccommodation: 'DEFAULT',
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    for (
      let attempt = 0;
      attempt < 10 && !component.showTimerAccommodationControls();
      attempt += 1
    ) {
      await flushComponentAfterStable(fixture, 50);
      fixture.detectChanges();
    }

    expect(component.showTimerAccommodationControls()).toBe(true);
    expect(component.sessionTimerSeconds()).toBe(30);

    const host = fixture.nativeElement as HTMLElement;
    const timerCard = host.querySelector(
      '[data-testid="vote-timer-accommodation"]',
    ) as HTMLElement | null;
    expect(timerCard).toBeTruthy();
    expect(timerCard).toBeInstanceOf(HTMLDetailsElement);
    expect((timerCard as HTMLDetailsElement).open).toBe(false);
    expect(component.timerAccommodationPanelExpanded()).toBe(false);
    expect(timerCard?.querySelector('h2')?.textContent).toContain('Zeit anpassen');
    expect(timerCard?.querySelector('mat-button-toggle-group')).toBeTruthy();
    expect(host.textContent).toContain('Zeit anpassen');
    expect(host.textContent).toContain('»10× Zeit« = zehnfacher Raum-Countdown');
    expect(host.textContent).toContain('Für die Punkte zählt der gemeinsame Countdown');
    expect(host.textContent).toContain('So werden Punkte berechnet');
    expect(host.textContent).not.toContain('danach nur Mindestpunkte');
    const scoringInfo = host.querySelector(
      '[data-testid="vote-scoring-info"]',
    ) as HTMLDetailsElement | null;
    expect(scoringInfo).toBeTruthy();
    scoringInfo!.open = true;
    fixture.detectChanges();
    expect(scoringInfo!.textContent).toContain('Leicht ×1, Mittel ×2, Schwer ×3');
    expect(scoringInfo!.textContent).toContain('ab 5× ×1,5');
    expect(scoringInfo!.textContent).toContain('ohne Serienbonus');
    expect(scoringInfo!.textContent).toContain('Nach dem Countdown bleiben nur noch 10');
    expect(scoringInfo!.textContent).toContain('selten nach vorn');
    expect(host.textContent).toContain('Ohne Frist');
    expect(host.textContent).toContain('10× Zeit');
    expect(host.textContent).toContain('Standard');

    await component.setTimerAccommodation('EXTENDED');
    fixture.detectChanges();

    expect(setTimerAccommodationMutateMock).toHaveBeenCalledWith({
      code: 'ABC123',
      participantId: '11111111-1111-4111-8111-111111111111',
      accommodation: 'EXTENDED',
    });
    expect(component.timerAccommodation()).toBe('EXTENDED');
    expect(host.textContent).toContain(
      'Früh abgeben lohnt sich · nach dem Countdown nur Mindestpunkte',
    );
    expect(host.textContent).toContain('10× Zeit aktiv · Das Ergebnis wartet auf dich');
    expect(localStorage.getItem('arsnova-timer-accommodation')).toBe('EXTENDED');

    await component.setTimerAccommodation('OFF');
    fixture.detectChanges();
    expect(host.textContent).toContain(
      'Keine persönliche Frist · Für die Punkte zählt der reguläre Countdown',
    );
    expect(host.textContent).toContain(
      'Früh abgeben lohnt sich · nach dem Countdown nur Mindestpunkte',
    );
    fixture.destroy();
  });

  it('blendet Punktehinweise bei unbewertetem Freitext aus, lässt Zeit anpassen sichtbar', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.currentRound.set(1);
    component.voteSent.set(false);
    component.voteClosed.set(false);
    component.sessionTimerSeconds.set(30);
    component.countdownSeconds.set(18);
    component.sessionSettings.set({ type: 'QUIZ', enableTimerAccommodation: true });
    component.timerAccommodation.set('DEFAULT');
    component.currentQuestion.set({
      showQuestionTypeIndicators: true,
      id: 'freetext-timer-question',
      text: 'Was hilft dir beim Lernen?',
      type: 'FREETEXT',
      difficulty: 'EASY',
      order: 1,
      totalQuestions: 3,
      answers: [],
      activeAt: MOCK_SERVER_TIME,
      timer: 30,
      sessionTimer: 30,
      timerAccommodation: 'DEFAULT',
      currentRound: 1,
      totalVotes: 0,
      participantCount: 1,
    });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(component.showTimerAccommodationControls()).toBe(true);
    expect(component.showTimerAccommodationScoringCopy()).toBe(false);
    expect(component.liveScorePreviewAvailable()).toBe(false);
    expect(host.querySelector('[data-testid="vote-timer-accommodation"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="vote-scoring-info"]')).toBeNull();
    expect(host.querySelector('[data-testid="vote-score-preview"]')).toBeNull();
    expect(host.textContent).not.toContain('Mindestpunkte');
    expect(host.textContent).not.toContain('Für die Punkte zählt der gemeinsame Countdown');
    expect(host.textContent).toContain('Zeit anpassen');

    component.timerAccommodation.set('OFF');
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Punkte weiter nach dem Raum-Timer');
    fixture.destroy();
  });

  it('blendet Zeitanpassung aus, wenn Persönliche Zeit am Quiz aus ist', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      enableTimerAccommodation: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'timer-a11y-question',
      text: 'Frage mit Timer',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
      activeAt: new Date().toISOString(),
      timer: 300,
      sessionTimer: 30,
      timerAccommodation: 'EXTENDED',
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    for (let attempt = 0; attempt < 10 && !component.sessionId(); attempt += 1) {
      await flushComponentAfterStable(fixture, 50);
      fixture.detectChanges();
    }

    expect(component.timerAccommodationEnabled()).toBe(false);
    expect(component.showTimerAccommodationControls()).toBe(false);
    expect(component.timerAccommodation()).toBe('DEFAULT');
    expect(component.liveScorePreviewAvailable()).toBe(true);
    expect(component.showStandaloneScoringInfo()).toBe(true);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="vote-timer-accommodation"]')).toBeNull();
    expect(host.textContent).not.toContain('Zeit anpassen');
    expect(host.textContent).not.toContain('10× Zeit');
    expect(host.textContent).not.toContain('Ohne Frist');
    expect(host.querySelector('[data-testid="vote-score-preview"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="vote-scoring-info"]')).toBeTruthy();
    expect(host.textContent).toContain('So werden Punkte berechnet');
    expect(host.textContent).toContain('Die Live-Vorschau zeigt dir die aktuelle Punktzahl');
    expect(host.textContent).not.toContain('Mehr Zeit ändert');
    fixture.destroy();
  });

  it('bietet die Zeitanpassung in der Quiz-Lobby standardmäßig geschlossen an', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('LOBBY');
    component.participantId.set('11111111-1111-4111-8111-111111111111');
    component.sessionSettings.set({ type: 'QUIZ' });
    fixture.detectChanges();

    expect(component.showLobbyTimerAccommodationControls()).toBe(true);
    expect(component.timerAccommodationPanelExpanded()).toBe(false);
    const lobbyPanel = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="vote-timer-accommodation"]',
    ) as HTMLDetailsElement | null;
    expect(lobbyPanel).toBeTruthy();
    expect(lobbyPanel?.open).toBe(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Vor der Frage wählen · »10× Zeit« = zehnfacher Raum-Countdown',
    );
    fixture.destroy();
  });

  it('blendet die Lobby-Zeitanpassung aus, wenn Persönliche Zeit aus ist', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('LOBBY');
    component.participantId.set('11111111-1111-4111-8111-111111111111');
    component.sessionSettings.set({ type: 'QUIZ', enableTimerAccommodation: false });
    fixture.detectChanges();

    expect(component.showLobbyTimerAccommodationControls()).toBe(false);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-testid="vote-timer-accommodation"]',
      ),
    ).toBeNull();
    fixture.destroy();
  });

  it('lässt die Zeitanpassung in der Abstimmung aufklappen, ohne das Scoring-Details zu schließen', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.participantId.set('11111111-1111-4111-8111-111111111111');
    component.sessionSettings.set({ type: 'QUIZ' });
    component.sessionTimerSeconds.set(30);
    component.currentRound.set(1);
    component.currentQuestion.set({
      showQuestionTypeIndicators: true,
      id: 'timer-a11y-question',
      text: 'Frage mit Timer',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
      activeAt: new Date().toISOString(),
      timer: 30,
      sessionTimer: 30,
      timerAccommodation: 'DEFAULT',
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
    });
    fixture.detectChanges();

    const panel = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="vote-timer-accommodation"]',
    ) as HTMLDetailsElement | null;
    expect(panel).toBeTruthy();
    expect(component.timerAccommodationPanelExpanded()).toBe(false);
    expect(panel!.open).toBe(false);

    panel!.open = true;
    panel!.dispatchEvent(new Event('toggle', { bubbles: true }));
    fixture.detectChanges();
    expect(component.timerAccommodationPanelExpanded()).toBe(true);
    expect(panel!.open).toBe(true);

    const scoring = panel!.querySelector(
      '[data-testid="vote-scoring-info"]',
    ) as HTMLDetailsElement | null;
    expect(scoring).toBeTruthy();
    scoring!.open = true;
    scoring!.dispatchEvent(new Event('toggle', { bubbles: true }));
    fixture.detectChanges();
    expect(component.timerAccommodationPanelExpanded()).toBe(true);
    expect(panel!.open).toBe(true);

    component.status.set('RESULTS');
    fixture.detectChanges();
    expect(component.timerAccommodationPanelExpanded()).toBe(false);
    fixture.destroy();
  });

  it('deaktiviert den persönlichen Countdown bei Timer aus ohne Interaktion zu sperren', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.currentRound.set(1);
    component.sessionTimerSeconds.set(30);
    component.countdownSeconds.set(5);
    component.timerAccommodation.set('DEFAULT');
    component.voteSent.set(false);
    component.voteClosed.set(false);

    component['applyTimerAccommodation']('OFF', { restartCountdown: true });

    expect(component.timerAccommodation()).toBe('OFF');
    expect(component.countdownSeconds()).toBeNull();
    expect(component.timerExpired()).toBe(false);
    expect(component.voteInteractionLocked()).toBe(false);
    expect(component.showTimerAccommodationControls()).toBe(true);
    fixture.destroy();
  });

  it('startet einen abgelaufenen Raum-Countdown nicht erneut bei weiteren ACTIVE-Updates', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.currentRound.set(1);
    component.sessionTimerSeconds.set(30);
    const activeAt = new Date(Date.now() - 40_000).toISOString();

    component['startCountdownFromSessionTimer'](30, activeAt);
    expect(component.countdownSeconds()).toBe(0);
    expect(component.prepareFingerCountdown()).toBe(true);

    component['startCountdownFromSessionTimer'](30, activeAt);
    component['startCountdownFromSessionTimer'](30, activeAt);

    expect(component.countdownSeconds()).toBe(0);
    expect(component.prepareFingerCountdown()).toBe(true);
    fixture.destroy();
  });

  it('zeigt die Punktvorschau am Session-Timer auch in der Nachlaufzeit als Mindestwert', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.currentRound.set(1);
    component.voteSent.set(false);
    component.voteClosed.set(false);
    component.sessionTimerSeconds.set(60);
    component.scorePreviewElapsedSeconds.set(0);
    component.currentQuestion.set({
      showQuestionTypeIndicators: true,
      id: 'score-preview-question',
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
      activeAt: new Date().toISOString(),
      timer: 60,
      sessionTimer: 60,
      timerAccommodation: 'EXTENDED',
      currentRound: 1,
      totalVotes: 0,
      participantCount: 1,
    });

    expect(component.showLiveScorePreview()).toBe(true);
    expect(component.liveScorePreviewPoints()).toBe(2000);

    component.scorePreviewElapsedSeconds.set(1);
    expect(component.liveScorePreviewPoints()).toBe(1950);

    component.scorePreviewElapsedSeconds.set(30);
    expect(component.liveScorePreviewPoints()).toBe(1000);
    expect(component.liveScorePreviewCaption()).toBe('Richtige Antwort jetzt');

    component.currentQuestion.update((question) =>
      question ? { ...question, type: 'NUMERIC_ESTIMATE' } : question,
    );
    expect(component.liveScorePreviewCaption()).toBe('Jetzt höchstens');
    component.currentQuestion.update((question) =>
      question ? { ...question, type: 'SINGLE_CHOICE' } : question,
    );

    component.scorePreviewElapsedSeconds.set(90);
    expect(component.liveScorePreviewPoints()).toBe(200);
    expect(component.liveScorePreviewInOvertime()).toBe(true);
    expect(component.liveScorePreviewCaption()).toBe('Nachlaufzeit · richtige Antwort');
    expect(component.liveScorePreviewFormattedPoints()).toBe('200');
    component.countdownSeconds.set(11);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-countdown')?.textContent?.trim()).toBe('11');
    expect(host.querySelector('app-countdown-fingers')).toBeNull();

    vi.useFakeTimers();
    component.countdownSeconds.set(9);
    fixture.detectChanges();
    const fingerHost = host.querySelector('app-countdown-fingers') as HTMLElement;
    const firstImage = fingerHost.querySelector('img[src$="_5.webp"]') as HTMLImageElement;
    vi.advanceTimersByTime(VOTE_FINGER_PRELOAD_INTERVAL_MS);
    fixture.detectChanges();
    const nextImage = fingerHost.querySelector('img[src$="_4.webp"]') as HTMLImageElement;
    firstImage.dispatchEvent(new Event('load'));
    nextImage.dispatchEvent(new Event('load'));
    fixture.detectChanges();
    expect(fingerHost.classList.contains('countdown-fingers-host--loaded')).toBe(false);
    expect(fingerHost.querySelector('[role="img"]')).toBeNull();

    component.countdownSeconds.set(5);
    fixture.detectChanges();
    expect(fingerHost.classList.contains('countdown-fingers-host--loaded')).toBe(true);
    expect(fingerHost.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe(
      '5 Sekunden, durch Finger dargestellt',
    );

    component.countdownSeconds.set(4);
    fixture.detectChanges();
    expect(fingerHost.classList.contains('countdown-fingers-host--loaded')).toBe(true);
    expect(fingerHost.querySelector('img:not([hidden])')).toBe(nextImage);

    nextImage.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fingerHost.classList.contains('countdown-fingers-host--loaded')).toBe(false);
    const voteStyles = readFileSync(
      resolve(process.cwd(), 'src/app/features/session/session-vote/session-vote.component.scss'),
      'utf8',
    );
    expect(voteStyles).toMatch(
      /:has\(app-countdown-fingers\.countdown-fingers-host--loaded\)[\s\S]*?\.vote-countdown\s*\{[\s\S]*?display:\s*none/,
    );
    const floatingPreview = host.querySelector('.vote-countdown-floating .vote-score-preview');
    expect(floatingPreview?.querySelector('.vote-score-preview__label')?.textContent).toContain(
      'Nachlaufzeit · richtige Antwort',
    );
    expect(
      floatingPreview
        ?.querySelector('.vote-score-preview__points')
        ?.textContent?.replace(/\s+/g, ''),
    ).toBe('200');
    expect(
      floatingPreview
        ?.querySelector('.vote-score-preview__value')
        ?.textContent?.replace(/\s+/g, ''),
    ).toContain('200Punkte');
    expect(floatingPreview?.getAttribute('aria-live')).toBeNull();
    expect(floatingPreview?.getAttribute('role')).not.toBe('status');
    component.setLiveScorePreviewVisible(false);
    fixture.detectChanges();
    expect(component.showLiveScorePreview()).toBe(false);
    expect(component.liveScorePreviewPoints()).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="vote-score-preview"]'),
    ).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.vote-score-preview-toggle')
        ?.textContent,
    ).toContain('Live-Punkte anzeigen');
    expect(localStorage.getItem('arsnova-live-score-preview')).toBe('false');
    fixture.destroy();
  });

  it('berechnet die Punktvorschau mit der kalibrierten Serveruhr statt Date.now', () => {
    const deviceNow = Date.parse('2026-09-11T12:00:00.000Z');
    const serverNow = deviceNow - 5 * 60_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(deviceNow);
    recordServerTimeIso(new Date(serverNow).toISOString(), deviceNow);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.currentRound.set(1);
    component.voteSent.set(false);
    component.voteClosed.set(false);
    component.sessionTimerSeconds.set(60);
    component.currentQuestion.set({
      showQuestionTypeIndicators: true,
      id: 'score-preview-skew',
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
      activeAt: new Date(serverNow).toISOString(),
      timer: 60,
      sessionTimer: 60,
      timerAccommodation: 'DEFAULT',
      currentRound: 1,
      totalVotes: 0,
      participantCount: 1,
    });
    component['questionActiveAtMs'] = serverNow;
    component['stopScorePreviewTicker']();
    component['syncScorePreviewTicker']();

    expect(component.scorePreviewElapsedSeconds()).toBe(0);
    expect(component.liveScorePreviewPoints()).toBe(2000);
    fixture.destroy();
    nowSpy.mockRestore();
  });

  it('startet die Punktvorschau nach einem abgelehnten Vote erneut', async () => {
    voteSubmitMutateMock.mockRejectedValueOnce(new Error('Netzwerkfehler'));
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionId.set('session-1');
    component.participantId.set('11111111-1111-4111-8111-111111111111');
    component.currentRound.set(1);
    component.voteSent.set(false);
    component.voteClosed.set(false);
    component.sessionTimerSeconds.set(60);
    component.selectedAnswerIds.set(new Set(['a1']));
    component.currentQuestion.set({
      showQuestionTypeIndicators: true,
      id: 'score-preview-retry',
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
      activeAt: new Date().toISOString(),
      timer: 60,
      sessionTimer: 60,
      timerAccommodation: 'DEFAULT',
      currentRound: 1,
      totalVotes: 0,
      participantCount: 1,
    });
    component['questionActiveAtMs'] = Date.now();
    component['stopScorePreviewTicker']();
    component['syncScorePreviewTicker']();
    expect(component['scorePreviewTimer']).toBeTruthy();

    await component.submitVote();

    expect(component.voteSent()).toBe(false);
    expect(component.voteClosed()).toBe(false);
    expect(component['scorePreviewTimer']).toBeTruthy();
    fixture.destroy();
  });

  it('stellt eine bestätigte Stimme nach Reload nur für dieselbe Frage und Runde wieder her', async () => {
    const firstQuestion = {
      id: '18a15865-8e88-4e8d-a3aa-f1dfd246acf1',
      order: 0,
      text: 'Wie entsteht Wasserdampf?',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      totalQuestions: 2,
      answers: [
        { id: 'a1', text: 'Verdunstung' },
        { id: 'a2', text: 'Kondensation' },
      ],
      timer: null,
      currentRound: 1,
      participantCount: 2,
      totalVotes: 0,
    };
    const nextQuestion = {
      ...firstQuestion,
      id: '95735f15-8518-434c-8e54-1891ec32db97',
      order: 1,
      text: 'Wie entstehen Wassertröpfchen?',
    };
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Wasserkreislauf',
      participantCount: 2,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(firstQuestion);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    await vi.waitFor(() => expect(component.currentQuestion()?.id).toBe(firstQuestion.id));
    await component.submitVote(['a1']);
    expect(voteSubmitMutateMock).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ questionId: firstQuestion.id, answerIds: ['a1'], round: 1 }),
    );
    expect(component.voteSent()).toBe(true);
    expect(getPersonalScorecardQueryMock).not.toHaveBeenCalled();
    fixture.destroy();

    const reloaded = TestBed.createComponent(SessionVoteComponent);
    reloaded.detectChanges();
    const resumed = reloaded.componentInstance;
    await vi.waitFor(() => expect(resumed.voteSent()).toBe(true));
    expect(resumed.currentQuestion()?.id).toBe(firstQuestion.id);
    expect([...resumed.selectedAnswerIds()]).toEqual(['a1']);
    expect(getPersonalScorecardQueryMock).not.toHaveBeenCalled();

    currentQuestionQueryMock.mockResolvedValue({ ...firstQuestion, currentRound: 2 });
    await resumed['refreshQuestion']();
    expect(resumed.currentQuestion()?.id).toBe(firstQuestion.id);
    expect(resumed.currentRound()).toBe(2);
    expect(resumed.voteSent()).toBe(false);
    expect([...resumed.selectedAnswerIds()]).toEqual([]);

    currentQuestionQueryMock.mockResolvedValue(nextQuestion);
    await resumed['refreshQuestion']();
    expect(resumed.currentQuestion()?.id).toBe(nextQuestion.id);
    expect(resumed.voteSent()).toBe(false);
    expect([...resumed.selectedAnswerIds()]).toEqual([]);
    expect(getPersonalScorecardQueryMock).not.toHaveBeenCalled();
    expect(voteSubmitMutateMock).toHaveBeenCalledOnce();
    reloaded.destroy();
  });

  it('stellt vor dem Absenden eine gültige Teilnahme her, statt eine leere participantId zu senden', async () => {
    localStorage.setItem('arsnova-participant-ABC123', 'kein-uuid');
    joinMutateMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '22222222-2222-4222-8222-222222222222',
      participantNickname: 'Grüner Frosch',
      rejoinToken: 'participant-capability-abcdefghijklmnopqrstuvwxyz',
    });
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.sessionId.set('6a8edced-5f8f-4cfa-9176-454fac9570ad');
    component.participantId.set('');
    component.status.set('ACTIVE');
    component.currentRound.set(1);
    component.selectedAnswerIds.set(new Set(['a1']));
    component.currentQuestion.set({
      id: '11111111-1111-4111-8111-111111111111',
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
      timer: null,
      currentRound: 1,
      showQuestionTypeIndicators: true,
    });

    await component.submitVote();

    expect(joinMutateMock).toHaveBeenCalled();
    expect(voteSubmitMutateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '22222222-2222-4222-8222-222222222222',
      }),
    );
    expect(component.participantId()).toBe('22222222-2222-4222-8222-222222222222');
    expect(component.voteError()).toBeNull();
    fixture.destroy();
  });

  it('stellt die ausgeblendete Punktvorschau aus localStorage wieder her', async () => {
    localStorage.setItem('arsnova-live-score-preview', 'false');
    getInfoQueryMock.mockResolvedValue({
      id: 'session-1',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Demo Quiz',
      title: null,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
      participantCount: 1,
      teamMode: false,
      anonymousMode: false,
      nicknameTheme: 'HIGH_SCHOOL',
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'score-preview-restore',
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
      activeAt: MOCK_SERVER_TIME,
      timer: 60,
      sessionTimer: 60,
      timerAccommodation: 'DEFAULT',
      currentRound: 1,
      totalVotes: 0,
      participantCount: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.liveScorePreviewVisible()).toBe(false);

    component.status.set('ACTIVE');
    component.currentRound.set(1);
    component.voteSent.set(false);
    component.voteClosed.set(false);
    component.sessionTimerSeconds.set(60);
    component.scorePreviewElapsedSeconds.set(0);
    component.currentQuestion.set({
      showQuestionTypeIndicators: true,
      id: 'score-preview-restore',
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
      activeAt: MOCK_SERVER_TIME,
      timer: 60,
      sessionTimer: 60,
      timerAccommodation: 'DEFAULT',
      currentRound: 1,
      totalVotes: 0,
      participantCount: 1,
    });
    fixture.detectChanges();

    expect(component.liveScorePreviewAvailable()).toBe(true);
    expect(component.liveScorePreviewPoints()).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="vote-score-preview"]'),
    ).toBeNull();
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('.vote-score-preview-toggle')
        ?.getAttribute('aria-pressed'),
    ).toBe('false');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.vote-score-preview-toggle')
        ?.textContent,
    ).toContain('Live-Punkte anzeigen');
    fixture.destroy();
  });

  it('zeigt in der Lesephase die Bereitschafts-CTA und bestätigt sie für den aktuellen Teilnehmenden', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: 'session-1',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'QUESTION_OPEN',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Demo Quiz',
      title: null,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
      participantCount: 2,
      teamMode: false,
      anonymousMode: false,
      nicknameTheme: 'HIGH_SCHOOL',
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'aaaaaaaa-1111-4111-8111-111111111111',
      text: 'Lies zuerst die Frage.',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      participantReady: false,
    });
    confirmReadingReadyMutateMock.mockResolvedValue({
      connectedCount: 1,
      readyCount: 1,
      allConnectedReady: true,
      participantReady: true,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    let button: HTMLButtonElement | null = null;
    for (let attempt = 0; attempt < 10 && !button; attempt += 1) {
      await flushComponentAfterStable(fixture, 50);
      fixture.detectChanges();
      button = (fixture.nativeElement as HTMLElement).querySelector('.vote-reading-banner__cta');
    }
    expect(button).toBeTruthy();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.vote-reading-banner__hint')
        ?.textContent,
    ).toContain('Gleich gibst du deinen Schätzwert ein.');

    button?.click();
    let textContent = '';
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await flushComponentAfterStable(fixture, 50);
      fixture.detectChanges();
      textContent = (fixture.nativeElement as HTMLElement).textContent ?? '';
      if (
        textContent.includes('Du bist als bereit markiert') ||
        textContent.includes('Bereit bestätigt')
      ) {
        break;
      }
    }

    expect(currentQuestionQueryMock).toHaveBeenCalledWith({
      code: 'ABC123',
      participantId: '11111111-1111-4111-8111-111111111111',
    });
    expect(confirmReadingReadyMutateMock).toHaveBeenCalledWith({
      code: 'ABC123',
      participantId: '11111111-1111-4111-8111-111111111111',
      questionId: 'aaaaaaaa-1111-4111-8111-111111111111',
    });
    expect(
      textContent.includes('Du bist als bereit markiert') ||
        textContent.includes('Bereit bestätigt'),
    ).toBe(true);

    fixture.destroy();
  });

  it('cacht gerendertes Markdown fuer identische Texte', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;

    const first = component.renderMarkdown('![Bild](https://example.org/test.png)');
    const second = component.renderMarkdown('![Bild](https://example.org/test.png)');

    expect(second).toBe(first);
    fixture.destroy();
  });

  it('rendert gebuendelte App-Asset-Bilder in Live-Fragetexten', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;

    const rendered = component.renderMarkdown(
      '![Rooftop scene](/assets/demo/Bettgestell%20auf%20der%20Dachspitze.png)',
    ) as unknown as {
      changingThisBreaksApplicationSecurity?: string;
    };

    expect(rendered.changingThisBreaksApplicationSecurity).toContain(
      'src="/assets/demo/Bettgestell%20auf%20der%20Dachspitze.png"',
    );
    expect(rendered.changingThisBreaksApplicationSecurity).toContain('alt="Rooftop scene"');
    fixture.destroy();
  });

  it('markiert fuehrende Emojis in Antworttexten fuer ein kompakteres Live-Layout', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;

    const rendered = component.renderMarkdown('😄 Bereit loszulegen') as unknown as {
      changingThisBreaksApplicationSecurity?: string;
    };

    expect(rendered.changingThisBreaksApplicationSecurity).toContain('answer-leading-emoji');
    expect(rendered.changingThisBreaksApplicationSecurity).toContain('Bereit loszulegen');
    fixture.destroy();
  });

  it('markiert fuehrende Shortcut-Emojis in Antworttexten fuer das Vote-Layout', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;

    const rendered = component.renderMarkdown(':cry: Gerade etwas überfordert') as unknown as {
      changingThisBreaksApplicationSecurity?: string;
    };

    expect(rendered.changingThisBreaksApplicationSecurity).toContain(
      'markdown-emoji answer-leading-emoji',
    );
    expect(rendered.changingThisBreaksApplicationSecurity).toContain('title=":cry:"');
    expect(rendered.changingThisBreaksApplicationSecurity).toContain('answer-leading-emoji-text');
    fixture.destroy();
  });

  it('baut QR-Join-Links unter einem localized production base href', () => {
    const base = document.createElement('base');
    base.setAttribute('href', '/fr/');
    document.head.prepend(base);

    try {
      const fixture = TestBed.createComponent(SessionVoteComponent);
      expect(fixture.componentInstance.joinUrl).toBe(
        `${window.location.origin}/fr/join/ABC123?join=ABC123`,
      );
      fixture.destroy();
    } finally {
      base.remove();
    }
  });

  it('zeigt im Ergebnisflow den Team-Fortschritt mit eigener Hervorhebung', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: true,
      enableRewardEffects: true,
      preset: 'PLAYFUL',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      answers: [
        { id: 'a1', text: 'Rot', isCorrect: true },
        { id: 'a2', text: 'Blau', isCorrect: false },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    // ngOnInit → loadSessionInfo (inkl. getTeams) läuft asynchron; ohne Warten kann
    // loadTeamRewardState zu früh teamMode=false sehen und die Leaderboard-Signale leeren (CI-Flake).
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        const inst = fixture.componentInstance;
        expect(inst.status()).toBe('RESULTS');
        expect(inst.sessionSettings().teamMode).toBe(true);
      },
      { timeout: 5000, interval: 10 },
    );
    // refreshQuestion wird erst beim Polling (alle 2s) aufgerufen – manuell auslösen
    await (
      fixture.componentInstance as unknown as { refreshQuestion: () => Promise<void> }
    ).refreshQuestion();
    await (
      fixture.componentInstance as unknown as { loadTeamRewardState: () => Promise<void> }
    ).loadTeamRewardState();
    await flushMacroTask(50);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Euer Team');
    expect(text).toContain('Rot');
    expect(text).toContain('Team-Punkte');
    expect(text).toContain('3 Mitglieder');
    expect(text).toContain('∅');
    expect(getTeamLeaderboardQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'ABC123', anonymousClientId: expect.any(String) }),
    );
    fixture.destroy();
  });

  it('zeigt im Client Fragetyp und Schwierigkeit an', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Quiz',
      title: null,
      participantCount: 3,
      teamMode: false,
      enableRewardEffects: true,
      preset: 'PLAYFUL',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 0,
      totalQuestions: 3,
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      difficulty: 'HARD',
      answers: [
        { id: 'a1', text: 'Rot' },
        { id: 'a2', text: 'Blau' },
      ],
      activeAt: MOCK_SERVER_TIME,
      participantCount: 3,
      totalVotes: 0,
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.status()).toBe('ACTIVE');
        expect(fixture.componentInstance.currentQuestion()).not.toBeNull();
      },
      { timeout: 5000, interval: 10 },
    );

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Single Choice');
    expect(text).toContain('Schwer');
    fixture.destroy();
  });

  it('zeigt Teamnamen mit fuehrendem Emoji ohne Farbpunkte im Vote-Client', async () => {
    getParticipantSelfQueryMock.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      nickname: 'Ada',
      teamId: '22222222-2222-4222-8222-222222222222',
      teamName: '🍎 Rot',
    });
    getTeamsQueryMock.mockResolvedValue({
      teamCount: 1,
      teams: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: '🍎 Rot',
          color: '#1E88E5',
          memberCount: 3,
        },
      ],
    });
    getTeamLeaderboardQueryMock.mockResolvedValue([
      {
        rank: 1,
        teamName: '🍎 Rot',
        teamColor: '#1E88E5',
        totalScore: 240,
        memberCount: 3,
        averageScore: 80,
      },
    ]);
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: true,
      enableRewardEffects: true,
      preset: 'PLAYFUL',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      answers: [
        { id: 'a1', text: 'Rot', isCorrect: true },
        { id: 'a2', text: 'Blau', isCorrect: false },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.status()).toBe('RESULTS');
        expect(fixture.componentInstance.sessionSettings().teamMode).toBe(true);
      },
      { timeout: 5000, interval: 10 },
    );
    await (
      fixture.componentInstance as unknown as { refreshQuestion: () => Promise<void> }
    ).refreshQuestion();
    await (
      fixture.componentInstance as unknown as { loadTeamRewardState: () => Promise<void> }
    ).loadTeamRewardState();
    await flushMacroTask(50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent ?? '').toContain('Rot');
    expect(host.querySelector('.vote-player-badge__team-dot')).toBeNull();
    expect(host.querySelector('.vote-team-reward__dot')).toBeNull();
    expect(host.querySelector('.vote-player-badge__team-emoji')?.textContent).toBe('🍎');
    expect(host.querySelector('.vote-team-reward__emoji')?.textContent).toBe('🍎');
    fixture.destroy();
  });

  it('behält den Team-Zwischenstand bei einem vorübergehenden Abruffehler', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      serverTime: MOCK_SERVER_TIME,
      type: 'QUIZ',
      status: 'RESULTS',
      teamMode: true,
      quizName: 'Team-Quiz',
      participantCount: 6,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      answers: [{ id: 'a1', text: 'Rot', isCorrect: true }],
    });
    let publishStatus!: (data: { status: string; currentQuestion: number }) => void;
    statusChangedSubscribeMock.mockImplementation(
      (_input: unknown, observer: { onData: typeof publishStatus }) => {
        publishStatus = observer.onData;
        return { unsubscribe: vi.fn() };
      },
    );

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const teamCard = () => host.querySelector('.vote-team-reward');
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(teamCard()).not.toBeNull();
    });
    const visibleCard = teamCard();
    const initial = component.teamLeaderboard();
    const pending = Promise.withResolvers<typeof initial>();
    getTeamLeaderboardQueryMock.mockReturnValueOnce(pending.promise);
    publishStatus({ status: 'RESULTS', currentQuestion: 1 });
    await flushComponentAfterStable(fixture);
    expect(teamCard()).toBe(visibleCard);

    pending.reject(new Error('Failed to fetch'));
    await flushComponentAfterStable(fixture);
    expect(teamCard()).toBe(visibleCard);
    expect(component.teamLeaderboard()).toBe(initial);

    const updated = [{ ...initial[0], totalScore: 250 }, initial[1]];
    getTeamLeaderboardQueryMock.mockResolvedValueOnce(updated);
    publishStatus({ status: 'RESULTS', currentQuestion: 1 });
    await flushComponentAfterStable(fixture);
    expect(teamCard()).toBe(visibleCard);
    expect(component.teamLeaderboard()).toEqual(updated);

    const late = Promise.withResolvers<typeof initial>();
    getTeamLeaderboardQueryMock.mockReturnValueOnce(late.promise);
    publishStatus({ status: 'RESULTS', currentQuestion: 1 });
    publishStatus({ status: 'ACTIVE', currentQuestion: 2 });
    late.resolve(initial);
    await flushComponentAfterStable(fixture);
    expect(teamCard()).toBeNull();
    expect(component.teamLeaderboard()).toEqual([]);
    fixture.destroy();
  });

  it('zeigt Teamnamen mit fuehrendem Emoji-Shortcode ohne Farbpunkte im Vote-Client', async () => {
    getParticipantSelfQueryMock.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      nickname: 'Ada',
      teamId: '22222222-2222-4222-8222-222222222222',
      teamName: ':apple: Rot',
    });
    getTeamsQueryMock.mockResolvedValue({
      teamCount: 1,
      teams: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: ':apple: Rot',
          color: '#1E88E5',
          memberCount: 3,
        },
      ],
    });
    getTeamLeaderboardQueryMock.mockResolvedValue([
      {
        rank: 1,
        teamName: ':apple: Rot',
        teamColor: '#1E88E5',
        totalScore: 240,
        memberCount: 3,
        averageScore: 80,
      },
    ]);
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: true,
      enableRewardEffects: true,
      preset: 'PLAYFUL',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      answers: [
        { id: 'a1', text: 'Rot', isCorrect: true },
        { id: 'a2', text: 'Blau', isCorrect: false },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.status()).toBe('RESULTS');
        expect(fixture.componentInstance.sessionSettings().teamMode).toBe(true);
      },
      { timeout: 5000, interval: 10 },
    );
    await (
      fixture.componentInstance as unknown as { refreshQuestion: () => Promise<void> }
    ).refreshQuestion();
    await (
      fixture.componentInstance as unknown as { loadTeamRewardState: () => Promise<void> }
    ).loadTeamRewardState();
    await flushMacroTask(50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent ?? '').toContain('Rot');
    expect(host.querySelector('.vote-player-badge__team-dot')).toBeNull();
    expect(host.querySelector('.vote-team-reward__dot')).toBeNull();
    expect(host.querySelector('.vote-player-badge__team-emoji')?.textContent).toBe('🍎');
    expect(host.querySelector('.vote-team-reward__emoji')?.textContent).toBe('🍎');
    fixture.destroy();
  });

  it('zeigt bei emoji-only Teamnamen einen generischen Team-Text im Vote-Client', async () => {
    getParticipantSelfQueryMock.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      nickname: 'Ada',
      teamId: '22222222-2222-4222-8222-222222222222',
      teamName: ':apple:',
    });
    getTeamsQueryMock.mockResolvedValue({
      teamCount: 1,
      teams: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: ':apple:',
          color: '#1E88E5',
          memberCount: 3,
        },
      ],
    });
    getTeamLeaderboardQueryMock.mockResolvedValue([
      {
        rank: 1,
        teamName: ':apple:',
        teamColor: '#1E88E5',
        totalScore: 240,
        memberCount: 3,
        averageScore: 80,
      },
    ]);
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: true,
      enableRewardEffects: true,
      preset: 'PLAYFUL',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      answers: [
        { id: 'a1', text: 'Rot', isCorrect: true },
        { id: 'a2', text: 'Blau', isCorrect: false },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.status()).toBe('RESULTS');
        expect(fixture.componentInstance.sessionSettings().teamMode).toBe(true);
      },
      { timeout: 5000, interval: 10 },
    );
    await (
      fixture.componentInstance as unknown as { refreshQuestion: () => Promise<void> }
    ).refreshQuestion();
    await (
      fixture.componentInstance as unknown as { loadTeamRewardState: () => Promise<void> }
    ).loadTeamRewardState();
    await flushMacroTask(50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent ?? '').toContain('Team');
    expect(host.querySelector('.vote-player-badge__team-dot')).toBeNull();
    expect(host.querySelector('.vote-team-reward__dot')).toBeNull();
    expect(host.querySelector('.vote-player-badge__team-emoji')?.textContent).toBe('🍎');
    expect(host.querySelector('.vote-team-reward__emoji')?.textContent).toBe('🍎');
    fixture.destroy();
  });

  it('zeigt im Leader-Hinweis auch emoji-only Teambezeichnungen statt nur generischem Team', async () => {
    getParticipantSelfQueryMock.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      nickname: 'Ada',
      teamId: '22222222-2222-4222-8222-222222222222',
      teamName: 'Rot',
    });
    getTeamsQueryMock.mockResolvedValue({
      teamCount: 2,
      teams: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: 'Rot',
          color: '#1E88E5',
          memberCount: 3,
        },
        {
          id: '33333333-3333-4333-8333-333333333333',
          name: ':apple:',
          color: '#43A047',
          memberCount: 3,
        },
      ],
    });
    getTeamLeaderboardQueryMock.mockResolvedValue([
      {
        rank: 1,
        teamName: ':apple:',
        teamColor: '#43A047',
        totalScore: 240,
        memberCount: 3,
        averageScore: 80,
      },
      {
        rank: 2,
        teamName: 'Rot',
        teamColor: '#1E88E5',
        totalScore: 200,
        memberCount: 3,
        averageScore: 67,
      },
    ]);
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: true,
      enableRewardEffects: true,
      preset: 'PLAYFUL',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      answers: [
        { id: 'a1', text: 'Rot', isCorrect: true },
        { id: 'a2', text: 'Blau', isCorrect: false },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.status()).toBe('RESULTS');
        expect(fixture.componentInstance.sessionSettings().teamMode).toBe(true);
      },
      { timeout: 5000, interval: 10 },
    );
    await (
      fixture.componentInstance as unknown as { refreshQuestion: () => Promise<void> }
    ).refreshQuestion();
    await (
      fixture.componentInstance as unknown as { loadTeamRewardState: () => Promise<void> }
    ).loadTeamRewardState();
    await flushMacroTask(50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-team-reward__hint')?.textContent).toContain(':apple:');
    fixture.destroy();
  });

  it('zeigt bei Teamnamen mit nachgestelltem Emoji keinen Farbpunk im Vote-Client', async () => {
    getParticipantSelfQueryMock.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      nickname: 'Ada',
      teamId: '22222222-2222-4222-8222-222222222222',
      teamName: 'Team :apple:',
    });
    getTeamsQueryMock.mockResolvedValue({
      teamCount: 1,
      teams: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: 'Team :apple:',
          color: '#1E88E5',
          memberCount: 3,
        },
      ],
    });
    getTeamLeaderboardQueryMock.mockResolvedValue([
      {
        rank: 1,
        teamName: 'Team :apple:',
        teamColor: '#1E88E5',
        totalScore: 240,
        memberCount: 3,
        averageScore: 80,
      },
    ]);
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: true,
      enableRewardEffects: true,
      preset: 'PLAYFUL',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      answers: [
        { id: 'a1', text: 'Rot', isCorrect: true },
        { id: 'a2', text: 'Blau', isCorrect: false },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.status()).toBe('RESULTS');
        expect(fixture.componentInstance.sessionSettings().teamMode).toBe(true);
      },
      { timeout: 5000, interval: 10 },
    );
    await (
      fixture.componentInstance as unknown as { refreshQuestion: () => Promise<void> }
    ).refreshQuestion();
    await (
      fixture.componentInstance as unknown as { loadTeamRewardState: () => Promise<void> }
    ).loadTeamRewardState();
    await flushMacroTask(50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-player-badge__team')?.textContent ?? '').toContain('Team');
    expect(host.querySelector('.vote-team-reward__team')?.textContent ?? '').toContain('Team');
    expect(host.querySelector('.vote-player-badge__team-dot')).toBeNull();
    expect(host.querySelector('.vote-team-reward__dot')).toBeNull();
    expect(host.querySelector('.vote-player-badge__team-emoji')?.textContent).toBe('🍎');
    expect(host.querySelector('.vote-team-reward__emoji')?.textContent).toBe('🍎');
    fixture.destroy();
  });

  it('behauptet bei 0 Team-Punkten für alle nicht »Ihr führt gerade«', async () => {
    getTeamLeaderboardQueryMock.mockResolvedValue([
      {
        rank: 1,
        teamName: 'Rot',
        teamColor: '#1E88E5',
        totalScore: 0,
        memberCount: 3,
        averageScore: 0,
      },
      {
        rank: 2,
        teamName: 'Blau',
        teamColor: '#43A047',
        totalScore: 0,
        memberCount: 3,
        averageScore: 0,
      },
    ]);
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: true,
      enableRewardEffects: true,
      preset: 'PLAYFUL',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      answers: [
        { id: 'a1', text: 'A', isCorrect: true },
        { id: 'a2', text: 'B', isCorrect: false },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        const inst = fixture.componentInstance;
        expect(inst.status()).toBe('RESULTS');
        expect(inst.sessionSettings().teamMode).toBe(true);
      },
      { timeout: 5000, interval: 10 },
    );
    await (
      fixture.componentInstance as unknown as { refreshQuestion: () => Promise<void> }
    ).refreshQuestion();
    await (
      fixture.componentInstance as unknown as { loadTeamRewardState: () => Promise<void> }
    ).loadTeamRewardState();
    await flushMacroTask(50);
    fixture.detectChanges();

    const inst = fixture.componentInstance;
    expect(inst.teamRewardTitle()).toContain('Zeigt, was in euch steckt');
    expect(inst.teamRewardMessage()).toContain('Mit richtigen Antworten');
    expect(inst.teamRewardRankDisplay(1)).toBe('\u2014');
    expect(
      (
        fixture.nativeElement.querySelector('.vote-team-reward__board-rank') as HTMLElement | null
      )?.textContent?.trim(),
    ).toBe('');
    expect((fixture.nativeElement.textContent as string).includes('Ihr führt gerade')).toBe(false);
    fixture.destroy();
  });

  it('zeigt in RESULTS ohne eigene Antwort einen klaren Hinweis statt leerer Motivation', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const inst = fixture.componentInstance;

    inst.status.set('RESULTS');
    inst.currentQuestion.set({
      id: 'q1',
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A', isCorrect: true, voteCount: 1, votePercentage: 100 },
        { id: 'a2', text: 'B', isCorrect: false, voteCount: 0, votePercentage: 0 },
      ],
      totalVotes: 1,
    } as never);
    inst.voteSent.set(false);
    inst.timeoutMessage.set(null);

    expect(inst.unansweredResultsMessage()).toContain('Leider verpasst');
    fixture.destroy();
  });

  it('zeigt Timeout-/Missed-Hinweis in RESULTS nur einmal, nicht parallel zum Live-Banner', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'PLAYFUL',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'mc-results-timeout-once',
      text: 'Was hilft?',
      type: 'FREETEXT',
      difficulty: 'EASY',
      order: 1,
      totalQuestions: 3,
      answers: [],
      totalVotes: 0,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    vi.spyOn(fixture.componentInstance, 'loadScorecard').mockResolvedValue(undefined);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.voteSent.set(false);
    component.freeTextValue.set('');
    component.timeoutMessage.set('Knapp verpasst – nächste Runde! ⏱️');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-timeout')).toBeNull();
    expect(host.querySelectorAll('#vote-result-message')).toHaveLength(1);
    expect(host.textContent?.match(/Knapp verpasst – nächste Runde! ⏱️/g)).toHaveLength(1);
    expect(host.textContent).not.toContain('Diese Runde ohne Text');
    expect(host.textContent).not.toContain('Leider verpasst');
    fixture.destroy();
  });

  it('behandelt eine serverseitig gespeicherte falsche Antwort nicht als Timeout', async () => {
    getPersonalScorecardQueryMock.mockResolvedValueOnce({
      questionOrder: 1,
      totalQuestions: 1,
      wasCorrect: false,
      questionScore: 0,
      baseScore: 0,
      streakCount: 0,
      streakMultiplier: 1,
      currentRank: 2,
      previousRank: null,
      rankChange: 0,
      totalScore: 2487,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const inst = fixture.componentInstance;
    inst.participantId.set('11111111-1111-4111-8111-111111111111');
    inst.status.set('RESULTS');
    inst.currentQuestion.set({
      id: 'q-short-text',
      text: 'Kurzantwort',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [{ id: 's1', text: '1.69 ms', isCorrect: true, voteCount: 1, votePercentage: 100 }],
      totalVotes: 1,
      shortTextEvaluationKind: 'numeric_unit',
    } as never);
    inst.voteSent.set(false);
    inst.timeoutMessage.set('Zeit abgelaufen.');

    await inst.loadScorecard(0);

    expect(inst.scorecard()?.wasCorrect).toBe(false);
    expect(inst.voteSent()).toBe(true);
    expect(inst.timeoutMessage()).toBeNull();
    expect(inst.unansweredResultsMessage()).toBeNull();
    fixture.destroy();
  });

  it('zeigt nach einer selbstsicher falschen Antwort einen Hinweis und am Quizende die Zahl', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const inst = fixture.componentInstance;
    inst.sessionSettings.set({ type: 'QUIZ' });
    inst.status.set('RESULTS');
    inst.currentQuestion.set({
      id: 'q-confidence',
      text: 'Welche Antwort ist richtig?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      order: 1,
      answers: [],
      totalVotes: 2,
      confidenceEnabled: true,
    } as never);
    const scorecard = {
      questionOrder: 2,
      totalQuestions: 3,
      wasCorrect: false as boolean | null,
      questionScore: 0,
      baseScore: 0,
      streakCount: 0,
      streakMultiplier: 1,
      currentRank: 2,
      previousRank: null,
      rankChange: 0,
      totalScore: 10,
      confidenceValue: 2,
    };
    inst.scorecard.set(scorecard);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="vote-confidence-misconceptions"]')).toBeNull();

    inst.scorecard.set({
      ...scorecard,
      confidenceValue: 5,
    });
    fixture.detectChanges();
    expect(
      host.querySelector('[data-testid="vote-confidence-misconceptions"]')?.textContent,
    ).toContain('Du warst dir sehr sicher, aber deine Antwort war falsch.');

    inst.scorecard.set({
      ...scorecard,
      wasCorrect: true,
      confidenceValue: 5,
    });
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="vote-confidence-misconceptions"]')).toBeNull();

    inst.status.set('FINISHED');
    inst.personalResultLoaded.set(true);
    inst.personalMisconceptionCount.set(1);
    fixture.detectChanges();
    expect(
      host.querySelector('[data-testid="vote-finished-misconceptions"]')?.textContent,
    ).toContain('Du hast einmal falsch geantwortet, obwohl du dir sehr sicher warst.');
    fixture.destroy();
  });

  it('lädt das persönliche Ergebnis beim Quizende nur einmal', async () => {
    let resolveResult: (value: {
      totalScore: number;
      rank: number;
      bonusToken: null;
      misconceptionCount: number;
    }) => void = () => undefined;
    getPersonalResultQueryMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveResult = resolve;
        }),
    );
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const inst = fixture.componentInstance;
    inst.participantId.set('11111111-1111-4111-8111-111111111111');
    inst.sessionSettings.set({ type: 'QUIZ', hostEnded: false });

    (
      inst as unknown as {
        handleSessionFinished(): void;
      }
    ).handleSessionFinished();
    fixture.detectChanges();
    await Promise.resolve();

    expect(getPersonalResultQueryMock).toHaveBeenCalledTimes(1);
    resolveResult({ totalScore: 10, rank: 1, bonusToken: null, misconceptionCount: 1 });
    await fixture.whenStable();
    expect(inst.personalResultLoaded()).toBe(true);
    expect(inst.personalMisconceptionCount()).toBe(1);
    expect(getPersonalResultQueryMock).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });

  it('zeigt für Platz 1 im Finale eine explizite Sieger-Copy', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const inst = fixture.componentInstance;

    inst.personalResultLoaded.set(true);
    inst.personalScore.set(180);
    inst.personalRank.set(1);

    expect(inst.finishedHeroTitle()).toContain('gewonnen');
    fixture.destroy();
  });

  it('zeigt beim finalen Teamsieg eine stärkere Teamsieg-Copy', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const inst = fixture.componentInstance;

    inst.status.set('FINISHED');
    inst.participantTeam.set({ teamName: 'Rot' } as never);
    inst.teamLeaderboard.set([
      {
        rank: 1,
        teamName: 'Rot',
        teamColor: '#1E88E5',
        totalScore: 240,
        memberCount: 3,
        averageScore: 80,
      },
    ]);

    expect(inst.teamRewardTitle()).toBe('Endpunktzahl');
    expect(inst.teamRewardEyebrow()).toBeNull();
    expect(inst.teamRewardMessage()).toContain('Platz 1');
    fixture.destroy();
  });

  it('blendet den Kanalwahlschalter nach Session-Ende aus', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const inst = fixture.componentInstance;

    inst.status.set('FINISHED');
    inst.sessionSettings.set({
      type: 'QUIZ',
      hostEnded: true,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    fixture.detectChanges();

    expect(inst.showChannelTabs()).toBe(false);
    expect(fixture.nativeElement.querySelector('.session-channel-tabs')).toBeNull();
    fixture.destroy();
  });

  it.each(['qa', 'quickFeedback'] as const)(
    'rendert nach Session-Ende die Abschlussansicht statt dem aktiven Kanal %s',
    async (channel) => {
      getInfoQueryMock.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        serverTime: MOCK_SERVER_TIME,
        code: 'ABC123',
        type: 'QUIZ',
        status: 'ACTIVE',
        quizName: 'Team-Quiz',
        title: null,
        participantCount: 6,
        teamMode: false,
        preset: 'PLAYFUL',
        channels: {
          quiz: { enabled: true },
          qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
          quickFeedback: { enabled: true, open: true },
        },
      });
      currentQuestionQueryMock.mockResolvedValue(null);
      quickFeedbackResultsQueryMock.mockResolvedValue({
        type: 'MOOD',
        locked: false,
        totalVotes: 0,
        distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
        currentRound: 1,
      });

      const fixture = TestBed.createComponent(SessionVoteComponent);
      fixture.detectChanges();
      await flushComponentAfterStable(fixture, 50);

      const inst = fixture.componentInstance;
      inst.activeChannel.set(channel);
      inst.personalResultLoaded.set(true);
      inst.personalScore.set(42);
      inst.personalRank.set(2);
      inst.feedbackSubmitted.set(true);
      inst.sessionSettings.update((current) => ({ ...current, hostEnded: true }));
      inst.status.set('FINISHED');
      fixture.detectChanges();

      expect(inst.showPrimaryLiveView()).toBe(true);
      expect(fixture.nativeElement.querySelector('.vote-finished-page')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.session-channel-card--qa')).toBeNull();
      expect(
        fixture.nativeElement.querySelector('.session-channel-card--quick-feedback'),
      ).toBeNull();
      expect(fixture.nativeElement.querySelector('app-feedback-vote')).toBeNull();
      fixture.destroy();
    },
  );

  it('zeigt im Ergebnis der letzten Frage bereits den finalen Score-Titel', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const inst = fixture.componentInstance;

    inst.status.set('RESULTS');
    inst.participantTeam.set({ teamName: 'Rot' } as never);
    inst.teamLeaderboard.set([
      {
        rank: 1,
        teamName: 'Rot',
        teamColor: '#1E88E5',
        totalScore: 240,
        memberCount: 3,
        averageScore: 80,
      },
    ]);
    inst.currentQuestion.set({
      id: 'q1',
      text: 'Frage',
      type: 'SINGLE_CHOICE',
      order: 2,
      totalQuestions: 3,
      answers: [],
      totalVotes: 3,
    } as never);

    expect(inst.teamRewardTitle()).toBe('Endpunktzahl');
    expect(inst.teamRewardEyebrow()).toBeNull();
    fixture.destroy();
  });

  it('übernimmt bei ACTIVE → RESULTS die aufgelösten Antworten (isCorrect), statt die Student-Liste zu behalten', async () => {
    const qid = '7ed3cc25-3179-4a91-9dc3-acc00971fb46';
    const studentQ = {
      id: qid,
      text: 'Test?',
      type: 'SINGLE_CHOICE' as const,
      timer: 60,
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'Ja' },
        { id: 'a2', text: 'Nein' },
      ],
      activeAt: MOCK_SERVER_TIME,
      participantCount: 2,
      totalVotes: 1,
      currentRound: 1,
    };
    const revealedQ = {
      id: qid,
      text: 'Test?',
      type: 'SINGLE_CHOICE' as const,
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'Ja', isCorrect: true, voteCount: 1, votePercentage: 100 },
        { id: 'a2', text: 'Nein', isCorrect: false, voteCount: 0, votePercentage: 0 },
      ],
      totalVotes: 1,
    };

    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue(studentQ);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.currentQuestion()).not.toBeNull();
      },
      { timeout: 3000, interval: 10 },
    );

    const inst = fixture.componentInstance;
    const firstAfterActive = (
      inst.currentQuestion() as { answers?: Array<{ isCorrect?: boolean }> } | null
    )?.answers?.[0];
    expect(firstAfterActive?.isCorrect).toBeUndefined();

    inst.selectedAnswerIds.set(new Set(['a2']));
    inst.voteSent.set(true);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-answer__own')).toBeNull();

    currentQuestionQueryMock.mockResolvedValue(revealedQ);
    inst.status.set('RESULTS');
    await (inst as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    fixture.detectChanges();

    const firstAfterResults = (
      inst.currentQuestion() as { answers?: Array<{ isCorrect: boolean }> } | null
    )?.answers?.[0] as { isCorrect: boolean };
    expect(firstAfterResults.isCorrect).toBe(true);
    const correctAnswer = host.querySelector('.vote-answer--correct');
    const submittedAnswer = host.querySelector('.vote-answer--wrong');
    const label = submittedAnswer?.querySelector('.vote-answer__own');
    expect(correctAnswer).not.toBeNull();
    expect(correctAnswer?.querySelector('.vote-answer__own')).toBeNull();
    expect(label?.textContent?.trim()).toBe('Deine Antwort');
    expect(submittedAnswer?.getAttribute('aria-describedby')).toBe(label?.id);
    fixture.destroy();
  });

  it.each([
    { sent: true, expectedChoices: ['A: Eins', 'C: Drei'] },
    { sent: false, expectedChoices: [] },
  ])(
    'markiert nach Neuladen nur abgegebene Multiple-Choice-Optionen (sent=$sent)',
    async ({ sent, expectedChoices }) => {
      const questionId = '7ed3cc25-3179-4a91-9dc3-acc00971fb46';
      localStorage.setItem(
        `arsnova-vote-response-ABC123-11111111-1111-4111-8111-111111111111-${questionId}-1`,
        JSON.stringify({ answerIds: ['a1', 'a3'], sent, updatedAt: MOCK_SERVER_TIME }),
      );
      getInfoQueryMock.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        serverTime: MOCK_SERVER_TIME,
        code: 'ABC123',
        type: 'QUIZ',
        status: 'RESULTS',
        quizName: 'Q',
        title: null,
        participantCount: 2,
        preset: 'SERIOUS',
      });
      currentQuestionQueryMock.mockResolvedValue({
        id: questionId,
        text: 'Welche Zahlen sind ungerade?',
        type: 'MULTIPLE_CHOICE',
        order: 0,
        totalQuestions: 1,
        answers: [
          { id: 'a1', text: 'Eins', isCorrect: true, voteCount: 1, votePercentage: 100 },
          { id: 'a2', text: 'Zwei', isCorrect: false, voteCount: 0, votePercentage: 0 },
          { id: 'a3', text: 'Drei', isCorrect: true, voteCount: 1, votePercentage: 100 },
          { id: 'a4', text: 'Fünf', isCorrect: true, voteCount: 0, votePercentage: 0 },
        ],
        totalVotes: 1,
      });
      const fixture = TestBed.createComponent(SessionVoteComponent);
      fixture.detectChanges();
      await flushComponentAfterStable(fixture, 50);
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelectorAll('.vote-answer')).toHaveLength(4);
      const labels = Array.from(host.querySelectorAll('.vote-answer__own'));
      expect(labels.map((label) => label.closest('button')?.getAttribute('aria-label'))).toEqual(
        expectedChoices,
      );
      for (const label of labels) {
        expect(label.closest('button')?.classList.contains('vote-answer--correct')).toBe(true);
        expect(label.closest('button')?.getAttribute('aria-describedby')).toBe(label.id);
      }
      fixture.destroy();
    },
  );

  it('markiert Umfrage-Antworten in der Ergebnisansicht nicht als falsch', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      text: 'Wie fandest du das?',
      type: 'SURVEY',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'Gut', isCorrect: false, voteCount: 1, votePercentage: 100 },
        { id: 'a2', text: 'Nicht so gut', isCorrect: false, voteCount: 0, votePercentage: 0 },
      ],
      totalVotes: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.selectedAnswerIds.set(new Set(['a1']));
    component.voteSent.set(true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.vote-answer--result-selected')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.vote-answer--wrong')).toBeNull();
    expect(fixture.nativeElement.querySelector('.vote-answer__icon--wrong')).toBeNull();
    expect(fixture.nativeElement.querySelector('.vote-answer__icon--correct')).toBeNull();
    expect(fixture.nativeElement.querySelector('.vote-motivation')).toBeNull();
    fixture.destroy();
  });

  it('stellt eigene Umfrage-Antworten aus lokalem Speicher in RESULTS wieder her', async () => {
    const questionId = '7ed3cc25-3179-4a91-9dc3-acc00971fb46';
    localStorage.setItem(
      `arsnova-vote-response-ABC123-11111111-1111-4111-8111-111111111111-${questionId}-1`,
      JSON.stringify({
        answerIds: ['a1'],
        sent: true,
        updatedAt: '2026-04-23T06:00:00.000Z',
      }),
    );
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: questionId,
      text: 'Wie fandest du das?',
      type: 'SURVEY',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'Gut', isCorrect: false, voteCount: 1, votePercentage: 100 },
        { id: 'a2', text: 'Nicht so gut', isCorrect: false, voteCount: 0, votePercentage: 0 },
      ],
      totalVotes: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    expect(fixture.componentInstance.voteSent()).toBe(true);
    expect(fixture.nativeElement.querySelector('.vote-answer--result-selected')).not.toBeNull();
    fixture.destroy();
  });

  it('lädt in RESULTS keine persönliche Scorecard für Umfrage-Fragen', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      text: 'Wie fandest du das?',
      type: 'SURVEY',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'Gut', isCorrect: false, voteCount: 1, votePercentage: 100 },
        { id: 'a2', text: 'Nicht so gut', isCorrect: false, voteCount: 0, votePercentage: 0 },
      ],
      totalVotes: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const loadScorecardSpy = vi.spyOn(component, 'loadScorecard');
    component.scorecard.set({
      questionOrder: 1,
      totalQuestions: 3,
      currentRank: 2,
      totalScore: 120,
      wasCorrect: true,
      streakCount: 1,
      rankChange: 0,
    } as never);

    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    expect(loadScorecardSpy).not.toHaveBeenCalled();
    expect(component.scorecard()).toBeNull();
    expect(fixture.nativeElement.querySelector('.vote-scorecard')).toBeNull();
    fixture.destroy();
  });

  it('fragt bei direktem Scorecard-Laden keine unbewerteten Fragetypen ab', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.participantId.set('11111111-1111-4111-8111-111111111111');
    component.currentQuestion.set({
      id: 'survey-direct-scorecard-guard',
      text: 'Wie fandest du das?',
      type: 'SURVEY',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      totalVotes: 0,
    } as never);

    await component.loadScorecard(0);

    expect(getPersonalScorecardQueryMock).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('sendet SHORT_TEXT-Antworten als freie Textabgabe', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'short-text-question',
      text: 'Welche Stadt ist die Hauptstadt von Frankreich?',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      currentRound: 1,
      shortTextMaxLength: 80,
      shortTextCaseSensitive: false,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.onTextVoteInput(' Paris ');
    await component.submitVote();

    expect(voteSubmitMutateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        questionId: 'short-text-question',
        freeText: 'Paris',
        answerIds: undefined,
      }),
    );
    fixture.destroy();
  });

  it('erklärt den gesperrten Sende-Button bis zur Selbsteinschätzung und sendet diese mit', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'confidence-sc-question',
      text: 'Welche Antwort ist richtig?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A', isCorrect: true },
        { id: 'a2', text: 'B', isCorrect: false },
      ],
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
      confidenceEnabled: true,
      confidenceLabelLow: 'Geraten',
      confidenceLabelHigh: 'Sehr sicher',
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const submit = host.querySelector<HTMLButtonElement>('#vote-submit')!;
    const hint = () => host.querySelector('#vote-confidence-submit-hint');
    expect(host.querySelector('.vote-confidence')).toBeNull();
    expect(hint()).toBeNull();
    expect(submit.disabled).toBe(true);

    component.toggleAnswer('a1');
    fixture.detectChanges();

    expect(host.querySelector('.vote-confidence')).not.toBeNull();
    expect(hint()?.textContent?.trim()).toBe(
      'Gib an, wie sicher du dir bist, bevor du deine Antwort absendest.',
    );
    expect(hint()?.closest('[role="status"]')).not.toBeNull();
    expect(submit.getAttribute('aria-describedby')).toBe(hint()?.id);
    expect(submit.disabled).toBe(true);

    component.voteClosed.set(true);
    fixture.detectChanges();
    expect(hint()).toBeNull();
    expect(submit.disabled).toBe(true);
    component.voteClosed.set(false);
    fixture.detectChanges();

    component.selectConfidence(4);
    expect(hint()).toBeNull();
    expect(submit.hasAttribute('aria-describedby')).toBe(false);
    expect(submit.disabled).toBe(false);

    await component.submitVote();

    expect(voteSubmitMutateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        questionId: 'confidence-sc-question',
        answerIds: ['a1'],
        confidenceValue: 4,
      }),
    );
    fixture.destroy();
  });

  it('zeigt Pole-Labels in der Selbsteinschätzungs-Zusammenfassung nur bei 1 und 5', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'confidence-summary-question',
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A', isCorrect: true },
        { id: 'a2', text: 'B', isCorrect: false },
      ],
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
      confidenceEnabled: true,
      confidenceLabelLow: 'Geraten',
      confidenceLabelHigh: 'Sehr sicher',
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.toggleAnswer('a1');
    fixture.detectChanges();
    component.selectConfidence(1);
    expect(component.confidenceResultSummary()).toBe('1 – Geraten');

    component.selectConfidence(2);
    expect(component.confidenceResultSummary()).toBe('2');

    component.selectConfidence(3);
    expect(component.confidenceResultSummary()).toBe('3');

    component.selectConfidence(4);
    expect(component.confidenceResultSummary()).toBe('4');

    component.selectConfidence(5);
    expect(component.confidenceResultSummary()).toBe('5 – Sehr sicher');

    fixture.destroy();
  });

  it('sperrt den Vote-Client nach serverseitig abgelehntem Timeout-Vote', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'single-choice-timeout',
      text: 'Welche Antwort ist richtig?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A', isCorrect: true },
        { id: 'a2', text: 'B', isCorrect: false },
      ],
      activeAt: new Date().toISOString(),
      timer: 10,
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
    });
    voteSubmitMutateMock.mockRejectedValueOnce(
      new Error('BAD_REQUEST: Die Zeit für diese Frage ist abgelaufen.'),
    );

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.toggleAnswer('a1');
    fixture.detectChanges();

    await component.submitVote();
    fixture.detectChanges();

    expect(voteSubmitMutateMock).toHaveBeenCalledTimes(1);
    expect(component.voteSent()).toBe(false);
    expect(component.voteClosed()).toBe(true);
    expect(component.voteSubmitDisabled()).toBe(true);
    expect(component.voteError()).toContain('Die Zeit für diese Frage ist abgelaufen');

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector<HTMLButtonElement>('#vote-option-0')?.disabled).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('#vote-submit')?.disabled).toBe(true);

    component.debounced.set(false);
    component.toggleAnswer('a2');
    await component.submitVote();

    expect(component.selectedAnswerIds()).toEqual(new Set(['a1']));
    expect(voteSubmitMutateMock).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });

  it('sendet einen bereits ausgeloesten Submit trotz lokal gerade abgelaufenem Countdown an den Server', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'single-choice-late-click',
      text: 'Welche Antwort ist richtig?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A', isCorrect: true },
        { id: 'a2', text: 'B', isCorrect: false },
      ],
      activeAt: new Date().toISOString(),
      timer: 10,
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.toggleAnswer('a1');
    component.countdownSeconds.set(0);
    component.voteClosed.set(false);
    fixture.detectChanges();

    expect(component.timerExpired()).toBe(true);
    expect(component.voteSubmitDisabled()).toBe(true);

    await component.submitVote();

    expect(voteSubmitMutateMock).toHaveBeenCalledTimes(1);
    expect(voteSubmitMutateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        answerIds: ['a1'],
        questionId: 'single-choice-late-click',
      }),
    );
    fixture.destroy();
  });

  it('kuendigt nach Absenden die Bestaetigung an und setzt den Fokus darauf', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'single-choice-sent-a11y',
      text: 'Welche Antwort ist richtig?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A', isCorrect: true },
        { id: 'a2', text: 'B', isCorrect: false },
      ],
      activeAt: new Date().toISOString(),
      timer: 30,
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
    });
    voteSubmitMutateMock.mockResolvedValue({ ok: true });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.toggleAnswer('a1');
    fixture.detectChanges();

    const submitButton = fixture.nativeElement.querySelector('#vote-submit') as HTMLButtonElement;
    submitButton.focus();
    expect(document.activeElement).toBe(submitButton);

    await component.submitVote();
    fixture.detectChanges();

    const sent = fixture.nativeElement.querySelector('#vote-sent') as HTMLElement;
    expect(sent).not.toBeNull();
    expect(sent.getAttribute('role')).toBe('status');
    expect(sent.getAttribute('aria-live')).toBe('polite');
    expect(sent.getAttribute('aria-atomic')).toBe('true');
    expect(sent.textContent).toContain('Antwort gesendet');
    expect(document.activeElement).toBe(sent);
    expect(fixture.nativeElement.querySelector('#vote-submit')).toBeNull();

    fixture.destroy();
  });

  it('fokussiert bei Submit-Fehler die Fehlermeldung und nicht die Erfolgsbestaetigung', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'single-choice-submit-error-a11y',
      text: 'Welche Antwort ist richtig?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A', isCorrect: true },
        { id: 'a2', text: 'B', isCorrect: false },
      ],
      activeAt: new Date().toISOString(),
      timer: 30,
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
    });
    voteSubmitMutateMock.mockRejectedValueOnce(new Error('Netzwerkfehler'));

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const scrollRoot = document.createElement('div');
    scrollRoot.className = 'app-main';
    Object.defineProperty(scrollRoot, 'scrollTop', {
      configurable: true,
      writable: true,
      value: 640,
    });
    const scrollToSpy = vi.fn();
    scrollRoot.scrollTo = scrollToSpy as unknown as typeof scrollRoot.scrollTo;
    document.body.append(scrollRoot);
    scrollRoot.append(fixture.nativeElement);

    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.toggleAnswer('a1');
    fixture.detectChanges();

    const submitButton = fixture.nativeElement.querySelector('#vote-submit') as HTMLButtonElement;
    submitButton.focus();

    const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect;
    const getBoundingClientRectSpy = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        if (this.id === 'vote-error') {
          return {
            x: 0,
            y: -220,
            top: -220,
            bottom: -140,
            left: 0,
            right: 360,
            width: 360,
            height: 80,
            toJSON: () => ({}),
          } as DOMRect;
        }
        if (this === scrollRoot) {
          return {
            x: 0,
            y: 0,
            top: 0,
            bottom: 700,
            left: 0,
            right: 390,
            width: 390,
            height: 700,
            toJSON: () => ({}),
          } as DOMRect;
        }
        return originalGetBoundingClientRect.call(this);
      });

    await component.submitVote();
    fixture.detectChanges();

    expect(component.voteSent()).toBe(false);
    expect(fixture.nativeElement.querySelector('#vote-sent')).toBeNull();
    const error = fixture.nativeElement.querySelector('#vote-error') as HTMLElement;
    expect(error).not.toBeNull();
    expect(error.getAttribute('role')).toBe('alert');
    expect(error.textContent).toContain('Netzwerkfehler');
    expect(document.activeElement).toBe(error);
    expect(fixture.nativeElement.querySelector('#vote-submit')).not.toBeNull();
    expect(scrollToSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        top: expect.any(Number),
        behavior: expect.stringMatching(/^(auto|smooth)$/),
      }),
    );
    const scrollArg = scrollToSpy.mock.calls[0]?.[0] as ScrollToOptions;
    expect(scrollArg.top).toBeGreaterThanOrEqual(0);

    getBoundingClientRectSpy.mockRestore();
    scrollRoot.remove();
    fixture.destroy();
  });

  it('sendet erst beim Click und nicht bereits beim Pointer-Down', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'single-choice-pointer-submit',
      text: 'Welche Antwort ist richtig?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A', isCorrect: true },
        { id: 'a2', text: 'B', isCorrect: false },
      ],
      activeAt: new Date().toISOString(),
      timer: 10,
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.toggleAnswer('a1');
    component.countdownSeconds.set(1);
    fixture.detectChanges();

    const submitButton = fixture.nativeElement.querySelector('#vote-submit') as HTMLButtonElement;
    submitButton.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
    submitButton.dispatchEvent(new Event('pointercancel', { bubbles: true }));
    await Promise.resolve();

    expect(voteSubmitMutateMock).not.toHaveBeenCalled();

    submitButton.click();
    await vi.waitFor(() => expect(voteSubmitMutateMock).toHaveBeenCalledTimes(1));
    expect(voteSubmitMutateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        answerIds: ['a1'],
        questionId: 'single-choice-pointer-submit',
      }),
    );

    fixture.destroy();
  });

  it('steuert Sterne-Radiogruppen mit den Pfeiltasten und verschiebt den Fokus', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const group = document.createElement('div');
    const stars = [1, 2, 3, 4, 5].map((value) => {
      const button = document.createElement('button');
      button.dataset['star'] = String(value);
      group.append(button);
      return button;
    });
    document.body.append(group);
    const preventDefault = vi.fn();

    component.onFeedbackStarKeydown(
      {
        key: 'ArrowRight',
        currentTarget: stars[1],
        preventDefault,
      } as unknown as KeyboardEvent,
      'overall',
      2,
    );

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(component.feedbackOverall()).toBe(3);
    expect(document.activeElement).toBe(stars[2]);

    component.onFeedbackStarKeydown(
      {
        key: 'ArrowRight',
        currentTarget: stars[4],
        preventDefault,
      } as unknown as KeyboardEvent,
      'overall',
      5,
    );

    expect(component.feedbackOverall()).toBe(1);
    expect(document.activeElement).toBe(stars[0]);

    group.remove();
    fixture.destroy();
  });

  it('rendert die Sternebewertung als konsistente Radiogruppen', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.sessionSettings.set({ quizStarted: true, enableSessionFeedback: true });
    component.showSessionEndGate.set(true);
    fixture.detectChanges();

    const groups = fixture.nativeElement.querySelectorAll(
      '.vote-feedback-card__stars[role="radiogroup"]',
    ) as NodeListOf<HTMLElement>;
    const overallRadios = groups[0]?.querySelectorAll(
      '.vote-feedback-card__star[role="radio"]',
    ) as NodeListOf<HTMLButtonElement>;

    expect(groups).toHaveLength(2);
    expect(overallRadios).toHaveLength(5);
    expect(overallRadios[0]?.getAttribute('tabindex')).toBe('0');
    expect(overallRadios[1]?.getAttribute('tabindex')).toBe('-1');
    expect(overallRadios[0]?.getAttribute('aria-checked')).toBe('false');

    overallRadios[2]?.click();
    fixture.detectChanges();

    expect(overallRadios[2]?.getAttribute('aria-checked')).toBe('true');
    expect(overallRadios[2]?.getAttribute('tabindex')).toBe('0');
    fixture.destroy();
  });

  it('ordnet Freitext und Kurzantwort jeweils ein sichtbares Label zu', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionSettings.set({ type: 'QUIZ' });
    component.currentQuestion.set({
      id: 'text-question',
      text: 'Was denkst du?',
      type: 'FREETEXT',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      activeAt: new Date().toISOString(),
      timer: null,
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
      showQuestionTypeIndicators: true,
    });
    fixture.detectChanges();

    const freeText = fixture.nativeElement.querySelector(
      '#vote-freetext-input',
    ) as HTMLTextAreaElement;
    const freeTextLabel = fixture.nativeElement.querySelector(
      'label[for="vote-freetext-input"]',
    ) as HTMLLabelElement;
    expect(freeText).not.toBeNull();
    expect(freeTextLabel.textContent?.trim()).not.toBe('');

    component.currentQuestion.update((question) => ({
      ...question!,
      type: 'SHORT_TEXT',
      maxLength: 80,
    }));
    fixture.detectChanges();

    const shortText = fixture.nativeElement.querySelector(
      '#vote-short-text-input',
    ) as HTMLInputElement;
    const shortTextLabel = fixture.nativeElement.querySelector(
      'label[for="vote-short-text-input"]',
    ) as HTMLLabelElement;
    expect(shortText).not.toBeNull();
    expect(shortTextLabel.textContent?.trim()).not.toBe('');
    expect(shortText.getAttribute('aria-describedby')).toBe('vote-short-text-counter');
    fixture.destroy();
  });

  it('sperrt den Vote-Client nach dem lokalen Late-Submit-Fenster', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'single-choice-local-timeout',
      text: 'Welche Antwort ist richtig?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [
        { id: 'a1', text: 'A', isCorrect: true },
        { id: 'a2', text: 'B', isCorrect: false },
      ],
      activeAt: new Date().toISOString(),
      timer: 10,
      currentRound: 1,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.voteSent.set(false);
    component.voteClosed.set(false);
    vi.useFakeTimers();
    try {
      (
        component as unknown as {
          scheduleLateSubmitClose(): void;
        }
      ).scheduleLateSubmitClose();
      vi.advanceTimersByTime(2000);
      expect(component.voteClosed()).toBe(true);
    } finally {
      vi.useRealTimers();
      fixture.destroy();
    }
  });

  it('zaehlt bei normalisierten SHORT_TEXT-Eingaben dieselbe Laenge wie die Validierung', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'short-text-question-counter',
      text: 'Nenne den Fachbegriff.',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      currentRound: 1,
      shortTextMaxLength: 3,
      shortTextCaseSensitive: false,
      shortTextTrimWhitespace: true,
      shortTextNormalizeWhitespace: true,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.onTextVoteInput('  a   b  ');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const counter = host.querySelector('.vote-freetext__counter');
    const input = host.querySelector('.vote-freetext__input--short');

    expect(component.shortTextValidationError()).toBeNull();
    expect(counter?.textContent).toContain('3/3');
    expect(input?.getAttribute('maxlength')).toBeNull();
    fixture.destroy();
  });

  async function shortTextVote(mode: 'exact' | 'exact_ignore_end_punctuation', maxLength: number) {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '81c3cae4-1b78-43c5-896d-fc8145797f21',
      text: 'Nenne den Fachbegriff.',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      currentRound: 1,
      shortTextMaxLength: maxLength,
      shortTextEvaluationMode: mode,
      shortTextCaseSensitive: false,
      shortTextTrimWhitespace: false,
      shortTextNormalizeWhitespace: false,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    return fixture;
  }

  it.each([
    { name: '500 Buchstaben', raw: 'A'.repeat(500) + '.', expected: 'A'.repeat(500) },
    { name: 'Großschreibung und Leerzeichen', raw: ' Äb  Cd.! ', expected: ' Äb  Cd ' },
  ])(
    'sendet die angezeigte Kurzantwort durch das Abgabeschema ($name)',
    async ({ raw, expected }) => {
      const fixture = await shortTextVote('exact_ignore_end_punctuation', 500);
      const component = fixture.componentInstance;
      component.onTextVoteInput(raw);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('.vote-freetext__counter')?.textContent).toContain(
        expected.length + '/500',
      );
      expect(component.voteSubmitDisabled()).toBe(false);
      await component.submitVote();
      expect(voteSubmitMutateMock).toHaveBeenCalledOnce();
      const [submission] = voteSubmitMutateMock.mock.calls[0]!;
      expect(SubmitVoteInputSchema.parse(submission).freeText).toBe(expected);
      fixture.destroy();
    },
  );

  it('sperrt die Abgabe bei 501 inhaltlichen Zeichen auch ohne Endzeichen', async () => {
    const fixture = await shortTextVote('exact_ignore_end_punctuation', 500);
    const component = fixture.componentInstance;
    component.onTextVoteInput('A'.repeat(501));
    fixture.detectChanges();
    expect(component.voteSubmitDisabled()).toBe(true);
    await component.submitVote();
    expect(voteSubmitMutateMock).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it.each(['exact', 'exact_ignore_end_punctuation'] as const)(
    'achtet beim Längenlimit auf die Kurzantwort-Regel %s',
    async (mode) => {
      const fixture = await shortTextVote(mode, 3);
      const input = (fixture.nativeElement as HTMLElement).querySelector(
        '.vote-freetext__input--short',
      );

      const component = fixture.componentInstance;
      component.onTextVoteInput('Rom.');
      if (mode === 'exact') {
        expect(input?.getAttribute('maxlength')).toBe('3');
        expect(component.shortTextValidationError()).not.toBeNull();
      } else {
        expect(input?.getAttribute('maxlength')).toBeNull();
        expect(component.shortTextNormalizedValue()).toBe('Rom');
        expect(component.shortTextValidationError()).toBeNull();
        expect(component.voteAnswerReady()).toBe(true);
        component.onTextVoteInput('!?');
        expect(component.voteAnswerReady()).toBe(false);
        expect(component.voteSubmitDisabled()).toBe(true);
      }
      fixture.destroy();
    },
  );

  it('zeigt in RESULTS bei SHORT_TEXT die Musterlösungen statt Antwort-Buttons', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'short-text-results',
      text: 'Welche Stadt ist die Hauptstadt von Frankreich?',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [{ id: 's1', text: 'Paris', isCorrect: true, voteCount: 1, votePercentage: 100 }],
      totalVotes: 1,
      shortTextMaxLength: 80,
      shortTextCaseSensitive: false,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const loadScorecardSpy = vi
      .spyOn(fixture.componentInstance, 'loadScorecard')
      .mockResolvedValue(undefined);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.voteSent.set(true);
    component.freeTextValue.set('Paris');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(loadScorecardSpy).toHaveBeenCalled();
    expect(host.querySelector('.vote-freetext__solutions')).not.toBeNull();
    expect(host.querySelector('.vote-answer')).toBeNull();
    expect(host.textContent).toContain('Paris');
    expect(host.textContent).toContain('Musterlösungen');
    fixture.destroy();
  });

  it('bewertet nicht angenommene SHORT_TEXT-Eingaben in RESULTS nicht lokal', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'PLAYFUL',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'short-text-results-missed',
      text: 'Wie lautet die Kreiszahl?',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [{ id: 's1', text: '3,14', isCorrect: true, voteCount: 1, votePercentage: 100 }],
      totalVotes: 1,
      shortTextMaxLength: 80,
      shortTextCaseSensitive: false,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    vi.spyOn(fixture.componentInstance, 'loadScorecard').mockResolvedValue(undefined);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.voteSent.set(false);
    component.freeTextValue.set('3,14');
    component.timeoutMessage.set('Knapp verpasst – nächste Runde! ⏱️');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Knapp verpasst – nächste Runde! ⏱️');
    expect(host.textContent).not.toContain('Diese Runde ohne Text');
    expect(host.textContent?.match(/Knapp verpasst – nächste Runde! ⏱️/g)).toHaveLength(1);
    expect(host.querySelector('.vote-timeout')).toBeNull();
    expect(host.querySelector('#vote-result-message')?.textContent).toContain(
      'Knapp verpasst – nächste Runde!',
    );
    expect(host.textContent).toContain('Musterlösungen');
    expect(host.textContent).not.toContain('Du sagst:');
    expect(host.textContent).not.toContain('Voll gewertet');
    expect(host.querySelector('.vote-freetext__own--correct')).toBeNull();
    fixture.destroy();
  });

  it('markiert teilbewertete SHORT_TEXT-Antworten in RESULTS sichtbar', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'short-text-results-partial',
      text: 'Welche Stadt ist die Hauptstadt von Frankreich?',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [{ id: 's1', text: 'Paris', isCorrect: true, voteCount: 1, votePercentage: 100 }],
      totalVotes: 1,
      shortTextMaxLength: 80,
      shortTextCaseSensitive: false,
      shortTextEvaluationMode: 'levenshtein',
      shortTextToleranceLevel: 'medium',
      shortTextAllowPartialCredit: true,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    vi.spyOn(fixture.componentInstance, 'loadScorecard').mockResolvedValue(undefined);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.voteSent.set(true);
    component.freeTextValue.set('Pari');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-freetext__own--partial')).not.toBeNull();
    expect(host.textContent).toContain('Teilweise gewertet');
    expect(host.textContent).toContain('Gewertet als Musterlösung »Paris«.');
    expect(host.textContent).toContain(
      'Ein fehlendes oder zusätzliches Zeichen lag noch innerhalb der Toleranz.',
    );
    fixture.destroy();
  });

  it('blockiert numerische SHORT_TEXT-Eingaben mit ungueltigem Format bereits im Client', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'short-text-numeric-invalid',
      text: 'Wie groß ist die Beschleunigung?',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [{ id: 's1', text: '9.81', isCorrect: true, voteCount: 0, votePercentage: 0 }],
      currentRound: 1,
      shortTextEvaluationKind: 'numeric',
      shortTextMaxLength: 20,
      numericInputKind: 'decimal',
      numericToleranceMode: 'absolute',
      numericAbsoluteTolerance: 0.1,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.onTextVoteInput('neun komma acht');
    fixture.detectChanges();

    expect(component.shortTextValidationError()).toContain('Zahl im vorgegebenen Format');

    await component.submitVote();

    expect(voteSubmitMutateMock).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('blockiert NUMERIC_ESTIMATE-Dezimalwerte wenn Ganzzahl konfiguriert ist', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'numeric-estimate-integer',
      text: 'Wie viele Personen sind im Raum?',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      activeAt: MOCK_SERVER_TIME,
      currentRound: 1,
      numericInputType: 'INTEGER',
      numericDecimalPlaces: null,
      numericMin: 0,
      numericMax: 100,
      numericTwoRounds: false,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    const input = await findNumericEstimateInput(fixture);
    expect(input?.type).toBe('text');
    expect(input?.getAttribute('inputmode')).toBe('numeric');
    expect(input?.getAttribute('aria-invalid')).toBeNull();
    expect(input?.getAttribute('aria-describedby')).toBe(
      'vote-numeric-format-hint vote-numeric-range-hint',
    );
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Ganzzahl');
    expect(host.textContent).toContain('Gib eine Zahl ohne Nachkommastellen ein');
    expect(host.textContent).toContain('Erlaubte Eingabe: 0 bis 100');

    component.numericInputValue.set('3.14');
    fixture.detectChanges();

    expect(component.numericValidationError()).toContain('ganze Zahl');
    expect(component.voteSubmitDisabled()).toBe(true);
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    expect(input?.getAttribute('aria-describedby')).toBe(
      'vote-numeric-format-hint vote-numeric-range-hint vote-numeric-input-error',
    );

    const error = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '#vote-numeric-input-error',
    );
    expect(error?.textContent).toContain('ganze Zahl');

    await component.submitVote();

    expect(voteSubmitMutateMock).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('blockiert NUMERIC_ESTIMATE-Werte mit zu vielen Nachkommastellen lokal', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'numeric-estimate-decimal',
      text: 'Wie groß ist die Strecke?',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      activeAt: MOCK_SERVER_TIME,
      currentRound: 1,
      numericInputType: 'DECIMAL',
      numericDecimalPlaces: 2,
      numericMin: null,
      numericMax: null,
      numericTwoRounds: false,
      totalVotes: 0,
      participantCount: 2,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    const input = await findNumericEstimateInput(fixture);
    expect(input?.type).toBe('text');
    expect(input?.getAttribute('inputmode')).toBe('decimal');
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Dezimalzahl');
    expect(host.textContent).toContain('Komma oder Punkt möglich, maximal 2 Nachkommastellen');
    input!.value = '3,14';
    input!.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(component.numericInputValue()).toBe('3,14');
    expect(component.numericParsedValue()).toBe(3.14);

    component.numericInputValue.set('1.000,5');
    fixture.detectChanges();

    expect(component.numericParsedValue()).toBeNull();
    expect(component.numericValidationError()).toContain('gültige Zahl');
    expect(component.numericValidationError()).not.toContain('Nachkommastellen');

    component.numericInputValue.set('3,141');
    fixture.detectChanges();

    expect(component.numericValidationError()).toContain('Maximal 2 Nachkommastellen');

    await component.submitVote();

    expect(voteSubmitMutateMock).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('zeigt bei NUMERIC_ESTIMATE-Ergebnissen Referenz, akzeptierten Wert und Rundenvergleich', async () => {
    const participantId = '11111111-1111-4111-8111-111111111111';
    localStorage.setItem(
      `arsnova-vote-response-ABC123-${participantId}-french-revolution-1`,
      JSON.stringify({ numericValue: 1750, sent: true, updatedAt: MOCK_SERVER_TIME }),
    );
    localStorage.setItem(
      `arsnova-vote-response-ABC123-${participantId}-french-revolution-2`,
      JSON.stringify({ numericValue: 1789, sent: true, updatedAt: MOCK_SERVER_TIME }),
    );
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 20,
      teamMode: false,
      enableRewardEffects: true,
      enableMotivationMessages: true,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'french-revolution',
      text: 'In welchem Jahr begann die Französische Revolution?',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      activeAt: MOCK_SERVER_TIME,
      currentRound: 2,
      numericInputType: 'INTEGER',
      numericDecimalPlaces: null,
      numericMin: 1600,
      numericMax: 2000,
      numericTwoRounds: true,
      numericToleranceMode: 'ABSOLUTE_INTERVAL',
      numericReferenceValue: 1789,
      numericTolerancePercent: null,
      numericIntervalLeft: 1788.5,
      numericIntervalRight: 1789.5,
      totalVotes: 20,
      participantCount: 20,
    });
    getPersonalScorecardQueryMock.mockResolvedValueOnce({
      questionOrder: 1,
      totalQuestions: 1,
      wasCorrect: true,
      questionScore: 100,
      baseScore: 100,
      streakCount: 1,
      streakMultiplier: 1,
      currentRank: 3,
      previousRank: null,
      rankChange: 0,
      totalScore: 100,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.voteSent.set(true);
    component.numericInputValue.set('1789');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Deine Antwort: 1789');
    expect(host.textContent).toContain('Im Toleranzband');
    expect(host.textContent).toContain('Referenzwert: 1789');
    expect(host.textContent).toContain('Akzeptierter Wert: 1789');
    expect(host.textContent).toContain('Genau am Referenzwert');
    expect(host.textContent).toContain('39 näher am Referenzwert als in Runde 1');
    expect(getPersonalScorecardQueryMock).toHaveBeenCalledWith({
      code: 'ABC123',
      participantId,
      questionIndex: 0,
      round: 2,
    });
    expect(host.textContent).toContain('100');
    expect(host.textContent).toContain('Punkte');
    expect(host.textContent).toContain('Gesamt');
    expect(component.showRewardEffect()).toBe(true);
    expect(component.motivationMessage()).toBe('Volltreffer: genau am Referenzwert.');
    fixture.destroy();
  });

  it('zeigt bei einrundigen NUMERIC_ESTIMATE-Ergebnissen keinen Rundenvergleich', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 20,
      teamMode: false,
      enableRewardEffects: false,
      enableMotivationMessages: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'single-round-estimate',
      text: 'In welchem Jahr begann die Französische Revolution?',
      type: 'NUMERIC_ESTIMATE',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      activeAt: MOCK_SERVER_TIME,
      currentRound: 1,
      numericInputType: 'INTEGER',
      numericDecimalPlaces: null,
      numericMin: 1500,
      numericMax: 2000,
      numericTwoRounds: false,
      numericToleranceMode: 'ABSOLUTE_INTERVAL',
      numericReferenceValue: 1789,
      numericTolerancePercent: null,
      numericIntervalLeft: 1700,
      numericIntervalRight: 1900,
      totalVotes: 20,
      participantCount: 20,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.voteSent.set(true);
    component.numericInputValue.set('1789');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Deine Antwort: 1789');
    expect(host.textContent).toContain('Referenzwert: 1789');
    expect(component.numericResultRoundComparisonLabel()).toBeNull();
    expect(host.textContent).not.toContain('Genauso nah am Referenzwert wie in Runde 1');
    expect(host.textContent).not.toContain('Runde 1');
    fixture.destroy();
  });

  it('zeigt bei numerischen SHORT_TEXT-Ergebnissen Teilpunkte fuer fehlende Pflicht-Einheiten', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      teamMode: false,
      enableRewardEffects: false,
      preset: 'SERIOUS',
      enableEmojiReactions: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'short-text-numeric-unit-results',
      text: 'Wie lang ist die Strecke?',
      type: 'SHORT_TEXT',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [{ id: 's1', text: '2 m', isCorrect: true, voteCount: 1, votePercentage: 100 }],
      totalVotes: 1,
      shortTextEvaluationKind: 'numeric_unit',
      shortTextMaxLength: 20,
      numericInputKind: 'decimal',
      numericToleranceMode: 'exact',
      numericUnitFamily: 'length',
      numericRequireUnit: true,
      numericAcceptEquivalentUnits: true,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    vi.spyOn(fixture.componentInstance, 'loadScorecard').mockResolvedValue(undefined);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.voteSent.set(true);
    component.freeTextValue.set('2');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-freetext__own--partial')).not.toBeNull();
    expect(host.textContent).toContain('Teilweise gewertet');
    expect(host.textContent).toContain('Gewertet als Musterlösung »2 m«.');
    expect(host.textContent).toContain('die verlangte Einheit fehlte');
    fixture.destroy();
  });

  it.each([false, true])(
    'erneuert die eigene Teamzuordnung für ein Folgequiz mit bisherigem Teammodus %s',
    async (teamMode) => {
      getInfoQueryMock.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        serverTime: MOCK_SERVER_TIME,
        code: 'ABC123',
        type: 'QUIZ',
        status: 'LOBBY',
        quizName: 'Altes Quiz',
        enableRewardEffects: true,
        teamMode,
        teamNames: teamMode ? ['Nord', 'Süd'] : [],
      });
      const fixture = TestBed.createComponent(SessionVoteComponent);
      const component = fixture.componentInstance;
      fixture.detectChanges();
      await flushComponentAfterStable(fixture, 50);
      expect(component.sessionSettings().teamMode).toBe(teamMode);
      component.status.set('FINISHED');
      getInfoForReconnectQueryMock.mockResolvedValue({
        quizName: 'Folgequiz',
        enableRewardEffects: false,
        teamMode: true,
        teamNames: ['Rot', 'Gelb'],
        teamCount: 2,
        teamAssignment: 'MANUAL',
      });
      getTeamsQueryMock.mockResolvedValue({
        teams: [{ id: 'rot', name: 'Rot', memberCount: 1 }],
      });
      const observer = statusChangedSubscribeMock.mock.calls.at(-1)?.[1];
      observer.onData({ status: 'LOBBY', currentQuestion: null });
      await vi.waitUntil(() => component.sessionTeams()[0]?.name === 'Rot');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.vote-lobby__quiz')?.textContent).toContain(
        'Folgequiz',
      );
      expect(component.sessionSettings().enableRewardEffects).toBe(false);
      expect(component.sessionSettings().teamAssignment).toBe('MANUAL');
      expect(component.playerTeamName()).toBe('Rot');
      component.status.set('FINISHED');
      getInfoForReconnectQueryMock.mockResolvedValue({
        quizName: 'Einzelquiz',
        teamMode: false,
        teamNames: [],
      });
      observer.onData({ status: 'LOBBY', currentQuestion: null });
      await vi.waitUntil(() => component.sessionSettings().teamMode === false);
      expect(component.liveHeading()).toBe('Einzelquiz');
      expect(component.playerTeamName()).toBeNull();
      expect(component.sessionTeams()).toEqual([]);
      fixture.destroy();
    },
  );

  it('ignoriert verspätete Teamprofile beim Wechsel von B nach C', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    let resolve!: (value: unknown) => void;
    component.sessionSettings.set({ teamMode: true, quizRunId: 'A', quizRunSequence: 1 });
    getInfoForReconnectQueryMock
      .mockReturnValueOnce(
        new Promise((done) => {
          resolve = done;
        }),
      )
      .mockResolvedValueOnce({ quizRunId: 'C', quizName: 'C', teamMode: false, teamNames: [] });
    (component as unknown as { ensureStatusSubscription(): void }).ensureStatusSubscription();
    const observer = statusChangedSubscribeMock.mock.calls.at(-1)?.[1];
    observer.onData({ status: 'LOBBY', currentQuestion: null, quizRunId: 'B', quizRunSequence: 2 });
    observer.onData({ status: 'LOBBY', currentQuestion: null, quizRunId: 'C', quizRunSequence: 3 });
    await vi.waitUntil(() => component.sessionSettings().teamMode === false);
    resolve({ quizRunId: 'B', quizName: 'B', teamMode: true, teamNames: ['A', 'B'] });
    await fixture.whenStable();
    expect(component.sessionSettings().teamMode).toBe(false);
    expect(component.liveHeading()).toBe('C');
    expect(component.sessionSettings().teamNames).toEqual([]);
    expect(component.playerTeamName()).toBeNull();
    fixture.destroy();
  });

  it('übernimmt einen Preset-Wechsel auch ohne Phasenwechsel und behält die Antwort', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.sessionSettings.set({ preset: 'PLAYFUL' });
    component.status.set('ACTIVE');
    component.selectedAnswerIds.set(new Set(['a1']));
    (component as unknown as { ensureStatusSubscription(): void }).ensureStatusSubscription();
    const observer = statusChangedSubscribeMock.mock.calls.at(-1)?.[1];
    observer.onData({ status: 'ACTIVE', currentQuestion: 0, currentRound: 1, preset: 'SERIOUS' });
    expect(component.isPlayfulPreset()).toBe(false);
    expect(component.selectedAnswerIds()).toEqual(new Set(['a1']));
    observer.onData({ status: 'ACTIVE', currentQuestion: 0, currentRound: 1, preset: 'PLAYFUL' });
    expect(component.isPlayfulPreset()).toBe(true);
    fixture.destroy();
  });

  it('übernimmt Quizstart und Abschlussbewertung aus dem Live-Status', () => {
    type StatusPayload = {
      status: string;
      currentQuestion: number | null;
      currentRound?: number;
      enableSessionFeedback?: boolean;
    };
    let onStatusChanged: ((data: StatusPayload) => void) | undefined;
    statusChangedSubscribeMock.mockImplementation(
      (_input: unknown, observer: { onData: (data: StatusPayload) => void }) => {
        onStatusChanged = observer.onData;
        return { unsubscribe: vi.fn() };
      },
    );
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.sessionSettings.set({ quizStarted: false });
    (
      component as unknown as {
        ensureStatusSubscription: () => void;
      }
    ).ensureStatusSubscription();

    onStatusChanged?.({
      status: 'QUESTION_OPEN',
      currentQuestion: 0,
      currentRound: 1,
      enableSessionFeedback: true,
    });

    expect(component.sessionFeedbackAvailable()).toBe(true);
    fixture.destroy();
  });

  it('übernimmt das Flag für persönliche Zeit aus dem Live-Status', () => {
    type StatusPayload = {
      status: string;
      currentQuestion: number | null;
      currentRound?: number;
      enableTimerAccommodation?: boolean;
    };
    let onStatusChanged: ((data: StatusPayload) => void) | undefined;
    statusChangedSubscribeMock.mockImplementation(
      (_input: unknown, observer: { onData: (data: StatusPayload) => void }) => {
        onStatusChanged = observer.onData;
        return { unsubscribe: vi.fn() };
      },
    );
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.sessionSettings.set({ type: 'QUIZ', enableTimerAccommodation: true });
    component.timerAccommodation.set('EXTENDED');
    (
      component as unknown as {
        ensureStatusSubscription: () => void;
      }
    ).ensureStatusSubscription();

    onStatusChanged?.({
      status: 'LOBBY',
      currentQuestion: null,
      currentRound: 1,
      enableTimerAccommodation: false,
    });

    expect(component.timerAccommodationEnabled()).toBe(false);
    expect(component.timerAccommodation()).toBe('DEFAULT');
    fixture.destroy();
  });

  it('stellt die gespeicherte persönliche Zeit wieder her, wenn das Quiz sie wieder erlaubt', async () => {
    localStorage.setItem('arsnova-timer-accommodation', 'EXTENDED');
    type StatusPayload = {
      status: string;
      currentQuestion: number | null;
      currentRound?: number;
      enableTimerAccommodation?: boolean;
    };
    let onStatusChanged: ((data: StatusPayload) => void) | undefined;
    statusChangedSubscribeMock.mockImplementation(
      (_input: unknown, observer: { onData: (data: StatusPayload) => void }) => {
        onStatusChanged = observer.onData;
        return { unsubscribe: vi.fn() };
      },
    );
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.participantId.set('11111111-1111-4111-8111-111111111111');
    component.sessionSettings.set({ type: 'QUIZ', enableTimerAccommodation: false });
    component.timerAccommodation.set('DEFAULT');
    (
      component as unknown as {
        ensureStatusSubscription: () => void;
      }
    ).ensureStatusSubscription();

    onStatusChanged?.({
      status: 'LOBBY',
      currentQuestion: null,
      currentRound: 1,
      enableTimerAccommodation: true,
    });

    for (
      let attempt = 0;
      attempt < 10 && setTimerAccommodationMutateMock.mock.calls.length === 0;
      attempt += 1
    ) {
      await flushComponentAfterStable(fixture, 50);
    }

    expect(component.timerAccommodationEnabled()).toBe(true);
    expect(setTimerAccommodationMutateMock).toHaveBeenCalledWith({
      code: 'ABC123',
      participantId: '11111111-1111-4111-8111-111111111111',
      accommodation: 'EXTENDED',
    });
    expect(component.timerAccommodation()).toBe('EXTENDED');
    fixture.destroy();
  });

  it('zeigt nach Session-Ende ohne Bonus oder offenes Feedback den fokussierten Endzustand', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'FINISHED',
      hostEnded: true,
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: true,
      quizStarted: true,
      enableRewardEffects: true,
      preset: 'PLAYFUL',
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    getHasSubmittedFeedbackQueryMock.mockResolvedValue({ submitted: true });
    getPersonalResultQueryMock.mockResolvedValue({
      totalScore: 120,
      rank: 2,
      bonusToken: null,
    });

    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    expect(fixture.componentInstance.showSessionEndGate()).toBe(true);
    expect(productFeedbackClaimInviteMutateMock).toHaveBeenCalled();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.product-feedback-card__actions button')).toBeNull();
    const endHeading = host.querySelector<HTMLElement>('#vote-session-end-anchor');
    expect(endHeading?.textContent).toContain('Session beendet');
    await vi.waitUntil(() => document.activeElement === endHeading, {
      timeout: 1000,
      interval: 10,
    });
    expect(navSpy).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it.each(['success', 'failure'] as const)(
    'T122 hält Einladung und Abgabe von B bei spätem A-%s stabil',
    async (outcome) => {
      const A = '72c82a86-8cd2-4193-98b4-9f2d86c263a0';
      const B = '6359ca88-f334-4baa-b4ea-c7e12b23525e';
      const settings = {
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        serverTime: MOCK_SERVER_TIME,
        code: 'ABC123',
        type: 'QUIZ',
        status: 'FINISHED',
        quizName: 'Test',
        participantCount: 3,
        teamMode: false,
        quizStarted: true,
        enableSessionFeedback: true,
        preset: 'PLAYFUL',
        quizRunId: A,
        quizRunSequence: 1,
      };
      getInfoQueryMock.mockResolvedValue(settings);
      getPersonalResultQueryMock.mockResolvedValue({ totalScore: 10, rank: 3, bonusToken: null });
      getHasSubmittedFeedbackQueryMock.mockResolvedValue({ submitted: false });
      const fixture = TestBed.createComponent(SessionVoteComponent);
      fixture.detectChanges();
      await flushComponentAfterStable(fixture, 80);
      const inst = fixture.componentInstance;
      const methods = inst as unknown as {
        adoptRun(x: { quizRunId: string; quizRunSequence: number }): boolean;
        refreshFeedbackSubmittedForGate(): Promise<void>;
      };
      let finishRead!: (value: { submitted: boolean }) => void;
      let finishWrite!: () => void;
      getHasSubmittedFeedbackQueryMock.mockReturnValueOnce(
        new Promise((resolve) => {
          finishRead = resolve;
        }),
      );
      const read = methods.refreshFeedbackSubmittedForGate();
      submitSessionFeedbackMutateMock.mockReturnValueOnce(
        new Promise((resolve, reject) => {
          finishWrite = () =>
            outcome === 'success' ? resolve({ success: true }) : reject(new Error('A'));
        }),
      );
      inst.feedbackOverall.set(3);
      const oldWrite = inst.submitFeedback();
      expect(inst.feedbackSubmitting()).toBe(true);
      expect(methods.adoptRun({ quizRunId: B, quizRunSequence: 2 })).toBe(true);
      await methods.refreshFeedbackSubmittedForGate();
      fixture.detectChanges();
      expect(inst.feedbackSubmitting()).toBe(false);
      expect(inst.feedbackSubmitted()).toBe(false);
      const action = () =>
        fixture.nativeElement.querySelector(
          '.vote-page__bottom-actions .vote-feedback-card__submit',
        ) as HTMLButtonElement | null;
      expect(action()?.disabled).toBe(true);
      inst.feedbackOverall.set(5);
      fixture.detectChanges();
      let confirm!: () => void;
      submitSessionFeedbackMutateMock.mockReturnValueOnce(
        new Promise((resolve) => {
          confirm = () => resolve({ success: true });
        }),
      );
      action()!.click();
      fixture.detectChanges();
      expect(submitSessionFeedbackMutateMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ quizRunId: B, overallRating: 5 }),
      );
      expect(action()?.disabled).toBe(true);
      finishWrite();
      await oldWrite;
      expect(inst.feedbackSubmitting()).toBe(true);
      expect(inst.feedbackSubmitted()).toBe(false);
      confirm();
      await flushComponentAfterStable(fixture, 40);
      finishRead({ submitted: false });
      await read;
      fixture.detectChanges();
      expect(inst.feedbackSubmitted()).toBe(true);
      expect(inst.feedbackSubmitting()).toBe(false);
      expect(action()).toBeNull();
      fixture.destroy();
    },
  );

  it('zeigt nach FINISHED den Abschluss-Screen mit Feedback, wenn noch keine Bewertung abgegeben wurde', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'FINISHED',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: false,
      quizStarted: true,
      enableSessionFeedback: true,
      preset: 'PLAYFUL',
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    getHasSubmittedFeedbackQueryMock.mockResolvedValue({ submitted: false });
    getPersonalResultQueryMock.mockResolvedValue({
      totalScore: 10,
      rank: 3,
      bonusToken: null,
    });

    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 80);
    fixture.detectChanges();

    const inst = fixture.componentInstance;
    expect(inst.showSessionEndGate()).toBe(false);
    expect(inst.showQuizFinishedWrapUp()).toBe(true);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toMatch(/Kurzes Feedback\?|Deine Meinung zählt/);
    const bottomActions = fixture.nativeElement.querySelector('.vote-page__bottom-actions');
    expect(bottomActions?.textContent).toMatch(/Startseite/);
    expect(bottomActions?.textContent).toMatch(/Absenden!|Bewertung absenden/);
    const feedbackSubmit = fixture.nativeElement.querySelector(
      '.vote-page__bottom-actions .vote-feedback-card__submit',
    );
    expect(feedbackSubmit?.textContent).toMatch(/Absenden!|Bewertung absenden/);
    inst.setFeedbackOverall(5);
    fixture.detectChanges();
    feedbackSubmit.focus();
    submitSessionFeedbackMutateMock.mockRejectedValueOnce(new Error('Netz'));
    await inst.submitFeedback();
    await flushComponentAfterStable(fixture, 40);
    expect(document.activeElement).toBe(feedbackSubmit);
    expect(feedbackSubmit.disabled).toBe(false);
    await inst.submitFeedback();
    await flushComponentAfterStable(fixture, 40);
    expect(document.activeElement).toBe(
      bottomActions.querySelector('.vote-session-end-gate__continue'),
    );
    expect(navSpy).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it.each([
    [true, undefined],
    [false, undefined],
    [undefined, undefined],
    [true, '6359ca88-f334-4baa-b4ea-c7e12b23525e'],
    [false, '6359ca88-f334-4baa-b4ea-c7e12b23525e'],
  ] as const)(
    'T44 zeigt das Gesamtergebnis bei offenem Q&A mit Bewertungsoption %s und Durchlauf %s',
    async (enableSessionFeedback, quizRunId) => {
      getInfoQueryMock.mockResolvedValue({
        ...(quizRunId && { quizRunId, quizRunSequence: 2 }),
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        serverTime: MOCK_SERVER_TIME,
        code: 'ABC123',
        type: 'QUIZ',
        status: 'FINISHED',
        quizName: 'Team-Quiz',
        title: null,
        participantCount: 6,
        teamMode: false,
        quizStarted: true,
        enableSessionFeedback,
        preset: 'PLAYFUL',
        qaClosesAt: '2027-09-20T08:00:00.000Z',
        channels: {
          quiz: { enabled: true },
          qa: {
            enabled: true,
            open: true,
            title: 'Fragen',
            moderationMode: true,
            state: 'OPEN',
            closesAt: '2027-09-20T08:00:00.000Z',
          },
          quickFeedback: { enabled: false, open: false },
        },
      });
      currentQuestionQueryMock.mockResolvedValue(null);

      const fixture = TestBed.createComponent(SessionVoteComponent);
      fixture.detectChanges();
      await flushComponentAfterStable(fixture, 80);
      fixture.detectChanges();

      const inst = fixture.componentInstance;
      expect(inst.isFinished()).toBe(false);
      expect(inst.qaStillJoinable()).toBe(true);
      expect(inst.showQuizFinishedWrapUp()).toBe(true);
      expect(inst.showSessionEndGate()).toBe(false);
      const host = fixture.nativeElement as HTMLElement;
      const shouldShowFeedback = enableSessionFeedback === true;
      expect(inst.sessionFeedbackAvailable()).toBe(shouldShowFeedback);
      expect(host.querySelector('.vote-feedback-card') !== null).toBe(shouldShowFeedback);
      expect(host.querySelector('.vote-feedback-card__submit') !== null).toBe(shouldShowFeedback);
      if (quizRunId && shouldShowFeedback) {
        expect(getHasSubmittedFeedbackQueryMock).toHaveBeenCalledWith(
          expect.objectContaining({ quizRunId }),
        );
      }
      if (!shouldShowFeedback) {
        expect(getHasSubmittedFeedbackQueryMock).not.toHaveBeenCalled();
        inst.setFeedbackOverall(4);
        await inst.submitFeedback();
        expect(submitSessionFeedbackMutateMock).not.toHaveBeenCalled();
      }
      fixture.destroy();
    },
  );

  it('bleibt nach Quiz-FINISHED ohne Q&A im Wrap-up, solange expiresAt in der Zukunft liegt', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const inst = fixture.componentInstance;
    inst.status.set('ACTIVE');
    inst.sessionSettings.set({
      type: 'QUIZ',
      quizStarted: true,
      hostEnded: false,
      expiresAt: '2027-09-20T08:00:00.000Z',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    (
      inst as unknown as {
        applySessionDeadlineSnapshot(snapshot: {
          status: string;
          serverNow: string;
          expiresAt: string;
          sessionLifecycleRevision: number;
          hostEnded?: boolean;
        }): boolean;
      }
    ).applySessionDeadlineSnapshot({
      status: 'FINISHED',
      serverNow: '2026-09-21T08:00:00.000Z',
      expiresAt: '2027-09-20T08:00:00.000Z',
      sessionLifecycleRevision: 4,
      hostEnded: false,
    });
    fixture.detectChanges();

    expect(inst.status()).toBe('FINISHED');
    expect(inst.showSessionEndGate()).toBe(false);
    expect(inst.showQuizFinishedWrapUp()).toBe(true);
    fixture.destroy();
  });

  it('zeigt nach globalem Session-Ende das End-Gate statt Quiz, Q&A oder Blitzlicht', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'FINISHED',
      endedAt: '2026-09-21T06:00:00.000Z',
      hostEnded: true,
      expiresAt: '2026-09-22T06:00:00.000Z',
      sessionLifecycleRevision: 5,
      serverNow: '2026-09-21T06:00:01.000Z',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: false,
      quizStarted: true,
      preset: 'PLAYFUL',
      qaClosesAt: '2027-09-20T08:00:00.000Z',
      channels: {
        quiz: { enabled: true },
        qa: {
          enabled: true,
          open: false,
          title: 'Fragen',
          moderationMode: true,
          state: 'MANUALLY_CLOSED',
          closesAt: '2027-09-20T08:00:00.000Z',
        },
        quickFeedback: { enabled: true, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 80);
    fixture.detectChanges();

    const inst = fixture.componentInstance;
    expect(inst.qaStillJoinable()).toBe(false);
    expect(inst.isFinished()).toBe(true);
    expect(inst.showSessionEndGate()).toBe(true);
    expect(inst.showChannelTabs()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain(
      'Quiz, Q&A und Blitzlicht sind nicht mehr verfügbar.',
    );
    expect(fixture.nativeElement.textContent).not.toContain('Diese Session wurde gelöscht');
    expect(fixture.nativeElement.textContent).toContain('Blitzlicht');
    expect(fixture.nativeElement.querySelector('.vote-feedback-card')).toBeNull();
    fixture.destroy();
  });

  it('übernimmt Q&A-Fragen nach Quiz-FINISHED derselben Lifecycle-Revision und schließt erst bei globaler Frist', async () => {
    const lifecycle = {
      serverNow: '2026-09-19T08:00:00.000Z',
      expiresAt: '2027-09-20T08:00:00.000Z',
      sessionLifecycleRevision: 4,
      qaClosesAt: '2027-09-20T08:00:00.000Z',
    };
    const openQaChannels = {
      quiz: { enabled: true },
      qa: {
        enabled: true,
        open: true,
        title: 'Fragen',
        moderationMode: true,
        state: 'OPEN' as const,
        closesAt: lifecycle.qaClosesAt,
      },
      quickFeedback: { enabled: false, open: false },
    };
    const sessionInfo = {
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: lifecycle.serverNow,
      code: 'ABC123',
      type: 'QUIZ' as const,
      status: 'FINISHED' as const,
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: false,
      quizStarted: true,
      preset: 'PLAYFUL',
      ...lifecycle,
      channels: openQaChannels,
    };
    const firstQuestion = {
      id: 'qa-open-1',
      text: 'Erste Frage nach dem Quiz',
      upvoteCount: 2,
      status: 'ACTIVE' as const,
      createdAt: '2026-09-19T07:00:00.000Z',
      myVote: null,
      isOwn: false,
      passagesRedacted: false,
      hasUpvoted: false,
      authorNickname: 'Grüner Frosch 2',
      authorTeamName: 'Team 🍐',
    };
    qaListQueryMock.mockResolvedValue({
      questions: [firstQuestion],
      state: 'ACTIVE',
      rankingRevision: '4:TOP:',
      totalCount: 1,
      endedAt: '2026-09-19T07:50:00.000Z',
      postProcessingEndsAt: null,
      ...lifecycle,
    });
    getInfoQueryMock.mockResolvedValue(sessionInfo);
    currentQuestionQueryMock.mockResolvedValue(null);
    let qaOnData:
      | ((data: {
          kind: 'INVALIDATED';
          state: string;
          sessionLifecycleRevision: number;
          rankingRevision: number;
          participantRevision: number;
          serverNow: string;
          expiresAt: string;
          qaClosesAt: string;
          endedAt: string | null;
          postProcessingEndsAt: string | null;
        }) => void)
      | undefined;
    qaQuestionsUpdatedSubscribeMock.mockImplementation(
      (_input: unknown, handlers: { onData: typeof qaOnData }) => {
        qaOnData = handlers.onData;
        return { unsubscribe: vi.fn() };
      },
    );

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 80);
    fixture.detectChanges();

    const inst = fixture.componentInstance;
    expect(inst.isFinished()).toBe(false);
    expect(inst.qaStillJoinable()).toBe(true);
    expect(inst.showQuizFinishedWrapUp()).toBe(true);
    expect(inst.showSessionEndGate()).toBe(false);
    expect(inst.qaQuestions().map((question) => question.id)).toEqual(['qa-open-1']);
    inst.onChannelTabValueChange('qa');
    fixture.detectChanges();
    expect(inst.activeChannel()).toBe('qa');
    expect(fixture.nativeElement.textContent as string).toContain('Erste Frage nach dem Quiz');

    qaListQueryMock.mockResolvedValue({
      questions: [
        {
          ...firstQuestion,
          id: 'qa-open-2',
          text: 'Aktualisierte Frage nach Invalidierung',
        },
      ],
      state: 'ACTIVE',
      rankingRevision: '4:TOP:2',
      totalCount: 1,
      endedAt: '2026-09-19T07:50:00.000Z',
      postProcessingEndsAt: null,
      ...lifecycle,
      serverNow: '2026-09-19T08:00:02.000Z',
    });
    qaOnData?.({
      kind: 'INVALIDATED',
      state: 'ACTIVE',
      sessionLifecycleRevision: 4,
      rankingRevision: 2,
      participantRevision: 1,
      serverNow: '2026-09-19T08:00:02.000Z',
      expiresAt: lifecycle.expiresAt,
      qaClosesAt: lifecycle.qaClosesAt,
      endedAt: '2026-09-19T07:50:00.000Z',
      postProcessingEndsAt: null,
    });
    await flushComponentAfterStable(fixture, 80);
    fixture.detectChanges();
    expect(inst.qaQuestions().map((question) => question.id)).toEqual(['qa-open-2']);
    expect(fixture.nativeElement.textContent as string).toContain(
      'Aktualisierte Frage nach Invalidierung',
    );

    fixture.destroy();
    const reloadedQuestion = {
      ...firstQuestion,
      id: 'qa-open-3',
      text: 'Frage nach Reload',
    };
    qaListQueryMock.mockResolvedValue({
      questions: [reloadedQuestion],
      state: 'ACTIVE',
      rankingRevision: '4:TOP:3',
      totalCount: 1,
      endedAt: '2026-09-19T07:50:00.000Z',
      postProcessingEndsAt: null,
      ...lifecycle,
    });
    getInfoQueryMock.mockResolvedValue(sessionInfo);
    const reloadFixture = TestBed.createComponent(SessionVoteComponent);
    reloadFixture.detectChanges();
    await flushComponentAfterStable(reloadFixture, 80);
    reloadFixture.detectChanges();
    expect(reloadFixture.componentInstance.qaQuestions().map((question) => question.id)).toEqual([
      'qa-open-3',
    ]);
    reloadFixture.componentInstance.onChannelTabValueChange('qa');
    reloadFixture.detectChanges();
    expect(reloadFixture.nativeElement.textContent as string).toContain('Frage nach Reload');

    expect(
      (
        reloadFixture.componentInstance as unknown as {
          applySessionDeadlineSnapshot(snapshot: {
            status: string;
            serverNow: string;
            expiresAt: string;
            sessionLifecycleRevision: number;
          }): boolean;
        }
      ).applySessionDeadlineSnapshot({
        status: 'FINISHED',
        serverNow: '2026-09-20T08:00:00.000Z',
        expiresAt: '2026-09-20T08:00:00.000Z',
        sessionLifecycleRevision: 5,
      }),
    ).toBe(false);
    expect(reloadFixture.componentInstance.showSessionEndGate()).toBe(true);
    expect(reloadFixture.componentInstance.qaQuestions()).toEqual([]);
    reloadFixture.destroy();
  });

  it('zeigt Gewinner und Rangliste mit der gewählten Noto-Grafik', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'FINISHED',
      quizName: 'Tier-Quiz',
      title: null,
      participantCount: 2,
      quizStarted: true,
      hostEnded: false,
      expiresAt: '2099-01-01T00:00:00.000Z',
      nicknameTheme: 'KINDERGARTEN',
      showLeaderboard: true,
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    const entries = [
      {
        rank: 1,
        nickname: 'Wal 1',
        kindergartenAnimalId: 34,
        totalScore: 20,
        correctCount: 2,
        totalQuestions: 2,
        totalResponseTimeMs: 200,
      },
      {
        rank: 2,
        nickname: 'Wal 2',
        kindergartenAnimalId: 6,
        totalScore: 10,
        correctCount: 1,
        totalQuestions: 2,
        totalResponseTimeMs: 300,
      },
    ];

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 80);
    fixture.componentInstance.showSessionEndGate.set(false);
    fixture.componentInstance.personalLeaderboard.set(entries);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('img.vote-finished-winner__emoji')?.getAttribute('src')).toMatch(
      /emoji_u1f433\.svg$/,
    );
    const images = host.querySelectorAll('img.vote-finished-leaderboard__emoji');
    expect(Array.from(images, (img) => img.getAttribute('src')?.split('/').at(-1))).toEqual([
      'emoji_u1f433.svg',
      'emoji_u1f40b.svg',
    ]);
    expect(host.querySelector('.vote-finished-winner__name')?.textContent?.trim()).toBe('Wal');
    expect(
      Array.from(host.querySelectorAll('.vote-finished-leaderboard__name'), (label) =>
        label.textContent?.trim(),
      ),
    ).toEqual(['Wal', 'Wal 2']);
  });

  it('zeigt im Session-End-Gate Bonus und Startseite im Aktionsanker; Bewertung absenden in der Karte', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'FINISHED',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: false,
      quizStarted: true,
      enableSessionFeedback: true,
      preset: 'PLAYFUL',
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    getHasSubmittedFeedbackQueryMock.mockResolvedValue({ submitted: false });
    getPersonalResultQueryMock.mockResolvedValue({
      totalScore: 10,
      rank: 3,
      bonusToken: 'BONUS-123',
    });

    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 80);
    fixture.detectChanges();

    const bottomActions = fixture.nativeElement.querySelector(
      '.vote-page__bottom-actions',
    ) as HTMLElement | null;
    expect(bottomActions).not.toBeNull();
    expect(bottomActions?.textContent).toContain('Code kopieren');
    expect(bottomActions?.textContent).toMatch(/Absenden!|Bewertung absenden/);
    expect(bottomActions?.textContent).toMatch(/Startseite/);
    expect(bottomActions?.className).toContain('vote-page__bottom-actions--session-end');
    expect(bottomActions?.className).toContain('vote-page__bottom-actions--triple');
    const feedbackSubmit = fixture.nativeElement.querySelector(
      '.vote-page__bottom-actions .vote-feedback-card__submit',
    );
    expect(feedbackSubmit?.textContent).toMatch(/Absenden!|Bewertung absenden/);
    expect(navSpy).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('zeigt nach Host-session.end den Bonus-Code ohne Quiz-Bewertung', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'FINISHED',
      hostEnded: true,
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: false,
      quizStarted: true,
      enableSessionFeedback: true,
      preset: 'PLAYFUL',
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    getPersonalResultQueryMock.mockResolvedValue({
      totalScore: 10,
      rank: 3,
      bonusToken: 'BONUS-123',
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 80);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('BONUS-123');
    expect(host.textContent).toContain('Code kopieren');
    expect(host.querySelector('.vote-feedback-card')).toBeNull();
    expect(host.textContent).not.toMatch(/Kurzes Feedback\?|Deine Meinung zählt|bewerte sie kurz/);
    expect(getHasSubmittedFeedbackQueryMock).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('zeigt im Session-End-Gate keine Bewertung, wenn kein Quiz gestartet wurde', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'FINISHED',
      hostEnded: true,
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: false,
      quizStarted: false,
      enableSessionFeedback: true,
      preset: 'PLAYFUL',
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    getPersonalResultQueryMock.mockResolvedValue({
      totalScore: 10,
      rank: 3,
      bonusToken: 'BONUS-123',
    });

    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 80);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const bottomActions = host.querySelector('.vote-page__bottom-actions') as HTMLElement | null;
    expect(host.querySelector('.vote-feedback-card')).toBeNull();
    expect(bottomActions).not.toBeNull();
    expect(bottomActions?.textContent).toContain('Code kopieren');
    expect(bottomActions?.textContent).toMatch(/Startseite/);
    expect(bottomActions?.textContent).not.toMatch(/Absenden!|Bewertung absenden/);
    expect(getHasSubmittedFeedbackQueryMock).not.toHaveBeenCalled();
    expect(navSpy).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('zeigt bei aktiver Standalone-Q&A-Session das Frageformular', async () => {
    localStorage.setItem('arsnova-nickname-ABC123', 'Roter Drache 2');
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'ACTIVE',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 6,
      preset: 'SERIOUS',
      nicknameTheme: 'KINDERGARTEN',
      anonymousMode: false,
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    TestBed.inject(ThemePresetService).setPreset('serious', { silent: true });
    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#vote-top')?.classList.contains('vote-page--qa')).toBe(true);
    expect(host.querySelector('#qa-draft')).not.toBeNull();
    expect(host.querySelector('.session-qa-form__meta .session-qa-form__submit')).toBeNull();
    expect(
      host.querySelector('.vote-page__bottom-actions .session-qa-form__submit'),
    ).not.toBeNull();
    expect(host.querySelector('.session-qa-form__identity')).toBeNull();
    expect(host.querySelector('img.vote-lobby__kita-emoji')?.getAttribute('src')).toMatch(
      /emoji_u1f409\.svg$/,
    );
    expect(host.querySelector('.vote-lobby__kita-nick')?.textContent?.trim()).toBe(
      'Roter Drache 2',
    );
    expect(host.textContent).not.toContain('Du fragst als');
    expect(host.querySelector('.session-qa-form__label')).toBeNull();
    expect(host.querySelector('#qa-draft')?.getAttribute('aria-label')).toBe('Deine Frage');
    expect(host.textContent).not.toContain('Neue Inhalte erscheinen hier automatisch.');
    fixture.destroy();
  });

  it('öffnet den Markdown/KaTeX-Editor für Q&A-Fragen und behält den Entwurf', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      serverNow: MOCK_SERVER_TIME,
      sessionLifecycleRevision: 1,
      expiresAt: '2099-01-01T00:00:00.000Z',
      qaClosesAt: '2099-01-01T00:00:00.000Z',
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'ACTIVE',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Fragen aus dem Publikum', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    TestBed.inject(ThemePresetService).setPreset('serious', { silent: true });
    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const openEditor = Array.from(host.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Editor'),
    ) as HTMLButtonElement | undefined;
    expect(openEditor).toBeTruthy();
    expect(host.querySelector('app-markdown-katex-editor')).toBeNull();
    expect(host.querySelector('textarea.session-qa-form__textarea')).not.toBeNull();

    fixture.componentInstance.updateQaDraft('Frage mit $a+b$');
    openEditor!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.qaRichEditorOpen()).toBe(true);
    expect(host.querySelector('textarea.session-qa-form__textarea')).toBeNull();
    const editor = host.querySelector('app-markdown-katex-editor');
    expect(editor).not.toBeNull();
    expect(host.querySelector('#qa-draft')).not.toBeNull();
    expect(host.querySelector('.mk-editor__toolbar')).not.toBeNull();
    expect(host.querySelector('.mk-editor__preview')).not.toBeNull();
    expect(host.querySelector('#qa-draft')?.getAttribute('aria-label')).toBe('Deine Frage');
    expect(fixture.componentInstance.qaDraft()).toBe('Frage mit $a+b$');
    expect(host.querySelector('.session-qa-form__counter')).toBeNull();

    const closeEditor = Array.from(host.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Textfeld'),
    ) as HTMLButtonElement | undefined;
    expect(closeEditor).toBeTruthy();
    closeEditor!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.qaRichEditorOpen()).toBe(false);
    expect(host.querySelector('app-markdown-katex-editor')).toBeNull();
    expect(host.querySelector('textarea.session-qa-form__textarea')).not.toBeNull();
    expect(fixture.componentInstance.qaDraft()).toBe('Frage mit $a+b$');
    fixture.destroy();
  });

  it('sortiert die Teilnehmer-Q&A-Liste wie der Host', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      serverNow: MOCK_SERVER_TIME,
      sessionLifecycleRevision: 1,
      expiresAt: '2099-01-01T00:00:00.000Z',
      qaClosesAt: '2099-01-01T00:00:00.000Z',
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'ACTIVE',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 6,
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Fragen aus dem Publikum', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    const qaUnsubscribes: Array<ReturnType<typeof vi.fn>> = [];
    qaQuestionsUpdatedSubscribeMock.mockImplementation(() => {
      const unsubscribe = vi.fn();
      qaUnsubscribes.push(unsubscribe);
      return { unsubscribe };
    });
    qaListQueryMock.mockResolvedValue({
      questions: [
        {
          id: 'question-1',
          text: 'Was ist klausurrelevant?',
          upvoteCount: 2,
          status: 'ACTIVE',
          createdAt: '2026-03-13T12:00:00.000Z',
          myVote: null,
          isOwn: false,
          passagesRedacted: false,
          hasUpvoted: false,
        },
        {
          id: 'question-1b',
          text: 'Zweite Frage',
          upvoteCount: 1,
          status: 'ACTIVE',
          createdAt: '2026-03-13T12:01:00.000Z',
          myVote: null,
          isOwn: false,
          passagesRedacted: false,
          hasUpvoted: false,
        },
        {
          id: 'question-1c',
          text: 'Dritte Frage',
          upvoteCount: 0,
          status: 'ACTIVE',
          createdAt: '2026-03-13T12:02:00.000Z',
          myVote: null,
          isOwn: false,
          passagesRedacted: false,
          hasUpvoted: false,
        },
        {
          id: 'question-1d',
          text: 'Vierte Frage',
          upvoteCount: 0,
          status: 'ACTIVE',
          createdAt: '2026-03-13T12:03:00.000Z',
          myVote: null,
          isOwn: false,
          passagesRedacted: false,
          hasUpvoted: false,
        },
      ],
      state: 'ACTIVE',
      sessionLifecycleRevision: 1,
      serverNow: MOCK_SERVER_TIME,
      expiresAt: '2099-01-01T00:00:00.000Z',
      qaClosesAt: '2099-01-01T00:00:00.000Z',
      endedAt: null,
      postProcessingEndsAt: null,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Stimmensaldo');
    expect(text).toContain('Klare Zustimmung');
    expect(text).toContain('Geteilte Stimmen');
    expect(text).toContain('Zeit');
    expect(text).toContain('Fragen durchsuchen');
    expect(text).toContain('der Anteil der Dafür-Stimmen und die Gesamtzahl der Stimmen');
    expect(fixture.componentInstance.qaSortMode()).toBe('BEST');
    expect(qaQuestionsUpdatedSubscribeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '11111111-1111-4111-8111-111111111111',
        pageSize: 100,
        sort: 'BEST',
      }),
      expect.any(Object),
    );

    qaListQueryMock.mockClear();
    snackBarOpenMock.mockClear();
    const scrollIntoView = vi.fn();
    const previousScrollIntoView = Element.prototype.scrollIntoView;
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    });
    try {
      await fixture.componentInstance.setQaSortMode('BEST');
      await fixture.componentInstance.setQaSortMode(null as unknown as 'BEST');
      expect(fixture.componentInstance.qaSortMode()).toBe('BEST');
      expect(qaListQueryMock).not.toHaveBeenCalled();
      qaListQueryMock.mockResolvedValue({
        questions: [
          {
            id: 'question-2',
            text: 'Andere Reihenfolge',
            upvoteCount: 9,
            status: 'ACTIVE',
            createdAt: '2026-03-13T12:02:00.000Z',
            myVote: null,
            isOwn: false,
            passagesRedacted: false,
            hasUpvoted: false,
          },
          {
            id: 'question-2b',
            text: 'Weitere Frage B',
            upvoteCount: 3,
            status: 'ACTIVE',
            createdAt: '2026-03-13T12:02:10.000Z',
            myVote: null,
            isOwn: false,
            passagesRedacted: false,
            hasUpvoted: false,
          },
          {
            id: 'question-2c',
            text: 'Weitere Frage C',
            upvoteCount: 2,
            status: 'ACTIVE',
            createdAt: '2026-03-13T12:02:20.000Z',
            myVote: null,
            isOwn: false,
            passagesRedacted: false,
            hasUpvoted: false,
          },
          {
            id: 'question-2d',
            text: 'Weitere Frage D',
            upvoteCount: 1,
            status: 'ACTIVE',
            createdAt: '2026-03-13T12:02:30.000Z',
            myVote: null,
            isOwn: false,
            passagesRedacted: false,
            hasUpvoted: false,
          },
        ],
        state: 'ACTIVE',
        sessionLifecycleRevision: 1,
        serverNow: MOCK_SERVER_TIME,
        expiresAt: '2099-01-01T00:00:00.000Z',
        qaClosesAt: '2099-01-01T00:00:00.000Z',
        endedAt: null,
        postProcessingEndsAt: null,
        totalCount: 2,
        rankingRevision: '1:TOP:',
      });
      await fixture.componentInstance.setQaSortMode('TOP');
      fixture.detectChanges();
      expect(fixture.componentInstance.qaSortMode()).toBe('TOP');
      expect(fixture.nativeElement.textContent as string).toContain(
        'Hervorgehobene Fragen stehen zuerst.',
      );
      expect(fixture.componentInstance.qaQuestions().map((question) => question.id)).toEqual([
        'question-2',
        'question-2b',
        'question-2c',
        'question-2d',
      ]);
      expect(qaListQueryMock).toHaveBeenCalledWith({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '11111111-1111-4111-8111-111111111111',
        pageSize: 100,
        sort: 'TOP',
      });
      expect(qaUnsubscribes[0]).toHaveBeenCalled();
      expect(qaQuestionsUpdatedSubscribeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
          participantId: '11111111-1111-4111-8111-111111111111',
          pageSize: 100,
          sort: 'TOP',
        }),
        expect.any(Object),
      );
      expect(snackBarOpenMock).not.toHaveBeenCalled();
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(
        (fixture.nativeElement as HTMLElement).querySelector(
          '.session-qa-list .session-qa-card[data-qa-id="question-2"]',
        ),
      ).toBeTruthy();

      qaListQueryMock.mockClear();
      qaListQueryMock.mockResolvedValue({
        questions: [
          {
            id: 'question-3',
            text: 'Umstrittene Frage',
            upvoteCount: 1,
            status: 'ACTIVE',
            createdAt: '2026-03-13T12:03:00.000Z',
            myVote: null,
            isOwn: false,
            passagesRedacted: false,
            hasUpvoted: false,
          },
          {
            id: 'question-3b',
            text: 'Umstritten B',
            upvoteCount: 1,
            status: 'ACTIVE',
            createdAt: '2026-03-13T12:03:10.000Z',
            myVote: null,
            isOwn: false,
            passagesRedacted: false,
            hasUpvoted: false,
          },
          {
            id: 'question-3c',
            text: 'Umstritten C',
            upvoteCount: 1,
            status: 'ACTIVE',
            createdAt: '2026-03-13T12:03:20.000Z',
            myVote: null,
            isOwn: false,
            passagesRedacted: false,
            hasUpvoted: false,
          },
          {
            id: 'question-3d',
            text: 'Umstritten D',
            upvoteCount: 1,
            status: 'ACTIVE',
            createdAt: '2026-03-13T12:03:30.000Z',
            myVote: null,
            isOwn: false,
            passagesRedacted: false,
            hasUpvoted: false,
          },
        ],
        state: 'ACTIVE',
        sessionLifecycleRevision: 1,
        serverNow: MOCK_SERVER_TIME,
        expiresAt: '2099-01-01T00:00:00.000Z',
        qaClosesAt: '2099-01-01T00:00:00.000Z',
        endedAt: null,
        postProcessingEndsAt: null,
        totalCount: 1,
        rankingRevision: '1:CONTROVERSIAL:6',
      });
      await fixture.componentInstance.setQaSortMode('CONTROVERSIAL');
      expect(fixture.componentInstance.qaSortMode()).toBe('CONTROVERSIAL');
      expect(qaUnsubscribes[1]).toHaveBeenCalled();
      expect(qaQuestionsUpdatedSubscribeMock).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
          participantId: '11111111-1111-4111-8111-111111111111',
          pageSize: 100,
          sort: 'CONTROVERSIAL',
        }),
        expect.any(Object),
      );

      const dialogOpen = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({
        afterClosed: () => ({ subscribe: vi.fn() }),
      } as never);
      await fixture.componentInstance['openQaSortHelpDialog']('CONTROVERSIAL');
      expect(dialogOpen).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          data: { kind: 'CONTROVERSIAL' },
          panelClass: 'qa-sort-help-dialog-panel',
          role: 'dialog',
        }),
      );
      dialogOpen.mockRestore();

      qaListQueryMock.mockClear();
      qaListQueryMock.mockResolvedValue({
        questions: [],
        state: 'ACTIVE',
        sessionLifecycleRevision: 1,
        serverNow: MOCK_SERVER_TIME,
        expiresAt: '2099-01-01T00:00:00.000Z',
        qaClosesAt: '2099-01-01T00:00:00.000Z',
        endedAt: null,
        postProcessingEndsAt: null,
        totalCount: 0,
        rankingRevision: '1:BEST:',
      });
      fixture.componentInstance.onQaSearchInput('  klausur  ');
      expect(fixture.componentInstance.qaSearchDraft()).toBe('  klausur  ');
      expect(qaListQueryMock).not.toHaveBeenCalled();
      await flushMacroTask(310);
      expect(fixture.componentInstance.qaSearch()).toBe('klausur');
      expect(qaListQueryMock).toHaveBeenCalledWith({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '11111111-1111-4111-8111-111111111111',
        pageSize: 100,
        sort: 'CONTROVERSIAL',
        search: 'klausur',
      });
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent as string).toContain(
        'Keine passenden Fragen gefunden.',
      );

      qaListQueryMock.mockClear();
      fixture.componentInstance.onQaSearchInput('k');
      await flushMacroTask(310);
      expect(fixture.componentInstance.qaSearchDraft()).toBe('k');
      expect(fixture.componentInstance.qaSearch()).toBe('');
      expect(qaListQueryMock).toHaveBeenCalledWith({
        sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        participantId: '11111111-1111-4111-8111-111111111111',
        pageSize: 100,
        sort: 'CONTROVERSIAL',
      });
    } finally {
      Object.defineProperty(Element.prototype, 'scrollIntoView', {
        configurable: true,
        writable: true,
        value: previousScrollIntoView,
      });
      fixture.destroy();
    }
  });

  it('wertet Seitenwechsel nicht als entfernte Moderationsfragen', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.qaListTotalCount.set(240);
    const prev: QaQuestionDTO[] = [
      {
        passagesRedacted: false,
        id: 'q-a',
        text: 'Erste Seite',
        upvoteCount: 4,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        myVote: null,
        isOwn: false,
        hasUpvoted: false,
      },
    ];
    const next: QaQuestionDTO[] = [
      {
        passagesRedacted: false,
        id: 'q-b',
        text: 'Neue Sortierung',
        upvoteCount: 1,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:01:00.000Z',
        myVote: null,
        isOwn: false,
        hasUpvoted: false,
      },
    ];
    snackBarOpenMock.mockClear();
    (
      component as unknown as {
        notifyQaQuestionUpdates: (
          previous: QaQuestionDTO[],
          current: QaQuestionDTO[],
          total?: number,
        ) => void;
      }
    ).notifyQaQuestionUpdates(prev, next, 240);
    expect(snackBarOpenMock).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('leitet fuer Kindergarten-Q&A-Fragen eindeutige Tier-Badges ab', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.componentInstance.sessionSettings.set({
      nicknameTheme: 'KINDERGARTEN',
      anonymousMode: false,
    });

    expect(
      fixture.componentInstance.qaAuthorKindergartenBadge({
        passagesRedacted: false,
        id: 'question-1',
        text: 'Wie viel Stoff ist klausurrelevant?',
        upvoteCount: 2,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        authorNickname: 'Roter Drache 2',
        myVote: null,
        isOwn: false,
        hasUpvoted: false,
      }),
    ).toEqual({ emoji: '🐉', sequence: '2' });
    fixture.destroy();
  });

  it('zeigt die Teamzugehörigkeit an Q&A-Fragen', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.activeChannel.set('qa');
    component.sessionSettings.set({
      nicknameTheme: 'HIGH_SCHOOL',
      anonymousMode: false,
      teamMode: true,
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false, state: 'OPEN' },
        quickFeedback: { enabled: false, open: false },
      },
    });
    component.qaQuestions.set([
      {
        passagesRedacted: false,
        id: 'question-1',
        text: 'Kommt Kapitel 4 in der Klausur vor?',
        upvoteCount: 2,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        authorNickname: 'Roter Drache 2',
        authorTeamName: 'Team 🍎',
        myVote: null,
        isOwn: false,
        hasUpvoted: false,
      },
    ]);
    fixture.detectChanges();

    expect(component.qaQuestionAuthorTeamName(component.qaQuestions()[0]!)).toBe('Team 🍎');
    expect(fixture.nativeElement.textContent).toContain('Roter Drache 2');
    expect(
      fixture.nativeElement.querySelector('.session-qa-card__author-team')?.textContent,
    ).toContain('Team');
    fixture.destroy();
  });

  it('kürzt lange Autoren-Namen im Q&A-Chip und behält die volle Länge im Tooltip', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const longName = 'Maximilian Mustermann XX';
    component.status.set('ACTIVE');
    component.activeChannel.set('qa');
    component.sessionSettings.set({
      nicknameTheme: 'HIGH_SCHOOL',
      anonymousMode: false,
      teamMode: false,
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false, state: 'OPEN' },
        quickFeedback: { enabled: false, open: false },
      },
    });
    component.qaQuestions.set([
      {
        passagesRedacted: false,
        id: 'question-long-nick',
        text: 'Wann ist die Klausur?',
        upvoteCount: 1,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        authorNickname: longName,
        myVote: null,
        isOwn: false,
        hasUpvoted: false,
      },
    ]);
    fixture.detectChanges();

    const authorBtn = fixture.nativeElement.querySelector(
      '.session-qa-card__author-name',
    ) as HTMLButtonElement;
    expect(authorBtn).toBeTruthy();
    expect(authorBtn.getAttribute('title')).toBe(longName);
    expect(authorBtn.querySelector('.session-qa-card__author-name-text')?.textContent?.trim()).toBe(
      longName,
    );
    fixture.destroy();
  });

  it('zeigt die Teamzugehörigkeit fremder Q&A-Fragen auch über das Leaderboard', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.activeChannel.set('qa');
    component.sessionSettings.set({
      nicknameTheme: 'KINDERGARTEN',
      anonymousMode: false,
      teamMode: true,
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false, state: 'OPEN' },
        quickFeedback: { enabled: false, open: false },
      },
    });
    component.personalLeaderboard.set([
      {
        rank: 1,
        nickname: 'Green frog 1',
        totalScore: 0,
        correctCount: 0,
        totalQuestions: 0,
        totalResponseTimeMs: 0,
        teamName: 'Team 🍎',
        teamColor: null,
      },
    ]);
    component.qaQuestions.set([
      {
        passagesRedacted: false,
        id: 'question-1',
        text: 'ich hab eine Frage.',
        upvoteCount: 0,
        status: 'ACTIVE',
        createdAt: '2026-09-19T12:00:00.000Z',
        authorNickname: 'Green frog 1',
        myVote: null,
        isOwn: false,
        hasUpvoted: false,
      },
    ]);
    fixture.detectChanges();

    expect(component.qaQuestionAuthorTeamName(component.qaQuestions()[0]!)).toBe('Team 🍎');
    expect(
      fixture.nativeElement.querySelector('.session-qa-card__author-team')?.textContent,
    ).toContain('Team');
    fixture.destroy();
  });

  it('trennt Kita-Reserve-Nummern vom grossen Live-Emoji', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.componentInstance.sessionSettings.set({
      nicknameTheme: 'KINDERGARTEN',
      anonymousMode: false,
    });
    fixture.componentInstance.playerNickname.set('Tannengrüner Biber 6');

    expect(fixture.componentInstance.playerKindergartenEmoji()).toBe('🦫');
    expect(fixture.componentInstance.playerKindergartenSequence()).toBe('6');
    expect(fixture.componentInstance.kitaIdentityHeroEmoji()).toBe('🦫');

    fixture.componentInstance.status.set('ACTIVE');
    fixture.componentInstance.activeChannel.set('qa');
    expect(fixture.componentInstance.kitaIdentityHeroEmoji()).toBe('🦫');

    fixture.componentInstance.activeChannel.set('quickFeedback');
    expect(fixture.componentInstance.kitaIdentityHeroEmoji()).toBe('🦫');

    fixture.componentInstance.status.set('FINISHED');
    expect(fixture.componentInstance.kitaIdentityHeroEmoji()).toBeNull();
    fixture.destroy();
  });

  it('zeigt gekuerzte Kita-Reservenamen vollstaendig mit Tier-Emoji statt Du-Badge', async () => {
    localStorage.setItem('arsnova-nickname-ABC123', 'Mahagonifarbener Wasserbüffe 3');
    getParticipantSelfQueryMock.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      nickname: 'Mahagonifarbener Wasserbüffe 3',
      teamId: '22222222-2222-4222-8222-222222222222',
      teamName: 'Team 🍐',
    });
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'ACTIVE',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 6,
      preset: 'SERIOUS',
      nicknameTheme: 'KINDERGARTEN',
      anonymousMode: false,
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.componentInstance.participantTeam.set({ teamName: 'Team 🍐' } as never);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.kitaIdentityHeroEmoji()).toBe('🐃');
    expect(fixture.componentInstance.showCompactPlayerBadge()).toBe(false);
    expect(host.querySelector('.vote-player-badge')).toBeNull();
    expect(host.querySelector('.vote-player-badge__self-prefix')).toBeNull();
    expect(host.querySelector('.vote-lobby__kita-hero')).not.toBeNull();
    expect(host.querySelector('img.vote-lobby__kita-emoji')?.getAttribute('src')).toMatch(
      /emoji_u1f403\.svg$/,
    );
    expect(host.querySelector('.vote-lobby__kita-nick')?.textContent?.trim()).toBe(
      'Mahagonifarbener Wasserbüffe 3',
    );
    expect(host.querySelector('.vote-lobby__kita-nick')?.getAttribute('title')).toBe(
      'Mahagonifarbener Wasserbüffe 3',
    );
    expect(host.textContent).not.toContain('Du:');
    fixture.destroy();
  });

  it('zeigt in Q&A denselben Kita-Hero wie im Quiz', async () => {
    localStorage.setItem('arsnova-nickname-ABC123', 'Tannengrüner Biber 6');
    getParticipantSelfQueryMock.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      nickname: 'Tannengrüner Biber 6',
      teamId: '22222222-2222-4222-8222-222222222222',
      teamName: 'Team 🍐',
    });
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'ACTIVE',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 6,
      preset: 'SERIOUS',
      nicknameTheme: 'KINDERGARTEN',
      anonymousMode: false,
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.componentInstance.participantTeam.set({ teamName: 'Team 🍐' } as never);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('img.vote-lobby__kita-emoji')?.getAttribute('src')).toMatch(
      /emoji_u1f9ab\.svg$/,
    );
    expect(host.querySelector('.vote-lobby__kita-nick')?.textContent?.trim()).toBe(
      'Tannengrüner Biber 6',
    );
    expect(host.querySelector('.vote-lobby__kita-team')?.textContent?.trim()).toBe('Team');
    expect(host.querySelector('.vote-lobby__kita-team-emoji')?.textContent?.trim()).toBe('🍐');
    expect(host.querySelector('.session-qa-form__identity')).toBeNull();
    expect(host.textContent).not.toContain('Du fragst als');
    expect(host.querySelector('.vote-lobby__kita-emoji')?.textContent).not.toContain('6');
    expect(host.querySelector('.vote-live-banner__qr-wrap')).toBeNull();
    expect(host.querySelector('.vote-live-banner__join-icon-tile')).toBeNull();
    expect(
      Array.from(host.querySelectorAll('mat-icon')).some(
        (el) => el.textContent?.trim() === 'qr_code_2',
      ),
    ).toBe(false);
    fixture.destroy();
  });

  it('zeigt im eingebetteten Blitzlicht den Kita-Hero ohne Session-Karte', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'SERIOUS',
      nicknameTheme: 'KINDERGARTEN',
      anonymousMode: false,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'MOOD',
      locked: false,
      totalVotes: 0,
      distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
      currentRound: 1,
    });
    localStorage.setItem('arsnova-nickname-ABC123', 'Tannengrüner Biber 6');

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    component.playerNickname.set('Tannengrüner Biber 6');
    component.participantTeam.set({ teamName: 'Team 🍐' } as never);
    component.status.set('ACTIVE');
    component.activeChannel.set('quickFeedback');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('img.vote-lobby__kita-emoji')?.getAttribute('src')).toMatch(
      /emoji_u1f9ab\.svg$/,
    );
    expect(host.querySelector('.vote-lobby__kita-nick')?.textContent?.trim()).toBe(
      'Tannengrüner Biber 6',
    );
    expect(host.querySelector('.vote-lobby__kita-team-emoji')?.textContent?.trim()).toBe('🍐');
    expect(host.querySelector('app-feedback-vote')).not.toBeNull();
    expect(host.querySelector('.feedback-vote__context-kita-avatar')).toBeNull();
    expect(host.querySelector('.feedback-vote__context-item')).toBeNull();
    expect(host.textContent).not.toContain('Session ABC123');
    expect(host.querySelector('.vote-live-banner')).not.toBeNull();
    expect(host.querySelector('.vote-live-banner__status')).toBeNull();
    expect(host.querySelector('.vote-live-banner__code')?.textContent?.trim()).toBe('ABC123');
    expect(host.querySelector('.vote-live-banner__qr-wrap')).toBeNull();
    expect(host.querySelector('.vote-live-banner__join-icon-tile')).toBeNull();
    expect(
      Array.from(host.querySelectorAll('mat-icon')).some(
        (el) => el.textContent?.trim() === 'qr_code_2',
      ),
    ).toBe(false);
    fixture.destroy();
  });

  it('nutzt fuer den Q&A-Autojoin den Zaehlerhinweis ohne Nickname-Vollbestand', async () => {
    localStorage.removeItem('arsnova-participant-ABC123');
    localStorage.removeItem('arsnova-nickname-ABC123');
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'ACTIVE',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: NICKNAME_LISTS.KINDERGARTEN.length + 1,
      preset: 'SERIOUS',
      nicknameTheme: 'KINDERGARTEN',
      allowCustomNicknames: false,
      anonymousMode: false,
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    getParticipantNicknamesQueryMock.mockResolvedValue({
      nicknames: [...NICKNAME_LISTS.KINDERGARTEN, 'Drache 2'],
      participantCount: NICKNAME_LISTS.KINDERGARTEN.length + 1,
    });
    joinMutateMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '33333333-3333-4333-8333-333333333333',
      participantNickname: 'Delfin 2',
      rejoinToken: 'participant-capability-abcdefghijklmnopqrstuvwxyz',
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.activeChannel.set('qa');
    component.updateQaDraft('Kommt Aufgabe 3 in der Klausur vor?');
    fixture.detectChanges();

    await component.submitQaQuestion();

    expect(joinMutateMock).toHaveBeenCalledWith({
      code: 'ABC123',
      nickname: 'Delfin',
      anonymousClientId: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      ),
      rejoinToken: undefined,
      joinIdempotencyKey: expect.any(String),
      productFeedbackClaimToken: undefined,
    });
    expect(getParticipantNicknamesQueryMock).not.toHaveBeenCalled();
    expect(localStorage.getItem('arsnova-nickname-ABC123')).toBe('Delfin 2');
    expect(qaSubmitMutateMock).toHaveBeenCalledWith({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '33333333-3333-4333-8333-333333333333',
      text: 'Kommt Aufgabe 3 in der Klausur vor?',
      idempotencyKey: expect.any(String),
    });
    fixture.destroy();
  });

  it('leitet bei eigenem Namen auf die Beitrittsseite statt einen Platzhalter zu vergeben', async () => {
    localStorage.removeItem('arsnova-participant-ABC123');
    localStorage.removeItem('arsnova-nickname-ABC123');
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'ACTIVE',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 2,
      preset: 'SERIOUS',
      nicknameTheme: 'HIGH_SCHOOL',
      allowCustomNicknames: true,
      anonymousMode: false,
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Offene Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const navSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    expect(joinMutateMock).not.toHaveBeenCalled();
    expect(qaSubmitMutateMock).not.toHaveBeenCalled();
    expect(navSpy).toHaveBeenCalledWith(['join', 'ABC123'], {
      queryParams: undefined,
    });
    fixture.destroy();
  });

  it('leitet bei manueller Teamwahl auf die Beitrittsseite und behält den Blitzlicht-Tab', async () => {
    localStorage.removeItem('arsnova-participant-ABC123');
    localStorage.removeItem('arsnova-nickname-ABC123');
    routeQueryParams['tab'] = 'quickFeedback';
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 2,
      allowCustomNicknames: false,
      anonymousMode: false,
      teamMode: true,
      teamAssignment: 'MANUAL',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const navSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    expect(joinMutateMock).not.toHaveBeenCalled();
    expect(fixture.componentInstance.quickFeedbackIdentityError()).toBeNull();
    expect(navSpy).toHaveBeenCalledWith(['join', 'ABC123'], {
      queryParams: { tab: 'quickFeedback' },
    });
    fixture.destroy();
  });

  it('selektiert Q&A-Fragen per Tier-Badge und hebt die Auswahl wieder auf', () => {
    localStorage.setItem('arsnova-nickname-ABC123', 'Roter Drache 2');
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.activeChannel.set('qa');
    component.sessionSettings.set({
      type: 'Q_AND_A',
      status: 'ACTIVE',
      title: 'Offene Fragen',
      nicknameTheme: 'KINDERGARTEN',
      anonymousMode: false,
    } as never);
    component.qaQuestions.set([
      {
        passagesRedacted: false,
        id: 'question-1',
        text: 'Wie viel Stoff ist klausurrelevant?',
        upvoteCount: 2,
        positiveVoteCount: 5,
        negativeVoteCount: 3,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        authorNickname: 'Roter Drache 2',
        myVote: null,
        isOwn: false,
        hasUpvoted: false,
      },
      {
        passagesRedacted: false,
        id: 'question-2',
        text: 'Gibt es eine Musterlösung?',
        upvoteCount: 1,
        positiveVoteCount: 1,
        negativeVoteCount: 0,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:05:00.000Z',
        authorNickname: 'Grüner Frosch',
        myVote: null,
        isOwn: false,
        hasUpvoted: false,
      },
    ]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const voteArrows = host.querySelectorAll('.session-qa-card__vote-arrow');
    expect(voteArrows).toHaveLength(4);
    const netCount = host.querySelector('.session-qa-card__vote-count');
    expect(netCount?.textContent?.trim()).toBe('2');
    expect(netCount?.classList.contains('session-qa-card__vote-count--positive')).toBe(true);
    const voteStats = host.querySelectorAll('.session-qa-card__vote-stat');
    expect(voteStats[0]?.classList.contains('session-qa-card__vote-stat--up')).toBe(true);
    expect(voteStats[0]?.textContent).toContain('5');
    expect(voteStats[0]?.querySelector('mat-icon')?.textContent?.trim()).toBe('thumb_up');
    expect(voteStats[1]?.classList.contains('session-qa-card__vote-stat--down')).toBe(true);
    expect(voteStats[1]?.textContent).toContain('3');
    expect(voteStats[1]?.querySelector('mat-icon')?.textContent?.trim()).toBe('thumb_down');
    expect(voteArrows[0]?.getAttribute('aria-label')).toBe('Positiv bewerten');
    expect(voteArrows[1]?.getAttribute('aria-label')).toBe('Negativ bewerten');
    expect(component.qaVoteAriaLabel({ ...component.qaQuestions()[0]!, myVote: 'UP' }, 'UP')).toBe(
      'Positivbewertung zurücknehmen',
    );
    const badges = host.querySelectorAll('.session-qa-card__author-icon');
    expect(badges[0]?.querySelector('img')?.getAttribute('src')).toMatch(/emoji_u1f409\.svg$/);
    expect(badges[0]?.textContent?.trim()).toBe('2');
    (badges[0] as HTMLButtonElement).click();
    fixture.detectChanges();

    let cards = host.querySelectorAll('.session-qa-card');

    expect(component.qaSelectedAuthorNickname()).toBe('Roter Drache 2');
    expect(cards).toHaveLength(1);
    expect(cards[0]?.className).toContain('session-qa-card--author-selected');

    (host.querySelector('.session-qa-card__author-icon') as HTMLButtonElement).click();
    fixture.detectChanges();
    cards = host.querySelectorAll('.session-qa-card');

    expect(component.qaSelectedAuthorNickname()).toBeNull();
    expect(cards).toHaveLength(2);
    expect(cards[0]?.className).not.toContain('session-qa-card--author-selected');

    (host.querySelectorAll('.session-qa-card__author-icon')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    cards = host.querySelectorAll('.session-qa-card');

    expect(component.qaSelectedAuthorNickname()).toBe('Grüner Frosch');
    expect(cards).toHaveLength(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    cards = host.querySelectorAll('.session-qa-card');

    expect(component.qaSelectedAuthorNickname()).toBeNull();
    expect(cards).toHaveLength(2);
    expect(cards[1]?.className).not.toContain('session-qa-card--author-selected');
    fixture.destroy();
  });

  it('zeigt die Bewertungsdifferenz auch bei eigenen Fragen ohne Abstimm-Pfeile', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.activeChannel.set('qa');
    component.sessionSettings.set({
      type: 'Q_AND_A',
      status: 'ACTIVE',
      title: 'Offene Fragen',
      nicknameTheme: 'KINDERGARTEN',
      anonymousMode: false,
    } as never);
    component.qaQuestions.set([
      {
        passagesRedacted: false,
        id: 'own-question',
        text: 'Meine Frage',
        upvoteCount: -2,
        positiveVoteCount: 1,
        negativeVoteCount: 3,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        myVote: null,
        isOwn: true,
        hasUpvoted: false,
      },
    ]);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const card = host.querySelector('.session-qa-card--own');
    expect(card).not.toBeNull();
    expect(card?.querySelector('.session-qa-card__vote-arrow')).toBeNull();
    const net = card?.querySelector(
      '.session-qa-card__vote-stepper--readonly .session-qa-card__vote-count',
    );
    expect(net?.textContent?.trim()).toBe('-2');
    expect(net?.classList.contains('session-qa-card__vote-count--negative')).toBe(true);
    expect(
      card?.querySelector('.session-qa-card__vote-stepper--readonly')?.getAttribute('aria-label'),
    ).toContain('Bewertungsdifferenz');
    expect(
      card?.querySelector('.session-qa-card__votes .session-qa-card__vote-stat--up'),
    ).not.toBeNull();
    expect(
      card?.querySelector('.session-qa-card__votes .session-qa-card__vote-stat--down'),
    ).not.toBeNull();
    expect(
      card?.querySelector('.session-qa-card__footer .session-qa-card__delete-btn'),
    ).not.toBeNull();
    expect(
      card?.querySelector('.session-qa-card__status-row .session-qa-card__delete-btn'),
    ).toBeNull();
    fixture.destroy();
  });

  it.each([
    { status: 'ACTIVE', isOwn: true, votes: 0, canVote: false },
    { status: 'ACTIVE', isOwn: false, votes: 1, canVote: true },
    { status: 'ARCHIVED', isOwn: false, votes: 0, canVote: false },
  ] as const)(
    'blendet einen Stimmensaldo von null aus ($status, eigener Beitrag: $isOwn)',
    ({ status, isOwn, votes, canVote }) => {
      const fixture = TestBed.createComponent(SessionVoteComponent);
      const component = fixture.componentInstance;
      component.status.set('ACTIVE');
      component.activeChannel.set('qa');
      component.sessionSettings.set({ type: 'Q_AND_A', status: 'ACTIVE' } as never);
      component.qaQuestions.set([
        {
          id: 'zero-net-question',
          text: 'Gibt es dazu ein Beispiel?',
          passagesRedacted: false,
          upvoteCount: 0,
          positiveVoteCount: votes,
          negativeVoteCount: votes,
          status,
          createdAt: '2026-03-13T12:00:00.000Z',
          myVote: null,
          isOwn,
          hasUpvoted: false,
        },
      ]);
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const card = host.querySelector('.session-qa-card');
      expect(card).not.toBeNull();
      expect(card?.querySelector('.session-qa-card__vote-count')).toBeNull();
      expect(card?.querySelector('.session-qa-card__vote-stepper--readonly')).toBeNull();
      const counters = card?.querySelector('.session-qa-card__votes');
      expect(counters?.getAttribute('aria-label')).toBe(`${votes} dafür, ${votes} dagegen`);
      expect(counters?.querySelector('.session-qa-card__vote-stat--up span')?.textContent).toBe(
        `${votes}`,
      );
      expect(counters?.querySelector('.session-qa-card__vote-stat--down span')?.textContent).toBe(
        `${votes}`,
      );
      const arrows = card?.querySelectorAll<HTMLButtonElement>('.session-qa-card__vote-arrow');
      expect(arrows).toHaveLength(canVote ? 2 : 0);
      if (canVote) {
        expect(arrows?.[0]?.disabled).toBe(false);
        expect(arrows?.[1]?.disabled).toBe(false);
      }
      fixture.destroy();
    },
  );

  it('zeigt bei aktiver Quizfrage den Abstimmen-Button im unteren Aktionsanker', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 0,
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      timer: 60,
      difficulty: 'MEDIUM' as const,
      answers: [
        { id: 'a1', text: 'Rot' },
        { id: 'a2', text: 'Blau' },
      ],
      activeAt: MOCK_SERVER_TIME,
      participantCount: 6,
      totalVotes: 1,
      currentRound: 1,
    });
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'MOOD',
      locked: false,
      totalVotes: 3,
      distribution: { POSITIVE: 1, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.currentQuestion()).not.toBeNull();
      },
      { timeout: 3000, interval: 10 },
    );

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-answers')).not.toBeNull();
    const bottomActions = host.querySelector('.vote-page__bottom-actions') as HTMLElement | null;
    expect(bottomActions?.className).toContain('vote-page__bottom-actions--floating');
    expect(host.querySelector('.vote-page__bottom-actions #vote-submit')).not.toBeNull();
    fixture.destroy();
  });

  it('zeigt Kanal-Tabs für Quiz, Q&A und Blitzlicht', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen aus dem Publikum', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Quiz');
    expect(text).toContain('Q&A');
    expect(text).toContain('Blitzlicht');
    fixture.destroy();
  });

  it('hält mobile Kanal-Tabs unter der Top-Toolbar, ohne den Toolbar-Offset doppelt zu zählen', () => {
    const voteStyles = readFileSync(
      resolve(process.cwd(), 'src/app/features/session/session-vote/session-vote.component.scss'),
      'utf8',
    );
    const appStyles = readFileSync(resolve(process.cwd(), 'src/app/app.component.scss'), 'utf8');
    const mobileTabs = voteStyles.match(
      /@media \(max-width: 599px\) \{[\s\S]*?\.session-channel-tabs-shell \{[\s\S]*?\n {2}\}/,
    )?.[0];
    const toolbarFixedBlock = appStyles.match(/\.app-main--toolbar-fixed \{[\s\S]*?\n\}/)?.[0];
    const toolbarFixedStickyTop = toolbarFixedBlock?.match(
      /--vote-channel-tabs-sticky-top:\s*([^;]+);/,
    )?.[1];

    expect(mobileTabs).toBeTruthy();
    expect(mobileTabs).toContain('z-index: 8');
    expect(mobileTabs).toContain('top: calc(var(--vote-channel-tabs-sticky-top, 0.5rem) + 1rem)');
    expect(mobileTabs).not.toContain('z-index: 10');
    expect(toolbarFixedBlock).toMatch(/padding-top:\s*calc\(/);
    expect(toolbarFixedBlock).toContain('4rem');
    expect(toolbarFixedBlock).toContain('var(--app-service-status-banner-height, 0px)');
    expect(toolbarFixedBlock).toContain('var(--app-service-status-banner-gap, 0px)');
    expect(toolbarFixedStickyTop).toBe('var(--host-mobile-toolbar-gap, 0.5rem)');
    expect(toolbarFixedStickyTop).not.toContain('4rem');
  });

  it('hebt die präsentierte Q&A-Frage nur per Primary-Rand hervor', () => {
    const voteStyles = readFileSync(
      resolve(process.cwd(), 'src/app/features/session/session-vote/session-vote.component.scss'),
      'utf8',
    );
    const globalStyles = readFileSync(resolve(process.cwd(), 'src/styles.scss'), 'utf8');
    const playfulStyles = readFileSync(
      resolve(process.cwd(), 'src/styles/playful-inner-chrome.scss'),
      'utf8',
    );

    expect(voteStyles).toMatch(
      /\.session-qa-card--pinned \{[^}]*--qa-card-border-start-width:\s*1\.5px;[^}]*border:\s*var\(--qa-card-border-start-width\) solid var\(--mat-sys-primary\)/,
    );
    expect(voteStyles).not.toMatch(
      /\.session-qa-card--pinned \{[^}]*background:\s*var\(--mat-sys-primary-container\)/,
    );
    expect(voteStyles).not.toMatch(
      /\.session-qa-card--pinned \{[^}]*color:\s*var\(--mat-sys-on-primary-container\)/,
    );
    expect(globalStyles).not.toMatch(
      /\.session-qa-card--pinned \.markdown-body[\s\S]*?color:\s*var\(--mat-sys-on-primary-container\)/,
    );
    expect(playfulStyles).not.toContain('@mixin app-playful-qa-hero-card-light');
    expect(playfulStyles).not.toContain('@mixin app-playful-qa-hero-card-dark');
    expect(playfulStyles).toContain('html.preset-playful.dark');
    expect(playfulStyles).toMatch(
      /\.vote-page \.session-qa-card\.session-qa-card--pinned \{[\s\S]*?border:\s*1\.5px solid var\(--mat-sys-primary\)/,
    );
  });

  it('hält Vote-Tokens und Timer-Styles ohne ::ng-deep / 999px', () => {
    const voteStyles = readFileSync(
      resolve(process.cwd(), 'src/app/features/session/session-vote/session-vote.component.scss'),
      'utf8',
    );
    const globalStyles = readFileSync(resolve(process.cwd(), 'src/styles.scss'), 'utf8');

    expect(voteStyles).not.toContain('999px');
    expect(voteStyles).not.toContain('::ng-deep');
    expect(voteStyles).toMatch(
      /\.session-qa-sort-hint \{[^}]*max-width:\s*100%[^}]*overflow-wrap:\s*anywhere/,
    );
    expect(voteStyles).not.toContain('font-weight: 800');
    expect(voteStyles).not.toContain('rgba(0, 0, 0');
    expect(voteStyles).toMatch(/border-radius:\s*var\(--mat-sys-corner-full\)/);
    expect(voteStyles).toMatch(/\.vote-countdown[^{]*\{[\s\S]*?&--urgent\s*\{[^}]*--mat-sys-error/);
    expect(voteStyles).toContain('@keyframes vote-player-badge-arrive');
    expect(voteStyles).toContain('animation: important-error-pulse');
    expect(voteStyles).not.toMatch(/@keyframes important-error-pulse\s*\{/);
    expect(globalStyles).toMatch(/@keyframes important-error-pulse\s*\{/);
    expect(globalStyles).toMatch(/\.vote-timer-a11y__option \.mat-button-toggle-button\s*\{/);
    expect(globalStyles).toMatch(
      /\.vote-timer-a11y__option \.mat-button-toggle-label-content\s*\{/,
    );
    expect(voteStyles).toMatch(
      /\.vote-team-reward[\s\S]*?&--leader \{[\s\S]*primary-container\) 55%, var\(--mat-sys-surface\)/,
    );
    expect(voteStyles).not.toMatch(/primary-container\) 55%, white/);
  });

  it('zeigt nach frischem Join im spielerischen Lobby-Client einen einmaligen Arrival-Moment', async () => {
    localStorage.setItem('arsnova-nickname-ABC123', 'Ada');
    setParticipantJoinArrival('ABC123');
    setConfirmedParticipantTeam('ABC123', {
      id: '22222222-2222-4222-8222-222222222222',
      name: ':apple:',
      color: '#1E88E5',
    });
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      preset: 'PLAYFUL',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      teamMode: true,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    getParticipantSelfQueryMock.mockResolvedValue({
      id: '11111111-1111-4111-8111-111111111111',
      nickname: 'Ada',
      teamId: '22222222-2222-4222-8222-222222222222',
      teamName: ':apple:',
    });
    getTeamsQueryMock.mockResolvedValue({
      teamCount: 1,
      teams: [
        {
          id: '22222222-2222-4222-8222-222222222222',
          name: ':apple:',
          color: '#1E88E5',
          memberCount: 2,
        },
      ],
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-player-badge--arrival')).not.toBeNull();
    expect(host.querySelector('.vote-lobby--arrival')).not.toBeNull();
    expect(host.querySelector('.vote-player-badge__team-emoji')?.textContent).toBe('🍎');
    expect(host.textContent ?? '').toContain('Perfekt!');
    expect(host.textContent ?? '').toContain('wartet schon auf dich.');
    expect(sessionStorage.getItem('arsnova-join-arrival:ABC123')).toBeNull();
    expect(peekConfirmedParticipantTeam('ABC123')).toBeNull();
    fixture.destroy();
  });

  it('unterdrueckt den Arrival-Moment, wenn Belohnungseffekte deaktiviert sind', async () => {
    localStorage.setItem('arsnova-nickname-ABC123', 'Ada');
    setParticipantJoinArrival('ABC123');
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      preset: 'PLAYFUL',
      enableRewardEffects: false,
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-player-badge--arrival')).toBeNull();
    expect(host.querySelector('.vote-lobby--arrival')).toBeNull();
    expect(sessionStorage.getItem('arsnova-join-arrival:ABC123')).toBeNull();
    fixture.destroy();
  });

  it('behaelt das Arrival-Flag bis zum ersten erfolgreichen Session-Load', async () => {
    localStorage.setItem('arsnova-nickname-ABC123', 'Ada');
    setParticipantJoinArrival('ABC123');
    getInfoQueryMock.mockRejectedValueOnce(new Error('temporary offline')).mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      preset: 'PLAYFUL',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.vote-player-badge--arrival')).toBeNull();
    expect(hasParticipantJoinArrival('ABC123')).toBe(true);
    getInfoForReconnectQueryMock.mockClear();
    const fallbackState = fixture.componentInstance as unknown as {
      sessionFallbackActive: boolean;
      lastSessionInfoRetryAt: number;
    };
    fallbackState.sessionFallbackActive = true;
    fallbackState.lastSessionInfoRetryAt = 0;

    await (
      fixture.componentInstance as unknown as { refreshSessionInfoFallback: () => Promise<void> }
    ).refreshSessionInfoFallback();
    fixture.detectChanges();

    expect(getInfoForReconnectQueryMock).toHaveBeenCalledWith({
      code: 'ABC123',
      anonymousClientId: expect.any(String),
    });
    expect(host.querySelector('.vote-player-badge--arrival')).not.toBeNull();
    expect(sessionStorage.getItem('arsnova-join-arrival:ABC123')).toBeNull();
    fixture.destroy();
  });

  it.each([false, true])(
    'behält das laufende Blitzlicht bei Abruffehlern (manueller Tab: %s)',
    async (manual) => {
      getInfoQueryMock.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        serverTime: MOCK_SERVER_TIME,
        code: 'ABC123',
        type: 'QUIZ',
        status: 'ACTIVE',
        quizName: 'Team-Quiz',
        title: null,
        participantCount: 6,
        channels: {
          quiz: { enabled: true },
          qa: { enabled: false, open: false, title: null, moderationMode: false },
          quickFeedback: { enabled: true, open: true },
        },
      });
      currentQuestionQueryMock.mockResolvedValue(null);
      quickFeedbackResultsQueryMock.mockResolvedValue({
        type: 'MOOD',
        locked: false,
        totalVotes: 12,
        distribution: { POSITIVE: 5, NEUTRAL: 4, NEGATIVE: 3 },
        currentRound: 2,
      });

      const fixture = TestBed.createComponent(SessionVoteComponent);
      fixture.detectChanges();
      await flushComponentAfterStable(fixture, 50);
      fixture.detectChanges();

      const component = fixture.componentInstance;
      const host = fixture.nativeElement as HTMLElement;
      if (manual) component.selectChannel('quickFeedback');
      const panel = host.querySelector('app-feedback-vote');
      expect(panel?.textContent).toContain('Vergleichsrunde');
      expect(component.activeChannel()).toBe('quickFeedback');
      const internals = component as unknown as { refreshQuickFeedbackResult: () => Promise<void> };
      const current = component.quickFeedbackResult();
      const pending = Promise.withResolvers<typeof current>();
      quickFeedbackResultsQueryMock.mockReturnValueOnce(pending.promise);
      const refresh = internals.refreshQuickFeedbackResult();
      fixture.detectChanges();
      expect(host.querySelector('app-feedback-vote')).toBe(panel);

      pending.reject(new Error('Failed to fetch'));
      await refresh;
      fixture.detectChanges();
      expect(component.activeChannel()).toBe('quickFeedback');
      expect(component.quickFeedbackResult()).toBe(current);
      expect(host.querySelector('app-feedback-vote')).toBe(panel);
      expect(panel?.textContent).toContain('Vergleichsrunde');

      quickFeedbackResultsQueryMock.mockResolvedValueOnce({ ...current, totalVotes: 13 });
      await internals.refreshQuickFeedbackResult();
      fixture.detectChanges();
      expect(component.quickFeedbackResult()?.totalVotes).toBe(13);
      expect(host.querySelector('app-feedback-vote')).toBe(panel);

      quickFeedbackResultsQueryMock.mockRejectedValueOnce({ data: { code: 'NOT_FOUND' } });
      await internals.refreshQuickFeedbackResult();
      fixture.detectChanges();
      expect(component.quickFeedbackResult()).toBeNull();
      expect(host.textContent).not.toContain('Vergleichsrunde');
      fixture.destroy();
    },
  );

  it('pollt Blitzlicht-Ergebnisse nur während eines Subscription-Ausfalls', async () => {
    vi.useFakeTimers();
    type QuickFeedbackHandlers = {
      onData: (data: unknown) => void;
      onError: () => void;
      onComplete: () => void;
    };
    const handlers: QuickFeedbackHandlers[] = [];
    const unsubscribe = vi.fn();
    quickFeedbackOnResultsSubscribeMock.mockImplementation(
      (_input: unknown, options: QuickFeedbackHandlers) => {
        handlers.push(options);
        return { unsubscribe };
      },
    );
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'MOOD',
      locked: false,
      totalVotes: 3,
      distribution: { POSITIVE: 1, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Team-Quiz',
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    component.activeChannel.set('quickFeedback');
    const internals = component as unknown as {
      ensureQuickFeedbackSubscription: () => void;
      startFallbackPolling: (immediate?: boolean) => void;
      pollTimer: ReturnType<typeof setInterval> | null;
      quickFeedbackFallbackActive: boolean;
    };

    internals.ensureQuickFeedbackSubscription();
    expect(handlers).toHaveLength(1);
    handlers[0]?.onData({
      type: 'MOOD',
      locked: false,
      totalVotes: 2,
      distribution: { POSITIVE: 1, NEUTRAL: 1, NEGATIVE: 0 },
      currentRound: 1,
    });
    quickFeedbackResultsQueryMock.mockClear();

    internals.startFallbackPolling(true);
    expect(internals.pollTimer).toBeNull();
    expect(quickFeedbackResultsQueryMock).not.toHaveBeenCalled();

    handlers[0]?.onError();
    await Promise.resolve();
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(quickFeedbackResultsQueryMock).toHaveBeenCalledOnce();
    quickFeedbackResultsQueryMock.mockClear();

    await vi.advanceTimersByTimeAsync(2000);
    expect(quickFeedbackResultsQueryMock).toHaveBeenCalled();
    expect(handlers).toHaveLength(2);

    handlers[1]?.onData({
      type: 'MOOD',
      locked: false,
      totalVotes: 4,
      distribution: { POSITIVE: 2, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 2,
    });

    expect(internals.quickFeedbackFallbackActive).toBe(false);
    expect(component.quickFeedbackResult()?.totalVotes).toBe(4);
    expect(component.quickFeedbackResult()?.currentRound).toBe(2);
    fixture.destroy();
  });

  it('ignoriert eine verspätete HTTP-Antwort aus einem früheren Subscription-Ausfall', async () => {
    type MoodResult = {
      type: 'MOOD';
      locked: boolean;
      totalVotes: number;
      distribution: { POSITIVE: number; NEUTRAL: number; NEGATIVE: number };
      currentRound: number;
    };
    const fallbackResolvers: Array<(result: MoodResult) => void> = [];
    quickFeedbackResultsQueryMock.mockImplementation(
      () =>
        new Promise<MoodResult>((resolve) => {
          fallbackResolvers.push(resolve);
        }),
    );

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Team-Quiz',
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    component.quickFeedbackResult.set({
      type: 'MOOD',
      locked: false,
      totalVotes: 4,
      distribution: { POSITIVE: 2, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 2,
    });
    const internals = component as unknown as {
      activateQuickFeedbackFallback: () => void;
      deactivateQuickFeedbackFallback: () => void;
    };

    internals.activateQuickFeedbackFallback();
    expect(fallbackResolvers).toHaveLength(1);
    internals.deactivateQuickFeedbackFallback();
    component.quickFeedbackResult.set({
      type: 'MOOD',
      locked: false,
      totalVotes: 4,
      distribution: { POSITIVE: 2, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 2,
    });
    internals.activateQuickFeedbackFallback();
    expect(fallbackResolvers).toHaveLength(2);

    fallbackResolvers[1]?.({
      type: 'MOOD',
      locked: false,
      totalVotes: 5,
      distribution: { POSITIVE: 2, NEUTRAL: 2, NEGATIVE: 1 },
      currentRound: 2,
    });
    await Promise.resolve();
    expect(component.quickFeedbackResult()?.totalVotes).toBe(5);

    fallbackResolvers[0]?.({
      type: 'MOOD',
      locked: false,
      totalVotes: 3,
      distribution: { POSITIVE: 1, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 1,
    });
    await Promise.resolve();

    expect(component.quickFeedbackResult()?.totalVotes).toBe(5);
    expect(component.quickFeedbackResult()?.currentRound).toBe(2);
    fixture.destroy();
  });

  it.each(['Erfolg', 'Fehler'] as const)(
    'ignoriert einen verspäteten HTTP-%s aus einem älteren parallelen Refresh',
    async (staleOutcome) => {
      type MoodResult = {
        type: 'MOOD';
        locked: boolean;
        totalVotes: number;
        distribution: { POSITIVE: number; NEUTRAL: number; NEGATIVE: number };
        currentRound: number;
      };
      const fallbackRequests: Array<{
        resolve: (result: MoodResult) => void;
        reject: (error: Error) => void;
      }> = [];
      quickFeedbackResultsQueryMock.mockImplementation(
        () =>
          new Promise<MoodResult>((resolve, reject) => {
            fallbackRequests.push({ resolve, reject });
          }),
      );

      const fixture = TestBed.createComponent(SessionVoteComponent);
      const component = fixture.componentInstance;
      component.status.set('ACTIVE');
      component.sessionSettings.set({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        code: 'ABC123',
        type: 'QUIZ',
        status: 'ACTIVE',
        serverTime: MOCK_SERVER_TIME,
        quizName: 'Team-Quiz',
        participantCount: 6,
        preset: 'SERIOUS',
        channels: {
          quiz: { enabled: true },
          qa: { enabled: false, open: false, title: null, moderationMode: false },
          quickFeedback: { enabled: true, open: true },
        },
      } as never);
      const internals = component as unknown as {
        refreshQuickFeedbackResult: () => Promise<void>;
      };

      const staleRequest = internals.refreshQuickFeedbackResult();
      const currentRequest = internals.refreshQuickFeedbackResult();
      expect(fallbackRequests).toHaveLength(2);
      fallbackRequests[1]?.resolve({
        type: 'MOOD',
        locked: false,
        totalVotes: 5,
        distribution: { POSITIVE: 2, NEUTRAL: 2, NEGATIVE: 1 },
        currentRound: 2,
      });
      await currentRequest;

      if (staleOutcome === 'Erfolg') {
        fallbackRequests[0]?.resolve({
          type: 'MOOD',
          locked: false,
          totalVotes: 3,
          distribution: { POSITIVE: 1, NEUTRAL: 1, NEGATIVE: 1 },
          currentRound: 1,
        });
      } else {
        fallbackRequests[0]?.reject(new Error('outdated fallback failure'));
      }
      await staleRequest;

      expect(component.quickFeedbackResult()?.totalVotes).toBe(5);
      expect(component.quickFeedbackResult()?.currentRound).toBe(2);
      fixture.destroy();
    },
  );

  it('lässt pro Fallback-Generation höchstens eine langsame HTTP-Abfrage gleichzeitig laufen', async () => {
    let resolveFallback!: (result: {
      type: 'MOOD';
      locked: boolean;
      totalVotes: number;
      distribution: { POSITIVE: number; NEUTRAL: number; NEGATIVE: number };
      currentRound: number;
    }) => void;
    quickFeedbackResultsQueryMock.mockReturnValueOnce(
      new Promise<Parameters<typeof resolveFallback>[0]>((resolve) => {
        resolveFallback = resolve;
      }),
    );

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Team-Quiz',
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    const internals = component as unknown as {
      quickFeedbackFallbackActive: boolean;
      quickFeedbackFallbackGeneration: number;
      refreshQuickFeedbackResult: (options: { fallbackGeneration: number }) => Promise<void>;
    };
    internals.quickFeedbackFallbackActive = true;
    internals.quickFeedbackFallbackGeneration = 7;

    const slowRequest = internals.refreshQuickFeedbackResult({ fallbackGeneration: 7 });
    await internals.refreshQuickFeedbackResult({ fallbackGeneration: 7 });
    expect(quickFeedbackResultsQueryMock).toHaveBeenCalledOnce();

    resolveFallback({
      type: 'MOOD',
      locked: false,
      totalVotes: 5,
      distribution: { POSITIVE: 2, NEUTRAL: 2, NEGATIVE: 1 },
      currentRound: 2,
    });
    await slowRequest;

    expect(component.quickFeedbackResult()?.totalVotes).toBe(5);
    expect(component.quickFeedbackResult()?.currentRound).toBe(2);
    fixture.destroy();
  });

  it('ignoriert einen Sichtbarkeits-Refresh nach einem neueren WebSocket-Ergebnis', async () => {
    let subscriptionHandlers!: { onData: (result: unknown) => void };
    quickFeedbackOnResultsSubscribeMock.mockImplementation(
      (_input: unknown, handlers: { onData: (result: unknown) => void }) => {
        subscriptionHandlers = handlers;
        return { unsubscribe: vi.fn() };
      },
    );
    let resolveRefresh!: (result: {
      type: 'MOOD';
      locked: boolean;
      totalVotes: number;
      distribution: { POSITIVE: number; NEUTRAL: number; NEGATIVE: number };
      currentRound: number;
    }) => void;
    quickFeedbackResultsQueryMock.mockReturnValueOnce(
      new Promise<Parameters<typeof resolveRefresh>[0]>((resolve) => {
        resolveRefresh = resolve;
      }),
    );

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Team-Quiz',
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    const internals = component as unknown as {
      ensureQuickFeedbackSubscription: () => void;
      refreshQuickFeedbackResult: () => Promise<void>;
    };

    internals.ensureQuickFeedbackSubscription();
    const visibilityRefresh = internals.refreshQuickFeedbackResult();
    subscriptionHandlers.onData({
      type: 'MOOD',
      locked: false,
      totalVotes: 6,
      distribution: { POSITIVE: 3, NEUTRAL: 2, NEGATIVE: 1 },
      currentRound: 2,
    });
    resolveRefresh({
      type: 'MOOD',
      locked: false,
      totalVotes: 4,
      distribution: { POSITIVE: 2, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 1,
    });
    await visibilityRefresh;

    expect(component.quickFeedbackResult()?.totalVotes).toBe(6);
    expect(component.quickFeedbackResult()?.currentRound).toBe(2);
    fixture.destroy();
  });

  it('legt beim direkten Einstieg ins offene Blitzlicht vor der ersten Stimme eine Teilnahme an', async () => {
    localStorage.removeItem('arsnova-participant-ABC123');
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: null,
      title: null,
      participantCount: 1,
      anonymousMode: true,
      allowCustomNicknames: false,
      channels: {
        quiz: { enabled: false },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    joinMutateMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '22222222-2222-4222-8222-222222222222',
      participantNickname: 'Teilnehmende 2',
      rejoinToken: 'participant-capability-abcdefghijklmnopqrstuvwxyz',
      productFeedbackClaimToken: 'product-feedback-claim-abcdefghijklmnopqrstuvwxyz',
      enableTimerAccommodation: false,
      teamId: null,
      teamName: null,
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'MOOD',
      locked: false,
      totalVotes: 0,
      distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    expect(joinMutateMock).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.participantId()).toBe('22222222-2222-4222-8222-222222222222');
    expect(localStorage.getItem('arsnova-participant-ABC123')).toBe(
      '22222222-2222-4222-8222-222222222222',
    );
    expect(localStorage.getItem('arsnova-participant-capability-ABC123')).toBe(
      'participant-capability-abcdefghijklmnopqrstuvwxyz',
    );

    const feedbackVote = fixture.debugElement.query(By.directive(FeedbackVoteComponent))
      .componentInstance as FeedbackVoteComponent;
    await feedbackVote.vote('POSITIVE');

    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledWith({
      sessionCode: 'ABC123',
      currentRound: 1,
      voterId: '22222222-2222-4222-8222-222222222222',
      value: 'POSITIVE',
    });
    fixture.destroy();
  });

  it('zeigt nach fehlgeschlagener Blitzlicht-Teilnahme einen Retry und stellt die Abstimmung wieder her', async () => {
    localStorage.removeItem('arsnova-participant-ABC123');
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: null,
      title: null,
      participantCount: 1,
      anonymousMode: true,
      allowCustomNicknames: false,
      channels: {
        quiz: { enabled: false },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'MOOD',
      locked: false,
      totalVotes: 0,
      distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
      currentRound: 1,
    });
    joinMutateMock.mockRejectedValueOnce(new Error('temporarily unavailable'));

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    expect(fixture.componentInstance.quickFeedbackIdentityError()).toBe(
      'Abstimmung fehlgeschlagen.',
    );
    expect(fixture.debugElement.query(By.directive(FeedbackVoteComponent))).toBeNull();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Erneut versuchen');

    const retryResult = {
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '22222222-2222-4222-8222-222222222222',
      participantNickname: 'Teilnehmende 2',
      rejoinToken: 'participant-capability-abcdefghijklmnopqrstuvwxyz',
      productFeedbackClaimToken: 'product-feedback-claim-abcdefghijklmnopqrstuvwxyz',
      enableTimerAccommodation: false,
      teamId: null,
      teamName: null,
    };
    let resolveRetry!: (value: typeof retryResult) => void;
    joinMutateMock.mockReturnValue(
      new Promise<typeof retryResult>((resolve) => {
        resolveRetry = resolve;
      }),
    );
    const retryPromise = fixture.componentInstance.retryQuickFeedbackParticipantIdentity();
    await Promise.resolve();
    fixture.detectChanges();

    const retryButton = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="quick-feedback-identity-retry"]',
    );
    expect(fixture.componentInstance.quickFeedbackIdentityPending()).toBe(true);
    expect(retryButton?.disabled).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Wird geladen…');

    resolveRetry(retryResult);
    await retryPromise;
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    expect(joinMutateMock).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.quickFeedbackIdentityPending()).toBe(false);
    expect(fixture.componentInstance.quickFeedbackIdentityError()).toBeNull();
    expect(fixture.debugElement.query(By.directive(FeedbackVoteComponent))).not.toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('.feedback-vote__mood-btn')).toBe(
      document.activeElement,
    );
    fixture.destroy();
  });

  it('zeigt im Q&A-Tab einen Geschlossen-Hinweis statt Eingabeformular', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: false, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.activeChannel.set('qa');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain(
      'Die Moderation hat den Q&A-Kanal geschlossen. Fragen und Bewertungen sind gerade nicht möglich.',
    );
    expect(host.querySelector('#qa-draft')).toBeNull();
    fixture.destroy();
  });

  it('zeigt im Q&A-Tab die offene Frist mit Restzeit wie auf dem Host', async () => {
    const closesAt = new Date(Date.parse(MOCK_SERVER_TIME) + 23 * 60 * 60_000).toISOString();
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      serverNow: MOCK_SERVER_TIME,
      sessionLifecycleRevision: 1,
      expiresAt: '2099-01-01T00:00:00.000Z',
      qaClosesAt: closesAt,
      timeZone: 'Europe/Berlin',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: {
          enabled: true,
          open: true,
          title: 'Fragen',
          moderationMode: false,
          state: 'OPEN',
          closesAt,
        },
        quickFeedback: { enabled: false, open: false },
      },
    });
    qaListQueryMock.mockResolvedValue({
      questions: [],
      state: 'ACTIVE',
      sessionLifecycleRevision: 1,
      serverNow: MOCK_SERVER_TIME,
      expiresAt: '2099-01-01T00:00:00.000Z',
      qaClosesAt: closesAt,
      endedAt: null,
      postProcessingEndsAt: null,
      forumVisibleCount: 12,
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.activeChannel.set('qa');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const deadline = host.querySelector('.session-vote__qa-deadline');
    expect(deadline).not.toBeNull();
    expect(deadline?.classList.contains('session-vote__qa-deadline--expired')).toBe(false);
    expect(deadline?.textContent).toContain('Q&A offen bis');
    expect(
      deadline?.querySelector('.session-vote__qa-deadline-absolute')?.textContent?.length,
    ).toBeGreaterThan(0);
    expect(deadline?.textContent).toMatch(/in 23 (Stunden|hours)/i);
    expect(component.qaForumVisibleCount()).toBe(12);
    expect(deadline?.querySelector('.session-vote__qa-deadline-count')?.textContent).toContain(
      '12 Fragen',
    );
    expect(host.querySelector('.session-vote__qa-deadline button')).toBeNull();
    expect(host.textContent).not.toContain('Q&A-Einstellungen');
    fixture.destroy();
  });

  it('zeigt Kurzstatus eigener Fragen und Leerzustand mit Quota-/Frist-Hinweis', async () => {
    const closesAt = new Date(Date.parse(MOCK_SERVER_TIME) + 23 * 60 * 60_000).toISOString();
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      serverNow: MOCK_SERVER_TIME,
      sessionLifecycleRevision: 1,
      expiresAt: '2099-01-01T00:00:00.000Z',
      qaClosesAt: closesAt,
      timeZone: 'Europe/Berlin',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: {
          enabled: true,
          open: true,
          title: 'Fragen',
          moderationMode: true,
          state: 'OPEN',
          closesAt,
        },
        quickFeedback: { enabled: false, open: false },
      },
    });
    qaListQueryMock.mockResolvedValue({
      questions: [],
      state: 'ACTIVE',
      sessionLifecycleRevision: 1,
      serverNow: MOCK_SERVER_TIME,
      expiresAt: '2099-01-01T00:00:00.000Z',
      qaClosesAt: closesAt,
      endedAt: null,
      postProcessingEndsAt: null,
      forumVisibleCount: 0,
      ownQuestionCounts: { visible: 1, pending: 1, archived: 1 },
      quota: {
        participantQuestionCount: 3,
        participantRemaining: 7,
        sessionQuestionCount: 3,
        sessionRemaining: 197,
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.activeChannel.set('qa');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="vote-qa-own-summary"]')?.textContent).toContain(
      'Deine Fragen:',
    );
    expect(host.textContent).toContain('1 sichtbar');
    expect(host.textContent).toContain('1 in Prüfung');
    expect(host.textContent).toContain('1 beantwortet');
    expect(host.querySelector('[data-testid="vote-qa-empty"]')?.textContent).toMatch(
      /Noch keine Fragen|Noch leer/,
    );
    expect(host.querySelector('.session-qa-empty__hint')?.textContent).toContain(
      'Noch 7 von 10 Fragen möglich',
    );
    expect(host.querySelector('.session-qa-empty__hint')?.textContent).toContain('Offen bis');
    expect(component.qaOwnQuestionsSummaryLabel()).toContain('Deine Fragen:');
    fixture.destroy();
  });

  it('zeigt im Q&A-Tab die abgelaufene Frist ohne Host-Einstellungen', async () => {
    const closesAt = new Date(Date.parse(MOCK_SERVER_TIME) - 60 * 60_000).toISOString();
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      serverNow: MOCK_SERVER_TIME,
      sessionLifecycleRevision: 1,
      expiresAt: '2099-01-01T00:00:00.000Z',
      qaClosesAt: closesAt,
      timeZone: 'Europe/Berlin',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: {
          enabled: true,
          open: false,
          title: 'Fragen',
          moderationMode: false,
          state: 'DEADLINE_EXPIRED',
          closesAt,
        },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.activeChannel.set('qa');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const deadline = host.querySelector('.session-vote__qa-deadline--expired');
    expect(deadline).not.toBeNull();
    expect(deadline?.textContent).toContain('Teilnahmefrist abgelaufen');
    expect(host.textContent).toContain(
      'Die Teilnahmefrist ist abgelaufen. Neue Fragen und Bewertungen sind nicht mehr möglich.',
    );
    expect(host.querySelector('.session-vote__qa-deadline button')).toBeNull();
    fixture.destroy();
  });

  it('zieht Clients nicht automatisch in einen geschlossenen Q&A-Kanal', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: false, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    fixture.detectChanges();

    expect(fixture.componentInstance.activeChannel()).toBe('quiz');
    fixture.destroy();
  });

  it('zeigt im Blitzlicht-Tab einen Geschlossen-Hinweis statt Voting', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.activeChannel.set('quickFeedback');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Blitzlicht geschlossen');
    expect(host.textContent).toContain(
      'Die Moderation hat den Blitzlicht-Kanal geschlossen. Neue Abstimmungen sind gerade nicht möglich.',
    );
    fixture.destroy();
  });

  it('bleibt nach dem Schließen von Blitzlicht im Blitzlicht-Kanal und zeigt den Geschlossen-Hinweis', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.selectChannel('quickFeedback');
    fixture.detectChanges();

    expect(component.activeChannel()).toBe('quickFeedback');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Blitzlicht geschlossen');
    fixture.destroy();
  });

  it('zieht Clients bei laufendem Blitzlicht in den Blitzlicht-Kanal', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'MOOD',
      locked: false,
      totalVotes: 3,
      distribution: { POSITIVE: 1, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.activeChannel()).toBe('quickFeedback');
      },
      { timeout: 3000, interval: 10 },
    );
    fixture.destroy();
  });

  it('lässt Clients manuell vom Blitzlicht zurück in den Q&A-Kanal wechseln', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Team-Quiz',
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    component.quickFeedbackResult.set({
      type: 'MOOD',
      locked: false,
      totalVotes: 3,
      distribution: { POSITIVE: 1, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 1,
    });
    (
      component as unknown as {
        ensureActiveChannel: () => void;
      }
    ).ensureActiveChannel();

    expect(component.activeChannel()).toBe('quickFeedback');

    component.selectChannel('qa');

    expect(component.activeChannel()).toBe('qa');

    component.quickFeedbackResult.set({
      type: 'MOOD',
      locked: false,
      totalVotes: 4,
      distribution: { POSITIVE: 2, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 1,
    });
    (
      component as unknown as {
        ensureActiveChannel: () => void;
      }
    ).ensureActiveChannel();

    expect(component.activeChannel()).toBe('qa');
    fixture.destroy();
  });

  it('übernimmt erste und entfernte Labels nur auf eigenen Q&A-Beiträgen', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const participantId = '11111111-1111-4111-8111-111111111111';
    component.participantId.set(participantId);
    component.status.set('ACTIVE');
    component.sessionSettings.set({
      type: 'Q_AND_A',
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    } as never);
    const own: QaQuestionDTO = {
      id: '22222222-2222-4222-8222-222222222222',
      text: 'Welche Studie stützt das?',
      status: 'ACTIVE',
      createdAt: MOCK_SERVER_TIME,
      upvoteCount: 0,
      passagesRedacted: false,
      myVote: null,
      isOwn: true,
      hasUpvoted: false,
    };
    component.qaQuestions.set([own]);
    await component.setOwnQaLabel({ ...own, isOwn: false }, null);
    expect(qaSetOwnLabelMutateMock).not.toHaveBeenCalled();
    qaSetOwnLabelMutateMock
      .mockResolvedValueOnce({ profile: 'panel', state: 'READY', label: 'perspektive' })
      .mockResolvedValueOnce({ profile: 'panel', state: 'READY', label: null });
    await component.setOwnQaLabel(own, 'perspektive');
    expect(component.qaQuestions()[0]?.moderationLabel?.label).toBe('perspektive');
    expect(qaSetOwnLabelMutateMock).toHaveBeenLastCalledWith({
      questionId: own.id,
      participantId,
      label: 'perspektive',
    });
    await component.setOwnQaLabel(own, null);
    expect(component.qaQuestions()[0]?.moderationLabel?.label).toBeNull();
    expect(component.qaPendingQuestionIds().size).toBe(0);
    fixture.destroy();
  });

  it('gruppiert den Label-Katalog und kennzeichnet das gewählte Label als einzelne Auswahl', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.activeChannel.set('qa');
    component.sessionSettings.set({
      type: 'Q_AND_A',
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    } as never);
    component.qaCustomLabels.set(['Zukunftsfrage', 'Datenschutz folgen']);
    component.qaQuestions.set([
      {
        id: 'own-panel-question',
        text: 'Welche Perspektive fehlt?',
        status: 'ACTIVE',
        createdAt: MOCK_SERVER_TIME,
        upvoteCount: 0,
        passagesRedacted: false,
        myVote: null,
        isOwn: true,
        hasUpvoted: false,
        moderationLabel: {
          profile: 'panel',
          state: 'READY',
          label: 'perspektive',
          assignedByAi: true,
        },
      },
    ]);
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector(
      '[data-testid="qa-own-label"]',
    ) as HTMLButtonElement;
    expect(trigger.textContent).toContain('Fehlende Perspektive (KI)');
    const footerEnd = trigger.closest('.session-qa-card__footer-end');
    expect(Array.from(footerEnd?.querySelectorAll(':scope > button') ?? [])).toEqual([
      trigger,
      footerEnd?.querySelector('.session-qa-card__delete-btn'),
    ]);
    trigger.click();
    fixture.detectChanges();

    const menu = document.getElementById(trigger.getAttribute('aria-controls') ?? '');
    const groups = menu?.querySelectorAll('[role="group"]');
    expect(groups).toHaveLength(3);
    expect(groups?.[0]?.textContent).toContain('Labels des Hosts');
    expect(groups?.[1]?.querySelector('.session-qa-label-catalog__group-title')).toBeNull();
    expect(
      document
        .getElementById(groups?.[1]?.getAttribute('aria-labelledby') ?? '')
        ?.textContent?.trim(),
    ).toBe('Panel');
    expect(groups?.[2]?.textContent).toContain('Allgemeine Anliegen');
    expect(
      Array.from(groups ?? [], (group) =>
        Array.from(group.querySelectorAll('.session-qa-label-catalog__choice > span'), (label) =>
          label.textContent?.trim(),
        ),
      ),
    ).toEqual([
      ['Datenschutz folgen', 'Zukunftsfrage'],
      [
        'Belegfrage',
        'Diskussionsimpuls',
        'Fehlende Perspektive',
        'Frage an alle auf dem Panel',
        'Gegenposition',
        'Nachfrage',
        'Praxisfrage',
      ],
      ['Ablauf und Organisation', 'Barrierefreiheit', 'Inhaltliche Frage', 'Technische Hilfe'],
    ]);
    const selected = menu?.querySelectorAll('[role="menuitemradio"][aria-checked="true"]');
    expect(selected).toHaveLength(1);
    expect(selected?.[0]?.textContent).toContain('Fehlende Perspektive');
    expect(menu?.querySelector('[role="menuitem"]')?.textContent).toContain('Label entfernen');
    fixture.destroy();
  });

  it('blendet bei Ohne Label die Menüs aus und lässt vorhandene Labels ohne Inferenz entfernen', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.activeChannel.set('qa');
    component.sessionSettings.set({
      type: 'Q_AND_A',
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    } as never);
    const own: QaQuestionDTO = {
      id: 'my-ai-question',
      text: 'Welche Studie stützt das?',
      status: 'ACTIVE',
      createdAt: MOCK_SERVER_TIME,
      upvoteCount: 0,
      passagesRedacted: false,
      myVote: null,
      isOwn: true,
      hasUpvoted: false,
      moderationLabel: {
        profile: 'panel',
        state: 'READY',
        label: 'belegfrage',
        assignedByAi: true,
      },
    };
    component.qaQuestions.set([
      own,
      { ...own, id: 'other-ai-question', isOwn: false },
      {
        ...own,
        id: 'manual-question',
        moderationLabel: { profile: 'panel', state: 'READY', label: 'perspektive' },
      },
      { ...own, id: 'unlabeled-question', moderationLabel: undefined },
    ]);
    component.qaManualLabelsDisabled.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="qa-own-label"]')).toBeNull();
    const removals = host.querySelectorAll<HTMLButtonElement>(
      '[data-testid="qa-own-remove-label"]',
    );
    expect(removals).toHaveLength(1);
    expect(removals[0]?.getAttribute('aria-label')).toBe('Label Belegfrage (KI) entfernen');
    expect(host.querySelector('[data-qa-id="other-ai-question"]')?.textContent).toContain(
      'Belegfrage (KI)',
    );
    expect(host.querySelector('[data-qa-id="manual-question"]')?.textContent).toContain(
      'Fehlende Perspektive',
    );

    const available = TestBed.inject(PrivateInferenceService).available as ReturnType<
      typeof signal<boolean>
    >;
    available.set(false);
    fixture.detectChanges();
    expect(removals[0]?.getAttribute('aria-label')).toBe('Label Belegfrage entfernen');
    expect(host.querySelector('[data-qa-id="other-ai-question"]')?.textContent).toContain(
      'Belegfrage',
    );
    expect(host.textContent).not.toContain('(KI)');

    const removeLabel = vi.spyOn(component, 'setOwnQaLabel').mockResolvedValue(undefined);
    removals[0]?.click();
    expect(removeLabel).toHaveBeenCalledWith(own, null);

    component.qaManualLabelsDisabled.set(false);
    fixture.detectChanges();
    expect(host.querySelectorAll('[data-testid="qa-own-label"]')).toHaveLength(3);
    expect(host.querySelector('[data-testid="qa-own-remove-label"]')).toBeNull();
    fixture.destroy();
  });

  it('bietet im Session-Tempo einen Q&A-Shortcut und öffnet die Frageansicht', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });
    localStorage.setItem('arsnova-participant-ABC123', '11111111-1111-4111-8111-111111111111');

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    component.status.set('ACTIVE');
    component.participantId.set('11111111-1111-4111-8111-111111111111');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Team-Quiz',
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    component.activeChannel.set('quickFeedback');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.isQaChannelOpen()).toBe(true);
    expect(component.showTempoAskQuestionShortcut()).toBe(true);

    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(host.querySelector('app-feedback-vote')).not.toBeNull();
        expect(host.querySelector('.feedback-vote__ask-question')).not.toBeNull();
      },
      { timeout: 3000, interval: 20 },
    );

    const askButton = host.querySelector('.feedback-vote__ask-question') as HTMLButtonElement;
    expect(askButton.textContent ?? '').toContain('Ich habe eine Frage');

    askButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.activeChannel()).toBe('qa');
    expect(host.querySelector('#qa-draft')).not.toBeNull();
    fixture.destroy();
  });

  it('blendet den Tempo-Q&A-Shortcut aus, wenn die Fragerunde noch nicht gestartet ist', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'LOBBY',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 6,
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });
    localStorage.setItem('arsnova-participant-ABC123', '22222222-2222-4222-8222-222222222222');

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    component.status.set('LOBBY');
    component.participantId.set('22222222-2222-4222-8222-222222222222');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'LOBBY',
      serverTime: MOCK_SERVER_TIME,
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 6,
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    component.activeChannel.set('quickFeedback');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.isQaChannelOpen()).toBe(true);
    expect(component.isLobby()).toBe(true);
    expect(component.showTempoAskQuestionShortcut()).toBe(false);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.feedback-vote__ask-question'),
    ).toBeNull();
    fixture.destroy();
  });

  it('blendet den Tempo-Q&A-Shortcut aus, wenn die Fragerunde geschlossen ist', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: false, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });
    localStorage.setItem('arsnova-participant-ABC123', '33333333-3333-4333-8333-333333333333');

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    component.status.set('ACTIVE');
    component.participantId.set('33333333-3333-4333-8333-333333333333');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Team-Quiz',
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: false, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    component.activeChannel.set('quickFeedback');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.isQaChannelOpen()).toBe(false);
    expect(component.showTempoAskQuestionShortcut()).toBe(false);

    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(
          (fixture.nativeElement as HTMLElement).querySelector('app-feedback-vote'),
        ).not.toBeNull();
      },
      { timeout: 3000, interval: 20 },
    );
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.feedback-vote__ask-question'),
    ).toBeNull();
    fixture.destroy();
  });

  it('blendet den Tempo-Q&A-Shortcut aus, wenn Q&A in der Session nicht aktiviert ist', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });
    localStorage.setItem('arsnova-participant-ABC123', '44444444-4444-4444-8444-444444444444');

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    component.status.set('ACTIVE');
    component.participantId.set('44444444-4444-4444-8444-444444444444');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Team-Quiz',
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    component.activeChannel.set('quickFeedback');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.channels().qa).toBe(false);
    expect(component.showTempoAskQuestionShortcut()).toBe(false);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.feedback-vote__ask-question'),
    ).toBeNull();
    fixture.destroy();
  });

  it('zieht Clients bei einer neuen Blitzlicht-Vergleichsrunde wieder in den Blitzlicht-Kanal', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Team-Quiz',
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    } as never);
    (
      component as unknown as {
        applyQuickFeedbackResult: (result: unknown) => void;
        ensureActiveChannel: () => void;
      }
    ).applyQuickFeedbackResult({
      type: 'MOOD',
      locked: true,
      totalVotes: 3,
      distribution: { POSITIVE: 1, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 1,
      discussion: true,
    });
    (
      component as unknown as {
        ensureActiveChannel: () => void;
      }
    ).ensureActiveChannel();

    // Eine pausierte erste Runde verdrängt keine handlungsfähige Fragenwand.
    expect(component.activeChannel()).toBe('qa');
    component.selectChannel('qa');

    (
      component as unknown as {
        applyQuickFeedbackResult: (result: unknown) => void;
        ensureActiveChannel: () => void;
      }
    ).applyQuickFeedbackResult({
      type: 'MOOD',
      locked: false,
      totalVotes: 0,
      distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
      currentRound: 2,
      discussion: false,
    });
    (
      component as unknown as {
        ensureActiveChannel: () => void;
      }
    ).ensureActiveChannel();

    expect(component.activeChannel()).toBe('quickFeedback');
    fixture.destroy();
  });

  it('zieht verspätete Clients bei laufender Quizfrage nicht aus dem Quiz in den Blitzlicht-Kanal', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      timer: 60,
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 3,
      answers: [
        { id: 'a1', text: 'Rot' },
        { id: 'a2', text: 'Blau' },
      ],
      activeAt: MOCK_SERVER_TIME,
      participantCount: 6,
      totalVotes: 1,
      currentRound: 1,
    });
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'MOOD',
      locked: false,
      totalVotes: 3,
      distribution: { POSITIVE: 1, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.currentQuestion()).not.toBeNull();
      },
      { timeout: 3000, interval: 10 },
    );

    expect(fixture.componentInstance.activeChannel()).toBe('quiz');
    fixture.destroy();
  });

  it('markiert Markdown-Container in der Quizsession fuer responsive Bild-Styles', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      text: '![Frage](https://example.com/question.png)',
      type: 'SINGLE_CHOICE',
      timer: 60,
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 3,
      answers: [
        { id: 'a1', text: '![Antwort](https://example.com/answer.png)' },
        { id: 'a2', text: 'Blau' },
      ],
      activeAt: MOCK_SERVER_TIME,
      participantCount: 6,
      totalVotes: 1,
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.currentQuestion()).not.toBeNull();
      },
      { timeout: 3000, interval: 10 },
    );

    const questionText = fixture.nativeElement.querySelector(
      '.vote-question__text',
    ) as HTMLElement | null;
    const answerText = fixture.nativeElement.querySelector(
      '.vote-answer__text',
    ) as HTMLElement | null;

    expect(questionText?.classList.contains('markdown-body')).toBe(true);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        'section.vote-question[aria-labelledby="vote-question-heading"] h1',
      )?.textContent,
    ).toContain('Frage 1');
    expect(answerText?.classList.contains('markdown-body')).toBe(true);
    fixture.destroy();
  });

  it('lässt den Kanalwechsel in der Ergebnisphase frei', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'PLAYFUL',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      answers: [
        { id: 'a1', text: 'Ja', isCorrect: true },
        { id: 'a2', text: 'Nein', isCorrect: false },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const c = fixture.componentInstance;
    await (c as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    await flushMacroTask(0);
    fixture.detectChanges();

    c.selectChannel('qa');
    fixture.detectChanges();
    expect(c.activeChannel()).toBe('qa');

    fixture.destroy();
  });

  it('lässt den Kanalwechsel während ACTIVE mit laufender Frage auch ohne Abstimmung frei', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'PLAYFUL',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      timer: 60,
      difficulty: 'MEDIUM' as const,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const c = fixture.componentInstance;
    await (c as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    await flushMacroTask(0);
    fixture.detectChanges();

    c.selectChannel('quickFeedback');
    fixture.detectChanges();
    expect(c.activeChannel()).toBe('quickFeedback');

    fixture.destroy();
  });

  it('zieht bei Start einer neuen Quizfrage aus Q&A zurück in den Quiz-Kanal', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'PLAYFUL',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    const questionOne = {
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Frage 1?',
      type: 'SINGLE_CHOICE',
      timer: 60,
      difficulty: 'MEDIUM' as const,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
    };
    const questionTwo = {
      ...questionOne,
      id: '8ed3cc25-3179-4a91-9dc3-acc00971fb47',
      order: 2,
      text: 'Frage 2?',
    };
    let currentQuestion: typeof questionOne | typeof questionTwo = questionOne;
    currentQuestionQueryMock.mockImplementation(async () => currentQuestion);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const c = fixture.componentInstance;
    await (c as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    await flushMacroTask(0);
    fixture.detectChanges();
    expect(c.currentQuestion()?.id).toBe(questionOne.id);

    c.selectChannel('qa');
    fixture.detectChanges();
    expect(c.activeChannel()).toBe('qa');

    currentQuestion = questionTwo;
    await (c as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    await flushMacroTask(0);
    fixture.detectChanges();
    expect(c.activeChannel()).toBe('quiz');

    fixture.destroy();
  });

  it('behält ?tab=qa bei Initial-Hydration trotz laufender Quizfrage', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'PLAYFUL',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      timer: 60,
      difficulty: 'MEDIUM' as const,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const c = fixture.componentInstance;
    (
      c as unknown as {
        rememberParticipantLiveChannelOverride: (channel: 'qa') => void;
        currentQuestionHydrated: boolean;
      }
    ).rememberParticipantLiveChannelOverride('qa');
    c.activeChannel.set('qa');
    (
      c as unknown as {
        currentQuestionHydrated: boolean;
      }
    ).currentQuestionHydrated = false;
    c.currentQuestion.set(null);

    await (c as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    await flushMacroTask(0);
    fixture.detectChanges();

    expect(c.currentQuestion()).not.toBeNull();
    expect(c.activeChannel()).toBe('qa');

    fixture.destroy();
  });

  it('behält bevorzugten Host-Kanal bei Initial-Hydration trotz laufender Quizfrage', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'PLAYFUL',
      preferredChannel: 'quickFeedback',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      timer: 60,
      difficulty: 'MEDIUM' as const,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
    });
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'MOOD',
      locked: false,
      totalVotes: 0,
      distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await flushMacroTask(0);
    fixture.detectChanges();

    expect(fixture.componentInstance.currentQuestion()).not.toBeNull();
    expect(fixture.componentInstance.activeChannel()).toBe('quickFeedback');

    fixture.destroy();
  });

  it('zieht beim Start der ersten Frage nach Lobby-Hydration in den Quiz-Kanal', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'PLAYFUL',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    const firstQuestion = {
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Frage 1?',
      type: 'SINGLE_CHOICE',
      timer: 60,
      difficulty: 'MEDIUM' as const,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
    };
    let currentQuestion: typeof firstQuestion | null = null;
    currentQuestionQueryMock.mockImplementation(async () => currentQuestion);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const c = fixture.componentInstance;
    await (c as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    await flushMacroTask(0);
    fixture.detectChanges();
    expect(c.currentQuestion()).toBeNull();

    c.selectChannel('qa');
    fixture.detectChanges();
    expect(c.activeChannel()).toBe('qa');

    currentQuestion = firstQuestion;
    c.status.set('ACTIVE');
    await (c as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    await flushMacroTask(0);
    fixture.detectChanges();
    expect(c.currentQuestion()).not.toBeNull();
    expect(c.activeChannel()).toBe('quiz');

    fixture.destroy();
  });

  it('zieht bei Freigabe der Antwortoptionen (QUESTION_OPEN→ACTIVE) zurück in den Quiz-Kanal', async () => {
    let statusListener: ((data: unknown) => void) | undefined;
    statusChangedSubscribeMock.mockImplementation(
      (_input: unknown, opts: { onData: (d: unknown) => void }) => {
        statusListener = opts.onData;
        return { unsubscribe: vi.fn() };
      },
    );
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'QUESTION_OPEN',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM' as const,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const c = fixture.componentInstance;
    await (c as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    await flushMacroTask(0);
    fixture.detectChanges();

    c.selectChannel('qa');
    fixture.detectChanges();
    expect(c.activeChannel()).toBe('qa');

    statusListener?.({
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      timer: 60,
      activeAt: MOCK_SERVER_TIME,
      serverTime: MOCK_SERVER_TIME,
    });
    fixture.detectChanges();
    expect(c.activeChannel()).toBe('quiz');

    fixture.destroy();
  });

  it('folgt einem geänderten bevorzugten Live-Kanal, ohne die Rückkehr ins Quiz zu blockieren', async () => {
    let quickFeedbackListener: ((data: unknown) => void) | undefined;

    quickFeedbackOnResultsSubscribeMock.mockImplementation(
      (_input: unknown, opts: { onData: (d: unknown) => void }) => {
        quickFeedbackListener = opts.onData;
        return { unsubscribe: vi.fn() };
      },
    );
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionSettings.set({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      serverTime: MOCK_SERVER_TIME,
      quizName: 'Team-Quiz',
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
      preferredChannel: 'quickFeedback',
    } as never);
    expect(component.channels().quickFeedback).toBe(true);
    (
      component as unknown as {
        applyPreferredChannelIfChanged: (channel: 'quiz' | 'qa' | 'quickFeedback') => void;
        ensureQuickFeedbackSubscription: () => void;
        ensureActiveChannel: () => void;
      }
    ).ensureQuickFeedbackSubscription();
    (
      component as unknown as {
        applyPreferredChannelIfChanged: (channel: 'quiz' | 'qa' | 'quickFeedback') => void;
      }
    ).applyPreferredChannelIfChanged('quickFeedback');
    (
      component as unknown as {
        ensureActiveChannel: () => void;
      }
    ).ensureActiveChannel();

    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledWith(
      { sessionCode: 'ABC123' },
      expect.objectContaining({ onData: expect.any(Function) }),
    );

    quickFeedbackListener?.({
      type: 'MOOD',
      locked: false,
      totalVotes: 3,
      distribution: { POSITIVE: 1, NEUTRAL: 1, NEGATIVE: 1 },
      currentRound: 1,
    });
    fixture.detectChanges();

    expect(component.activeChannel()).toBe('quickFeedback');

    component.sessionSettings.update((current) => ({
      ...current,
      preferredChannel: 'qa',
    }));
    (
      component as unknown as {
        applyPreferredChannelIfChanged: (channel: 'quiz' | 'qa' | 'quickFeedback') => void;
      }
    ).applyPreferredChannelIfChanged('qa');

    expect(component.activeChannel()).toBe('qa');

    component.currentQuestion.set({
      id: 'question-1',
      type: 'RATING',
      order: 1,
      points: 0,
      timeLimit: 60,
      currentRound: 1,
      answers: [],
    } as never);
    component.voteSent.set(true);
    component.selectChannel('quiz');

    expect(component.activeChannel()).toBe('quiz');
    (
      component as unknown as {
        ensureActiveChannel: () => void;
      }
    ).ensureActiveChannel();
    expect(component.activeChannel()).toBe('quiz');
    fixture.destroy();
  });

  it('entfernt in Peer-Instruction-Runde 2 den Countdown bei gleicher Frage', async () => {
    const nowIso = new Date().toISOString();
    let statusListener: ((data: unknown) => void) | undefined;
    statusChangedSubscribeMock.mockImplementation(
      (_input: unknown, opts: { onData: (d: unknown) => void }) => {
        statusListener = opts.onData;
        return { unsubscribe: vi.fn() };
      },
    );
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock
      .mockResolvedValueOnce({
        id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        order: 0,
        text: 'Welche Antwort stimmt?',
        type: 'SINGLE_CHOICE',
        timer: 60,
        difficulty: 'MEDIUM' as const,
        answers: [
          { id: 'a1', text: 'Rot' },
          { id: 'a2', text: 'Blau' },
        ],
        activeAt: nowIso,
        participantCount: 6,
        totalVotes: 1,
        currentRound: 1,
      })
      .mockResolvedValueOnce({
        id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        order: 0,
        text: 'Welche Antwort stimmt?',
        type: 'SINGLE_CHOICE',
        timer: null,
        difficulty: 'MEDIUM' as const,
        answers: [
          { id: 'a1', text: 'Rot' },
          { id: 'a2', text: 'Blau' },
        ],
        activeAt: nowIso,
        participantCount: 6,
        totalVotes: 1,
        currentRound: 2,
      });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.currentQuestion()).not.toBeNull();
      },
      { timeout: 3000, interval: 10 },
    );

    expect(fixture.componentInstance.countdownSeconds()).not.toBeNull();

    statusListener?.({
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 2,
      activeAt: nowIso,
      timer: null,
      serverTime: nowIso,
    });

    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.currentRound()).toBe(2);
        expect(fixture.componentInstance.countdownSeconds()).toBeNull();
      },
      { timeout: 3000, interval: 10 },
    );

    expect(fixture.nativeElement.querySelector('.vote-countdown')).toBeNull();
    fixture.destroy();
  });

  it('zeigt die Quiz-Pause und erhält einen noch nicht gesendeten Antwortentwurf', async () => {
    const activeAt = '2026-08-25T12:00:00.000Z';
    const resumedActiveAt = '2026-08-25T12:00:30.000Z';
    let statusListener: ((data: unknown) => void) | undefined;
    statusChangedSubscribeMock.mockImplementation(
      (_input: unknown, opts: { onData: (d: unknown) => void }) => {
        statusListener = opts.onData;
        return { unsubscribe: vi.fn() };
      },
    );
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'SERIOUS',
      preferredChannel: 'quiz',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    const question = {
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 0,
      text: 'Welche Antwort stimmt?',
      type: 'SINGLE_CHOICE',
      timer: 60,
      difficulty: 'MEDIUM' as const,
      answers: [
        { id: 'a1', text: 'Rot' },
        { id: 'a2', text: 'Blau' },
      ],
      activeAt,
      participantCount: 6,
      totalVotes: 1,
      currentRound: 1,
    };
    currentQuestionQueryMock
      .mockResolvedValueOnce(question)
      .mockResolvedValueOnce({ ...question, activeAt: resumedActiveAt });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(fixture.componentInstance.currentQuestion()).not.toBeNull());

    fixture.componentInstance.toggleAnswer('a1');
    expect(fixture.componentInstance.selectedAnswerIds().has('a1')).toBe(true);

    statusListener?.({
      status: 'PAUSED',
      currentQuestion: 0,
      currentRound: 1,
      pausedFromStatus: 'ACTIVE',
      serverTime: '2026-08-25T12:00:10.000Z',
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.isPaused()).toBe(true);
    expect(fixture.componentInstance.selectedAnswerIds().has('a1')).toBe(true);
    expect(currentQuestionQueryMock).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('[data-testid="vote-quiz-paused"]')).not.toBeNull();
    fixture.componentInstance.selectChannel('qa');
    expect(fixture.componentInstance.activeChannel()).toBe('qa');

    statusListener?.({
      status: 'ACTIVE',
      currentQuestion: 0,
      currentRound: 1,
      pausedFromStatus: null,
      activeAt: resumedActiveAt,
      timer: 60,
      serverTime: '2026-08-25T12:00:40.000Z',
    });
    await vi.waitFor(() => expect(currentQuestionQueryMock).toHaveBeenCalledTimes(2));
    fixture.detectChanges();

    expect(fixture.componentInstance.isActive()).toBe(true);
    expect(fixture.componentInstance.selectedAnswerIds().has('a1')).toBe(true);
    expect(fixture.nativeElement.querySelector('[data-testid="vote-quiz-paused"]')).toBeNull();
    fixture.destroy();
  });

  it('kündigt eine ausgelassene Frage visuell und über die höfliche Live-Region an', async () => {
    let statusListener: ((data: unknown) => void) | undefined;
    statusChangedSubscribeMock.mockImplementation(
      (_input: unknown, opts: { onData: (d: unknown) => void }) => {
        statusListener = opts.onData;
        return { unsubscribe: vi.fn() };
      },
    );
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Testquiz',
      title: null,
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    snackBarOpenMock.mockClear();

    statusListener?.({
      status: 'QUESTION_OPEN',
      currentQuestion: 1,
      currentRound: 1,
      skippedQuestionId: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      questionSkippedAt: '2026-08-10T12:01:00.000Z',
      serverTime: MOCK_SERVER_TIME,
    });
    await Promise.resolve();
    fixture.detectChanges();

    const message = 'Die Frage wurde ausgelassen. Die nächste Frage startet.';
    expect(snackBarOpenMock).toHaveBeenCalledWith(message, '', { duration: 5000 });
    const liveRegion = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="question-skipped-announcement"]',
    );
    expect(liveRegion?.textContent).toContain(message);
    expect(liveRegion?.getAttribute('aria-live')).toBe('polite');
    expect(liveRegion?.getAttribute('aria-atomic')).toBe('true');
    fixture.destroy();
  });

  it('räumt Live-Kanal-Subscriptions beim FINISHED-Statussignal ab', async () => {
    const statusUnsubscribe = vi.fn();
    const qaUnsubscribe = vi.fn();
    const quickFeedbackUnsubscribe = vi.fn();
    let statusListener: ((data: unknown) => void) | undefined;
    let qaListener: ((data: never[]) => void) | undefined;

    statusChangedSubscribeMock.mockImplementation(
      (_input: unknown, opts: { onData: (d: unknown) => void }) => {
        statusListener = opts.onData;
        return { unsubscribe: statusUnsubscribe };
      },
    );
    qaQuestionsUpdatedSubscribeMock.mockImplementation(
      (_input: unknown, opts: { onData: (data: never[]) => void }) => {
        qaListener = opts.onData;
        return { unsubscribe: qaUnsubscribe };
      },
    );
    quickFeedbackOnResultsSubscribeMock.mockReturnValue({ unsubscribe: quickFeedbackUnsubscribe });
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'MOOD',
      locked: false,
      totalVotes: 0,
      distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    expect(statusListener).not.toBeNull();
    expect(qaQuestionsUpdatedSubscribeMock).toHaveBeenCalled();
    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalled();

    fixture.componentInstance.qaQuestions.set([
      {
        passagesRedacted: false,
        id: 'stale-question',
        text: 'Darf nicht sichtbar bleiben',
        upvoteCount: 0,
        status: 'ACTIVE',
        createdAt: MOCK_SERVER_TIME,
        myVote: null,
        isOwn: true,
        hasUpvoted: false,
      },
    ]);
    fixture.componentInstance.qaDraft.set('Nicht senden');
    fixture.componentInstance.qaSelectedAuthorNickname.set('Ada');
    fixture.componentInstance.qaPendingQuestionIds.set(new Set(['stale-question']));
    fixture.componentInstance.qaError.set('Alt');
    fixture.componentInstance.qaInfo.set('Alt');

    statusListener?.({
      status: 'FINISHED',
      currentQuestion: null,
      currentRound: 1,
      hostEnded: true,
      serverTime: MOCK_SERVER_TIME,
    });

    expect(fixture.componentInstance.status()).toBe('FINISHED');
    expect(statusUnsubscribe).toHaveBeenCalled();
    expect(qaUnsubscribe).toHaveBeenCalled();
    expect(quickFeedbackUnsubscribe).toHaveBeenCalled();
    expect(fixture.componentInstance.qaQuestions()).toEqual([]);
    expect(fixture.componentInstance.qaDraft()).toBe('');
    expect(fixture.componentInstance.qaSelectedAuthorNickname()).toBeNull();
    expect(fixture.componentInstance.qaPendingQuestionIds().size).toBe(0);
    expect(fixture.componentInstance.qaError()).toBeNull();
    expect(fixture.componentInstance.qaInfo()).toBeNull();

    qaListener?.([
      {
        id: 'late-question',
        text: 'Verspätete Subscription',
      } as never,
    ]);
    expect(fixture.componentInstance.qaQuestions()).toEqual([]);
    fixture.destroy();
  });

  it('setzt bei Peer-Instruction-Runde 2 ohne Status-Event den Abstimmungszustand zurück', async () => {
    const nowIso = new Date().toISOString();
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'SERIOUS',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock
      .mockResolvedValueOnce({
        id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        order: 0,
        text: 'Welche Antwort stimmt?',
        type: 'SINGLE_CHOICE',
        timer: 60,
        difficulty: 'MEDIUM' as const,
        answers: [
          { id: 'a1', text: 'Rot' },
          { id: 'a2', text: 'Blau' },
        ],
        activeAt: nowIso,
        participantCount: 6,
        totalVotes: 1,
        currentRound: 1,
      })
      .mockResolvedValueOnce({
        id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
        order: 0,
        text: 'Welche Antwort stimmt?',
        type: 'SINGLE_CHOICE',
        timer: null,
        difficulty: 'MEDIUM' as const,
        answers: [
          { id: 'a1', text: 'Rot' },
          { id: 'a2', text: 'Blau' },
        ],
        activeAt: nowIso,
        participantCount: 6,
        totalVotes: 1,
        currentRound: 2,
      });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(fixture.componentInstance.currentRound()).toBe(1);
      },
      { timeout: 3000, interval: 10 },
    );

    const component = fixture.componentInstance;
    component.voteSent.set(true);
    component.selectedAnswerIds.set(new Set(['a1']));
    component.motivationMessage.set('Weiter so');
    component.scorecard.set({
      questionOrder: 1,
      totalQuestions: 3,
      currentRank: 2,
      totalScore: 120,
      wasCorrect: true,
      streakCount: 1,
      rankChange: 0,
    } as never);

    await (component as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(component.currentRound()).toBe(2);
        expect(component.voteSent()).toBe(false);
        expect(component.selectedAnswerIds().size).toBe(0);
        expect(component.motivationMessage()).toBeNull();
        expect(component.scorecard()).toBeNull();
      },
      { timeout: 3000, interval: 10 },
    );

    fixture.destroy();
  });

  it('erlaubt nach Abstimmung in ACTIVE den Wechsel zu anderen Kanälen', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preset: 'PLAYFUL',
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: true, open: true },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: '7ed3cc25-3179-4a91-9dc3-acc00971fb46',
      order: 1,
      text: 'Frage?',
      type: 'SINGLE_CHOICE',
      timer: 60,
      difficulty: 'MEDIUM' as const,
      answers: [
        { id: 'a1', text: 'A' },
        { id: 'a2', text: 'B' },
      ],
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const c = fixture.componentInstance;
    await (c as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();
    await flushMacroTask(0);
    fixture.detectChanges();

    c.voteSent.set(true);
    c.activeChannel.set('qa');
    fixture.detectChanges();
    expect(c.activeChannel()).toBe('qa');

    fixture.destroy();
  });

  it('sendet im Fragen-Tab eine neue Frage', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen aus dem Publikum', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    qaListQueryMock.mockResolvedValue([
      {
        id: 'question-1',
        text: 'Was ist klausurrelevant?',
        upvoteCount: 2,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        myVote: null,
        isOwn: false,
        passagesRedacted: false,
        hasUpvoted: false,
      },
    ]);
    qaSubmitMutateMock.mockResolvedValueOnce({
      question: {
        id: 'question-2',
        text: 'Kommt Aufgabe 3 in der Klausur vor?',
        upvoteCount: 0,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:01:00.000Z',
        myVote: null,
        isOwn: true,
        passagesRedacted: false,
        hasUpvoted: false,
      },
      quota: {
        participantQuestionCount: 1,
        participantRemaining: 9,
        sessionQuestionCount: 25_000,
        sessionRemaining: 0,
      },
      replayed: false,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    component.activeChannel.set('qa');
    component.updateQaDraft('Kommt Aufgabe 3 in der Klausur vor?');
    fixture.detectChanges();
    await component.submitQaQuestion();

    expect(qaSubmitMutateMock).toHaveBeenCalledWith({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '11111111-1111-4111-8111-111111111111',
      text: 'Kommt Aufgabe 3 in der Klausur vor?',
      idempotencyKey: expect.any(String),
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent ?? '').toContain('Noch 9 von 10 Fragen möglich');
    expect(fixture.nativeElement.textContent ?? '').not.toContain('Sessionweit noch');
    expect(component.qaCanSubmit()).toBe(false);
    fixture.destroy();
  });

  it('zeigt Stimmenanteile und Kennzeichnungen für geteilte Stimmen in der Teilnehmer-Q&A-Liste', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen aus dem Publikum', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    const component = fixture.componentInstance;
    (
      component as unknown as {
        applyQaQuestionsSnapshot(snapshot: unknown[]): boolean;
      }
    ).applyQaQuestionsSnapshot([
      {
        id: '11111111-1111-4111-8111-111111111111',
        text: 'Klare Mehrheit',
        upvoteCount: 8,
        positiveVoteCount: 8,
        negativeVoteCount: 1,
        bestScore: 0.72,
        controversyScore: 0.2,
        isControversial: false,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        myVote: null,
        isOwn: false,
        passagesRedacted: false,
        hasUpvoted: false,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        text: 'Polarisierte Frage',
        upvoteCount: 5,
        positiveVoteCount: 5,
        negativeVoteCount: 5,
        bestScore: 0.35,
        controversyScore: 0.81,
        isControversial: true,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:01:00.000Z',
        myVote: null,
        isOwn: false,
        passagesRedacted: false,
        hasUpvoted: false,
      },
    ]);
    component.activeChannel.set('qa');
    component.qaSortMode.set('BEST');
    fixture.detectChanges();

    const bestCard = fixture.nativeElement.querySelector(
      '.session-qa-card[data-qa-id="11111111-1111-4111-8111-111111111111"]',
    ) as HTMLElement | null;
    expect(bestCard?.textContent).toMatch(/88[,.]9\s?% dafür · 9 Stimmen/);
    expect(bestCard?.querySelector('.session-qa-card__badge--controversial')).toBeNull();
    expect(bestCard?.querySelector('.session-qa-card__badge--controversy-pending')).toBeNull();
    expect(bestCard?.querySelector('.session-qa-card__badge--controversy-onesided')).toBeNull();

    const controversialCard = fixture.nativeElement.querySelector(
      '.session-qa-card[data-qa-id="22222222-2222-4222-8222-222222222222"]',
    ) as HTMLElement | null;
    expect(controversialCard?.querySelector('.session-qa-card__badge--controversial')).toBeNull();
    expect(controversialCard?.textContent).toMatch(/50\s?% dafür · 10 Stimmen/);

    (
      component as unknown as {
        applyQaQuestionsSnapshot(snapshot: unknown[]): boolean;
      }
    ).applyQaQuestionsSnapshot([
      {
        id: '33333333-3333-4333-8333-333333333333',
        text: 'Ausgeglichen bei vier Stimmen',
        upvoteCount: 0,
        positiveVoteCount: 2,
        negativeVoteCount: 2,
        controversyScore: 0.5,
        isControversial: false,
        controversyInsufficientVotes: true,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:02:00.000Z',
        myVote: null,
        isOwn: false,
        passagesRedacted: false,
        hasUpvoted: false,
      },
      {
        id: '44444444-4444-4444-8444-444444444444',
        text: 'Schwache Kontroverse bei zwanzig Stimmen',
        upvoteCount: 16,
        positiveVoteCount: 18,
        negativeVoteCount: 2,
        controversyScore: 4 / 24,
        isControversial: false,
        controversyInsufficientVotes: false,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:03:00.000Z',
        myVote: null,
        isOwn: false,
        passagesRedacted: false,
        hasUpvoted: false,
      },
      {
        id: '55555555-5555-4555-8555-555555555555',
        text: 'Einseitig viele Stimmen',
        upvoteCount: 10,
        positiveVoteCount: 10,
        negativeVoteCount: 0,
        controversyScore: 0,
        isControversial: false,
        controversyInsufficientVotes: false,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:04:00.000Z',
        myVote: null,
        isOwn: false,
        passagesRedacted: false,
        hasUpvoted: false,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        text: 'Polarisierte Frage',
        upvoteCount: 5,
        positiveVoteCount: 5,
        negativeVoteCount: 5,
        bestScore: 0.35,
        controversyScore: 5 / 7,
        isControversial: true,
        controversyInsufficientVotes: false,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:01:00.000Z',
        myVote: null,
        isOwn: false,
        passagesRedacted: false,
        hasUpvoted: false,
      },
    ]);
    component.qaSortMode.set('CONTROVERSIAL');
    fixture.detectChanges();
    const fewVotesCard = fixture.nativeElement.querySelector(
      '.session-qa-card[data-qa-id="33333333-3333-4333-8333-333333333333"]',
    ) as HTMLElement | null;
    expect(fewVotesCard?.querySelector('.session-qa-card__badge--controversial')).toBeNull();
    expect(
      fewVotesCard?.querySelector('.session-qa-card__badge--controversy-pending')?.textContent,
    ).toContain('Zu wenige Stimmen');
    expect(
      fewVotesCard
        ?.querySelector('.session-qa-card__badge--controversy-pending')
        ?.getAttribute('aria-label'),
    ).toContain('belastbare Einordnung');

    const weakCard = fixture.nativeElement.querySelector(
      '.session-qa-card[data-qa-id="44444444-4444-4444-8444-444444444444"]',
    ) as HTMLElement | null;
    expect(weakCard?.querySelector('.session-qa-card__badge--controversial')).toBeNull();
    expect(weakCard?.querySelector('.session-qa-card__badge--controversy-pending')).toBeNull();
    expect(
      weakCard?.querySelector('.session-qa-card__badge--controversy-onesided')?.textContent,
    ).toContain('Einseitig');

    const onesidedCard = fixture.nativeElement.querySelector(
      '.session-qa-card[data-qa-id="55555555-5555-4555-8555-555555555555"]',
    ) as HTMLElement | null;
    expect(
      onesidedCard?.querySelector('.session-qa-card__badge--controversy-onesided')?.textContent,
    ).toContain('Einseitig');

    const polarCard = fixture.nativeElement.querySelector(
      '.session-qa-card[data-qa-id="22222222-2222-4222-8222-222222222222"]',
    ) as HTMLElement | null;
    expect(
      polarCard?.querySelector('.session-qa-card__badge--controversial')?.textContent,
    ).toContain('Geteilte Stimmen');

    expect(polarCard?.textContent).not.toContain('71 %');
    expect(component.qaSortHint()).toContain('Bei gleicher Stimmenzahl');
    expect(polarCard?.querySelector('.session-qa-card__vote-stat--up')?.textContent).toContain('5');
    expect(polarCard?.querySelector('.session-qa-card__vote-stat--down')?.textContent).toContain(
      '5',
    );
    fixture.destroy();
  });

  it('zeigt Freigabe- und Hervorhebungsstatus in der Teilnehmer-Q&A-Liste', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen aus dem Publikum', moderationMode: true },
        quickFeedback: { enabled: false, open: false },
      },
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    const component = fixture.componentInstance;
    (
      component as unknown as {
        applyQaQuestionsSnapshot(snapshot: unknown[]): boolean;
      }
    ).applyQaQuestionsSnapshot([
      {
        id: '11111111-1111-4111-8111-111111111111',
        text: 'Freigegebene Frage',
        upvoteCount: 1,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        myVote: null,
        isOwn: false,
        passagesRedacted: false,
        hasUpvoted: false,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        text: 'Hervorgehobene Frage',
        upvoteCount: 3,
        status: 'PINNED',
        createdAt: '2026-03-13T12:01:00.000Z',
        myVote: null,
        isOwn: false,
        passagesRedacted: false,
        hasUpvoted: false,
      },
      {
        id: '33333333-3333-4333-8333-333333333333',
        text: 'Eigene wartende Frage',
        upvoteCount: 0,
        status: 'PENDING',
        createdAt: '2026-03-13T12:02:00.000Z',
        myVote: null,
        isOwn: true,
        passagesRedacted: false,
        hasUpvoted: false,
      },
    ]);
    component.activeChannel.set('qa');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    const statusLabels = Array.from(
      fixture.nativeElement.querySelectorAll('.session-qa-card__status') as NodeListOf<HTMLElement>,
    ).map((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim());
    expect(statusLabels).not.toContain('Freigegeben');
    expect(statusLabels.some((label) => label.includes('Wird gerade besprochen'))).toBe(true);
    expect(
      statusLabels.some((label) =>
        label.includes('Wartet auf Freigabe – momentan nur für dich und die Moderation sichtbar.'),
      ),
    ).toBe(true);
    const pinnedStatus = Array.from(
      fixture.nativeElement.querySelectorAll(
        '.session-qa-card__status--pinned',
      ) as NodeListOf<HTMLElement>,
    ).find((el) =>
      (el.closest('.session-qa-card')?.textContent ?? '').includes('Hervorgehobene Frage'),
    );
    expect(pinnedStatus).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.session-qa-card--pinned')).toBeNull();
    expect(text).toContain(
      'Wartet auf Freigabe – momentan nur für dich und die Moderation sichtbar.',
    );
    expect(text).not.toContain('Von dir');
    expect(text).not.toContain('Sessionweit noch');
    fixture.destroy();
  });

  it('setzt in der Teilnehmeransicht kein Presenter-Hero über den lokalen Listenindex', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'ACTIVE',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      preferredChannel: 'qa',
      presenterSurface: 'default',
      presenterPage: { context: 'qa-questions', index: 1, count: 3 },
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    const component = fixture.componentInstance;
    (
      component as unknown as {
        applyQaQuestionsSnapshot(snapshot: unknown[]): boolean;
      }
    ).applyQaQuestionsSnapshot([
      {
        id: 'active-only-match',
        text: 'Nur Suchtreffer',
        upvoteCount: 3,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:01:00.000Z',
        myVote: null,
        isOwn: false,
        passagesRedacted: false,
        hasUpvoted: false,
      },
    ]);
    component.activeChannel.set('qa');
    component.qaSearch.set('Suchtreffer');
    fixture.detectChanges();

    // presenterPage.index=1 bezieht sich auf die Beamer-Bühne, nicht auf diese lokale Teilmenge.
    expect(component.qaPresenterHeroQuestionId()).toBeNull();
    expect(component.isQaPresenterHeroCard('active-only-match')).toBe(false);
    expect(fixture.nativeElement.querySelector('.session-qa-card--pinned')).toBeNull();
    fixture.destroy();
  });

  it('ersetzt Q&A-Seiten statt mehr als 100 Fragen gleichzeitig zu rendern', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: new Date().toISOString(),
      expiresAt: '2099-09-15T12:00:00.000Z',
      qaClosesAt: '2099-09-15T11:00:00.000Z',
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'LOBBY',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 101,
      channels: {
        quiz: { enabled: false },
        qa: {
          enabled: true,
          open: true,
          title: 'Offene Fragen',
          moderationMode: false,
          closesAt: '2099-09-15T11:00:00.000Z',
        },
        quickFeedback: { enabled: false, open: false },
      },
    });
    const firstPage = Array.from({ length: 100 }, (_, index) => ({
      id: `question-page-one-${index}`,
      text: `Frage ${index + 1}`,
      upvoteCount: 0,
      status: 'ACTIVE' as const,
      createdAt: '2026-09-15T08:00:00.000Z',
      myVote: null,
      isOwn: false,
      passagesRedacted: false,
      hasUpvoted: false,
    }));
    const firstSnapshot = {
      questions: firstPage,
      state: 'ACTIVE' as const,
      sessionLifecycleRevision: 1,
      serverNow: new Date().toISOString(),
      expiresAt: '2099-09-15T12:00:00.000Z',
      qaClosesAt: '2099-09-15T11:00:00.000Z',
      endedAt: null,
      postProcessingEndsAt: null,
      rankingRevision: '1:',
      nextCursor: 'page-two',
      totalCount: 101,
    };
    const secondSnapshot = {
      questions: [
        {
          id: 'question-page-two',
          text: 'Letzte Frage',
          upvoteCount: 0,
          status: 'ACTIVE' as const,
          createdAt: '2026-09-15T07:00:00.000Z',
          myVote: null,
          isOwn: false,
          passagesRedacted: false,
          hasUpvoted: false,
        },
      ],
      state: 'ACTIVE' as const,
      sessionLifecycleRevision: 1,
      serverNow: new Date().toISOString(),
      expiresAt: '2099-09-15T12:00:00.000Z',
      qaClosesAt: '2099-09-15T11:00:00.000Z',
      endedAt: null,
      postProcessingEndsAt: null,
      rankingRevision: '1:',
      nextCursor: null,
      totalCount: 101,
    };
    qaListQueryMock.mockResolvedValue([]);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);
    const component = fixture.componentInstance;
    const accepted = (
      component as unknown as {
        applyQaQuestionsSnapshot(snapshot: typeof firstSnapshot): boolean;
      }
    ).applyQaQuestionsSnapshot(firstSnapshot);
    component.activeChannel.set('qa');
    fixture.detectChanges();
    expect(accepted).toBe(true);
    expect(component.qaQuestions()).toHaveLength(100);

    qaListQueryMock.mockResolvedValueOnce(secondSnapshot);
    await component.loadMoreQaQuestions();
    fixture.detectChanges();
    expect(qaListQueryMock).toHaveBeenLastCalledWith({
      sessionId: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '11111111-1111-4111-8111-111111111111',
      pageSize: 100,
      sort: 'BEST',
      cursor: 'page-two',
    });
    expect(component.qaQuestions()).toHaveLength(1);
    expect(component.visibleQaQuestions()).toHaveLength(1);
    expect(component.qaListPageIndex()).toBe(1);
    fixture.destroy();
  });

  it('behält Q&A-Liste und Fokus bei einer vorübergehend fehlgeschlagenen Aktualisierung', async () => {
    const session = {
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'ACTIVE',
      serverTime: new Date().toISOString(),
      expiresAt: '2099-09-15T12:00:00.000Z',
      qaClosesAt: '2099-09-15T11:00:00.000Z',
      sessionLifecycleRevision: 1,
      participantCount: 3,
      channels: {
        quiz: { enabled: false },
        qa: { enabled: true, open: true, title: 'Offene Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    };
    const question = {
      id: '44444444-4444-4444-8444-444444444444',
      text: 'Wie funktioniert die Sortierung?',
      upvoteCount: 2,
      status: 'ACTIVE',
      createdAt: MOCK_SERVER_TIME,
      myVote: null,
      isOwn: false,
    };
    const snapshot = {
      questions: [question],
      state: 'ACTIVE',
      sessionLifecycleRevision: 1,
      serverNow: session.serverTime,
      expiresAt: session.expiresAt,
      qaClosesAt: session.qaClosesAt,
      endedAt: null,
      postProcessingEndsAt: null,
      totalCount: 1,
    };
    getInfoQueryMock.mockResolvedValue(session);
    currentQuestionQueryMock.mockResolvedValue(null);
    qaListQueryMock.mockResolvedValue(snapshot);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const host = fixture.nativeElement as HTMLElement;
    const list = () => host.querySelector('.session-qa-list');
    fixture.detectChanges();
    await flushComponentAfterStable(fixture);
    const visibleList = list();
    const voteButton = visibleList?.querySelector<HTMLButtonElement>('button');
    expect(voteButton?.disabled).toBe(false);
    voteButton?.focus();
    expect(document.activeElement).toBe(voteButton);

    const internals = component as unknown as { refreshQaQuestions: () => Promise<void> };
    const pending = Promise.withResolvers<typeof snapshot>();
    qaListQueryMock.mockReturnValueOnce(pending.promise);
    const refresh = internals.refreshQaQuestions();
    fixture.detectChanges();
    expect(list()).toBe(visibleList);
    expect(document.activeElement).toBe(voteButton);

    pending.reject(new Error('Failed to fetch'));
    await refresh;
    fixture.detectChanges();
    expect(list()).toBe(visibleList);
    expect(document.activeElement).toBe(voteButton);
    expect(host.querySelector('.session-channel-card__error')).toBeNull();
    expect(snackBarOpenMock).toHaveBeenCalledWith('Fragen konnten nicht geladen werden.', '', {
      duration: 5000,
    });

    qaListQueryMock.mockResolvedValueOnce({
      ...snapshot,
      questions: [{ ...question, upvoteCount: 5 }],
    });
    await internals.refreshQaQuestions();
    fixture.detectChanges();
    expect(list()).toBe(visibleList);
    expect(document.activeElement).toBe(voteButton);
    expect(visibleList?.querySelector('.session-qa-card__vote-count')?.textContent).toContain('5');
    fixture.destroy();
  });

  it('lädt ein großes Q&A nach einem vorübergehenden Initialfehler ohne neue Frage erneut', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: new Date().toISOString(),
      expiresAt: '2099-09-15T12:00:00.000Z',
      qaClosesAt: '2099-09-15T11:00:00.000Z',
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'ACTIVE',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 150,
      channels: {
        quiz: { enabled: false },
        qa: {
          enabled: true,
          open: true,
          title: 'Offene Fragen',
          moderationMode: false,
          closesAt: '2099-09-15T11:00:00.000Z',
        },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    const recoveredSnapshot = {
      questions: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          text: 'Frage aus dem großen Forum',
          upvoteCount: 42,
          status: 'ACTIVE' as const,
          createdAt: '2026-09-15T08:00:00.000Z',
          myVote: null,
          isOwn: false,
          passagesRedacted: false,
          hasUpvoted: false,
        },
      ],
      state: 'ACTIVE' as const,
      sessionLifecycleRevision: 1,
      serverNow: new Date().toISOString(),
      expiresAt: '2099-09-15T12:00:00.000Z',
      qaClosesAt: '2099-09-15T11:00:00.000Z',
      endedAt: null,
      postProcessingEndsAt: null,
      rankingRevision: '7:TOP:',
      nextCursor: 'next-100',
      totalCount: 1_500,
    };

    qaListQueryMock
      .mockRejectedValueOnce(new Error('temporary qa.list failure'))
      .mockResolvedValue(recoveredSnapshot);
    vi.useFakeTimers();
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(0);

    expect(qaListQueryMock).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.qaError()).toBe('Fragen konnten nicht geladen werden.');

    await vi.advanceTimersByTimeAsync(1_999);
    expect(qaListQueryMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    expect(qaListQueryMock).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.qaQuestions()).toEqual(recoveredSnapshot.questions);
    expect(fixture.componentInstance.qaListTotalCount()).toBe(1_500);
    expect(fixture.componentInstance.qaError()).toBeNull();

    randomSpy.mockRestore();
    fixture.destroy();
  });

  it('stellt bei Deep-Link ohne gespeicherte Teilnahme vor qa.list die Identität her', async () => {
    localStorage.removeItem('arsnova-participant-ABC123');
    localStorage.removeItem('arsnova-nickname-ABC123');
    joinMutateMock.mockClear();
    qaListQueryMock.mockClear();
    joinMutateMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      participantId: '22222222-2222-4222-8222-222222222222',
      participantNickname: 'Deep Link Fuchs',
      rejoinToken: 'participant-capability-abcdefghijklmnopqrstuvwxyz',
    });
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      serverNow: MOCK_SERVER_TIME,
      sessionLifecycleRevision: 1,
      expiresAt: '2099-09-15T12:00:00.000Z',
      qaClosesAt: '2099-09-15T11:00:00.000Z',
      code: 'ABC123',
      type: 'Q_AND_A',
      status: 'ACTIVE',
      quizName: null,
      title: 'Offene Fragen',
      participantCount: 12,
      allowCustomNicknames: false,
      channels: {
        quiz: { enabled: false },
        qa: {
          enabled: true,
          open: true,
          title: 'Offene Fragen',
          moderationMode: false,
          state: 'OPEN',
          closesAt: '2099-09-15T11:00:00.000Z',
        },
        quickFeedback: { enabled: false, open: false },
      },
    });
    qaListQueryMock.mockResolvedValue({
      questions: [
        {
          id: '44444444-4444-4444-8444-444444444444',
          text: 'Bereits gestellte Frage',
          upvoteCount: 3,
          status: 'ACTIVE' as const,
          createdAt: '2026-09-15T08:00:00.000Z',
          myVote: null,
          isOwn: false,
          passagesRedacted: false,
          hasUpvoted: false,
        },
      ],
      state: 'ACTIVE' as const,
      sessionLifecycleRevision: 1,
      serverNow: MOCK_SERVER_TIME,
      expiresAt: '2099-09-15T12:00:00.000Z',
      qaClosesAt: '2099-09-15T11:00:00.000Z',
      endedAt: null,
      postProcessingEndsAt: null,
      forumVisibleCount: 1,
    });
    currentQuestionQueryMock.mockResolvedValue(null);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const component = fixture.componentInstance;
    expect(joinMutateMock).toHaveBeenCalled();
    expect(component.participantId()).toBe('22222222-2222-4222-8222-222222222222');
    expect(qaListQueryMock).toHaveBeenCalled();
    expect(
      qaListQueryMock.mock.calls.some(
        (call) => call[0]?.participantId === '22222222-2222-4222-8222-222222222222',
      ),
    ).toBe(true);
    expect(component.qaQuestions()).toHaveLength(1);
    expect(component.qaError()).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Fragen konnten nicht geladen werden.');
    fixture.destroy();
  });

  it('informiert per Snackbar, wenn die Moderation eine eigene Frage entfernt', async () => {
    snackBarOpenMock.mockClear();
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    qaListQueryMock.mockResolvedValue([]);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const c = fixture.componentInstance;
    const prev: QaQuestionDTO[] = [
      {
        passagesRedacted: false,
        id: 'q-own',
        text: 'Meine Frage',
        upvoteCount: 1,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        myVote: null,
        isOwn: true,
        hasUpvoted: false,
      },
    ];
    c.qaQuestions.set(prev);
    (
      c as unknown as {
        notifyQaQuestionUpdates: (p: QaQuestionDTO[], n: QaQuestionDTO[]) => void;
      }
    ).notifyQaQuestionUpdates(prev, []);

    expect(snackBarOpenMock).toHaveBeenCalledTimes(1);
    const [message, , opts] = snackBarOpenMock.mock.calls[0]!;
    expect(message).toMatch(/Moderation|host|modération|moderación|moderatore/i);
    expect(opts).toMatchObject({ duration: 8000 });
    fixture.destroy();
  });

  it('informiert per Snackbar, wenn die Moderation eine fremde Frage entfernt', async () => {
    snackBarOpenMock.mockClear();
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    qaListQueryMock.mockResolvedValue([]);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const c = fixture.componentInstance;
    const prev: QaQuestionDTO[] = [
      {
        passagesRedacted: false,
        id: 'q-other',
        text: 'Fremde Frage',
        upvoteCount: 2,
        status: 'ACTIVE',
        createdAt: '2026-03-13T12:00:00.000Z',
        myVote: null,
        isOwn: false,
        hasUpvoted: false,
      },
    ];
    c.qaQuestions.set(prev);
    (
      c as unknown as {
        notifyQaQuestionUpdates: (p: QaQuestionDTO[], n: QaQuestionDTO[]) => void;
      }
    ).notifyQaQuestionUpdates(prev, []);

    expect(snackBarOpenMock).toHaveBeenCalledTimes(1);
    const [message] = snackBarOpenMock.mock.calls[0]!;
    expect(message).toMatch(/Frage|question|pregunta|domanda/i);
    fixture.destroy();
  });

  it('informiert per Snackbar, wenn die eigene Frage freigegeben wird', async () => {
    snackBarOpenMock.mockClear();
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: true },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    qaListQueryMock.mockResolvedValue([]);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const c = fixture.componentInstance;
    const pending: QaQuestionDTO = {
      passagesRedacted: false,
      id: 'q-own',
      text: 'Meine Frage',
      upvoteCount: 0,
      status: 'PENDING',
      createdAt: '2026-03-13T12:00:00.000Z',
      myVote: null,
      isOwn: true,
      hasUpvoted: false,
    };
    c.qaQuestions.set([pending]);
    (
      c as unknown as {
        notifyQaQuestionUpdates: (p: QaQuestionDTO[], n: QaQuestionDTO[]) => void;
      }
    ).notifyQaQuestionUpdates([pending], [{ ...pending, status: 'ACTIVE' }]);

    expect(snackBarOpenMock).toHaveBeenCalledTimes(1);
    expect(snackBarOpenMock.mock.calls[0]![0]).toMatch(
      /freigegeben|approved|validée|aprobada|approvata/i,
    );
    fixture.destroy();
  });

  it('informiert per Snackbar, wenn die eigene Frage hervorgehoben wird', async () => {
    snackBarOpenMock.mockClear();
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'LOBBY',
      quizName: 'Team-Quiz',
      title: null,
      participantCount: 6,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue(null);
    qaListQueryMock.mockResolvedValue([]);

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    await flushComponentAfterStable(fixture, 50);

    const c = fixture.componentInstance;
    const active: QaQuestionDTO = {
      passagesRedacted: false,
      id: 'q-own',
      text: 'Meine Frage',
      upvoteCount: 2,
      status: 'ACTIVE',
      createdAt: '2026-03-13T12:00:00.000Z',
      myVote: null,
      isOwn: true,
      hasUpvoted: false,
    };
    c.qaQuestions.set([active]);
    (
      c as unknown as {
        notifyQaQuestionUpdates: (p: QaQuestionDTO[], n: QaQuestionDTO[]) => void;
      }
    ).notifyQaQuestionUpdates([active], [{ ...active, status: 'PINNED' }]);

    expect(snackBarOpenMock).toHaveBeenCalledTimes(1);
    expect(snackBarOpenMock.mock.calls[0]![0]).toMatch(
      /besprochen|discussed|discussion|debatiendo|discussione|hervorgehoben|highlighted/i,
    );
    fixture.destroy();
  });

  it('blockiert unvollständige Kategorisierungen und führt zum ersten offenen Auswahlfeld', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionId.set('session-structured');
    component.participantId.set('11111111-1111-4111-8111-111111111111');
    component.currentQuestion.set({
      id: 'categorization-incomplete-question',
      text: 'Sortiere ein',
      type: 'CATEGORIZATION',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      currentRound: 1,
      categories: [{ id: 'cat-a', name: 'A' }],
      categorizationItems: [{ id: 'item-a', text: 'Element A' }],
    } as never);
    component.categorizationSelectionsState.set([
      { itemId: 'item-a', itemText: 'Element A', categoryId: '' },
    ]);
    const focusSpy = vi.spyOn(
      component as unknown as { focusFirstIncompleteStructuredSelection: () => void },
      'focusFirstIncompleteStructuredSelection',
    );

    expect(component.voteSubmitDisabled()).toBe(false);
    await component.submitVote();

    expect(voteSubmitMutateMock).not.toHaveBeenCalled();
    expect(component.voteError()).toContain('jedes Element');
    expect(focusSpy).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });

  it.each([
    {
      type: 'ORDERING',
      fields: {
        orderingItems: [
          { id: 'item-b', text: 'Zweitens' },
          { id: 'item-a', text: 'Erstens' },
        ],
      },
      expected: ['Erstens', 'Zweitens'],
    },
    {
      type: 'MATCHING',
      fields: {
        matchingLeftOptions: [
          { id: 'left-a', text: 'Alpha' },
          { id: 'left-b', text: 'Beta' },
        ],
        matchingRightOptions: [
          { id: 'right-b', text: 'Zwei' },
          { id: 'right-a', text: 'Eins' },
        ],
      },
      expected: ['Alpha', 'Beta', 'Eins', 'Zwei'],
    },
    {
      type: 'CATEGORIZATION',
      fields: {
        categories: [
          { id: 'cat-a', name: 'Kategorie A' },
          { id: 'cat-b', name: 'Kategorie B' },
        ],
        categorizationItems: [
          { id: 'item-a', text: 'Element A' },
          { id: 'item-b', text: 'Element B' },
        ],
      },
      expected: ['Kategorie A', 'Kategorie B', 'Element A', 'Element B'],
    },
  ] as const)(
    'zeigt im Vote-Diskussionszustand für $type alle Optionen schreibgeschützt und ohne Lösung',
    async ({ type, fields, expected }) => {
      getInfoQueryMock.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        serverTime: MOCK_SERVER_TIME,
        code: 'ABC123',
        type: 'QUIZ',
        status: 'DISCUSSION',
        quizName: 'Q',
        title: null,
        participantCount: 2,
        channels: {
          quiz: { enabled: true },
          qa: { enabled: false, open: false, title: null, moderationMode: false },
          quickFeedback: { enabled: false, open: false },
        },
      });
      currentQuestionQueryMock.mockResolvedValue({
        id: 'structured-discussion-question',
        text: 'Diskutiert diese Frage',
        type,
        difficulty: 'MEDIUM' as const,
        order: 0,
        totalQuestions: 1,
        ...fields,
      });

      const fixture = TestBed.createComponent(SessionVoteComponent);
      fixture.detectChanges();
      for (
        let attempt = 0;
        attempt < 10 && !fixture.nativeElement.querySelector('.vote-structured-preview');
        attempt += 1
      ) {
        await flushComponentAfterStable(fixture, 50);
        fixture.detectChanges();
      }

      const preview = fixture.nativeElement.querySelector(
        '.vote-structured-preview',
      ) as HTMLElement;
      const text = preview.textContent ?? '';
      for (const term of expected) expect(text).toContain(term);
      expect(preview.querySelector('button, input, select, mat-select')).toBeNull();
      expect(text).not.toMatch(/Richtige Lösung|Richtig|Falsch/);
      if (type === 'CATEGORIZATION') {
        const sections = preview.querySelectorAll('.vote-structured-preview__columns > section');
        expect(sections).toHaveLength(2);
        expect(sections[0]?.textContent ?? '').toContain('Elemente');
        expect(sections[0]?.textContent ?? '').toContain('Element A');
        expect(sections[1]?.textContent ?? '').toContain('Kategorien');
        expect(sections[1]?.textContent ?? '').toContain('Kategorie A');
      }
      fixture.destroy();
    },
  );

  it.each([
    {
      type: 'ORDERING',
      question: {
        orderingItems: [
          { id: 'item-a', text: 'Richtig zuerst' },
          { id: 'item-b', text: 'Richtig danach' },
        ],
      },
      response: { orderingSequence: ['item-b', 'item-a'] },
      solutionTerms: ['Richtig zuerst', 'Richtig danach'],
    },
    {
      type: 'MATCHING',
      question: {
        matchingPairs: [
          { leftId: 'left-a', left: 'Alpha', rightId: 'right-a', right: 'Eins' },
          { leftId: 'left-b', left: 'Beta', rightId: 'right-b', right: 'Zwei' },
        ],
      },
      response: {
        matchingSelections: [
          { leftId: 'left-a', rightId: 'right-b' },
          { leftId: 'left-b', rightId: 'right-a' },
        ],
      },
      solutionTerms: ['Alpha', 'Beta', 'Eins', 'Zwei'],
    },
    {
      type: 'CATEGORIZATION',
      question: {
        categories: [
          { id: 'cat-a', name: 'Kategorie A' },
          { id: 'cat-b', name: 'Kategorie B' },
        ],
        categorizationItems: [
          { id: 'item-a', text: 'Element A', correctCategoryId: 'cat-a' },
          { id: 'item-b', text: 'Element B', correctCategoryId: 'cat-b' },
        ],
      },
      response: {
        categorizationSelections: [
          { itemId: 'item-a', categoryId: 'cat-b' },
          { itemId: 'item-b', categoryId: 'cat-a' },
        ],
      },
      solutionTerms: ['Kategorie A', 'Kategorie B', 'Element A', 'Element B'],
    },
  ] as const)(
    'trennt im Vote-Ergebnis für $type die falsche eigene Antwort von der vollständigen Lösung',
    async ({ type, question, response, solutionTerms }) => {
      getInfoQueryMock.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        serverTime: MOCK_SERVER_TIME,
        code: 'ABC123',
        type: 'QUIZ',
        status: 'RESULTS',
        quizName: 'Q',
        title: null,
        participantCount: 2,
        channels: {
          quiz: { enabled: true },
          qa: { enabled: false, open: false, title: null, moderationMode: false },
          quickFeedback: { enabled: false, open: false },
        },
      });
      currentQuestionQueryMock.mockResolvedValue({
        id: 'structured-result-question',
        text: 'Strukturierte Ergebnisfrage',
        type,
        difficulty: 'MEDIUM' as const,
        order: 0,
        totalQuestions: 1,
        answers: [],
        currentRound: 1,
        totalVotes: 1,
        ...question,
      });
      getPersonalScorecardQueryMock.mockResolvedValue({
        questionOrder: 1,
        totalQuestions: 1,
        wasCorrect: false,
        questionScore: 0,
        baseScore: 0,
        streakCount: 0,
        streakMultiplier: 1,
        currentRank: 1,
        previousRank: null,
        rankChange: 0,
        totalScore: 0,
        ...response,
      });

      const fixture = TestBed.createComponent(SessionVoteComponent);
      fixture.detectChanges();
      for (
        let attempt = 0;
        attempt < 10 &&
        fixture.nativeElement.querySelectorAll('.structured-result-block').length < 2;
        attempt += 1
      ) {
        await flushComponentAfterStable(fixture, 50);
        fixture.detectChanges();
      }

      const summary = fixture.nativeElement.querySelector(
        '.structured-result-summary',
      ) as HTMLElement;
      const blocks = Array.from(
        fixture.nativeElement.querySelectorAll('.structured-result-block'),
      ) as HTMLElement[];
      expect(summary.textContent).toContain('0 von 2 richtig');
      expect(blocks).toHaveLength(2);
      expect(blocks[0]?.querySelector('h2')?.textContent).toContain('Deine Antwort');
      expect(blocks[0]?.textContent).toContain('Falsch');
      expect(blocks[0]?.querySelector('mat-icon')).not.toBeNull();
      expect(blocks[1]?.querySelector('h2')?.textContent).toContain('Richtige Lösung');
      for (const term of solutionTerms) expect(blocks[1]?.textContent).toContain(term);
      fixture.destroy();
    },
  );

  it('zeigt bei einem nicht abgegebenen strukturierten Vote niemals die kanonische Lösung als eigene Antwort', async () => {
    getInfoQueryMock.mockResolvedValue({
      id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
      serverTime: MOCK_SERVER_TIME,
      code: 'ABC123',
      type: 'QUIZ',
      status: 'RESULTS',
      quizName: 'Q',
      title: null,
      participantCount: 2,
      channels: {
        quiz: { enabled: true },
        qa: { enabled: false, open: false, title: null, moderationMode: false },
        quickFeedback: { enabled: false, open: false },
      },
    });
    currentQuestionQueryMock.mockResolvedValue({
      id: 'ordering-no-vote-result',
      text: 'Sortiere',
      type: 'ORDERING',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      currentRound: 1,
      totalVotes: 1,
      orderingItems: [
        { id: 'item-a', text: 'Kanonisch zuerst' },
        { id: 'item-b', text: 'Kanonisch danach' },
      ],
    });
    getPersonalScorecardQueryMock.mockResolvedValue({
      questionOrder: 1,
      totalQuestions: 1,
      wasCorrect: null,
      questionScore: 0,
      baseScore: 0,
      streakCount: 0,
      streakMultiplier: 1,
      currentRank: 0,
      previousRank: null,
      rankChange: 0,
      totalScore: 0,
    });

    const fixture = TestBed.createComponent(SessionVoteComponent);
    fixture.detectChanges();
    for (
      let attempt = 0;
      attempt < 10 && fixture.nativeElement.querySelectorAll('.structured-result-block').length < 2;
      attempt += 1
    ) {
      await flushComponentAfterStable(fixture, 50);
      fixture.detectChanges();
    }

    const host = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;
    component.timeoutMessage.set('Knapp verpasst – nächste Runde! ⏱️');
    fixture.detectChanges();

    const blocks = host.querySelectorAll('.structured-result-block');
    expect(blocks[0]?.textContent).toContain('Keine Antwort abgegeben');
    expect(blocks[0]?.textContent).not.toContain('Kanonisch zuerst');
    expect(blocks[1]?.textContent).toContain('Kanonisch zuerst');
    expect(host.querySelector('.structured-result-summary')).toBeNull();
    // Keine zweite Missed-/Timeout-Zeile unter »Deine Antwort«.
    expect(component.unansweredResultsMessage()).toBeNull();
    expect(host.querySelector('#vote-result-message')).toBeNull();
    expect(host.querySelector('.vote-timeout')).toBeNull();
    expect(host.textContent?.match(/Knapp verpasst – nächste Runde! ⏱️/g)).toBeNull();
    expect(host.textContent?.match(/Keine Antwort abgegeben/g)).toHaveLength(1);
    fixture.destroy();
  });

  it('rendert für die Abwärtsbewegung ein im lokalen Icon-Font vorhandenes Symbol', () => {
    const template = readFileSync(
      resolve(process.cwd(), 'src/app/features/session/session-vote/session-vote.component.html'),
      'utf8',
    );

    expect(template).toContain('<mat-icon>keyboard_arrow_up</mat-icon>');
    expect(template).toContain('<mat-icon>keyboard_arrow_down</mat-icon>');
    expect(template).not.toContain('<mat-icon>arrow_upward</mat-icon>');
    expect(template).not.toContain('<mat-icon>arrow_downward</mat-icon>');
  });

  it('entfernt bei einer neuen Matching-Zuordnung die bereits belegte Stelle', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    component.status.set('ACTIVE');
    component.sessionId.set('session-structured');
    component.participantId.set('11111111-1111-4111-8111-111111111111');
    component.currentQuestion.set({
      id: 'matching-structured-question',
      text: 'Ordne zu',
      type: 'MATCHING',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      currentRound: 1,
      matchingLeftOptions: [
        { id: 'left-a', text: 'Gleicher Text' },
        { id: 'left-b', text: 'Gleicher Text' },
      ],
      matchingRightOptions: [
        { id: 'right-1', text: 'Ziel' },
        { id: 'right-2', text: 'Ziel' },
      ],
    } as never);
    component.matchingRightOptionsState.set([
      { id: 'right-1', text: 'Ziel' },
      { id: 'right-2', text: 'Ziel' },
    ]);
    component.matchingSelectionsState.set([
      { leftId: 'left-a', leftText: 'Gleicher Text', rightId: 'right-1' },
      { leftId: 'left-b', leftText: 'Gleicher Text', rightId: 'right-2' },
    ]);

    expect(component.getMatchingRightOptionsForLeft('left-a').map((option) => option.id)).toEqual([
      'right-1',
      'right-2',
    ]);

    component.setMatchingSelection('left-a', 'right-2');

    expect(component.matchingSelectionsState()).toEqual([
      { leftId: 'left-a', leftText: 'Gleicher Text', rightId: 'right-2' },
      { leftId: 'left-b', leftText: 'Gleicher Text', rightId: '' },
    ]);
    expect(component.matchingAnnouncement()).toContain('wurde entfernt');
    expect(component.getMatchingRightOptionsForLeft('left-b').map((option) => option.id)).toEqual([
      'right-1',
    ]);

    await component.submitVote();

    expect(voteSubmitMutateMock).not.toHaveBeenCalled();
    expect(component.voteError()).toContain('genau einen Begriff rechts');

    component.setMatchingSelection('left-b', 'right-1');
    (
      component as unknown as {
        lastVoteSubmitAt: number;
      }
    ).lastVoteSubmitAt = 0;

    await component.submitVote();

    expect(voteSubmitMutateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        questionId: 'matching-structured-question',
        matchingSelections: [
          { leftId: 'left-a', rightId: 'right-2' },
          { leftId: 'left-b', rightId: 'right-1' },
        ],
      }),
    );
    const payload = voteSubmitMutateMock.mock.calls.at(-1)?.[0] as Record<string, unknown>;
    expect(JSON.stringify(payload)).not.toContain('Gleicher Text');
    fixture.destroy();
  });

  it('stellt einen strukturierten Entwurf nach Reload ID-basiert wieder her', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const participantId = '11111111-1111-4111-8111-111111111111';
    const question = {
      id: 'categorization-draft-question',
      text: 'Sortiere ein',
      type: 'CATEGORIZATION',
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      currentRound: 1,
      categories: [
        { id: 'cat-a', name: 'A' },
        { id: 'cat-b', name: 'B' },
      ],
      categorizationItems: [
        { id: 'item-a', text: 'Doppelt', correctCategoryId: 'cat-a' },
        { id: 'item-b', text: 'Doppelt', correctCategoryId: 'cat-b' },
      ],
    } as never;
    component.participantId.set(participantId);
    component.currentQuestion.set(question);
    component.categoriesState.set([
      { id: 'cat-a', name: 'A' },
      { id: 'cat-b', name: 'B' },
    ]);
    component.categorizationSelectionsState.set([
      { itemId: 'item-a', itemText: 'Doppelt', categoryId: '' },
      { itemId: 'item-b', itemText: 'Doppelt', categoryId: '' },
    ]);
    localStorage.setItem(
      `arsnova-vote-response-ABC123-${participantId}-categorization-draft-question-1`,
      JSON.stringify({
        categorizationSelections: [
          { itemId: 'item-a', categoryId: 'cat-b' },
          { itemId: 'item-b', categoryId: 'cat-a' },
        ],
        sent: false,
      }),
    );

    (
      component as unknown as {
        restoreStoredVoteResponse: (current: typeof question) => void;
      }
    ).restoreStoredVoteResponse(question);

    expect(component.categorizationSelectionsState()).toEqual([
      { itemId: 'item-a', itemText: 'Doppelt', categoryId: 'cat-b' },
      { itemId: 'item-b', itemText: 'Doppelt', categoryId: 'cat-a' },
    ]);
    expect(component.voteSent()).toBe(false);
    localStorage.removeItem(
      `arsnova-vote-response-ABC123-${participantId}-categorization-draft-question-1`,
    );
    fixture.destroy();
  });

  it('ignoriert unvollständige oder doppelte Ordering-Entwürfe aus lokalem Speicher', () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const participantId = '11111111-1111-4111-8111-111111111111';
    const question = {
      id: 'ordering-draft-question',
      text: 'Sortiere',
      type: 'ORDERING' as const,
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      timer: null,
      showQuestionTypeIndicators: true,
      currentRound: 1,
      orderingItems: [
        { id: 'item-a', text: 'A' },
        { id: 'item-b', text: 'B' },
        { id: 'item-c', text: 'C' },
      ],
    } as never;
    const initialItems = [
      { id: 'item-c', text: 'C' },
      { id: 'item-a', text: 'A' },
      { id: 'item-b', text: 'B' },
    ];
    component.status.set('ACTIVE');
    component.participantId.set(participantId);
    component.currentQuestion.set(question);
    component.orderingItemsState.set(initialItems);
    component.orderingSequenceState.set(initialItems.map((item) => item.id));
    localStorage.setItem(
      `arsnova-vote-response-ABC123-${participantId}-ordering-draft-question-1`,
      JSON.stringify({ orderingSequence: ['item-a', 'item-a'], sent: false }),
    );

    (
      component as unknown as {
        restoreStoredVoteResponse: (current: typeof question) => void;
      }
    ).restoreStoredVoteResponse(question);

    expect(component.orderingItemsState()).toEqual(initialItems);
    expect(component.voteAnswerReady()).toBe(true);
    component.orderingItemsState.set([{ id: 'item-a', text: 'A' }]);
    expect(component.voteAnswerReady()).toBe(false);
    fixture.destroy();
  });

  it('initialisiert Ordering in Runde 2 neu und verwendet einen separaten Draft-Key', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const participantId = '11111111-1111-4111-8111-111111111111';
    const questionId = 'ordering-round-transition';
    const round1Question = {
      id: questionId,
      text: 'Sortiere',
      type: 'ORDERING' as const,
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      timer: null,
      showQuestionTypeIndicators: true,
      currentRound: 1,
      orderingItems: [
        { id: 'item-a', text: 'A' },
        { id: 'item-b', text: 'B' },
        { id: 'item-c', text: 'C' },
      ],
    };
    const round2Question = { ...round1Question, currentRound: 2 };
    const round1Key = `arsnova-vote-response-ABC123-${participantId}-${questionId}-1`;
    const round2Key = `arsnova-vote-response-ABC123-${participantId}-${questionId}-2`;
    const round1Draft = JSON.stringify({
      orderingSequence: ['item-c', 'item-b', 'item-a'],
      sent: false,
    });
    localStorage.setItem(round1Key, round1Draft);
    currentQuestionQueryMock.mockResolvedValue(round2Question);
    component.status.set('ACTIVE');
    component.participantId.set(participantId);
    component.currentRound.set(1);
    component.currentQuestion.set(round1Question);
    component.orderingItemsState.set([
      { id: 'item-c', text: 'C' },
      { id: 'item-b', text: 'B' },
      { id: 'item-a', text: 'A' },
    ]);
    component.orderingSequenceState.set(['item-c', 'item-b', 'item-a']);

    await (component as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();

    expect(component.currentRound()).toBe(2);
    expect(component.orderingSequenceState()).toEqual(['item-a', 'item-b', 'item-c']);
    expect(component.structuredRoundTransitionPending()).toBe(false);
    expect(localStorage.getItem(round2Key)).toBeNull();

    component.moveOrderingItemDown(0);

    expect(JSON.parse(localStorage.getItem(round2Key) ?? '{}').orderingSequence).toEqual([
      'item-b',
      'item-a',
      'item-c',
    ]);
    expect(localStorage.getItem(round1Key)).toBe(round1Draft);
    fixture.destroy();
  });

  it('initialisiert Matching in Runde 2 neu und verwendet einen separaten Draft-Key', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const participantId = '11111111-1111-4111-8111-111111111111';
    const questionId = 'matching-round-transition';
    const round1Question = {
      id: questionId,
      text: 'Ordne zu',
      type: 'MATCHING' as const,
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      timer: null,
      showQuestionTypeIndicators: true,
      currentRound: 1,
      matchingLeftOptions: [
        { id: 'left-a', text: 'A' },
        { id: 'left-b', text: 'B' },
      ],
      matchingRightOptions: [
        { id: 'right-1', text: '1' },
        { id: 'right-2', text: '2' },
      ],
    };
    const round2Question = { ...round1Question, currentRound: 2 };
    const round1Key = `arsnova-vote-response-ABC123-${participantId}-${questionId}-1`;
    const round2Key = `arsnova-vote-response-ABC123-${participantId}-${questionId}-2`;
    const round1Draft = JSON.stringify({
      matchingSelections: [
        { leftId: 'left-a', rightId: 'right-2' },
        { leftId: 'left-b', rightId: 'right-1' },
      ],
      sent: false,
    });
    localStorage.setItem(round1Key, round1Draft);
    currentQuestionQueryMock.mockResolvedValue(round2Question);
    component.status.set('ACTIVE');
    component.participantId.set(participantId);
    component.currentRound.set(1);
    component.currentQuestion.set(round1Question);
    component.matchingRightOptionsState.set(round1Question.matchingRightOptions);
    component.matchingSelectionsState.set([
      { leftId: 'left-a', leftText: 'A', rightId: 'right-2' },
      { leftId: 'left-b', leftText: 'B', rightId: 'right-1' },
    ]);

    await (component as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();

    expect(component.currentRound()).toBe(2);
    expect(component.matchingSelectionsState()).toEqual([
      { leftId: 'left-a', leftText: 'A', rightId: '' },
      { leftId: 'left-b', leftText: 'B', rightId: '' },
    ]);
    expect(component.structuredRoundTransitionPending()).toBe(false);
    expect(localStorage.getItem(round2Key)).toBeNull();

    component.setMatchingSelection('left-a', 'right-1');

    expect(JSON.parse(localStorage.getItem(round2Key) ?? '{}').matchingSelections).toEqual([
      { leftId: 'left-a', rightId: 'right-1' },
      { leftId: 'left-b', rightId: '' },
    ]);
    expect(localStorage.getItem(round1Key)).toBe(round1Draft);
    fixture.destroy();
  });

  it('initialisiert Categorization in Runde 2 neu und verwendet einen separaten Draft-Key', async () => {
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const participantId = '11111111-1111-4111-8111-111111111111';
    const questionId = 'categorization-round-transition';
    const round1Question = {
      id: questionId,
      text: 'Kategorisiere',
      type: 'CATEGORIZATION' as const,
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      timer: null,
      showQuestionTypeIndicators: true,
      currentRound: 1,
      categories: [
        { id: 'cat-a', name: 'A' },
        { id: 'cat-b', name: 'B' },
      ],
      categorizationItems: [
        { id: 'item-a', text: 'A' },
        { id: 'item-b', text: 'B' },
      ],
    };
    const round2Question = { ...round1Question, currentRound: 2 };
    const round1Key = `arsnova-vote-response-ABC123-${participantId}-${questionId}-1`;
    const round2Key = `arsnova-vote-response-ABC123-${participantId}-${questionId}-2`;
    const round1Draft = JSON.stringify({
      categorizationSelections: [
        { itemId: 'item-a', categoryId: 'cat-b' },
        { itemId: 'item-b', categoryId: 'cat-a' },
      ],
      sent: false,
    });
    localStorage.setItem(round1Key, round1Draft);
    currentQuestionQueryMock.mockResolvedValue(round2Question);
    component.status.set('ACTIVE');
    component.participantId.set(participantId);
    component.currentRound.set(1);
    component.currentQuestion.set(round1Question);
    component.categoriesState.set(round1Question.categories);
    component.categorizationSelectionsState.set([
      { itemId: 'item-a', itemText: 'A', categoryId: 'cat-b' },
      { itemId: 'item-b', itemText: 'B', categoryId: 'cat-a' },
    ]);

    await (component as unknown as { refreshQuestion: () => Promise<void> }).refreshQuestion();

    expect(component.currentRound()).toBe(2);
    expect(component.categorizationSelectionsState()).toEqual([
      { itemId: 'item-a', itemText: 'A', categoryId: '' },
      { itemId: 'item-b', itemText: 'B', categoryId: '' },
    ]);
    expect(component.structuredRoundTransitionPending()).toBe(false);
    expect(localStorage.getItem(round2Key)).toBeNull();

    component.setCategorizationSelection('item-a', 'cat-a');

    expect(JSON.parse(localStorage.getItem(round2Key) ?? '{}').categorizationSelections).toEqual([
      { itemId: 'item-a', categoryId: 'cat-a' },
      { itemId: 'item-b', categoryId: '' },
    ]);
    expect(localStorage.getItem(round1Key)).toBe(round1Draft);
    fixture.destroy();
  });

  it('wiederholt den strukturierten Rundenwechsel nach einem vorübergehenden Abruffehler', async () => {
    vi.useFakeTimers();
    const fixture = TestBed.createComponent(SessionVoteComponent);
    const component = fixture.componentInstance;
    const round1Question = {
      id: 'ordering-round-retry',
      text: 'Sortiere',
      type: 'ORDERING' as const,
      difficulty: 'MEDIUM' as const,
      order: 0,
      totalQuestions: 1,
      answers: [],
      timer: null,
      showQuestionTypeIndicators: true,
      currentRound: 1,
      orderingItems: [
        { id: 'item-a', text: 'A' },
        { id: 'item-b', text: 'B' },
        { id: 'item-c', text: 'C' },
      ],
    };
    const round2Question = { ...round1Question, currentRound: 2 };
    component.status.set('ACTIVE');
    component.currentRound.set(2);
    component.currentQuestion.set(round1Question);
    component.orderingItemsState.set([
      { id: 'item-c', text: 'C' },
      { id: 'item-b', text: 'B' },
      { id: 'item-a', text: 'A' },
    ]);
    (
      component as unknown as {
        resetForSecondRoundStart: () => void;
      }
    ).resetForSecondRoundStart();
    currentQuestionQueryMock
      .mockRejectedValueOnce(new Error('temporary network error'))
      .mockResolvedValueOnce(round2Question);

    await (
      component as unknown as {
        refreshQuestion: () => Promise<void>;
      }
    ).refreshQuestion();

    expect(component.structuredRoundTransitionPending()).toBe(true);
    expect(currentQuestionQueryMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(500);

    expect(currentQuestionQueryMock).toHaveBeenCalledTimes(2);
    expect(component.structuredRoundTransitionPending()).toBe(false);
    expect(component.orderingSequenceState()).toEqual(['item-a', 'item-b', 'item-c']);
    fixture.destroy();
  });

  it.each([
    {
      label: 'Matching',
      question: {
        id: 'matching-results-reload',
        text: 'Ordne zu',
        type: 'MATCHING',
        difficulty: 'MEDIUM' as const,
        order: 0,
        totalQuestions: 1,
        answers: [],
        currentRound: 1,
        totalVotes: 1,
        matchingPairs: [
          { leftId: 'left-a', left: 'A', rightId: 'right-a', right: '1' },
          { leftId: 'left-b', left: 'B', rightId: 'right-b', right: '2' },
        ],
      },
      response: {
        matchingSelections: [
          { leftId: 'left-a', rightId: 'right-b' },
          { leftId: 'left-b', rightId: 'right-a' },
        ],
      },
      expected: [
        { leftId: 'left-a', leftText: 'A', rightId: 'right-b' },
        { leftId: 'left-b', leftText: 'B', rightId: 'right-a' },
      ],
    },
    {
      label: 'Ordering',
      question: {
        id: 'ordering-results-reload',
        text: 'Sortiere',
        type: 'ORDERING',
        difficulty: 'MEDIUM' as const,
        order: 0,
        totalQuestions: 1,
        answers: [],
        currentRound: 1,
        totalVotes: 1,
        orderingItems: [
          { id: 'item-a', text: 'A' },
          { id: 'item-b', text: 'B' },
          { id: 'item-c', text: 'C' },
        ],
      },
      response: { orderingSequence: ['item-c', 'item-a', 'item-b'] },
      expected: ['item-c', 'item-a', 'item-b'],
    },
    {
      label: 'Categorization',
      question: {
        id: 'categorization-results-reload',
        text: 'Kategorisiere',
        type: 'CATEGORIZATION',
        difficulty: 'MEDIUM' as const,
        order: 0,
        totalQuestions: 1,
        answers: [],
        currentRound: 1,
        totalVotes: 1,
        categories: [
          { id: 'cat-a', name: 'A' },
          { id: 'cat-b', name: 'B' },
        ],
        categorizationItems: [
          { id: 'item-a', text: 'A', categoryId: 'cat-a' },
          { id: 'item-b', text: 'B', categoryId: 'cat-a' },
          { id: 'item-c', text: 'C', categoryId: 'cat-b' },
          { id: 'item-d', text: 'D', categoryId: 'cat-b' },
        ],
      },
      response: {
        categorizationSelections: [
          { itemId: 'item-a', categoryId: 'cat-b' },
          { itemId: 'item-b', categoryId: 'cat-a' },
          { itemId: 'item-c', categoryId: 'cat-a' },
          { itemId: 'item-d', categoryId: 'cat-b' },
        ],
      },
      expected: [
        { itemId: 'item-a', itemText: 'A', categoryId: 'cat-b' },
        { itemId: 'item-b', itemText: 'B', categoryId: 'cat-a' },
        { itemId: 'item-c', itemText: 'C', categoryId: 'cat-a' },
        { itemId: 'item-d', itemText: 'D', categoryId: 'cat-b' },
      ],
    },
  ])(
    'stellt die persistierte $label-Antwort beim Ergebnis-Neuladen ohne LocalStorage wieder her',
    async ({ question, response, expected }) => {
      const fixture = TestBed.createComponent(SessionVoteComponent);
      const component = fixture.componentInstance;
      component.status.set('RESULTS');
      component.participantId.set('11111111-1111-4111-8111-111111111111');
      component.currentQuestion.set({
        id: 'previous-question',
        text: 'Vorherige Frage',
        type: 'SINGLE_CHOICE',
        difficulty: 'MEDIUM' as const,
        order: 0,
        totalQuestions: 1,
        answers: [],
      } as never);
      currentQuestionQueryMock.mockResolvedValueOnce(question);
      getPersonalScorecardQueryMock.mockResolvedValueOnce({
        questionOrder: 1,
        totalQuestions: 1,
        wasCorrect: false,
        questionScore: 0,
        baseScore: 0,
        streakCount: 0,
        streakMultiplier: 1,
        currentRank: 1,
        previousRank: null,
        rankChange: 0,
        totalScore: 0,
        ...response,
      });

      await (
        component as unknown as {
          refreshQuestion: () => Promise<void>;
        }
      ).refreshQuestion();

      expect(component.voteSent()).toBe(true);
      if (question.type === 'MATCHING') {
        expect(component.matchingSelectionsState()).toEqual(expected);
      } else if (question.type === 'ORDERING') {
        expect(component.orderingSequenceState()).toEqual(expected);
      } else {
        expect(component.categorizationSelectionsState()).toEqual(expected);
      }
      fixture.destroy();
    },
  );
  describe('Teilnehmerführung #472', () => {
    it.each([undefined, 'quickFeedback'] as const)(
      'wählt ohne gültige Präferenz (%s) ein offenes Q&A vor dem wartenden Quiz',
      async (preferredChannel) => {
        getInfoQueryMock.mockResolvedValue({
          id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
          code: 'ABC123',
          type: 'QUIZ',
          status: 'LOBBY',
          serverTime: MOCK_SERVER_TIME,
          participantCount: 1,
          preferredChannel,
          channels: {
            quiz: { enabled: true },
            qa: { enabled: true, open: true, title: 'Fragen', moderationMode: false },
            quickFeedback: { enabled: false, open: false },
          },
        });
        currentQuestionQueryMock.mockResolvedValue(null);
        const fixture = TestBed.createComponent(SessionVoteComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(fixture.componentInstance.activeChannel()).toBe('qa');
        expect(fixture.nativeElement.querySelector('#qa-draft')).not.toBeNull();
        fixture.destroy();
      },
    );

    async function setup() {
      getInfoQueryMock.mockResolvedValue({
        id: '6a8edced-5f8f-4cfa-9176-454fac9570ad',
        code: 'ABC123',
        type: 'QUIZ',
        status: 'ACTIVE',
        serverTime: MOCK_SERVER_TIME,
        participantCount: 1,
        preferredChannel: 'qa',
        channels: {
          quiz: { enabled: true },
          qa: { enabled: true, open: true, title: 'Fragen', moderationMode: true },
          quickFeedback: { enabled: true, open: true },
        },
      });
      currentQuestionQueryMock.mockResolvedValue(null);
      const fixture = TestBed.createComponent(SessionVoteComponent);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      const c = fixture.componentInstance;
      const navigation = c as unknown as {
        applyPreferredChannelIfChanged: (channel: 'quiz' | 'qa' | 'quickFeedback') => void;
        applyQuickFeedbackResult: (result: unknown) => void;
        pullParticipantToQuizChannel: () => void;
        ensureActiveChannel: () => void;
      };
      c.selectChannel('qa');
      return { fixture, c, navigation };
    }

    it.each([false, true])(
      'behandelt WebKit-Fokus auf dem Hauptbereich beim Kanalwechsel (externer Fokus vor Rendern: %s)',
      async (externalFocus) => {
        const { fixture, c, navigation } = await setup();
        const main = document.createElement('main');
        main.id = 'main-content';
        main.tabIndex = 0;
        main.scrollTo = vi.fn();
        const dialogButton = document.createElement('button');
        document.body.append(main, dialogButton);
        main.append(fixture.nativeElement);
        try {
          c.updateQaDraft('Meine Frage');
          fixture.detectChanges();
          navigation.applyPreferredChannelIfChanged('quiz');
          expect(c.activeChannel()).toBe('qa');
          const status = main.querySelector<HTMLElement>(
            '[data-testid="participant-task-status"]',
          )!;
          vi.spyOn(status, 'getClientRects').mockReturnValue([
            new DOMRect(0, 0, 100, 20),
          ] as unknown as DOMRectList);
          main.focus();
          c.updateQaDraft('');
          navigation.ensureActiveChannel();
          expect(c.activeChannel()).toBe('quiz');
          if (externalFocus) dialogButton.focus();
          fixture.detectChanges();
          await fixture.whenStable();
          expect(document.activeElement).toBe(externalFocus ? dialogButton : status);
        } finally {
          fixture.destroy();
          main.remove();
          dialogButton.remove();
        }
      },
    );

    it('schiebt Host-Präferenz über neue Blitzlichtrunde und Fehler bis zum erfolgreichen Q&A-Submit auf', async () => {
      const { fixture, c, navigation } = await setup();
      c.updateQaDraft('Meine angefangene Frage');
      fixture.detectChanges();
      const textarea = fixture.nativeElement.querySelector('#qa-draft') as HTMLTextAreaElement;
      textarea.focus();
      navigation.applyPreferredChannelIfChanged('quiz');
      navigation.applyQuickFeedbackResult({
        type: 'MOOD',
        locked: false,
        currentRound: 2,
        totalVotes: 0,
        distribution: {},
      });
      navigation.ensureActiveChannel();
      fixture.detectChanges();
      expect(c.activeChannel()).toBe('qa');
      expect(document.activeElement).toBe(textarea);
      expect(textarea.value).toBe('Meine angefangene Frage');
      qaSubmitMutateMock.mockRejectedValueOnce(new Error('Verbindung unterbrochen'));
      await c.submitQaQuestion();
      fixture.detectChanges();
      expect(c.activeChannel()).toBe('qa');
      expect(c.qaDraft()).toBe('Meine angefangene Frage');
      expect(c.qaError()).toBeTruthy();
      (c as unknown as { lastQaSubmitAt: number }).lastQaSubmitAt = 0;
      qaSubmitMutateMock.mockResolvedValueOnce({
        quota: { participantRemaining: 9, sessionRemaining: 99 },
      });
      await c.submitQaQuestion();
      fixture.detectChanges();
      expect(c.qaDraft()).toBe('');
      expect(c.activeChannel()).toBe('quiz');
      expect(qaSubmitMutateMock.mock.calls[0]![0].idempotencyKey).toBe(
        qaSubmitMutateMock.mock.calls[1]![0].idempotencyKey,
      );
      fixture.destroy();
    });

    it.each([
      'Auswahl',
      'Text',
      'Zahl',
      'Rating',
      'Matching',
      'Kategorien',
      'Reihenfolge',
      'Confidence',
    ])('bewahrt ungesendete Quiz-Eingabe %s bei neuer Empfehlung', async (kind) => {
      const { fixture, c, navigation } = await setup();
      c.selectChannel('quiz');
      if (kind === 'Auswahl') c.selectedAnswerIds.set(new Set(['a1']));
      if (kind === 'Text') c.freeTextValue.set('Entwurf');
      if (kind === 'Zahl') c.numericInputValue.set('-');
      if (kind === 'Rating') c.ratingValue.set(0);
      if (kind === 'Matching')
        c.matchingSelectionsState.set([
          { leftId: 'l', leftText: 'L', rightId: 'r' },
          { leftId: 'l2', leftText: 'L2', rightId: '' },
        ]);
      if (kind === 'Kategorien')
        c.categorizationSelectionsState.set([{ itemId: 'i', itemText: 'I', categoryId: 'c' }]);
      if (kind === 'Reihenfolge') {
        c.orderingItemsState.set([
          { id: 'a', text: 'A' },
          { id: 'b', text: 'B' },
        ]);
        c.moveOrderingItem(0, 'down');
      }
      if (kind === 'Confidence') c.confidenceValue.set(3);
      navigation.applyPreferredChannelIfChanged('quickFeedback');
      fixture.detectChanges();
      expect(c.hasUnsentQuizAnswer()).toBe(true);
      expect(TestBed.inject(UpdateBannerSuppressionService).active()).toBe(
        kind === 'Auswahl' ||
          kind === 'Text' ||
          kind === 'Zahl' ||
          kind === 'Rating' ||
          kind === 'Confidence',
      );
      expect(c.activeChannel()).toBe('quiz');
      c.voteSent.set(true);
      c.voteSending.set(true);
      fixture.detectChanges();
      expect(c.activeChannel()).toBe('quiz');
      c.voteSending.set(false);
      await flushComponentAfterStable(fixture);
      expect(c.activeChannel()).toBe('quickFeedback');
      expect(voteSubmitMutateMock).not.toHaveBeenCalled();
      fixture.destroy();
    });

    it('hält laufendes Blitzlicht fest und löst die Sperre nach Ablehnung', async () => {
      const { fixture, c, navigation } = await setup();
      c.selectChannel('quickFeedback');
      await flushComponentAfterStable(fixture);
      const feedback = fixture.debugElement.query(By.directive(FeedbackVoteComponent))
        .componentInstance as FeedbackVoteComponent;
      feedback.submitting.set(true);
      await flushComponentAfterStable(fixture);
      navigation.applyPreferredChannelIfChanged('quiz');
      c.selectChannel('qa');
      fixture.detectChanges();
      expect(c.activeChannel()).toBe('quickFeedback');
      expect(c.channelSubmitInProgress()).toBe(true);
      feedback.submitting.set(false);
      await flushComponentAfterStable(fixture);
      expect(c.activeChannel()).toBe('quiz');
      fixture.destroy();
    });

    it('deutet ein wiederhergestelltes Blitzlichtergebnis nicht als neue Runde', async () => {
      const { fixture, c, navigation } = await setup();
      const round = {
        type: 'MOOD',
        locked: false,
        currentRound: 1,
        totalVotes: 1,
        distribution: {},
      };
      navigation.applyQuickFeedbackResult(round);
      c.selectChannel('qa');
      navigation.applyQuickFeedbackResult(null);
      navigation.applyQuickFeedbackResult(round);
      navigation.ensureActiveChannel();
      expect(c.activeChannel()).toBe('qa');
      fixture.destroy();
    });

    it('behält einen abgelaufenen Q&A-Entwurf lesbar und sperrt Submit und Tempo-Shortcut', async () => {
      const { fixture, c, navigation } = await setup();
      c.updateQaDraft('Nicht gesendeter Text');
      c.sessionSettings.update((current) => ({ ...current, qaClosesAt: '2020-01-01T00:00:00Z' }));
      fixture.detectChanges();
      const editor = fixture.nativeElement.querySelector('#qa-draft') as HTMLTextAreaElement;
      expect(editor.value).toBe('Nicht gesendeter Text');
      expect(editor.readOnly).toBe(true);
      expect(c.channelTabMetaLabel('qa')).toBe('Forum geschlossen');
      expect(c.qaCanSubmit()).toBe(false);
      expect(c.showTempoAskQuestionShortcut()).toBe(false);
      await c.submitQaQuestion();
      expect(qaSubmitMutateMock).not.toHaveBeenCalled();
      navigation.applyPreferredChannelIfChanged('quiz');
      fixture.detectChanges();
      expect(c.activeChannel()).toBe('qa');
      c.discardQaDraft();
      fixture.detectChanges();
      expect(c.activeChannel()).toBe('quiz');
      fixture.destroy();
    });

    it('zeigt Fragen finden und sortieren erst ab mehr als drei Fragen', async () => {
      const { fixture, c } = await setup();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('.session-qa-tools')).toBeNull();

      c.qaQuestions.set([{ id: 'q1', text: 'Freigegebene Frage', status: 'ACTIVE' } as never]);
      c.qaForumVisibleCount.set(1);
      fixture.detectChanges();
      expect(host.querySelector('.session-qa-tools')).toBeNull();
      expect(host.querySelector('[data-qa-id="q1"]')).not.toBeNull();
      expect(host.querySelector('[data-testid="vote-qa-empty"]')).toBeNull();
      expect(host.textContent).not.toContain('ausgeblendet');

      c.qaQuestions.set([
        { id: 'q1', text: 'Eins', status: 'ACTIVE' } as never,
        { id: 'q2', text: 'Zwei', status: 'ACTIVE' } as never,
        { id: 'q3', text: 'Drei', status: 'ACTIVE' } as never,
      ]);
      c.qaForumVisibleCount.set(3);
      fixture.detectChanges();
      expect(host.querySelector('.session-qa-tools')).toBeNull();
      expect(host.querySelectorAll('[data-qa-id]')).toHaveLength(3);

      c.qaSearch.set('Prüfung');
      fixture.detectChanges();
      expect(host.querySelector('.session-qa-tools')).not.toBeNull();
      c.qaSearch.set('');
      fixture.detectChanges();
      expect(host.querySelector('.session-qa-tools')).toBeNull();

      c.qaQuestions.set([
        { id: 'q1', text: 'Eins', status: 'ACTIVE' } as never,
        { id: 'q2', text: 'Zwei', status: 'ACTIVE' } as never,
        { id: 'q3', text: 'Drei', status: 'ACTIVE' } as never,
        { id: 'q4', text: 'Vier', status: 'ACTIVE' } as never,
      ]);
      c.qaForumVisibleCount.set(4);
      fixture.detectChanges();
      expect(host.querySelector('.session-qa-tools')).not.toBeNull();
      expect(host.querySelector('#qa-tools-summary')?.textContent).toContain(
        'Fragen finden & sortieren',
      );
      expect(host.querySelectorAll('[data-qa-id]')).toHaveLength(4);
      fixture.destroy();
    });

    it('bewahrt Suche und Sortierung beim Einklappen der Q&A-Werkzeuge', async () => {
      const { fixture, c } = await setup();
      c.qaQuestions.set([
        { id: 'q1', text: 'Eins', status: 'ACTIVE' } as never,
        { id: 'q2', text: 'Zwei', status: 'ACTIVE' } as never,
        { id: 'q3', text: 'Drei', status: 'ACTIVE' } as never,
        { id: 'q4', text: 'Vier', status: 'ACTIVE' } as never,
      ]);
      c.qaForumVisibleCount.set(4);
      fixture.detectChanges();
      const host = fixture.nativeElement as HTMLElement;
      const details = host.querySelector<HTMLDetailsElement>('.session-qa-tools')!;
      expect(details.open).toBe(false);
      details.open = true;
      c.onQaSearchInput('Prüfung');
      await c.setQaSortMode('TIME');
      await new Promise((resolve) => setTimeout(resolve, 350));
      details.open = false;
      c.onQaToolsToggle(details);
      fixture.detectChanges();
      expect(c.qaSearch()).toBe('Prüfung');
      expect(c.qaSortMode()).toBe('TIME');
      expect(host.querySelector('.session-qa-tools-status')).toBeNull();
      fixture.destroy();
    });

    it('gibt deaktivierte Ansichten frei, erhält aber geschlossene aktivierte Tabs', async () => {
      const { fixture, c, navigation } = await setup();
      c.updateQaDraft('Entwurf');
      c.sessionSettings.update((current) => ({
        ...current,
        channels: {
          ...current.channels!,
          qa: { ...current.channels!.qa, open: false },
        },
      }));
      fixture.detectChanges();
      expect(c.activeChannel()).toBe('qa');
      expect(c.visibleChannels()).toEqual(['quiz', 'qa', 'quickFeedback']);
      expect(c.channelTabMetaLabel('qa')).toBe('Forum geschlossen');
      c.sessionSettings.update((current) => ({
        ...current,
        channels: {
          ...current.channels!,
          qa: { ...current.channels!.qa, enabled: false },
        },
      }));
      navigation.ensureActiveChannel();
      expect(c.activeChannel()).not.toBe('qa');
      c.selectChannel('qa');
      expect(c.activeChannel()).not.toBe('qa');
      fixture.destroy();
    });

    it('lässt ein offenes Blitzlicht nach Quiz-Ende erreichbar', async () => {
      const { fixture, c } = await setup();
      c.sessionSettings.update((current) => ({
        ...current,
        channels: {
          ...current.channels!,
          qa: { ...current.channels!.qa, open: false },
        },
      }));
      c.status.set('FINISHED');
      c.selectChannel('quiz');
      fixture.detectChanges();
      expect(c.isFinished()).toBe(false);
      expect(c.showChannelTabs()).toBe(true);
      expect(c.showQuizFinishedWrapUp()).toBe(true);
      c.selectChannel('quickFeedback');
      expect(c.activeChannel()).toBe('quickFeedback');
      expect(c.showSessionEndGate()).toBe(false);
      fixture.destroy();
    });

    it('zeigt im Q&A-Forum den Button »Auftrag« nur, wenn ein Forumsauftrag hinterlegt ist', async () => {
      const { fixture, c } = await setup();
      c.selectChannel('qa');
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('[data-testid="vote-qa-assignment-toggle"]')).toBeNull();

      c.qaForumAssignments.set(['Sammelt zentrale Fragen zum Fallbeispiel.']);
      fixture.detectChanges();

      const toggleBtn = host.querySelector(
        '[data-testid="vote-qa-assignment-toggle"]',
      ) as HTMLButtonElement | null;
      expect(toggleBtn).not.toBeNull();
      expect(toggleBtn?.textContent).toContain('Auftrag');
      expect(host.querySelector('[data-testid="vote-qa-assignment-panel"]')).toBeNull();

      toggleBtn?.click();
      fixture.detectChanges();

      const panel = host.querySelector(
        '[data-testid="vote-qa-assignment-panel"]',
      ) as HTMLElement | null;
      expect(panel).not.toBeNull();
      expect(panel?.textContent).toContain('Dein Auftrag in diesem Forum');
      expect(panel?.textContent).toContain('Sammelt zentrale Fragen zum Fallbeispiel.');
      expect(panel?.textContent).not.toContain('Lernziel');
      fixture.destroy();
    });

    it('setzt den Fokus auf die Q&A-Überschrift, wenn der letzte Auftrag verschwindet', async () => {
      const { fixture, c } = await setup();
      c.selectChannel('qa');
      c.qaForumAssignments.set(['Sammelt zentrale Fragen zum Fallbeispiel.']);
      fixture.detectChanges();

      const host = fixture.nativeElement as HTMLElement;
      const toggleBtn = host.querySelector(
        '[data-testid="vote-qa-assignment-toggle"]',
      ) as HTMLButtonElement;
      toggleBtn.focus();
      expect(document.activeElement).toBe(toggleBtn);

      (
        c as unknown as {
          applyQaQuestionsSnapshot(snapshot: {
            questions: unknown[];
            state: 'ACTIVE';
            forumAssignments: string[];
            sessionLifecycleRevision: number;
            serverNow: string;
            expiresAt: string;
            qaClosesAt: string;
            endedAt: null;
            postProcessingEndsAt: null;
          }): boolean;
        }
      ).applyQaQuestionsSnapshot({
        questions: [],
        state: 'ACTIVE',
        forumAssignments: [],
        sessionLifecycleRevision: 1,
        serverNow: new Date().toISOString(),
        expiresAt: '2099-09-15T12:00:00.000Z',
        qaClosesAt: '2099-09-15T11:00:00.000Z',
        endedAt: null,
        postProcessingEndsAt: null,
      });
      fixture.detectChanges();

      expect(c.qaForumAssignments()).toEqual([]);
      expect(host.querySelector('[data-testid="vote-qa-assignment-toggle"]')).toBeNull();
      expect(document.activeElement).toBe(host.querySelector('#vote-qa-heading'));
      fixture.destroy();
    });
  });
});
