import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedbackVoteComponent } from './feedback-vote.component';
import { ThemePresetService } from '../../core/theme-preset.service';
import { UpdateBannerSuppressionService } from '../../core/update-banner-suppression.service';

const {
  getInfoQueryMock,
  quickFeedbackIsActiveQueryMock,
  quickFeedbackResultsQueryMock,
  quickFeedbackVoteMutateMock,
  quickFeedbackLeaveTempoMutateMock,
  quickFeedbackOnResultsSubscribeMock,
} = vi.hoisted(() => ({
  getInfoQueryMock: vi.fn(),
  quickFeedbackIsActiveQueryMock: vi.fn(),
  quickFeedbackResultsQueryMock: vi.fn(),
  quickFeedbackVoteMutateMock: vi.fn(),
  quickFeedbackLeaveTempoMutateMock: vi.fn(),
  quickFeedbackOnResultsSubscribeMock: vi.fn((_input: never, _opts: never) => ({
    unsubscribe: vi.fn(),
  })),
}));

vi.mock('../../core/trpc.client', () => ({
  trpc: {
    session: {
      getInfo: { query: getInfoQueryMock },
    },
    quickFeedback: {
      isActive: { query: quickFeedbackIsActiveQueryMock },
      results: { query: quickFeedbackResultsQueryMock },
      vote: { mutate: quickFeedbackVoteMutateMock },
      leaveTempo: { mutate: quickFeedbackLeaveTempoMutateMock },
      onResults: { subscribe: quickFeedbackOnResultsSubscribeMock },
    },
  },
}));

describe('FeedbackVoteComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    document.documentElement.classList.remove('dark', 'light', 'preset-playful');
    getInfoQueryMock.mockRejectedValue(new Error('not found'));
    quickFeedbackIsActiveQueryMock.mockResolvedValue({ active: true });
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'YESNO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { YES: 0, NO: 0, MAYBE: 0 },
      currentRound: 1,
    });
    quickFeedbackVoteMutateMock.mockResolvedValue({});
    quickFeedbackLeaveTempoMutateMock.mockResolvedValue({ ok: true });

    TestBed.configureTestingModule({
      imports: [FeedbackVoteComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({}),
            },
          },
        },
      ],
    });
  });

  it('leitet standalone Feedback-Routen für laufende Quiz-Sessions in den Session-Vote-Flow um', async () => {
    quickFeedbackIsActiveQueryMock.mockResolvedValueOnce({
      active: true,
      sessionType: 'QUIZ',
      sessionStatus: 'ACTIVE',
    });

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    const router = TestBed.inject(Router);
    const navigateByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.componentRef.setInput('sessionCode', 'ABC123');

    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(quickFeedbackIsActiveQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({ sessionCode: 'ABC123', anonymousClientId: expect.any(String) }),
    );
    expect(getInfoQueryMock).not.toHaveBeenCalled();
    expect(quickFeedbackResultsQueryMock).not.toHaveBeenCalled();
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/session/ABC123/vote?tab=quickFeedback', {
      replaceUrl: true,
    });
    fixture.destroy();
  });

  it('zeigt eine vorhandene standalone Redis-Runde, wenn keine gleichnamige Session existiert', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    const router = TestBed.inject(Router);
    const navigateByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.componentRef.setInput('sessionCode', 'ABC123');

    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    expect(quickFeedbackIsActiveQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({ sessionCode: 'ABC123', anonymousClientId: expect.any(String) }),
    );
    expect(getInfoQueryMock).not.toHaveBeenCalled();
    expect(quickFeedbackResultsQueryMock).toHaveBeenCalledWith({ sessionCode: 'ABC123' });
    expect(navigateByUrlSpy).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent ?? '').toContain('Ja · Nein · Vielleicht');
    fixture.destroy();
  });

  it('zeigt bei beendeter Redis-Runde trotz gleichnamiger FINISHED-Quiz-Session keine Session-Bewertung', async () => {
    quickFeedbackResultsQueryMock.mockRejectedValueOnce(new Error('not found'));
    quickFeedbackIsActiveQueryMock.mockResolvedValueOnce({
      active: false,
      sessionType: 'QUIZ',
      sessionStatus: 'FINISHED',
    });

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    const router = TestBed.inject(Router);
    const navigateByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.componentRef.setInput('sessionCode', 'ABC123');

    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    expect(quickFeedbackIsActiveQueryMock).toHaveBeenCalledWith(
      expect.objectContaining({ sessionCode: 'ABC123', anonymousClientId: expect.any(String) }),
    );
    expect(getInfoQueryMock).not.toHaveBeenCalled();
    expect(navigateByUrlSpy).not.toHaveBeenCalled();
    expect(text).toContain('Feedback-Runde nicht gefunden oder abgelaufen.');
    expect(text).not.toContain('Zur Startseite');
    expect(text).not.toContain('Bewertung absenden');
    expect(text).not.toContain('Die Session ist beendet.');
    fixture.destroy();
  });

  it('zeigt den Scrollhinweis bei langer Frage nur bis zur letzten sichtbaren Antwort', () => {
    let report!: (entries: unknown[]) => void;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(cb: typeof report) {
          report = cb;
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    try {
      const fixture = TestBed.createComponent(FeedbackVoteComponent);
      fixture.componentRef.setInput('sessionCode', 'ABC123');
      fixture.componentRef.setInput('participantId', 'participant-1');
      fixture.componentRef.setInput('embeddedInSession', true);
      fixture.componentRef.setInput('sharedResult', {
        type: 'YESNO',
        question: 'a'.repeat(300),
        locked: false,
        totalVotes: 0,
        distribution: { YES: 0, NO: 0, MAYBE: 0 },
      });
      fixture.detectChanges();
      const position = (top: number) => {
        report([{ boundingClientRect: { top }, rootBounds: { bottom: 580 } }]);
        fixture.detectChanges();
      };
      position(720);
      expect(fixture.nativeElement.textContent).toContain('Zu den Antworten scrollen');
      position(500);
      expect(fixture.nativeElement.textContent).not.toContain('Zu den Antworten scrollen');
      fixture.destroy();
      expect(disconnect).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  function questionFixture(id: string | undefined, initialRun?: string, initialRound = 1) {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('embeddedInSession', true);
    function show(
      questionId: string | undefined,
      currentRound = 1,
      locked = false,
      runId = initialRun,
      totalVotes = 1,
    ) {
      fixture.componentRef.setInput('sharedResult', {
        type: 'YESNO',
        questionId,
        runId,
        question: questionId ? questionId + '?' : undefined,
        currentRound,
        locked,
        totalVotes,
        distribution: { YES: totalVotes, NO: 0, MAYBE: 0 },
      });
      fixture.detectChanges();
    }
    show(id, initialRound);
    return { fixture, comp: fixture.componentInstance, show };
  }

  it('sendet die angezeigte Runde und ignoriert den späten Konflikt aus R1', async () => {
    const { fixture, comp, show } = questionFixture('A', 'run');
    let reject!: (e: unknown) => void;
    quickFeedbackVoteMutateMock.mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      }),
    );
    const pending = comp.vote('YES');
    expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ currentRound: 1, value: 'YES' }),
    );
    show('A', 2);
    await comp.vote('NO');
    expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ currentRound: 2, value: 'NO' }),
    );
    reject({ data: { code: 'CONFLICT' } });
    await pending;
    expect(comp.voted()).toBe(true);
    expect(comp.error()).toBeNull();
    expect(quickFeedbackResultsQueryMock).not.toHaveBeenCalled();
    fixture.destroy();
  });

  describe.each(['A', undefined])('neuer Durchlauf mit Frage-ID %s', (id) => {
    const first = 'bf7a1bbf-3fce-4c79-8f78-cdec4677d10f';
    const next = 'bb7867d9-f4a0-442b-9381-2293654513ce';
    it.each([false, true])('erlaubt R2 nach ausgelassener neuer R1 (Reload %s)', async (reload) => {
      let view = questionFixture(id, first, 2);
      await view.comp.vote('YES');
      view.show(id, 2, true, first);
      expect(view.comp.voted()).toBe(true);
      view.show(id, 1, false, next, 0);
      if (reload) {
        view.fixture.destroy();
        view = questionFixture(id, next, 2);
      } else view.show(id, 2, false, next);
      expect(view.comp.voted()).toBe(false);
      expect(view.fixture.nativeElement.textContent).not.toContain('Danke für dein Feedback!');
      await view.comp.vote('NO');
      expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ runId: next, value: 'NO' }),
      );
      view.fixture.destroy();
    });
    it('behält die Stimme bei Pause und Reload, aber nicht nach verpasstem Reset', async () => {
      const view = questionFixture(id, first);
      await view.comp.vote('YES');
      view.show(id, 1, true, first);
      view.show(id, 1, false, first);
      expect(view.comp.voted()).toBe(true);
      view.fixture.destroy();
      const restored = questionFixture(id, first);
      expect(restored.comp.voted()).toBe(true);
      restored.show(id, 1, false, next);
      expect(restored.comp.voted()).toBe(false);
      expect(restored.comp.confirmedAnswer()).toBe('');
      restored.fixture.destroy();
    });
    it('ignoriert verspäteten Erfolg aus der früheren R1 nach Reset', async () => {
      const { fixture, comp, show } = questionFixture(id, first);
      let finish!: () => void;
      quickFeedbackVoteMutateMock.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
      );
      const pending = comp.vote('YES');
      show(id, 1, false, next, 0);
      finish();
      await pending;
      expect(comp.voted()).toBe(false);
      expect(comp.confirmedAnswer()).toBe('');
      expect(localStorage.getItem('qf-voted:ABC123')).toBeNull();
      fixture.destroy();
    });
  });

  it('behält die Bestätigung nur für dieselbe Frage und Runde, auch nach einem Reload', async () => {
    const first = questionFixture('A');
    await first.comp.vote('YES');
    first.show('A', 1, true);
    first.show('A');
    expect(first.comp.voted()).toBe(true);
    first.fixture.destroy();
    const restored = questionFixture('A');
    expect(restored.comp.voted()).toBe(true);
    restored.show('A', 2);
    expect(restored.comp.voted()).toBe(false);
    await restored.comp.vote('NO');
    restored.fixture.destroy();
    const second = questionFixture('A');
    second.show('A', 2);
    expect(second.comp.voted()).toBe(true);
    second.fixture.destroy();
  });

  it.each([false, true])(
    'erlaubt B trotz fremder Stimme nach verpasstem Reset (Reload %s)',
    async (reload) => {
      let view = questionFixture('A');
      await view.comp.vote('YES');
      if (reload) {
        view.fixture.destroy();
        view = questionFixture('B');
      } else view.show('B');
      expect(view.comp.voted()).toBe(false);
      expect(view.fixture.nativeElement.textContent).toContain('B?');
      await view.comp.vote('NO');
      expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ questionId: 'B', value: 'NO' }),
      );
      view.fixture.destroy();
    },
  );

  it.each([true, false])(
    'ignoriert verspätete Antworten für A nach Wechsel zu B (Erfolg %s)',
    async (success) => {
      const { fixture, comp, show } = questionFixture('A');
      let finish!: () => void;
      quickFeedbackVoteMutateMock.mockReturnValueOnce(
        new Promise((resolve, reject) => {
          finish = () => (success ? resolve({}) : reject({ data: { code: 'CONFLICT' } }));
        }),
      );
      const pending = comp.vote('YES');
      show('B');
      expect(comp.submitting()).toBe(false);
      finish();
      await pending;
      fixture.detectChanges();
      expect(comp.error()).toBeNull();
      expect(comp.voted()).toBe(false);
      expect(comp.confirmedAnswer()).toBe('');
      expect(fixture.nativeElement.textContent).toContain('B?');
      expect(quickFeedbackResultsQueryMock).not.toHaveBeenCalled();
      expect(localStorage.getItem('qf-voted:ABC123')).toBeNull();
      fixture.destroy();
    },
  );

  it('lädt bei CONFLICT vor dem nächsten Snapshot einmal nach und sendet nicht automatisch erneut', async () => {
    const { fixture, comp } = questionFixture('A');
    quickFeedbackVoteMutateMock.mockRejectedValueOnce({ data: { code: 'CONFLICT' } });
    quickFeedbackResultsQueryMock.mockResolvedValueOnce({
      type: 'YESNO',
      locked: false,
      currentRound: 1,
      questionId: 'B',
      question: 'B?',
      totalVotes: 1,
      distribution: { YES: 1, NO: 0, MAYBE: 0 },
    });
    await comp.vote('YES');
    fixture.detectChanges();
    expect(quickFeedbackResultsQueryMock).toHaveBeenCalledTimes(1);
    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledTimes(1);
    expect(comp.submitting()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('B?');
    await comp.vote('NO');
    expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ questionId: 'B', value: 'NO' }),
    );
    fixture.destroy();
  });

  it('lädt eingebettetes Blitzlicht nach gesetztem Session-Code-Input', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('participantName', 'Ada');
    fixture.componentRef.setInput('participantAvatar', '🦊');
    fixture.componentRef.setInput('participantTeamName', 'Team Blau');
    fixture.componentRef.setInput('sessionTitle', 'Demo-Session');
    fixture.componentRef.setInput('embeddedInSession', true);
    fixture.componentRef.setInput('sharedResult', {
      type: 'YESNO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { YES: 0, NO: 0, MAYBE: 0 },
      currentRound: 1,
    });
    fixture.componentRef.setInput('showSessionCode', false);

    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    expect(quickFeedbackResultsQueryMock).not.toHaveBeenCalled();
    expect(quickFeedbackOnResultsSubscribeMock).not.toHaveBeenCalled();
    expect(text).not.toContain('Demo-Session');
    expect(text).not.toContain('ABC123');
    expect(text).not.toContain('🦊');
    expect(text).not.toContain('Team Blau');
    expect(fixture.nativeElement.querySelector('.feedback-vote__context')).toBeNull();
    expect(fixture.nativeElement.querySelector('.feedback-vote__context-item')).toBeNull();
    expect(fixture.nativeElement.querySelector('.feedback-vote__context-kita-avatar')).toBeNull();
    expect(fixture.nativeElement.querySelector('.feedback-vote__context-kicker')).toBeNull();
    expect(text).toContain('Ja · Nein · Vielleicht');
    fixture.componentRef.setInput('sharedResult', {
      type: 'YESNO',
      question: 'Alles klar?',
      locked: false,
      totalVotes: 0,
      distribution: { YES: 0, NO: 0, MAYBE: 0 },
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Alles klar?');
    fixture.destroy();
  });

  it('zeigt Kita-Reserve-Nummern als kompaktes Overlay statt Riesen-Ziffer', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('participantName', 'Tannengrüner Biber 6');
    fixture.componentRef.setInput('participantAvatar', '🦫');
    fixture.componentRef.setInput('participantAvatarSequence', '6');
    fixture.componentRef.setInput('participantTeamName', 'Team 🍐');
    fixture.componentRef.setInput('sessionTitle', 'Demo-Session');
    fixture.componentRef.setInput('embeddedInSession', false);
    fixture.componentRef.setInput('showSessionCode', true);

    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const avatar = fixture.nativeElement.querySelector(
      '.feedback-vote__context-kita-avatar',
    ) as HTMLElement | null;
    const emoji = avatar?.querySelector('.feedback-vote__context-kita-emoji');
    const sequence = avatar?.querySelector('.feedback-vote__context-kita-sequence');
    expect(avatar?.classList.contains('feedback-vote__context-kita-avatar--numbered')).toBe(true);
    expect(emoji?.getAttribute('src')).toMatch(/emoji_u1f9ab\.svg$/);
    expect(sequence?.textContent?.trim()).toBe('6');
    fixture.destroy();
  });

  it('blendet die anonyme Fallback-Identität im Vote-Kontext aus', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('embeddedInSession', true);
    fixture.componentRef.setInput('showSessionCode', false);

    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    expect(text).not.toContain('ABC123');
    expect(text).not.toContain('Ansicht');
    expect(text).not.toContain('Teilnehmende Person');
    // Ohne Session-Titel entfällt der Context in der Session-Shell (Kanal steht im Live-Banner).
    expect(fixture.nativeElement.querySelector('.feedback-vote__context')).toBeNull();
    expect(fixture.nativeElement.querySelector('.feedback-vote__context-kicker')).toBeNull();
    fixture.destroy();
  });

  it('zeigt im eingebetteten Blitzlicht ohne gestartetes Format den Platzhalter statt »Laden…«', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('sessionTitle', 'nur eine frage');
    fixture.componentRef.setInput('embeddedInSession', true);
    fixture.componentRef.setInput('sharedResult', null);
    fixture.componentRef.setInput('showSessionCode', false);

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    expect(text).toContain('Beim Blitzlicht mitmachen');
    expect(text).toContain('Sobald ein Format startet');
    expect(text).not.toContain('Laden…');
    expect(fixture.nativeElement.querySelector('.feedback-vote__loading')).toBeNull();
    expect(fixture.nativeElement.querySelector('.feedback-vote__context')).toBeNull();
    fixture.destroy();
  });

  it('übernimmt einen Typwechsel per Live-Subscription sofort', async () => {
    quickFeedbackOnResultsSubscribeMock.mockImplementationOnce(
      (
        _input,
        opts: {
          onData: (result: {
            type: 'STARS';
            locked: false;
            discussion: false;
            totalVotes: 0;
            distribution: { 1: 0; 2: 0; 3: 0; 4: 0; 5: 0 };
            currentRound: 1;
          }) => void;
        },
      ) => {
        setTimeout(() => {
          opts.onData({
            type: 'STARS',
            locked: false,
            discussion: false,
            totalVotes: 0,
            distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
            currentRound: 1,
          });
        }, 0);
        return { unsubscribe: vi.fn() };
      },
    );

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledWith(
      { sessionCode: 'ABC123' },
      expect.objectContaining({ onData: expect.any(Function), onError: expect.any(Function) }),
    );
    expect(text).toContain('Sterne');
    const starButtons = fixture.nativeElement.querySelectorAll('.feedback-vote__star-btn');
    expect(starButtons).toHaveLength(5);
    fixture.destroy();
  });

  it('sperrt die Stern-Buttons während die Stimme übertragen wird', async () => {
    quickFeedbackResultsQueryMock.mockResolvedValueOnce({
      type: 'STARS',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
      currentRound: 1,
    });
    let resolveVote: (() => void) | undefined;
    quickFeedbackVoteMutateMock.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveVote = resolve;
        }),
    );

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const starButtons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.feedback-vote__star-btn',
      ),
    );
    expect(starButtons).toHaveLength(5);

    starButtons[2].click();
    fixture.detectChanges();

    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledTimes(1);
    expect(starButtons.every((button) => button.disabled)).toBe(true);
    expect(
      fixture.nativeElement.querySelector('.feedback-vote__panel')?.getAttribute('aria-busy'),
    ).toBe('true');

    starButtons[3].click();
    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledTimes(1);

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    resolveVote?.();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent ?? '').toContain('Danke für dein Feedback!');
    expect(fixture.componentInstance.confirmedAnswer()).toBeTruthy();
    vi.advanceTimersByTime(3000);
    expect(fixture.componentInstance.confirmedAnswer()).toBe('');
    vi.useRealTimers();
    fixture.componentInstance.discussion.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Zum Vergleich folgt jetzt');
    expect(fixture.nativeElement.textContent).not.toContain('Danke für dein Feedback!');
    fixture.destroy();
  });

  it('kennzeichnet Danke- und Pausenstatus als Live-Regionen', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    fixture.componentInstance.voted.set(true);
    fixture.detectChanges();
    let statusCard = fixture.nativeElement.querySelector('.feedback-vote__card');
    expect(statusCard?.getAttribute('role')).toBe('status');
    expect(statusCard?.getAttribute('aria-live')).toBe('polite');
    expect(statusCard?.getAttribute('aria-atomic')).toBe('true');

    expect(statusCard.textContent).toContain('Runde 1 läuft');
    for (const round of [1, 2]) {
      fixture.componentInstance.currentRound.set(round);
      fixture.componentInstance.locked.set(true);
      fixture.detectChanges();
      expect(statusCard.textContent).toContain(`Runde ${round} pausiert`);
      expect(statusCard.textContent).toContain('Danke für dein Feedback!');
      expect(statusCard.textContent).not.toContain('Warte auf die nächste Abstimmung.');
      fixture.componentInstance.locked.set(false);
      fixture.detectChanges();
      expect(statusCard.textContent).toContain(`Runde ${round} läuft`);
      expect(fixture.nativeElement.querySelector('.feedback-vote__options')).toBeNull();
    }
    fixture.componentInstance.voted.set(false);
    fixture.componentInstance.locked.set(true);
    fixture.detectChanges();
    statusCard = fixture.nativeElement.querySelector('.feedback-vote__card');
    expect(statusCard?.getAttribute('role')).toBe('status');
    expect(statusCard?.getAttribute('aria-live')).toBe('polite');
    expect(statusCard?.getAttribute('aria-atomic')).toBe('true');
    fixture.destroy();
  });

  it('zeigt Wahr/Falsch/Weiß nicht als Abstimmungsoptionen an', async () => {
    quickFeedbackResultsQueryMock.mockResolvedValueOnce({
      type: 'TRUEFALSE_UNKNOWN',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { TRUE: 0, FALSE: 0, UNKNOWN: 0 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    expect(text).toContain('Wahr · Falsch · Weiß nicht');
    expect(text).toContain('Wahr');
    expect(text).toContain('Falsch');
    expect(text).toContain('Weiß nicht');
    const positiveIcon = fixture.nativeElement.querySelector('.feedback-vote__mood-icon--positive');
    const negativeIcon = fixture.nativeElement.querySelector('.feedback-vote__mood-icon--negative');
    expect(positiveIcon?.textContent).toContain('check_circle');
    expect(negativeIcon?.textContent).toContain('cancel');
    fixture.destroy();
  });

  it('laesst Tempo-Auswahlen vom Default aus wechseln und per Re-Tap zuruecksetzen', async () => {
    quickFeedbackResultsQueryMock.mockResolvedValueOnce({
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.feedback-vote__mood-btn',
      ),
    );
    const following = buttons.find((button) => button.textContent?.includes('Ich folge'));
    const faster = buttons.find((button) => button.textContent?.includes('Schneller'));
    expect(buttons).toHaveLength(4);
    expect(following).toBeTruthy();
    expect(faster).toBeTruthy();
    expect(following!.getAttribute('aria-pressed')).toBe('true');
    expect(following!.classList.contains('feedback-vote__mood-btn--tempo-active')).toBe(true);
    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledTimes(1);
    expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith({
      sessionCode: 'ABC123',
      voterId: expect.any(String),
      value: 'FOLLOWING',
    });

    following!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent ?? '').not.toContain('Danke für dein Feedback!');
    expect(following!.getAttribute('aria-pressed')).toBe('true');

    faster!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledTimes(2);
    expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith({
      sessionCode: 'ABC123',
      voterId: expect.any(String),
      value: 'SPEED_UP',
    });
    expect(faster!.getAttribute('aria-pressed')).toBe('true');
    expect(faster!.classList.contains('feedback-vote__mood-btn--tempo-active')).toBe(true);
    expect(following!.getAttribute('aria-pressed')).toBe('false');

    faster!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledTimes(3);
    expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith({
      sessionCode: 'ABC123',
      voterId: expect.any(String),
      value: 'FOLLOWING',
    });
    expect(following!.getAttribute('aria-pressed')).toBe('true');
    expect(following!.classList.contains('feedback-vote__mood-btn--tempo-active')).toBe(true);
    expect(faster!.getAttribute('aria-pressed')).toBe('false');
    expect(faster!.classList.contains('feedback-vote__mood-btn--tempo-active')).toBe(false);
    fixture.destroy();
  });

  it('entfernt Standalone-Tempo-Auswahlen beim Verlassen nach der Default-Registrierung', async () => {
    let resolveDefaultRegistration: (() => void) | undefined;
    quickFeedbackVoteMutateMock.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveDefaultRegistration = resolve;
        }),
    );
    quickFeedbackResultsQueryMock.mockResolvedValueOnce({
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledWith({
      sessionCode: 'ABC123',
      voterId: expect.any(String),
      value: 'FOLLOWING',
    });

    fixture.destroy();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(quickFeedbackLeaveTempoMutateMock).not.toHaveBeenCalled();

    resolveDefaultRegistration?.();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(quickFeedbackLeaveTempoMutateMock).toHaveBeenCalledWith({
      sessionCode: 'ABC123',
      voterId: expect.any(String),
    });
  });

  it('entfernt eingebettete Tempo-Auswahlen beim Verlassen nicht per Standalone-Cleanup', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('embeddedInSession', true);
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('sharedResult', {
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledWith({
      sessionCode: 'ABC123',
      voterId: 'participant-1',
      value: 'FOLLOWING',
    });

    fixture.destroy();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(quickFeedbackLeaveTempoMutateMock).not.toHaveBeenCalled();
  });

  it('nutzt im eingebetteten Tempo-Blitzlicht ohne Participant-ID keine Standalone-ID', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('embeddedInSession', true);
    fixture.componentRef.setInput('sharedResult', {
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.feedback-vote__mood-btn',
      ),
    );
    const faster = buttons.find((button) => button.textContent?.includes('Schneller'));
    faster?.click();
    await fixture.whenStable();

    expect(quickFeedbackVoteMutateMock).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('setzt Tempo-Auswahlen per Viewport-Backdrop zurueck', async () => {
    quickFeedbackResultsQueryMock.mockResolvedValueOnce({
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.feedback-vote__mood-btn',
      ),
    );
    const following = buttons.find((button) => button.textContent?.includes('Ich folge'));
    const slower = buttons.find((button) => button.textContent?.includes('Langsamer'));

    expect(following).toBeTruthy();
    expect(slower).toBeTruthy();
    expect(following!.getAttribute('aria-pressed')).toBe('true');
    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledTimes(1);
    expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith({
      sessionCode: 'ABC123',
      voterId: expect.any(String),
      value: 'FOLLOWING',
    });

    slower!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledTimes(2);
    expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith({
      sessionCode: 'ABC123',
      voterId: expect.any(String),
      value: 'SLOW_DOWN',
    });
    expect(slower!.getAttribute('aria-pressed')).toBe('true');
    expect(following!.getAttribute('aria-pressed')).toBe('false');

    document.body.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledTimes(3);
    expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith({
      sessionCode: 'ABC123',
      voterId: expect.any(String),
      value: 'FOLLOWING',
    });
    expect(following!.getAttribute('aria-pressed')).toBe('true');
    expect(following!.classList.contains('feedback-vote__mood-btn--tempo-active')).toBe(true);
    expect(slower!.getAttribute('aria-pressed')).toBe('false');
    expect(slower!.classList.contains('feedback-vote__mood-btn--tempo-active')).toBe(false);
    fixture.destroy();
  });

  it('übernimmt eine fremde Tempo-Abweichung nach einem Reset nicht als eigene Auswahl', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('embeddedInSession', true);
    const show = (runId: string) => {
      fixture.componentRef.setInput('sharedResult', {
        type: 'TEMPO',
        runId,
        locked: false,
        totalVotes: 2,
        distribution: { FOLLOWING: 1, SLOW_DOWN: 1, SPEED_UP: 0, LOST: 0 },
      });
      fixture.detectChanges();
    };
    show('first');
    await fixture.componentInstance.vote('SLOW_DOWN');
    show('first');
    expect(fixture.componentInstance.selectedTempoValue()).toBe('SLOW_DOWN');
    show('next');
    expect(fixture.componentInstance.selectedTempoValue()).toBe('FOLLOWING');
    expect(quickFeedbackVoteMutateMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ runId: 'next', value: 'FOLLOWING' }),
    );
    fixture.destroy();
  });

  it('verwirft stale Tempo-Abweichungen nach einem Reset', async () => {
    localStorage.setItem('qf-tempo-selection:ABC123', 'SLOW_DOWN');
    quickFeedbackResultsQueryMock.mockResolvedValueOnce({
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 3,
      distribution: { SPEED_UP: 0, FOLLOWING: 3, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const buttons = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
        '.feedback-vote__mood-btn',
      ),
    );
    const following = buttons.find((button) => button.textContent?.includes('Ich folge'));
    const slower = buttons.find((button) => button.textContent?.includes('Langsamer'));

    expect(following?.getAttribute('aria-pressed')).toBe('true');
    expect(slower?.getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem('qf-tempo-selection:ABC123')).toBeNull();
    expect(quickFeedbackVoteMutateMock).toHaveBeenCalledWith({
      sessionCode: 'ABC123',
      voterId: expect.any(String),
      value: 'FOLLOWING',
    });
    fixture.destroy();
  });

  it('laesst lokales Vote-Theme und Preset auch bei alten Host-Style-Feldern unveraendert', async () => {
    quickFeedbackResultsQueryMock.mockResolvedValueOnce({
      type: 'YESNO',
      theme: 'light',
      preset: 'serious',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { YES: 0, NO: 0, MAYBE: 0 },
      currentRound: 1,
    } as never);
    const themePreset = TestBed.inject(ThemePresetService);
    themePreset.setTheme('dark');
    themePreset.setPreset('spielerisch');

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(themePreset.theme()).toBe('dark');
    expect(themePreset.preset()).toBe('spielerisch');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.classList.contains('preset-playful')).toBe(true);
    fixture.destroy();
  });

  it('zeigt bei abgelaufener Runde einen direkten Link zur Startseite', async () => {
    quickFeedbackResultsQueryMock.mockRejectedValueOnce(
      new Error('NOT_FOUND: Feedback-Runde nicht gefunden oder abgelaufen.'),
    );

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    expect(text).toContain('Feedback-Runde nicht gefunden oder abgelaufen.');
    expect(text).not.toContain('Zur Startseite');
    expect(quickFeedbackOnResultsSubscribeMock).not.toHaveBeenCalled();
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).toBeNull();
    fixture.destroy();
  });

  it('zeigt bei geschlossenem Sitzungskanal den passenden Hinweis', async () => {
    quickFeedbackResultsQueryMock.mockRejectedValueOnce(
      new Error('Der Blitzlicht-Kanal ist aktuell geschlossen.'),
    );

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    expect(text).toContain(
      'Die Moderation hat den Blitzlicht-Kanal geschlossen. Neue Abstimmungen sind gerade nicht möglich.',
    );
    expect(text).not.toContain('Zur Startseite');
    fixture.destroy();
  });

  it('meldet eine beendete Standalone-Runde nach einem zuvor aktiven Poll', async () => {
    quickFeedbackResultsQueryMock
      .mockResolvedValueOnce({
        type: 'YESNO',
        locked: false,
        discussion: false,
        totalVotes: 0,
        distribution: { YES: 0, NO: 0, MAYBE: 0 },
        currentRound: 1,
      })
      .mockRejectedValueOnce(
        new Error('NOT_FOUND: Feedback-Runde nicht gefunden oder abgelaufen.'),
      );

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent ?? '').toContain('Vielleicht');

    await (fixture.componentInstance as unknown as { pollStyle(): Promise<void> }).pollStyle();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    expect(text).toContain('Feedback-Runde nicht gefunden oder abgelaufen.');
    expect(text).not.toContain('Zur Startseite');
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).toBeNull();
    fixture.destroy();
  });

  it('hält Panel-Radii auf Material-Corner-Tokens', () => {
    const styles = readFileSync(
      resolve(process.cwd(), 'src/app/features/feedback/feedback-vote.component.scss'),
      'utf8',
    );

    expect(styles).not.toMatch(/border-radius:\s*1\.(1|15|25|35|65)rem/);
    expect(styles).toMatch(/border-radius:\s*var\(--mat-sys-corner-extra-large\)/);
    expect(styles).toMatch(/border-radius:\s*var\(--mat-sys-corner-medium\)/);
  });

  it('zeigt den Q&A-Shortcut nur bei Tempo mit showAskQuestionButton', async () => {
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('embeddedInSession', true);
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('sharedResult', {
      type: 'TEMPO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { SPEED_UP: 0, FOLLOWING: 0, SLOW_DOWN: 0, LOST: 0 },
      currentRound: 1,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.feedback-vote__ask-question')).toBeNull();

    fixture.componentRef.setInput('showAskQuestionButton', true);
    fixture.detectChanges();

    const askButton = fixture.nativeElement.querySelector(
      '.feedback-vote__ask-question',
    ) as HTMLButtonElement | null;
    expect(askButton).not.toBeNull();
    expect(askButton?.textContent ?? '').toContain('Ich habe eine Frage');

    const askSpy = vi.fn();
    fixture.componentInstance.askQuestion.subscribe(askSpy);
    askButton!.click();
    expect(askSpy).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });

  it('blendet den Q&A-Shortcut bei Nicht-Tempo auch mit showAskQuestionButton aus', async () => {
    quickFeedbackResultsQueryMock.mockResolvedValue({
      type: 'MOOD',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
      currentRound: 1,
    });

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('embeddedInSession', true);
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('showAskQuestionButton', true);
    fixture.componentRef.setInput('sharedResult', {
      type: 'MOOD',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { POSITIVE: 0, NEUTRAL: 0, NEGATIVE: 0 },
      currentRound: 1,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.feedback-vote__ask-question')).toBeNull();
    fixture.destroy();
  });

  it('abonniert standalone Ergebnisse ohne dauerhaftes HTTP-Polling', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledTimes(1);
    expect(quickFeedbackResultsQueryMock).toHaveBeenCalledTimes(1);
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).toBeNull();
    fixture.destroy();
  });

  it('setzt eine bestätigte eingebettete Stimme nicht durch den älteren Null-Snapshot zurück', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('embeddedInSession', true);
    fixture.componentRef.setInput('sharedResult', {
      type: 'YESNO',
      locked: false,
      discussion: false,
      totalVotes: 0,
      distribution: { YES: 0, NO: 0, MAYBE: 0 },
      currentRound: 1,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    await fixture.componentInstance.vote('YES');
    expect(fixture.componentInstance.voted()).toBe(true);
    expect(localStorage.getItem('qf-voted:ABC123')).toBe(
      JSON.stringify(['ABC123', 'participant-1', 'YESNO', null, 1, null]),
    );

    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.voted()).toBe(true);
    expect(localStorage.getItem('qf-voted:ABC123')).toBe(
      JSON.stringify(['ABC123', 'participant-1', 'YESNO', null, 1, null]),
    );
    expect(fixture.nativeElement.textContent ?? '').toContain('Danke für dein Feedback!');
    fixture.destroy();
  });

  it('zeigt nach regulärem Subscription-Ende den Endzustand ohne Dauerpolling', async () => {
    let handlers: {
      onData?: (result: unknown) => void;
      onError?: () => void;
      onComplete?: () => void;
    } = {};
    quickFeedbackOnResultsSubscribeMock.mockImplementation(
      (
        _input: unknown,
        nextHandlers: {
          onData?: (result: unknown) => void;
          onError?: () => void;
          onComplete?: () => void;
        },
      ) => {
        handlers = nextHandlers;
        return { unsubscribe: vi.fn() };
      },
    );

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledTimes(1);
    quickFeedbackResultsQueryMock.mockRejectedValueOnce(
      new Error('NOT_FOUND: Feedback-Runde nicht gefunden oder abgelaufen.'),
    );

    handlers.onComplete?.();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent ?? '';
    expect(text).toContain('Feedback-Runde nicht gefunden oder abgelaufen.');
    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledTimes(1);
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).toBeNull();
    fixture.destroy();
  });

  it('prüft das Rundenende nach Fehler, HTTP-Fallback und neuem Abo', async () => {
    const subscriptions: Array<{
      onData?: (result: unknown) => void;
      onError?: () => void;
      onComplete?: () => void;
    }> = [];
    quickFeedbackOnResultsSubscribeMock.mockImplementation(
      (
        _input: unknown,
        nextHandlers: {
          onData?: (result: unknown) => void;
          onError?: () => void;
          onComplete?: () => void;
        },
      ) => {
        subscriptions.push(nextHandlers);
        return { unsubscribe: vi.fn() };
      },
    );

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledTimes(1);
    subscriptions[0]?.onError?.();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledTimes(2);
    subscriptions[1]?.onData?.({
      type: 'YESNO',
      locked: false,
      discussion: false,
      totalVotes: 1,
      distribution: { YES: 1, NO: 0, MAYBE: 0 },
      currentRound: 1,
    });
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).toBeNull();

    const queriesBeforeComplete = quickFeedbackResultsQueryMock.mock.calls.length;
    quickFeedbackResultsQueryMock.mockRejectedValueOnce(
      new Error('NOT_FOUND: Feedback-Runde nicht gefunden oder abgelaufen.'),
    );
    subscriptions[1]?.onComplete?.();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    fixture.detectChanges();

    expect(quickFeedbackResultsQueryMock.mock.calls.length).toBe(queriesBeforeComplete + 1);
    expect(fixture.nativeElement.textContent ?? '').toContain(
      'Feedback-Runde nicht gefunden oder abgelaufen.',
    );
    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledTimes(2);
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).toBeNull();
    fixture.destroy();
  });

  it('eröffnet nach Destroy kein neues Abo aus verzögertem HTTP-Fallback', async () => {
    let handlers: { onData?: (result: unknown) => void; onError?: () => void } = {};
    let releaseFallback: ((result: unknown) => void) | undefined;
    quickFeedbackOnResultsSubscribeMock.mockImplementation(
      (
        _input: unknown,
        nextHandlers: { onData?: (result: unknown) => void; onError?: () => void },
      ) => {
        handlers = nextHandlers;
        return { unsubscribe: vi.fn() };
      },
    );

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledTimes(1);

    quickFeedbackResultsQueryMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseFallback = resolve;
        }),
    );
    handlers.onError?.();
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).not.toBeNull();

    fixture.destroy();
    releaseFallback?.({
      type: 'YESNO',
      locked: false,
      discussion: false,
      totalVotes: 1,
      distribution: { YES: 1, NO: 0, MAYBE: 0 },
      currentRound: 1,
    });
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledTimes(1);
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).toBeNull();
    expect(
      (fixture.componentInstance as unknown as { subscription: { unsubscribe: () => void } | null })
        .subscription,
    ).toBeNull();
  });

  it('eröffnet nach Destroy kein neues Abo aus der Abschlussprüfung', async () => {
    let handlers: { onComplete?: () => void } = {};
    let releaseCompleteCheck: ((result: unknown) => void) | undefined;
    quickFeedbackOnResultsSubscribeMock.mockImplementation(
      (_input: unknown, nextHandlers: { onComplete?: () => void }) => {
        handlers = nextHandlers;
        return { unsubscribe: vi.fn() };
      },
    );

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledTimes(1);

    quickFeedbackResultsQueryMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseCompleteCheck = resolve;
        }),
    );
    handlers.onComplete?.();
    fixture.destroy();
    releaseCompleteCheck?.({
      type: 'YESNO',
      locked: false,
      discussion: false,
      totalVotes: 1,
      distribution: { YES: 1, NO: 0, MAYBE: 0 },
      currentRound: 1,
    });
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(quickFeedbackOnResultsSubscribeMock).toHaveBeenCalledTimes(1);
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).toBeNull();
    expect(
      (fixture.componentInstance as unknown as { subscription: { unsubscribe: () => void } | null })
        .subscription,
    ).toBeNull();
  });

  it('aktiviert HTTP-Fallback nur nach einem Subscription-Fehler und beendet ihn nach Erfolg', async () => {
    let handlers: { onData?: (result: unknown) => void; onError?: () => void } = {};
    quickFeedbackOnResultsSubscribeMock.mockImplementation(
      (
        _input: unknown,
        nextHandlers: { onData?: (result: unknown) => void; onError?: () => void },
      ) => {
        handlers = nextHandlers;
        return { unsubscribe: vi.fn() };
      },
    );

    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 50));

    handlers.onError?.();
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).not.toBeNull();

    handlers.onData?.({
      type: 'YESNO',
      locked: false,
      discussion: false,
      totalVotes: 1,
      distribution: { YES: 1, NO: 0, MAYBE: 0 },
      currentRound: 1,
    });
    expect(
      (fixture.componentInstance as unknown as { pollTimer: ReturnType<typeof setInterval> | null })
        .pollTimer,
    ).toBeNull();
    fixture.destroy();
  });
  it('meldet eingebettete Abgabe und Rundenzustand für den unterbrechungsfreien Kanalwechsel', async () => {
    const fixture = TestBed.createComponent(FeedbackVoteComponent);
    fixture.componentRef.setInput('sessionCode', 'ABC123');
    fixture.componentRef.setInput('participantId', 'participant-1');
    fixture.componentRef.setInput('embeddedInSession', true);
    fixture.componentRef.setInput('sharedResult', {
      type: 'MOOD',
      locked: false,
      totalVotes: 1,
      distribution: {},
      currentRound: 1,
    });
    const events = vi.fn();
    fixture.componentInstance.activityChange.subscribe(events);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.submitting.set(true);
    fixture.detectChanges();
    expect(TestBed.inject(UpdateBannerSuppressionService).active()).toBe(true);
    expect(events).toHaveBeenLastCalledWith({
      voted: false,
      submitting: true,
      phase: 'MOOD:1:vote',
    });
    fixture.componentInstance.voted.set(true);
    fixture.componentInstance.submitting.set(false);
    fixture.detectChanges();
    expect(TestBed.inject(UpdateBannerSuppressionService).active()).toBe(false);
    expect(events).toHaveBeenLastCalledWith({
      voted: true,
      submitting: false,
      phase: 'MOOD:1:vote',
    });
    fixture.componentRef.setInput('sharedResult', {
      type: 'MOOD',
      locked: false,
      totalVotes: 0,
      distribution: {},
      currentRound: 2,
    });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(events).toHaveBeenLastCalledWith({
      voted: false,
      submitting: false,
      phase: 'MOOD:2:vote',
    });
    fixture.destroy();
  });
});
