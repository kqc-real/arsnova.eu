import { readFileSync, statSync } from 'node:fs';
import { expectVideoAsset } from '../../testing/video-asset';
import { SUPPORTED_LOCALES } from '../../core/locale-from-path';
import { productVideoFor } from './product-video';
import { mockTrpcRequest } from '../../testing/trpc-test-mock';
/**
 * Unit-Tests für HomeComponent (Session-Code, Navigation, Controls, Preset-Integration).
 */
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject, type Observable } from 'rxjs';
import { HomeComponent } from './home.component';
import { QUICK_FEEDBACK_HOME_CHIPS } from '../feedback/feedback.config';
import { QuizStoreService } from '../quiz/data/quiz-store.service';
import { clearHostToken, setHostToken } from '../../core/host-session-token';
import { MotdHeaderStateService } from '../../core/motd-header-state.service';
import { HostScenarioService } from '../../core/host-scenario.service';
import {
  getHostBrowserCapability,
  storeHostBrowserCapability,
  storeHostRecoveryCandidate,
} from '../../core/host-recovery-access';
import type { SessionInfoDTO } from '@arsnova/shared-types';

vi.mock('../../core/trpc.client', () => ({
  setHostToken: vi.fn(),
  setPendingHostSessionCode: vi.fn(),
  trpc: {
    instance: {
      getCreatePolicy: { query: vi.fn().mockResolvedValue({ publicCreatesRequireUnlock: false }) },
    },
    health: {
      check: {
        query: vi.fn().mockResolvedValue({
          status: 'ok',
          redis: 'ok',
          timestamp: new Date().toISOString(),
          version: '0.1.0',
        }),
      },
    },
    quickFeedback: {
      isActive: { query: vi.fn().mockResolvedValue({ active: false }) },
      isActiveForReconnect: { query: vi.fn().mockResolvedValue({ active: false }) },
      results: { query: vi.fn().mockRejectedValue(new Error('not found')) },
      create: { mutate: vi.fn().mockRejectedValue(new Error('not available')) },
    },
    motd: {
      getCurrent: { query: vi.fn().mockResolvedValue({ motd: null }) },
      getHeaderState: {
        query: vi.fn().mockResolvedValue({
          hasActiveOverlay: false,
          activeOverlay: null,
          hasArchiveEntries: false,
          archiveCount: 0,
          archiveMaxCursor: null,
          archiveMaxEndsAtIso: null,
          archiveUnreadCount: 0,
        }),
      },
      recordInteraction: { mutate: vi.fn().mockResolvedValue({ ok: true }) },
    },
    session: {
      getInfo: {
        query: vi.fn().mockResolvedValue({
          id: 'sess-1',
          code: 'TEST01',
          type: 'QUIZ',
          status: 'LOBBY',
          serverTime: new Date().toISOString(),
          quizName: 'Test',
          title: null,
          participantCount: 0,
        }),
      },
      getInfoForReconnect: {
        query: vi.fn().mockResolvedValue({
          id: 'sess-1',
          code: 'TEST01',
          type: 'QUIZ',
          status: 'LOBBY',
          serverTime: new Date().toISOString(),
          quizName: 'Test',
          title: null,
          participantCount: 0,
        }),
      },
      create: {
        mutate: vi.fn().mockResolvedValue({
          id: 'sess-hero',
          code: 'HERO01',
          hostToken: 'host-token-hero',
        }),
      },
      issueHostAccessToken: {
        mutate: vi.fn().mockResolvedValue({ hostToken: 'issued-host-token' }),
      },
      closeQaChannel: {
        mutate: vi.fn().mockResolvedValue({ qa: { enabled: true, open: false, state: 'CLOSED' } }),
      },
      end: {
        mutate: vi.fn().mockResolvedValue({ status: 'FINISHED' }),
      },
    },
  },
}));

const activeFixtures: Array<ReturnType<typeof TestBed.createComponent<HomeComponent>>> = [];
const matDialogMock = {
  openDialogs: [] as object[],
  open: vi.fn(
    (
      _component?: unknown,
      config?: {
        data?: {
          identityMode?: 'PRESET_PSEUDONYM';
          nicknameTheme?: 'KINDERGARTEN' | 'HIGH_SCHOOL';
        };
      },
    ): { afterClosed: () => Observable<unknown> } => ({
      afterClosed: () => of(config?.data),
    }),
  ),
};

function issuedHostAccess(hostToken: string, code = 'ABC123') {
  return {
    code,
    hostToken,
    hostTokenExpiresAt: '2099-01-01T00:00:00.000Z',
    role: 'ORIGINAL_HOST' as const,
  };
}

function finishedHostSession() {
  return {
    status: 'FINISHED' as const,
    currentQuestion: null,
    endedAt: '2026-10-05T12:00:00.000Z',
    expiresAt: '2026-10-06T12:00:00.000Z',
    sessionLifecycleRevision: 1,
    serverNow: '2026-10-05T12:00:00.000Z',
    postProcessingEndsAt: '2026-10-12T12:00:00.000Z',
    purgeEligibleAt: '2026-10-12T12:00:00.000Z',
  };
}

function createdHostSession(code: string, hostToken: string) {
  return {
    sessionId: '00000000-0000-4000-8000-000000000001',
    code,
    status: 'LOBBY' as const,
    quizName: null,
    hostToken,
    hostBrowserCapability: 'browser-capability-abcdefghijklmnopqrstuvwxyz',
    hostRecoveryCard: {
      supportId: '00000000-0000-4000-8000-000000000001',
      recoveryCode: '',
    },
  };
}

function createHomeFixture() {
  const fixture = TestBed.createComponent(HomeComponent);
  activeFixtures.push(fixture);
  return fixture;
}

function seedHostCapability(): void {
  storeHostBrowserCapability('ABC123', 'browser-capability-abcdefghijklmnopqrstuvwxyz');
}

function hostSessionGetInfo(
  code: string,
  qaOpen: boolean,
  options?: {
    qaClosesAt?: string;
    postProcessingEndsAt?: string;
    qaQuestionCount?: number;
    qaPendingQuestionCount?: number;
  },
) {
  const closesAt =
    options?.qaClosesAt ?? (qaOpen ? '2026-09-20T06:07:00.000Z' : '2026-09-18T12:22:30.000Z');
  return {
    id: `sess-${code}`,
    code,
    type: 'QUIZ' as const,
    status: qaOpen ? ('LOBBY' as const) : ('FINISHED' as const),
    serverTime: '2026-09-19T12:00:00.000Z',
    quizName: 'Live',
    title: null,
    participantCount: 1,
    qaQuestionCount: options?.qaQuestionCount ?? 0,
    ...(typeof options?.qaPendingQuestionCount === 'number'
      ? { qaPendingQuestionCount: options.qaPendingQuestionCount }
      : {}),
    expiresAt: closesAt,
    qaClosesAt: closesAt,
    qaEnabled: true,
    qaOpen,
    postProcessingEndsAt: options?.postProcessingEndsAt ?? '2026-10-04T06:07:00.000Z',
    timeZone: 'Europe/Berlin',
    channels: qaOpen
      ? {
          quiz: { enabled: false },
          quickFeedback: { enabled: false, open: false },
          qa: {
            title: null,
            moderationMode: false,
            enabled: true,
            open: true,
            state: 'OPEN' as const,
            closesAt,
          },
        }
      : undefined,
  };
}

function restoreDefaultSessionGetInfo(query: {
  mockResolvedValue: (value: SessionInfoDTO) => unknown;
}): void {
  query.mockResolvedValue({
    id: 'sess-1',
    code: 'TEST01',
    type: 'QUIZ',
    status: 'LOBBY',
    serverTime: new Date().toISOString(),
    quizName: 'Test',
    title: null,
    participantCount: 0,
  });
}

function createHomeComponent(): HomeComponent {
  const fixture = createHomeFixture();
  return fixture.componentInstance;
}

function setRouteQueryParams(params: Record<string, string>) {
  TestBed.overrideProvider(ActivatedRoute, {
    useValue: {
      snapshot: {
        queryParamMap: convertToParamMap(params),
        data: {},
      },
    },
  });
}

function setRouteData(data: Record<string, unknown>) {
  TestBed.overrideProvider(ActivatedRoute, {
    useValue: {
      snapshot: {
        queryParamMap: convertToParamMap({}),
        data,
      },
    },
  });
}

describe('HomeComponent', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-19T12:00:00.000Z'));
    TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        { provide: MatDialog, useValue: matDialogMock },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({}),
              data: {},
            },
          },
        },
      ],
    });
    matDialogMock.openDialogs = [];
    matDialogMock.open.mockClear();
    matDialogMock.open.mockImplementation((_component, config) => ({
      afterClosed: () => of(config?.data),
    }));
  });

  it('erläutert die nur im Bild gezeigten Schritte des Produktfilms', () => {
    const productVideo = productVideoFor('de');
    expect(productVideo.visualNote).toContain('Sicherheit nach der Antwort');
    expect(productVideo.visualNote).toContain(
      '»Session erweitern« kannst du das Q&A-Forum zur laufenden Session hinzufügen',
    );
  });

  it.each([
    [
      'es',
      'Al preparar la pregunta en el editor',
      'cada participante debe indicar',
      'antes de enviarla',
      'después de que respondan',
    ],
    [
      'it',
      'Quando preparate la domanda',
      'chi vota deve indicare',
      'prima di inviare la risposta',
      'in modo del tutto opzionale',
    ],
  ] as const)(
    'erklärt in %s die optionale Aktivierung und Pflichtangabe vor dem Absenden',
    (locale, setup, required, timing, obsolete) => {
      const { transcript } = productVideoFor(locale);
      expect(transcript).toContain(setup);
      expect(transcript).toContain(required);
      expect(transcript).toContain(timing);
      expect(transcript).not.toContain(obsolete);
    },
  );

  it('bezieht die spanischen Prozentwerte auf die Abstimmenden beider Räume', () => {
    const { transcript } = productVideoFor('es');
    expect(transcript).toContain('En la sala A votaron 30 personas y en la sala B votaron 10.');
    expect(transcript).not.toContain('había 30 personas en total');
  });

  it.each(SUPPORTED_LOCALES)('liefert Poster, Film und passende Untertitel für %s', (locale) => {
    const productVideo = productVideoFor(locale);
    expect(productVideo.file).toMatch(new RegExp('^product-overview/' + locale + '-v[1-9]\\d*$'));
    expect(productVideo.seconds).toBeGreaterThanOrEqual(360);
    expect(productVideo.seconds).toBeLessThanOrEqual(480);
    expect(productVideo.visualNote.length).toBeGreaterThan(50);

    const base = 'src/assets/videos/' + productVideo.file;
    expect(statSync(base + '.webp').size).toBeGreaterThan(0);
    expectVideoAsset(base);
    const [header, ...cues] = readFileSync(base + '.vtt', 'utf8')
      .trim()
      .split(/\n\n/);
    expect(header).toBe('WEBVTT');
    let last = '';
    const text = cues
      .map((cue) => {
        const [time, ...lines] = cue.split('\n');
        const [start, end] = time.split(' --> ');
        expect(start >= last && start < end).toBe(true);
        expect(lines.length).toBeLessThanOrEqual(2);
        last = end;
        return lines.join(' ');
      })
      .join(' ');
    const [hours, minutes, seconds] = last.split(':').map(Number);
    expect(hours * 3600 + minutes * 60 + seconds).toBeLessThanOrEqual(productVideo.seconds + 0.5);
    expect(text.replace(/\s+/g, ' ')).toBe(productVideo.transcript.replace(/\s+/g, ' '));
  });

  it.each([
    { video: true, fails: true, open: true },
    { video: true, fails: false, open: false },
    { video: true, fails: true, open: false },
    { video: false, fails: false, open: true },
    { video: false, fails: true, open: true },
    { video: false, fails: true, open: false },
  ])(
    'berücksichtigt beim Podcast-Import die letzte Auswahl (%j)',
    async ({ video, fails, open }) => {
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      const podcast = root.querySelector<HTMLAnchorElement>('.home-podcast')!;
      const component = fixture.componentInstance as unknown as {
        loadPodcast(): Promise<typeof import('./podcast-page.component')>;
        document: { location: { assign: ReturnType<typeof vi.fn> } };
      };
      const assign = vi.fn();
      component.document = { location: { assign } };
      const module = await import('./podcast-page.component');
      const pending = Promise.withResolvers<typeof module>();
      vi.spyOn(component, 'loadPodcast').mockReturnValueOnce(pending.promise);
      podcast.click();
      if (video) root.querySelector<HTMLAnchorElement>('.home-product-video')!.click();
      matDialogMock.openDialogs = open ? [{}] : [];
      fixture.detectChanges();
      expect(podcast.hasAttribute('aria-busy')).toBe(!video);
      if (fails) pending.reject(new Error('Chunk unavailable'));
      else pending.resolve(module);
      await pending.promise.catch(() => undefined);
      fixture.detectChanges();
      expect(podcast.hasAttribute('aria-busy')).toBe(false);
      expect(matDialogMock.open).toHaveBeenCalledTimes(video ? 1 : 0);
      if (!video && !open) expect(assign).toHaveBeenCalledWith(podcast.href);
      else expect(assign).not.toHaveBeenCalled();
    },
  );

  it('öffnet den Podcast nur einmal und lässt modifizierte Klicks dem Browser', async () => {
    const fixture = createHomeFixture();
    fixture.detectChanges();
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.home-podcast');
    expect(link.getAttribute('aria-haspopup')).toBe('dialog');
    link.addEventListener(
      'click',
      (event) => {
        expect(event.defaultPrevented).toBe(false);
        event.preventDefault();
      },
      { once: true },
    );
    link.dispatchEvent(new MouseEvent('click', { ctrlKey: true, cancelable: true }));
    expect(matDialogMock.open).not.toHaveBeenCalled();
    link.click();
    link.click();
    fixture.detectChanges();
    expect(link.getAttribute('aria-busy')).toBe('true');
    await vi.waitFor(() => expect(matDialogMock.open).toHaveBeenCalledTimes(1));
    expect(matDialogMock.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ restoreFocus: link, data: 'Podcast' }),
    );
    fixture.detectChanges();
    expect(link.hasAttribute('aria-busy')).toBe(false);
  });

  it.each(SUPPORTED_LOCALES)('öffnet den Produktfilm in %s nur auf Anforderung', (locale) => {
    const clip = productVideoFor(locale);
    TestBed.overrideProvider(LOCALE_ID, { useValue: locale });
    const fixture = createHomeFixture();
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.home-product-video');
    expect(button.getAttribute('href')).toBe('video/');
    const podcast = fixture.nativeElement.querySelector('.home-media .home-podcast');
    expect(podcast.getAttribute('href')).toBe('podcast/');
    expect(button.getAttribute('matButton')).toBe('outlined');
    expect(podcast.getAttribute('matButton')).toBe('outlined');
    expect(podcast.textContent).toContain(locale === 'es' ? 'Pódcast' : 'Podcast');
    expect(fixture.nativeElement.querySelector('audio')).toBeNull();
    expect(button.querySelector('.home-media-long').textContent).toBe(clip.title);
    expect(button.querySelector('.home-media-time').textContent).toContain(
      '· ' + Math.floor(clip.seconds / 60) + ':' + String(clip.seconds % 60).padStart(2, '0'),
    );
    expect(fixture.nativeElement.querySelector('video')).toBeNull();
    expect(matDialogMock.open).not.toHaveBeenCalled();
    button.click();
    expect(matDialogMock.open).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        restoreFocus: button,
        panelClass: ['compass-video-panel', 'product-video-panel'],
        data: expect.objectContaining({
          file: clip.file,
          locale,
          language: clip.language,
          wide: true,
          transcript: clip.transcript,
        }),
      }),
    );
  });

  afterEach(() => {
    while (activeFixtures.length > 0) {
      activeFixtures.pop()?.destroy();
    }
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
    localStorage.clear();
    sessionStorage.clear();
    clearHostToken('TEST01');
    clearHostToken('PART01');
  });

  describe('Host-Szenario', () => {
    it.each([
      [true, true],
      [true, false],
      [false, true],
      [false, false],
    ])(
      'zeigt nur freigegebene Kanäle bei den Lehrkräften (Q&A %s, Blitzlicht %s)',
      async (qa, quickFeedback) => {
        const fixture = createHomeFixture();
        const home = fixture.componentInstance;
        home.appearance.apply({
          version: 7,
          locales: ['de'],
          editorialAccess: true,
          creation: 'EDITORIAL',
          appearance: 'SCHOOLBOOK',
          liveChannels: { qa, quickFeedback },
          branding: {
            name: 'Schule',
            logoKey: 'schule',
            primaryColor: '#006a65',
            design: {
              navigation: {
                channels: ['CLASSROOM', 'EVENT', 'QUICK'],
                productInfo: false,
                feedback: false,
                announcements: false,
              },
              texts: {
                de: {
                  title: 'Bereit?',
                  subtitle: 'Gib deinen Code ein.',
                  learner: {
                    joinTitle: 'Mitmachen',
                    codePrompt: 'Code',
                    teacherTitle: 'Lehrkräfte',
                    teacherHint: 'Quizlink öffnen',
                    live: {
                      bothHint: 'Q&A und Blitzlicht im Unterricht',
                      qaHint: 'Q&A im Unterricht',
                      quickFeedbackHint: 'Blitzlicht im Unterricht',
                      qaHeading: 'Fragen aus der Klasse',
                      quickFeedbackHeading: 'Rückmeldung aus der Klasse',
                      questionLabel: 'Frage aus der Klasse',
                    },
                  },
                },
              },
            },
          },
        });
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        const teacher = root.querySelector('details')!;
        expect(teacher.open).toBe(false);
        const hint = teacher.querySelector('.school-teacher__hint')?.textContent?.trim() ?? '';
        expect(hint.includes('Q&A')).toBe(qa);
        expect(hint.includes('Blitzlicht')).toBe(quickFeedback);
        expect(!!hint).toBe(qa || quickFeedback);
        expect(teacher.textContent).not.toContain('Publikum');
        expect(root.querySelector('#participant-entry')).not.toBeNull();
        expect(root.querySelectorAll('.home-preset')).toHaveLength(1);
        teacher.open = true;
        const presets = teacher.querySelectorAll<HTMLButtonElement>('.home-preset button');
        expect(presets).toHaveLength(2);
        for (const button of [presets[1]!, presets[0]!]) {
          button.focus();
          button.click();
          fixture.detectChanges();
          expect(teacher.open).toBe(true);
          expect(document.activeElement).toBe(button);
          expect(button.getAttribute('aria-pressed')).toBe('true');
        }
        const ids = Array.from(
          teacher.querySelectorAll('.home-scenario__option'),
          (button) => button.id,
        );
        expect(ids).toEqual([
          ...(qa ? ['home-host-tab-qa'] : []),
          ...(quickFeedback ? ['home-host-tab-feedback'] : []),
        ]);
        expect(teacher.querySelector('a[href*="publisher/login"]')).not.toBeNull();
        if (!qa) home.selectHostPanel('EVENT');
        if (!quickFeedback) home.selectHostPanel('QUICK');
        expect(home.activeHostPanel()).toBeNull();
        if (!ids.length) {
          const profile = home.appearance.profile()!;
          const design = profile.branding.design!;
          expect(teacher.querySelector('a[href$="/demo"]')).toBeNull();
          home.appearance.apply({
            ...profile,
            demoMode: 'LIVE',
            branding: {
              ...profile.branding,
              design: { ...design, navigation: { ...design.navigation!, presetSwitcher: false } },
            },
          });
          fixture.detectChanges();
          expect(teacher.querySelector('.home-host-chooser, .home-preset')).toBeNull();
          const actions = teacher.querySelector('.school-teacher__actions')!;
          expect(Array.from(actions.querySelectorAll('a'), (link) => link.pathname)).toEqual([
            expect.stringMatching(/\/demo$/),
            expect.stringMatching(/\/publisher\/login$/),
          ]);
          expect(actions.querySelectorAll('mat-icon[aria-hidden="true"]')).toHaveLength(2);
        }
        if (ids.length) {
          teacher.querySelector<HTMLButtonElement>('.home-scenario__option')!.click();
          fixture.detectChanges();
          expect(home.visibleHostPanel()).toBe(qa ? 'EVENT' : 'QUICK');
          teacher.open = false;
          teacher.dispatchEvent(new Event('toggle'));
          expect(home.visibleHostPanel()).toBeNull();
        }
      },
    );

    it('zeigt im Standardprofil gesperrte Kanäle weder in der Überschrift noch im Startmenü', () => {
      const fixture = createHomeFixture();
      const home = fixture.componentInstance;
      home.appearance.apply({
        version: 3,
        locales: ['de'],
        creation: 'LOCAL_AND_EDITORIAL',
        editorialAccess: true,
        liveChannels: { qa: false, quickFeedback: true },
        branding: { name: 'A', logoKey: 'a', primaryColor: '#006a65' },
      });
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('.home-hero-channels')?.textContent?.replace(/\s/g, '')).toBe(
        'Quiz·Blitzlicht',
      );
      expect(root.querySelector('#home-host-tab-qa')).toBeNull();
      expect(root.querySelector('#home-host-tab-feedback')).not.toBeNull();
    });

    it('wechselt die Gestaltung unter der Überschrift unabhängig von der Bereichswahl', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const group = root.querySelector('.home-host-chooser > #home-host-title + .home-preset')!;
      expect(group.nextElementSibling?.classList.contains('home-scenario')).toBe(true);
      const buttons = group.querySelectorAll('button');
      expect(buttons.length).toBe(2);
      buttons[1].click();
      fixture.detectChanges();
      expect(fixture.componentInstance.themePreset.preset()).toBe('serious');
      expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
      expect(fixture.componentInstance.activeHostPanel()).toBeNull();
      root.querySelector<HTMLButtonElement>('#home-host-tab-qa')!.click();
      buttons[0].click();
      fixture.detectChanges();
      expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
      expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
      expect(fixture.componentInstance.activeHostPanel()).toBe('EVENT');
    });

    it('blendet anfangs keine Host-Karte ein und danach jeweils nur die gewählte', async () => {
      localStorage.setItem(
        'arsnova-host-scenario:v1',
        JSON.stringify({ version: 1, scenario: 'EVENT' }),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const chooser = root.querySelector('.home-scenario') as HTMLElement;
      const panel = root.querySelector('#home-host-panel') as HTMLElement;
      const cards = Array.from(root.querySelectorAll<HTMLElement>('.home-host-stack > mat-card'));
      const choices = Array.from(chooser.querySelectorAll<HTMLButtonElement>('button'));
      const targetIds = ['home-host-quiz', 'home-host-qa', 'host-quick-feedback'];
      const labels = ['Quiz', 'Q&A', 'Blitzlicht'];

      expect(root.querySelector('h2#home-host-title')?.textContent?.trim()).toBe('Session starten');
      expect(root.textContent).not.toContain('Was möchtest du tun?');
      expect(root.querySelector('#participant-entry')).not.toBeNull();
      expect(chooser.querySelector('#home-scenario-title')).toBeNull();
      expect(chooser.querySelector('[role="group"]')?.getAttribute('aria-labelledby')).toBe(
        'home-host-title',
      );
      expect(chooser.nextElementSibling?.id).toBe('home-host-panel');
      expect(panel.getAttribute('role')).toBeNull();
      expect(panel.hidden).toBe(true);
      expect(panel.hasAttribute('inert')).toBe(true);
      expect(cards).toHaveLength(3);
      expect(choices).toHaveLength(3);
      expect(
        choices.map((button) =>
          button.querySelector('.home-scenario__option-label')?.textContent?.trim(),
        ),
      ).toEqual(labels);
      expect(
        choices.map((button) =>
          button.querySelector('.home-scenario__option-icon')?.textContent?.trim(),
        ),
      ).toEqual(['quiz', 'chat_bubble', 'bolt']);
      expect(choices.every((button) => button.getAttribute('role') === null)).toBe(true);
      expect(choices.every((button) => button.getAttribute('aria-pressed') === 'false')).toBe(true);
      expect(choices.every((button) => button.tabIndex === 0)).toBe(true);
      expect(localStorage.getItem('arsnova-host-scenario:v1')).toBeNull();
      expect(fixture.componentInstance.hostScenario.preference()).toBeNull();

      for (const [index, choice] of choices.entries()) {
        choice.focus();
        choice.click();
        fixture.detectChanges();
        await fixture.whenStable();
        const target = root.querySelector<HTMLElement>(`#${targetIds[index]}`);
        expect(panel.hidden).toBe(false);
        const hint = panel.querySelector('app-session-preset-hint');
        expect(hint?.textContent).toContain(
          'Für alle Teilnehmenden gilt deine Gestaltung »Spielerisch«.',
        );
        fixture.componentInstance.themePreset.setPreset('serious', { silent: true });
        fixture.detectChanges();
        expect(hint?.textContent).toContain(
          'Für alle Teilnehmenden gilt deine Gestaltung »Seriös«.',
        );
        fixture.componentInstance.themePreset.setPreset('spielerisch', { silent: true });
        fixture.detectChanges();
        expect(panel.getAttribute('aria-labelledby')).toBe(choice.id);
        expect(choice.getAttribute('aria-pressed')).toBe('true');
        expect(choice.querySelector('.home-scenario__option-mark')).toBeNull();
        expect(choice.querySelector('.home-scenario__option-icon')).not.toBeNull();
        expect(document.activeElement).toBe(choice);
        expect(target?.hidden).toBe(false);
        expect(target?.hasAttribute('inert')).toBe(false);
        expect(cards.filter((card) => !card.hidden)).toEqual([target]);
        expect(choices.every((button) => button.tabIndex === 0)).toBe(true);
        for (const card of cards.filter((entry) => entry !== target)) {
          expect(card.hidden).toBe(true);
          expect(card.hasAttribute('inert')).toBe(true);
        }
        choice.click();
        fixture.detectChanges();
        expect(choice.getAttribute('aria-pressed')).toBe('true');
        expect(target?.hidden).toBe(false);
        expect(localStorage.getItem('arsnova-host-scenario:v1')).toBeNull();
      }
      expect(fixture.componentInstance.hostScenario.preference()).toBe('QUICK');
      expect(matDialogMock.open).not.toHaveBeenCalled();
    });

    it('übersetzt Überschrift und Aufgabenwahl als vollständige Beschriftungen', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const homeDir = dirname(fileURLToPath(import.meta.url));
      const template = readFileSync(join(homeDir, 'home.component.html'), 'utf8');
      const ids = [
        'homeHostIntro.eyebrow',
        'homeScenario.classroomLabel',
        'homeScenario.eventLabel',
        'homeScenario.quickLabel',
      ];

      for (const id of ids) {
        expect(
          template.match(new RegExp(`i18n="@@${id.replaceAll('.', '\\.')}"`, 'g')),
        ).toHaveLength(1);
      }
      expect(template).not.toContain('homeScenario.classroomTerm');
      expect(template).not.toContain('homeScenario.classroomAction');

      const expected = {
        'messages.en.xlf': ['Start session', 'Quiz', 'Q&amp;A', 'Pulse Check'],
        'messages.fr.xlf': ['Démarrer la session', 'Quiz', 'Q&amp;R', 'Feedback express'],
        'messages.es.xlf': ['Iniciar una sesión', 'Quiz', 'Q&amp;A', 'Sondeo rápido'],
        'messages.it.xlf': ['Avviare una sessione', 'Quiz', 'Q&amp;A', 'Sondaggio rapido'],
      };

      for (const [fileName, targets] of Object.entries(expected)) {
        const catalog = readFileSync(join(homeDir, '../../../locale', fileName), 'utf8');
        ids.forEach((id, index) => {
          const start = catalog.indexOf(`<trans-unit id="${id}"`);
          expect(start, `${fileName} ${id}`).toBeGreaterThanOrEqual(0);
          const unit = catalog.slice(start, catalog.indexOf('</trans-unit>', start));
          expect(unit).toContain(`<target>${targets[index]}</target>`);
        });
      }
    });

    it('wählt per Pfeiltaste keine andere Aufgabe und lässt alle Buttons tabbar', async () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const quiz = root.querySelector<HTMLButtonElement>('#home-host-tab-quiz');
      quiz?.focus();
      quiz?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      fixture.detectChanges();
      await fixture.whenStable();

      const choices = Array.from(
        root.querySelectorAll<HTMLButtonElement>('.home-scenario__option'),
      );
      expect(document.activeElement).toBe(quiz);
      expect(choices.every((button) => button.getAttribute('aria-pressed') === 'false')).toBe(true);
      expect(choices.every((button) => button.tabIndex === 0)).toBe(true);
      expect(root.querySelector<HTMLElement>('#home-host-panel')?.hidden).toBe(true);
    });

    it.each(['quiz', 'qa', 'feedback'])(
      'schließt %s nur auf der freien Fläche und gibt den Fokus zurück',
      (id) => {
        const fixture = createHomeFixture();
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        const choice = root.querySelector<HTMLButtonElement>('#home-host-tab-' + id)!;
        const panel = root.querySelector<HTMLElement>('#home-host-panel')!;
        choice.click();
        fixture.detectChanges();
        panel.querySelector<HTMLElement>('.home-card:not([hidden])')!.click();
        fixture.detectChanges();
        expect(panel.hidden).toBe(false);
        root.querySelector<HTMLElement>('.home-main')!.click();
        fixture.detectChanges();
        expect(panel.hidden).toBe(true);
        expect(root.querySelector('.l-page--host-open')).toBeNull();
        expect(choice.getAttribute('aria-pressed')).toBe('false');
        expect(document.activeElement).toBe(choice);
        choice.click();
        fixture.detectChanges();
        expect(panel.hidden).toBe(false);
        choice.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        fixture.detectChanges();
        expect(panel.hidden).toBe(true);
      },
    );

    it.each(['.home-host-intro', '.home-host-stack app-session-preset-hint span', '.home-main'])(
      'schließt per Tipp auf %s auch ohne Klick, aber nicht beim Scrollen',
      (selector) => {
        const fixture = createHomeFixture();
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        const choice = root.querySelector<HTMLButtonElement>('#home-host-tab-quiz')!;
        choice.click();
        fixture.detectChanges();
        const panel = root.querySelector<HTMLElement>('#home-host-panel')!;
        const touch = { identifier: 1, clientX: 30, clientY: 210 };
        const gesture = (target: Element, move = false) => {
          const options = { bubbles: true, cancelable: true };
          target.dispatchEvent(
            Object.assign(new Event('touchstart', options), { touches: [touch] }),
          );
          if (move) target.dispatchEvent(new Event('touchmove', options));
          const end = Object.assign(new Event('touchend', options), {
            touches: [],
            changedTouches: [touch],
          });
          target.dispatchEvent(end);
          fixture.detectChanges();
          return end.defaultPrevented;
        };
        const backdrop = root.querySelector(selector)!;
        expect(gesture(panel.querySelector('.home-card:not([hidden])')!)).toBe(false);
        expect(gesture(backdrop, true)).toBe(false);
        expect(panel.hidden).toBe(false);
        expect(gesture(backdrop)).toBe(true);
        expect(panel.hidden).toBe(true);
        expect(document.activeElement).toBe(choice);
      },
    );

    it('behält bei Pointer-Auswahl den Fokus auf dem Auswahlbutton', async () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const choice = root.querySelectorAll<HTMLButtonElement>('.home-scenario__option')[1];
      const target = root.querySelector<HTMLElement>('#home-host-qa');
      const scrollIntoView = vi.fn();
      target!.scrollIntoView = scrollIntoView;
      choice.focus();

      choice.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      fixture.detectChanges();
      await fixture.whenStable();

      expect(document.activeElement).toBe(choice);
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(target?.hidden).toBe(false);
      expect(root.querySelector<HTMLElement>('#home-host-quiz')?.hidden).toBe(true);
      expect(root.querySelector<HTMLElement>('#host-quick-feedback')?.hidden).toBe(true);
    });

    it('scrollt die Karte in den sichtbaren Bereich und lässt die Auswahlbuttons beim Wechsel stehen', async () => {
      const main = document.createElement('div');
      main.id = 'main-content';
      main.style.paddingTop = '64px';
      let scrollTop = 0;
      const scrolled: number[] = [];
      main.scrollTo = ((options?: ScrollToOptions) => {
        scrollTop = options?.top ?? 0;
        scrolled.push(scrollTop);
      }) as typeof main.scrollTo;
      Object.defineProperty(main, 'scrollTop', {
        configurable: true,
        get: () => scrollTop,
      });
      Object.defineProperty(main, 'clientHeight', { configurable: true, get: () => 600 });
      document.body.appendChild(main);
      vi.spyOn(main, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 600));

      const fixture = createHomeFixture();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const tabs = root.querySelector('.home-scenario') as HTMLElement;
      const quizCard = root.querySelector('#home-host-quiz') as HTMLElement;
      const qaCard = root.querySelector('#home-host-qa') as HTMLElement;
      vi.spyOn(tabs, 'getBoundingClientRect').mockReturnValue(new DOMRect(16, 520, 360, 80));
      vi.spyOn(quizCard, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(16, 612, 360, quizCard.hidden ? 0 : 280),
      );
      vi.spyOn(qaCard, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(16, 332, 360, qaCard.hidden ? 0 : 420),
      );

      root.querySelector<HTMLButtonElement>('#home-host-tab-quiz')?.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(root.querySelector('.l-page--host-open')).not.toBeNull();
      expect(scrolled).toEqual([316]);
      const quizTop = tabs.getBoundingClientRect().top;

      root.querySelector<HTMLButtonElement>('#home-host-tab-qa')?.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(tabs.getBoundingClientRect().top).toBe(quizTop);
      expect(scrolled.at(-1)).toBe(492);
      const stableScroll = scrollTop;
      root.querySelector<HTMLButtonElement>('#home-host-tab-qa')?.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(scrollTop).toBe(stableScroll);
      main.remove();
    });

    it('hält die gestapelte Auswahl trotz Preset-Hinweis unter der festen Toolbar', async () => {
      const main = document.createElement('main');
      main.id = 'main-content';
      main.style.paddingTop = '64px';
      const toolbar = document.createElement('app-top-toolbar');
      toolbar.innerHTML = '<header class="top-toolbar"></header>';
      document.body.append(toolbar, main);
      try {
        vi.spyOn(toolbar.firstElementChild!, 'getBoundingClientRect').mockReturnValue(
          new DOMRect(16, 16, 343, 66),
        );
        Object.defineProperty(main, 'clientHeight', { value: 587 });
        vi.spyOn(main, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 375, 587));
        main.scrollTo = vi.fn();
        const fixture = createHomeFixture();
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        vi.spyOn(root.querySelector('.home-scenario')!, 'getBoundingClientRect').mockReturnValue(
          new DOMRect(16, 350, 343, 228),
        );
        vi.spyOn(root.querySelector('#home-host-quiz')!, 'getBoundingClientRect').mockReturnValue(
          new DOMRect(16, 630, 343, 378),
        );
        root.querySelector<HTMLButtonElement>('#home-host-tab-quiz')!.click();
        fixture.detectChanges();
        await fixture.whenStable();
        expect(main.scrollTo).toHaveBeenCalledWith({ top: 260, behavior: 'auto' });
      } finally {
        toolbar.remove();
        main.remove();
      }
    });

    it('blendet beim Wechsel zuerst aus und zeigt erst danach die neue Karte', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn((query: string) => ({
          matches: query === '(prefers-reduced-motion: no-preference)',
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          dispatchEvent: () => false,
        })),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      root.querySelector<HTMLButtonElement>('#home-host-tab-quiz')?.click();
      fixture.detectChanges();
      expect(root.querySelector<HTMLElement>('#home-host-quiz')?.hidden).toBe(false);
      expect(
        root.querySelector('#home-host-panel')?.classList.contains('home-host-stack--leave'),
      ).toBe(false);

      root.querySelector<HTMLButtonElement>('#home-host-tab-qa')?.click();
      fixture.detectChanges();
      expect(root.querySelector<HTMLElement>('#home-host-quiz')?.hidden).toBe(false);
      expect(root.querySelector('#home-host-quiz')?.hasAttribute('inert')).toBe(true);
      expect(root.querySelector<HTMLElement>('#home-host-qa')?.hidden).toBe(true);
      expect(
        root.querySelector('#home-host-panel')?.classList.contains('home-host-stack--leave'),
      ).toBe(true);

      vi.advanceTimersByTime(520);
      fixture.detectChanges();
      expect(root.querySelector<HTMLElement>('#home-host-quiz')?.hidden).toBe(true);
      expect(root.querySelector<HTMLElement>('#home-host-qa')?.hidden).toBe(false);
      expect(
        root.querySelector('#home-host-panel')?.classList.contains('home-host-stack--leave'),
      ).toBe(false);
    });

    it('stoppt die laufende Höhenanimation, sobald eine andere Karte gewählt wird', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn((query: string) => ({
          matches: query === '(prefers-reduced-motion: no-preference)',
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          dispatchEvent: () => false,
        })),
      );
      const main = document.createElement('div');
      main.id = 'main-content';
      let scrollTop = 0;
      Object.defineProperty(main, 'scrollTop', {
        configurable: true,
        get: () => scrollTop,
        set: (value: number) => {
          scrollTop = value;
        },
      });
      Object.defineProperty(main, 'clientHeight', { configurable: true, get: () => 600 });
      document.body.appendChild(main);
      vi.spyOn(main, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 600));

      const fixture = createHomeFixture();
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const panel = root.querySelector<HTMLElement>('#home-host-panel');
      const tabs = root.querySelector('.home-scenario') as HTMLElement;
      const quizCard = root.querySelector('#home-host-quiz') as HTMLElement;
      vi.spyOn(tabs, 'getBoundingClientRect').mockReturnValue(new DOMRect(16, 80, 360, 80));
      vi.spyOn(quizCard, 'getBoundingClientRect').mockReturnValue(new DOMRect(16, 200, 360, 900));
      vi.spyOn(panel!, 'getBoundingClientRect').mockImplementation(
        () =>
          new DOMRect(
            16,
            168,
            360,
            panel!.style.height === 'auto' ? 932 : parseFloat(panel!.style.height) || 0,
          ),
      );

      root.querySelector<HTMLButtonElement>('#home-host-tab-quiz')?.click();
      fixture.detectChanges();
      for (let frame = 0; frame < 30 && panel?.style.height === '0px'; frame += 1) {
        vi.advanceTimersByTime(16);
      }
      expect(panel?.style.height).not.toBe('0px');
      expect(panel?.style.height.endsWith('px')).toBe(true);
      const scrollWhileOpening = scrollTop;

      root.querySelector<HTMLButtonElement>('#home-host-tab-qa')?.click();
      fixture.detectChanges();
      const heightAtSwitch = panel?.style.height;
      const scrollAtSwitch = scrollTop;
      vi.advanceTimersByTime(400);

      expect(panel?.style.height).toBe(heightAtSwitch);
      expect(scrollTop).toBe(scrollAtSwitch);
      expect(scrollTop).toBe(scrollWhileOpening);
      expect(root.querySelector<HTMLElement>('#home-host-quiz')?.hidden).toBe(false);
      expect(root.querySelector<HTMLElement>('#home-host-qa')?.hidden).toBe(true);
      main.remove();
    });

    it('bietet im Kurs eigene Quizaktionen und Kursfragen an, ohne Demo als letztes Quiz', () => {
      const fixture = createHomeFixture();
      fixture.componentInstance.hostScenario.selectScenario('CLASSROOM');
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('.home-card--create')?.textContent).toContain('Quiz auswählen');
      expect(
        root.querySelector('.home-library-button')?.classList.contains('mat-mdc-unelevated-button'),
      ).toBe(true);
      expect(root.querySelector('.home-card--create')?.textContent).toContain('Neues Quiz');
      expect(root.querySelector('.home-card--live')?.textContent).toContain(
        'Fragen aus dem Kurs sammeln',
      );
      expect(root.querySelector('[data-testid="home-live-last-quiz"]')).toBeNull();
      expect(root.querySelector('.home-card--live')?.textContent).toContain(
        'Gemeinsam Unklarheiten klären',
      );

      TestBed.inject(QuizStoreService).createQuiz({ name: 'Eigener Kurs', description: '' });
      fixture.detectChanges();
      const latest = root.querySelector('[data-testid="home-live-last-quiz"]');
      expect(root.querySelectorAll('.home-card__cta-stack > .home-choice-button')).toHaveLength(3);
      expect(latest?.textContent).toContain('Letztes Quiz starten');
      expect(latest?.getAttribute('href')).toContain('startLiveQuiz=');
      expect(
        root.querySelector('.home-library-button')?.classList.contains('mat-mdc-unelevated-button'),
      ).toBe(false);
    });

    it('zeigt die Anzahl eigener Quizze als integrierte Mengenangabe statt als Badge', () => {
      const fixture = createHomeFixture();
      fixture.componentInstance.hostScenario.selectScenario('CLASSROOM');
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;

      expect(root.querySelector('.home-library-button__count')).toBeNull();
      expect(root.querySelector('.home-library-button .mat-badge-content')).toBeNull();

      const quizStore = TestBed.inject(QuizStoreService);
      quizStore.createQuiz({ name: 'Erstes Quiz', description: '' });
      fixture.detectChanges();
      expect(root.querySelector('.home-library-button__count')?.textContent?.trim()).toBe('1 Quiz');

      quizStore.createQuiz({ name: 'Zweites Quiz', description: '' });
      fixture.detectChanges();
      expect(root.querySelector('.home-library-button__count')?.textContent?.trim()).toBe(
        '2 Quizze',
      );
    });

    it('öffnet bestehendes Q&A in jedem Szenario ohne Setup und erhält dessen Zuordnung', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue(hostSessionGetInfo('ABC123', true));
      const fixture = createHomeFixture();
      const service = TestBed.inject(HostScenarioService);
      service.assignToSession('ABC123', 'CLASSROOM');
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture.detectChanges();
      await fixture.whenStable();
      await vi.waitUntil(() => {
        fixture.detectChanges();
        return fixture.nativeElement.querySelector('[data-testid="home-host-recovery"]') !== null;
      });

      for (const scenario of ['CLASSROOM', 'EVENT', 'QUICK'] as const) {
        service.selectScenario(scenario);
        fixture.detectChanges();
        const recovery = fixture.nativeElement.querySelector(
          '[data-testid="home-host-recovery"]',
        ) as HTMLAnchorElement;
        expect(recovery.getAttribute('href')).toContain('/session/ABC123/host?tab=qa');
        expect(recovery.getAttribute('href')).not.toContain('qaSetup');
        recovery.click();
        expect(service.getForSession('ABC123')).toBe('CLASSROOM');
      }
      expect(matDialogMock.open).not.toHaveBeenCalled();
      expect(trpc.session.create.mutate).not.toHaveBeenCalled();
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it.each(['CLASSROOM', 'EVENT', 'QUICK'] as const)(
      'lässt die Teilnehmerkarte vor der Host-Fallwahl %s',
      (scenario) => {
        const fixture = createHomeFixture();
        fixture.componentInstance.hostScenario.selectScenario(scenario);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const participant = host.querySelector('#participant-entry')!;
        const hostEntry = host.querySelector('.home-host-intro')!;
        expect(
          participant.compareDocumentPosition(hostEntry) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(participant.querySelector('#home-session-code-input')).not.toBeNull();
        fixture.destroy();
      },
    );

    it('ordnet einem wiederhergestellten Q&A ohne Code-Eintrag keine globale Präferenz zu', async () => {
      const { trpc } = await import('../../core/trpc.client');
      localStorage.setItem(
        'arsnova-host-scenario:v1',
        JSON.stringify({ version: 1, scenario: 'EVENT' }),
      );
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue(hostSessionGetInfo('ABC123', true));
      const fixture = createHomeFixture();
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture.detectChanges();
      await vi.waitUntil(() => {
        fixture.detectChanges();
        return fixture.nativeElement.querySelector('[data-testid="home-host-recovery"]') !== null;
      });

      expect(fixture.componentInstance.hostScenario.preference()).toBeNull();
      const recovery = fixture.nativeElement.querySelector(
        '[data-testid="home-host-recovery"]',
      ) as HTMLAnchorElement;
      recovery.click();

      expect(fixture.componentInstance.hostScenario.getForSession('ABC123')).toBeNull();
      expect(trpc.session.create.mutate).not.toHaveBeenCalled();
      expect(matDialogMock.open).not.toHaveBeenCalled();
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it.each([false, true])(
      'hält einen bestehenden Host-Code beim Karten-Resume neutral (Lookup-Fehler: %s)',
      async (lookupFails) => {
        const { trpc } = await import('../../core/trpc.client');
        localStorage.setItem(
          'arsnova-host-scenario:v1',
          JSON.stringify({ version: 1, scenario: 'EVENT' }),
        );
        restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfoForReconnect.query));
        if (lookupFails) {
          vi.mocked(trpc.session.getInfoForReconnect.query).mockRejectedValueOnce(
            new Error('offline'),
          );
        }
        setHostToken('TEST01', 'host-token');
        const component = createHomeComponent();
        component.sessionCode.set('TEST01');
        const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

        await component.openHeroHostTab('quiz');

        expect(navigate).toHaveBeenCalledWith(['session', 'TEST01', 'host'], {
          queryParams: { tab: 'quiz' },
        });
        expect(component.hostScenario.getForSession('TEST01')).toBeNull();
        expect(trpc.session.create.mutate).not.toHaveBeenCalled();
      },
    );

    it('startet über die Event-Tempoaktion Blitzlicht statt eine frühere Q&A-Session zu öffnen', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.getInfoForReconnect.query).mockResolvedValueOnce({
        ...hostSessionGetInfo('TEST01', true),
        channels: {
          quiz: { enabled: false },
          qa: { title: null, moderationMode: false, enabled: true, open: true, state: 'OPEN' },
          quickFeedback: { enabled: false, open: false },
        },
      });
      setHostToken('TEST01', 'host-token');
      const fixture = createHomeFixture();
      fixture.componentInstance.sessionCode.set('TEST01');
      fixture.componentInstance.hostScenario.selectScenario('EVENT');
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture.detectChanges();
      const action = fixture.nativeElement.querySelector(
        '#host-quick-feedback .home-feedback-chip[aria-label="Tempo"]',
      ) as HTMLButtonElement;

      action.click();
      await vi.waitFor(() =>
        expect(navigate).toHaveBeenCalledWith(
          '/session/HERO01/host?tab=quickFeedback&feedbackType=TEMPO',
        ),
      );

      expect(trpc.session.create.mutate).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ type: 'QUIZ', quickFeedbackEnabled: true }),
      );
      expect(trpc.quickFeedback.create.mutate).not.toHaveBeenCalled();
      expect(fixture.componentInstance.hostScenario.getForSession('TEST01')).toBeNull();
      expect(fixture.componentInstance.hostScenario.getForSession('HERO01')).toBe('EVENT');
    });

    it('verwendet QUICK beim direkten Formatstart ohne die Präferenz automatisch zu setzen', async () => {
      const component = createHomeComponent();
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      await component.startSessionBoundQuickFeedback('TEMPO');

      expect(component.hostScenario.getForSession('HERO01')).toBe('QUICK');
      expect(component.hostScenario.preference()).toBeNull();
    });

    it('erfasst das Szenario vor dem asynchronen Q&A-Start und überträgt es nur lokal', async () => {
      const { trpc } = await import('../../core/trpc.client');
      const component = createHomeComponent();
      const service = component.hostScenario;
      service.selectScenario('CLASSROOM');
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      const start = component.openHeroHostTab('qa');
      service.selectScenario('EVENT');
      await start;

      expect(service.getForSession('HERO01')).toBe('CLASSROOM');
      expect(service.preference()).toBe('EVENT');
      expect(trpc.session.create.mutate).toHaveBeenCalledWith(
        expect.not.objectContaining({ scenario: expect.anything() }),
      );
    });

    it('startet über die Q&A-Karte nur die Fragenwand ohne Blitzlicht-Folgeauftrag', async () => {
      const { trpc } = await import('../../core/trpc.client');
      const fixture = createHomeFixture();
      fixture.componentInstance.hostScenario.selectScenario('EVENT');
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('[data-testid="home-live-qa-create"]')?.textContent).toContain(
        'Fragen sammeln',
      );
      expect(
        root
          .querySelector('[data-testid="home-live-qa-create"]')
          ?.classList.contains('mat-mdc-unelevated-button'),
      ).toBe(true);
      expect(root.querySelector('.home-card--live')?.textContent).toContain(
        'Publikumsfragen für deine Veranstaltung',
      );
      expect(root.querySelector('[data-testid="home-event-feedback"]')).toBeNull();
      expect(
        root.querySelector('#host-quick-feedback .home-feedback-chip[aria-label="Tempo"]'),
      ).not.toBeNull();
      expect(root.querySelector('[data-testid="home-event-both"]')).toBeNull();
      const start = vi.spyOn(fixture.componentInstance, 'openHeroHostTab');
      root.querySelector<HTMLButtonElement>('[data-testid="home-live-qa-create"]')!.click();
      await start.mock.results[0]!.value;

      expect(trpc.session.create.mutate).toHaveBeenCalledTimes(1);
      expect(trpc.session.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ qaEnabled: true }),
      );
      expect(trpc.session.create.mutate).toHaveBeenCalledWith(
        expect.not.objectContaining({ quickFeedbackEnabled: true }),
      );
      expect(trpc.quickFeedback.create.mutate).not.toHaveBeenCalled();
      expect(fixture.componentInstance.hostScenario.getForSession('HERO01')).toBe('EVENT');
      expect(fixture.componentInstance.hostScenario.hasQuickFeedbackAfterQa('HERO01')).toBe(false);
      expect(matDialogMock.open).toHaveBeenCalledTimes(1);
    });

    it('erhält den Q&A-Startbutton als Fokusziel während des Profildialogs und sperrt doppelte Starts', async () => {
      const { trpc } = await import('../../core/trpc.client');
      const closed = new Subject<undefined>();
      matDialogMock.open.mockImplementationOnce(() => ({ afterClosed: () => closed }));
      const fixture = createHomeFixture();
      const component = fixture.componentInstance;
      component.hostScenario.selectScenario('EVENT');
      fixture.detectChanges();
      const start = vi.spyOn(component, 'openHeroHostTab');
      const button = fixture.nativeElement.querySelector(
        '[data-testid="home-live-qa-create"]',
      ) as HTMLButtonElement;
      button.focus();
      button.click();
      fixture.detectChanges();

      expect(button.disabled).toBe(false);
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.getAttribute('aria-busy')).toBe('true');
      button.focus();
      expect(document.activeElement).toBe(button);
      button.click();
      expect(matDialogMock.open).toHaveBeenCalledTimes(1);
      expect(trpc.session.create.mutate).not.toHaveBeenCalled();

      closed.next(undefined);
      closed.complete();
      await start.mock.results[0]!.value;
      fixture.detectChanges();
      expect(button.getAttribute('aria-disabled')).not.toBe('true');
      expect(button.getAttribute('aria-busy')).toBeNull();
      expect(document.activeElement).toBe(button);
      expect(component.hostSessionStarting()).toBeNull();
      expect(trpc.session.create.mutate).not.toHaveBeenCalled();
      fixture.destroy();
    });

    it('hinterlässt nach Abbruch des Q&A-Starts keine Sessionzuordnung oder Folgeaktion', async () => {
      const { trpc } = await import('../../core/trpc.client');
      const component = createHomeComponent();
      component.hostScenario.selectScenario('EVENT');
      matDialogMock.open.mockImplementationOnce(() => ({ afterClosed: () => of(undefined) }));

      await component.openHeroHostTab('qa');

      expect(trpc.session.create.mutate).not.toHaveBeenCalled();
      expect(component.hostScenario.getForSession('HERO01')).toBeNull();
      expect(component.hostScenario.hasQuickFeedbackAfterQa('HERO01')).toBe(false);
      expect(component.hostSessionStarting()).toBeNull();
    });

    it('hält den Q&A-Start bei Fehler bedienbar und kündigt den Fehler an', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockRejectedValueOnce(
        new Error('Start fehlgeschlagen'),
      );
      const fixture = createHomeFixture();
      fixture.componentInstance.hostScenario.selectScenario('EVENT');
      fixture.detectChanges();
      const button = fixture.nativeElement.querySelector(
        '[data-testid="home-live-qa-create"]',
      ) as HTMLButtonElement;
      button.focus();

      await fixture.componentInstance.openHeroHostTab('qa');
      fixture.detectChanges();

      expect(button.disabled).toBe(false);
      expect(document.activeElement).toBe(button);
      expect(
        fixture.nativeElement.querySelector('.home-card--live [role="alert"]')?.textContent,
      ).toContain('Start fehlgeschlagen');
      expect(fixture.componentInstance.hostScenario.hasQuickFeedbackAfterQa('HERO01')).toBe(false);
    });
  });

  describe('Accessibility', () => {
    it('stiehlt dem Skip-Link beim Start nicht per Autofokus die erste Tabposition', () => {
      const sentinel = document.createElement('button');
      document.body.append(sentinel);
      sentinel.focus();
      const fixture = createHomeFixture();

      fixture.detectChanges();
      vi.advanceTimersByTime(200);

      expect(document.activeElement).toBe(sentinel);
      sentinel.remove();
    });

    it.each(['arsnova.click', 'www.arsnova.click', 'arsnova.eu'])(
      'bündelt den Einstieg beim Laden des Schulbuchprofils auf %s und erhält das Eingabefeld',
      (host) => {
        const meta = document.createElement('meta');
        meta.name = 'arsnova-instance-url';
        meta.content = 'https://' + host;
        document.head.append(meta);
        try {
          const fixture = createHomeFixture();
          const root = fixture.nativeElement as HTMLElement;
          fixture.detectChanges();
          const input = root.querySelector<HTMLInputElement>('#home-session-code-input')!;
          const submit = root.querySelector<HTMLButtonElement>('.home-cta--join')!;
          expect(submit.disabled).toBe(true);
          input.focus();
          input.value = 'AB1234';
          input.dispatchEvent(new Event('input'));
          const subtitle = 'Gib deinen Code ein oder scanne den QR-Code.';
          fixture.componentInstance.appearance.apply({
            version: 14,
            locales: ['de'],
            editorialAccess: true,
            creation: 'EDITORIAL',
            appearance: 'SCHOOLBOOK',
            branding: {
              name: 'Schule',
              logoKey: 'schule',
              primaryColor: '#006a65',
              design: {
                texts: {
                  de: {
                    title: 'Bist du bereit?',
                    subtitle,
                    welcome: 'Live mit deiner Klasse',
                    learner: {
                      joinTitle: 'Mitmachen',
                      codePrompt: 'Dein Code hat 6 Zeichen.',
                      teacherTitle: 'Für Lehrkräfte',
                      teacherHint: 'Quizlink öffnen',
                    },
                  },
                },
              },
            },
          });
          fixture.detectChanges();
          expect(document.activeElement).toBe(input);
          expect(input.value).toBe('AB1234');
          expect(input.getAttribute('aria-label')).toBe('Session-Code, 6 Zeichen');
          expect(root.querySelector('#home-join-instructions')?.textContent).toBe(subtitle);
          expect(submit.disabled).toBe(false);
          expect(root.querySelector('.home-cta--join')).toBe(submit);
          if (host === 'arsnova.eu') {
            expect(root.querySelector('.school-imprint')?.textContent).toBe(
              'Live mit deiner Klasse',
            );
            expect(root.querySelector('#participant-entry h2')?.textContent).toBe('Mitmachen');
            expect(root.querySelector('.home-code-prompt')?.textContent).toContain(
              'Dein Code hat 6 Zeichen.',
            );
            expect(submit.textContent).toContain('Los geht’s');
            expect(input.hasAttribute('aria-describedby')).toBe(false);
          } else {
            expect(
              root.querySelector('.school-imprint, #participant-entry h2, .home-code-prompt'),
            ).toBeNull();
            expect(input.getAttribute('aria-describedby')).toBe('home-join-instructions');
            expect(submit.textContent).toContain('Mitmachen');
            expect(root.textContent?.match(/Mitmachen/g)).toHaveLength(1);
            expect(submit.textContent).not.toContain('Los geht’s');
          }
        } finally {
          meta.remove();
        }
      },
    );

    it('verwendet für den Session-Code nur das native Eingabefeld als Tabstopp', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();

      const segments = fixture.nativeElement.querySelector('.home-code-segments') as HTMLElement;
      const input = segments.querySelector('.home-code-segments__input') as HTMLInputElement;

      expect(segments.hasAttribute('tabindex')).toBe(false);
      expect(input).not.toBeNull();
      const hint = fixture.nativeElement.querySelector('.home-code-prompt') as HTMLElement;
      expect(hint.tagName).toBe('P');
      expect(hint.hasAttribute('tabindex')).toBe(false);
    });

    it('fokussiert die Code-Eingabe nach Klick auf die Segmente', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector(
        '.home-code-segments__input',
      ) as HTMLInputElement;
      const focusSpy = vi.spyOn(input, 'focus');
      const segments = fixture.nativeElement.querySelector('.home-code-segments') as HTMLElement;

      segments.click();

      expect(document.activeElement).toBe(input);
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: false });
    });

    it.each(['arsnova.click', 'www.arsnova.click', 'arsnova.eu'])(
      'fokussiert das Codefeld nach Sprachwechsel auf %s erst nach Freigabe der Startseite',
      async (host) => {
        const meta = document.createElement('meta');
        meta.name = 'arsnova-instance-url';
        meta.content = 'https://' + host;
        document.head.append(meta);
        try {
          sessionStorage.setItem('arsnova-locale-reload-focus', 'home-code-enter');
          const fixture = createHomeFixture();
          const appearance = fixture.componentInstance.appearance;
          appearance.begin();
          fixture.detectChanges();
          const home = fixture.nativeElement as HTMLElement;
          const input = home.querySelector('#home-session-code-input');
          expect(input).toBeTruthy();
          await vi.advanceTimersByTimeAsync(80);
          const standard = host === 'arsnova.eu';
          expect(home.hasAttribute('data-home-ready')).toBe(standard);
          expect(document.activeElement === input).toBe(standard);
          appearance.end();
          await Promise.resolve();
          fixture.detectChanges();
          await vi.advanceTimersByTimeAsync(80);
          expect(home.hasAttribute('data-home-ready')).toBe(true);
          expect(document.activeElement).toBe(input);
        } finally {
          meta.remove();
        }
      },
    );

    it('fokussiert das Codefeld nach Locale-Reload', () => {
      const animationFrames: FrameRequestCallback[] = [];
      vi.stubGlobal(
        'requestAnimationFrame',
        vi.fn((callback: FrameRequestCallback) => {
          animationFrames.push(callback);
          return animationFrames.length;
        }),
      );
      sessionStorage.setItem('arsnova-locale-reload-focus', 'home-code-enter');
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector(
        '.home-code-segments__input',
      ) as HTMLInputElement;
      const focusSpy = vi.spyOn(input, 'focus');

      const runFrames = (): void => {
        const callbacks = animationFrames.splice(0);
        for (const cb of callbacks) cb(0);
      };
      runFrames();
      runFrames();

      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      expect(sessionStorage.getItem('arsnova-locale-reload-focus')).toBeNull();
    });

    it('fokussiert am dedizierten Join-Einstieg auf Geräten ohne groben Primärzeiger', () => {
      const sentinel = document.createElement('button');
      document.body.append(sentinel);
      sentinel.focus();
      const animationFrames: FrameRequestCallback[] = [];
      vi.stubGlobal(
        'requestAnimationFrame',
        vi.fn((callback: FrameRequestCallback) => {
          animationFrames.push(callback);
          return animationFrames.length;
        }),
      );
      vi.stubGlobal('cancelAnimationFrame', vi.fn());
      setRouteData({ focusSessionCode: true });
      const matchMedia = vi.fn().mockReturnValue({ matches: false });
      vi.stubGlobal('matchMedia', matchMedia);
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector(
        '.home-code-segments__input',
      ) as HTMLInputElement;
      const focusSpy = vi.spyOn(input, 'focus');
      const runAnimationFrame = (timestamp: number): void => {
        const callbacks = animationFrames.splice(0);
        callbacks.forEach((callback) => callback(timestamp));
      };

      runAnimationFrame(0);
      expect(document.activeElement).toBe(sentinel);
      runAnimationFrame(16);

      expect(matchMedia).toHaveBeenCalledWith('(pointer: coarse)');
      expect(document.activeElement).toBe(input);
      expect(focusSpy).toHaveBeenCalledWith({ preventScroll: false });
      sentinel.remove();
    });

    it('öffnet am dedizierten Join-Einstieg auf Mobilgeräten nicht ungefragt die Tastatur', () => {
      const sentinel = document.createElement('button');
      document.body.append(sentinel);
      sentinel.focus();
      setRouteData({ focusSessionCode: true });
      vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
      const fixture = createHomeFixture();

      fixture.detectChanges();
      vi.runOnlyPendingTimers();

      expect(document.activeElement).toBe(sentinel);
      sentinel.remove();
    });

    it('leitet den Accessible Name des Join-Buttons aus seinem sichtbaren Text ab', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();

      const button = fixture.nativeElement.querySelector('.home-cta') as HTMLButtonElement;

      expect(button.hasAttribute('aria-label')).toBe(false);
      expect(button.textContent).toContain('Los geht’s');
      expect(button.classList.contains('mat-mdc-outlined-button')).toBe(true);
      expect(button.disabled).toBe(true);
    });

    it('lässt Los geht’s nach sechs Zeichen als Tertiary-CTA aufleuchten', () => {
      const fixture = createHomeFixture();
      fixture.componentInstance.sessionCode.set('ABC123');
      fixture.detectChanges();

      const button = fixture.nativeElement.querySelector(
        '.home-cta--join',
      ) as HTMLButtonElement | null;
      expect(button?.disabled).toBe(false);
      expect(button?.classList.contains('home-cta--armed')).toBe(true);
      expect(button?.classList.contains('mat-mdc-unelevated-button')).toBe(true);
    });

    it('armt Los geht’s beim sechsten Zeichen mit Spring-Scale', () => {
      const animationFrames: FrameRequestCallback[] = [];
      vi.stubGlobal(
        'requestAnimationFrame',
        vi.fn((callback: FrameRequestCallback) => {
          animationFrames.push(callback);
          return animationFrames.length;
        }),
      );
      const fixture = createHomeFixture();
      fixture.componentInstance.onSessionCodeInput({
        target: { value: 'ABC12' },
      } as unknown as Event);
      fixture.detectChanges();
      expect(fixture.componentInstance.ctaReady()).toBe(false);
      expect(
        (fixture.nativeElement.querySelector('.home-cta--join') as HTMLButtonElement).disabled,
      ).toBe(true);

      fixture.componentInstance.onSessionCodeInput({
        target: { value: 'ABC123' },
      } as unknown as Event);
      for (const frame of animationFrames) {
        frame(0);
      }
      fixture.detectChanges();

      const button = fixture.nativeElement.querySelector(
        '.home-cta--join',
      ) as HTMLButtonElement | null;
      expect(button?.disabled).toBe(false);
      expect(button?.classList.contains('home-cta--armed')).toBe(true);
      expect(button?.classList.contains('home-cta--ready')).toBe(true);
      expect(fixture.componentInstance.ctaReady()).toBe(true);
    });

    it('stellt Rollen und Aufgaben als hierarchische Überschriften bereit', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();

      const hero = fixture.nativeElement.querySelector('h1.home-hero') as HTMLHeadingElement;
      const levelTwoTitles = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLHeadingElement>('h2'),
      ).map((heading) => heading.textContent?.replace(/\s+/g, ' ').trim());
      const taskTitles = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLHeadingElement>(
          'h3.home-card__title',
        ),
      ).map((heading) => heading.textContent?.replace(/\s+/g, ' ').trim());

      expect(hero).not.toBeNull();
      expect(hero.textContent).toMatch(/Quiz/);
      expect(hero.querySelector('.home-hero-divider')).not.toBeNull();
      expect(levelTwoTitles).toEqual(
        expect.arrayContaining(['Session beitreten', 'Session starten']),
      );
      expect(taskTitles).toEqual(['Quiz', 'Q&A', 'Blitzlicht']);
      expect(
        Array.from(
          (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
            '.home-host-stack .home-card__eyebrow',
          ),
        ).map((eyebrow) => eyebrow.textContent?.replace(/\s+/g, ' ').trim()),
      ).toEqual(['Fragen ans Publikum', 'Fragen vom Publikum', 'Feedback vom Publikum']);
      expect(fixture.nativeElement.querySelectorAll('.home-card__eyebrow')).toHaveLength(4);
      expect(
        Array.from(
          (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
            '.home-card__icon-wrap .home-card__icon',
          ),
        ).map((icon) => icon.textContent?.trim()),
      ).toEqual(['meeting_room', 'quiz', 'chat_bubble', 'bolt']);
      expect(fixture.nativeElement.querySelector('.home-card mat-card-subtitle')).toBeNull();
    });

    it('blendet den Hero-Divider per CSS nur ab 600px ein', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');

      expect(scss).toMatch(/\.home-hero-divider\s*\{[^}]*display:\s*none/);
      expect(scss).toMatch(
        /@media \(min-width:\s*600px\)\s*\{[\s\S]*?\.home-hero-divider,[\s\S]*?display:\s*inline/,
      );
    });
  });

  describe('Layout und Presets', () => {
    it('zeigt keine dekorative Schritt-Pills oder Bühnen-Rotation unter dem Hero', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.home-step-trail')).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-step-chip')).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-stage-rotator')).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-hero-serious-tagline')).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-hero-usp--secondary')).toBeNull();
      expect(fixture.nativeElement.querySelector('[data-eu-hosting]')?.hidden).toBe(false);
      const uspChips = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.home-hero-usp-chip'),
      ).map((chip) => chip.textContent?.replace(/\s+/g, ' ').trim());
      expect(uspChips).toEqual(
        expect.arrayContaining([
          'Kostenlos',
          'Open Source',
          'Ohne Anmeldung',
          'In der EU gehostet',
        ]),
      );
      expect(
        Array.from(fixture.nativeElement.querySelectorAll('button')).some((button) =>
          (button as HTMLButtonElement).textContent?.includes('Code eingeben'),
        ),
      ).toBe(false);
      expect(fixture.nativeElement.querySelector('.home-code-prompt')?.textContent).toContain(
        'Code eingeben',
      );

      fixture.componentInstance.themePreset.setPreset('serious');
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.home-hero-serious-tagline')).toBeNull();
    });

    it('blendet den Hosting-Hinweis auf anderen Instanzen aus', () => {
      const meta = document.createElement('meta');
      meta.name = 'arsnova-instance-url';
      meta.content = 'https://training.example.org';
      document.head.prepend(meta);
      try {
        const fixture = createHomeFixture();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-eu-hosting]')?.hidden).toBe(true);
      } finally {
        meta.remove();
      }
    });

    it('zeigt den Teilnahme-Einstieg mit Rollenlabel und ohne Logo-Wiederholung', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();

      const joinCard = fixture.nativeElement.querySelector(
        '#participant-entry',
      ) as HTMLElement | null;
      expect(joinCard).not.toBeNull();
      expect(joinCard?.querySelector('.home-card__brand-repeat')).toBeNull();
      expect(joinCard?.querySelector('.home-card__eyebrow')?.textContent?.trim()).toBe(
        'Für Teilnehmende',
      );
      expect(joinCard?.querySelector('.home-card__title')?.textContent?.trim()).toBe(
        'Session beitreten',
      );
      expect(joinCard?.textContent).not.toContain('Dabei sein');
      expect(joinCard?.textContent).not.toContain('Session-Code');
      expect(joinCard?.querySelector('.home-code-under-label')).toBeNull();
      expect(
        joinCard?.querySelector('.home-code-segments__input')?.getAttribute('aria-label'),
      ).toBe('Session-Code, 6 Zeichen');
      expect(joinCard?.textContent).toContain('Los geht’s');
      expect(joinCard?.textContent).not.toContain('Host-Zugang wiederherstellen');
      expect(joinCard?.querySelector('a[href*="host-recovery"]')).toBeNull();
      const hostIntro = fixture.nativeElement.querySelector(
        '.home-host-intro',
      ) as HTMLElement | null;
      expect(
        fixture.nativeElement.querySelector('[data-testid="home-host-recovery-link"]'),
      ).toBeNull();
      expect(fixture.nativeElement.querySelector('a[href*="host-recovery"]')).toBeNull();
      expect(hostIntro?.textContent).not.toContain('Zugang als Host');
      expect(fixture.nativeElement.querySelector('[data-testid="home-host-recovery"]')).toBeNull();

      fixture.componentInstance.themePreset.setPreset('serious');
      fixture.detectChanges();

      expect(
        fixture.nativeElement.querySelector('#participant-entry .home-card__brand-repeat'),
      ).toBeNull();
      expect(
        fixture.nativeElement
          .querySelector('#participant-entry .home-card__title')
          ?.textContent?.trim(),
      ).toBe('Session beitreten');
    });

    it('hält den Host-Recovery-Einstieg als erste CTA-Reihe über den Live-Buttons', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue(hostSessionGetInfo('ABC123', true));
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector(
            '.home-host-session-cta-row [data-testid="home-host-recovery"]',
          ) !== null,
        { timeout: 1000, interval: 10 },
      );

      const recoveryAction = fixture.nativeElement.querySelector(
        '.home-host-session-cta-row [data-testid="home-host-recovery"]',
      ) as HTMLElement | null;
      expect(recoveryAction?.tagName).toBe('A');
      expect(recoveryAction?.getAttribute('role')).not.toBe('listitem');
      expect(
        recoveryAction?.closest('ul.home-host-session-cta-row')?.getAttribute('aria-label'),
      ).toBe('Deine Q&A-Sessions');
      expect(recoveryAction?.getAttribute('href') ?? '').toContain('session/ABC123/host');
      expect(recoveryAction?.getAttribute('href') ?? '').toContain('tab=qa');
      expect(recoveryAction?.getAttribute('href') ?? '').not.toContain('host-recovery');
      expect(recoveryAction?.querySelector('.home-choice-button__label')?.textContent?.trim()).toBe(
        'Q&A-Session ABC123',
      );
      expect(
        fixture.nativeElement.querySelector('[data-testid="home-host-recovery-link"]'),
      ).toBeNull();
      expect(
        recoveryAction
          ?.closest('.home-host-session-cta-row__item')
          ?.querySelector('.home-host-session-cta__fact')
          ?.textContent?.trim(),
      ).toContain('Zugang bis');

      expect(recoveryAction?.getAttribute('aria-describedby')).toBe(
        'home-host-session-facts-ABC123',
      );
      expect(
        fixture.nativeElement.querySelector('#home-host-session-facts-ABC123')?.textContent,
      ).toContain('Zugang bis');
      expect(recoveryAction?.querySelector('.home-host-session-cta__facts')).toBeNull();
      expect(
        recoveryAction
          ?.closest('.home-host-session-cta-row__item')
          ?.querySelector('.home-host-session-cta__facts'),
      ).not.toBeNull();

      const liveGrid = fixture.nativeElement.querySelector('.home-live-grid') as HTMLElement | null;
      expect(liveGrid?.classList.contains('home-live-grid--with-recovery')).toBe(false);
      expect(liveGrid?.querySelector('[data-testid="home-host-recovery"]')).toBeNull();

      const hostCtas = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-host-session-cta-row .home-choice-button',
        ),
      );
      expect(hostCtas).toHaveLength(1);
      expect(hostCtas[0]?.classList.contains('mat-mdc-outlined-button')).toBe(true);
      expect(
        fixture.nativeElement.querySelector('[data-testid="home-qa-session-ghost"]'),
      ).toBeNull();

      const liveButtons = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-live-grid .home-choice-button',
        ),
      );
      expect(liveButtons).toHaveLength(1);
      expect(liveButtons.every((button) => button.classList.contains('home-cta--secondary'))).toBe(
        true,
      );
      expect(
        liveButtons.map((button) =>
          button.querySelector('.home-choice-button__label')?.textContent?.trim(),
        ),
      ).toEqual(['Neue Q&A-Session']);
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('zeigt die Zugangsfrist und Offen-Frist als angehängte Fakten außerhalb des Öffnen-Buttons', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue({
        id: 'sess-abc',
        code: 'ABC123',
        type: 'QUIZ',
        status: 'ACTIVE',
        serverTime: '2026-09-18T12:00:00.000Z',
        quizName: 'Live',
        title: null,
        participantCount: 2,
        qaQuestionCount: 5,
        qaPendingQuestionCount: 5,
        expiresAt: '2026-09-20T06:07:00.000Z',
        qaClosesAt: '2026-09-20T06:07:00.000Z',
        postProcessingEndsAt: '2026-10-04T06:07:00.000Z',
        timeZone: 'Europe/Berlin',
        channels: {
          quiz: { enabled: false },
          quickFeedback: { enabled: false, open: false },
          qa: {
            title: null,
            moderationMode: false,
            enabled: true,
            open: true,
            state: 'OPEN',
            closesAt: '2026-09-20T06:07:00.000Z',
          },
        },
      });
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
              '.home-host-session-cta-row__item .home-host-session-cta__fact',
            ),
          ).some((line) => line.textContent?.trim().startsWith('Offen bis ')) === true,
        { timeout: 1000, interval: 10 },
      );

      const descriptions = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-host-session-cta-row__item .home-host-session-cta__fact',
        ),
      ).map((line) => line.textContent?.trim());
      expect(descriptions[0]).toMatch(/^Zugang bis /);
      expect(descriptions[0]).toContain('2026');
      expect(descriptions[1]).toMatch(/^Offen bis /);
      expect(descriptions[1]).toContain('2026');
      expect(descriptions[2]).toBe('5 Fragen');
      expect(descriptions[3]).toBe('In Moderation: 5');
      expect(
        fixture.nativeElement
          .querySelector('.home-host-session-cta-row [data-testid="home-host-recovery"]')
          ?.classList.contains('home-host-session-cta--open'),
      ).toBe(true);
      expect(trpc.session.getInfo.query).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'ABC123' }),
      );
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('zeigt Host-CTAs nach öffentlichem getInfo und stellt kein Token aus, wenn Pending schon geliefert wird', async () => {
      const { trpc, setHostToken: setHostTokenFromTrpc } = await import('../../core/trpc.client');
      seedHostCapability();
      setHostToken('ABC123', 'stale-host-token');
      vi.mocked(trpc.session.issueHostAccessToken.mutate).mockClear();
      vi.mocked(setHostTokenFromTrpc).mockClear();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue(
        hostSessionGetInfo('ABC123', true, { qaQuestionCount: 2, qaPendingQuestionCount: 1 }),
      );

      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector(
            '.home-host-session-cta-row [data-testid="home-host-recovery"]',
          ) !== null,
        { timeout: 1000, interval: 10 },
      );

      expect(trpc.session.issueHostAccessToken.mutate).not.toHaveBeenCalled();
      expect(setHostTokenFromTrpc).not.toHaveBeenCalled();
      clearHostToken('ABC123');
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('ergänzt die Moderationszahl nach der sichtbaren CTA, sobald ein Host-Token ausgestellt ist', async () => {
      const { trpc, setHostToken: setHostTokenFromTrpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.mocked(trpc.session.issueHostAccessToken.mutate).mockClear();
      vi.mocked(setHostTokenFromTrpc).mockClear();
      let releaseIssue!: (value: ReturnType<typeof issuedHostAccess>) => void;
      const pendingIssue = new Promise<ReturnType<typeof issuedHostAccess>>((resolve) => {
        releaseIssue = resolve;
      });
      mockTrpcRequest(trpc.session.issueHostAccessToken.mutate).mockImplementationOnce(
        () => pendingIssue,
      );
      let getInfoCalls = 0;
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(async () => {
        getInfoCalls += 1;
        return hostSessionGetInfo('ABC123', true, {
          qaQuestionCount: 2,
          ...(getInfoCalls > 1 ? { qaPendingQuestionCount: 1 } : {}),
        });
      });

      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector(
            '.home-host-session-cta-row [data-testid="home-host-recovery"]',
          ) !== null,
        { timeout: 1000, interval: 10 },
      );
      expect(
        Array.from(
          (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
            '.home-host-session-cta-row__item .home-host-session-cta__fact',
          ),
        ).map((line) => line.textContent?.trim()),
      ).not.toContain('In Moderation: 1');

      releaseIssue(issuedHostAccess('issued-host-token'));
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () => {
          fixture.detectChanges();
          return (
            Array.from(
              (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
                '.home-host-session-cta-row__item .home-host-session-cta__fact',
              ),
            ).some((line) => line.textContent?.trim() === 'In Moderation: 1') === true
          );
        },
        { timeout: 1000, interval: 10 },
      );

      expect(trpc.session.issueHostAccessToken.mutate).toHaveBeenCalledWith({
        code: 'ABC123',
        browserCapability: 'browser-capability-abcdefghijklmnopqrstuvwxyz',
      });
      expect(setHostTokenFromTrpc).toHaveBeenCalledWith('ABC123', 'issued-host-token');
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('stellt ein frisches Host-Token aus, wenn das gespeicherte Token keine Moderationszahl liefert', async () => {
      const { trpc, setHostToken: setHostTokenFromTrpc } = await import('../../core/trpc.client');
      seedHostCapability();
      setHostToken('ABC123', 'stale-host-token');
      vi.mocked(trpc.session.issueHostAccessToken.mutate).mockClear();
      vi.mocked(setHostTokenFromTrpc).mockClear();
      let issued = false;
      mockTrpcRequest(trpc.session.issueHostAccessToken.mutate).mockImplementation(async () => {
        issued = true;
        return issuedHostAccess('fresh-host-token');
      });
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(async () =>
        hostSessionGetInfo('ABC123', true, {
          qaQuestionCount: 2,
          ...(issued ? { qaPendingQuestionCount: 1 } : {}),
        }),
      );

      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () => {
          fixture.detectChanges();
          return (
            Array.from(
              (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
                '.home-host-session-cta-row__item .home-host-session-cta__fact',
              ),
            ).some((line) => line.textContent?.trim() === 'In Moderation: 1') === true
          );
        },
        { timeout: 1000, interval: 10 },
      );

      expect(trpc.session.issueHostAccessToken.mutate).toHaveBeenCalledWith({
        code: 'ABC123',
        browserCapability: 'browser-capability-abcdefghijklmnopqrstuvwxyz',
      });
      expect(setHostTokenFromTrpc).toHaveBeenCalledWith('ABC123', 'fresh-host-token');
      clearHostToken('ABC123');
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('lädt mehrere Host-Sessions parallel per getInfo, bevor ein Token ausgestellt wird', async () => {
      const { trpc } = await import('../../core/trpc.client');
      storeHostBrowserCapability('AAA111', 'older-browser-capability-abcdefghijklmnopqrstuvwxyz');
      storeHostBrowserCapability('BBB222', 'newer-browser-capability-abcdefghijklmnopqrstuvwxyz');
      const callOrder: string[] = [];
      mockTrpcRequest(trpc.session.issueHostAccessToken.mutate).mockImplementation(
        async (input) => {
          callOrder.push(`issue:${input.code}`);
          return issuedHostAccess('issued-host-token', input.code);
        },
      );
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(
        async (input: { code: string }) => {
          callOrder.push(`info:${input.code}`);
          return hostSessionGetInfo(input.code, true, {
            qaQuestionCount: 1,
            qaPendingQuestionCount: 0,
          });
        },
      );

      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelectorAll(
            '.home-host-session-cta-row [data-testid="home-host-recovery"]',
          ).length === 2,
        { timeout: 1000, interval: 10 },
      );

      const infoIndexes = callOrder
        .map((entry, index) => (entry.startsWith('info:') ? index : -1))
        .filter((index) => index >= 0);
      expect(infoIndexes).toHaveLength(2);
      expect(callOrder).toEqual(expect.arrayContaining(['info:AAA111', 'info:BBB222']));
      expect(callOrder.some((entry) => entry.startsWith('issue:'))).toBe(false);
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('zeigt die sichtbare Fragenzahl, wenn keine Pending-Fragen vorliegen', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue({
        id: 'sess-abc',
        code: 'ABC123',
        type: 'QUIZ',
        status: 'ACTIVE',
        serverTime: '2026-09-18T12:00:00.000Z',
        quizName: 'Live',
        title: null,
        participantCount: 2,
        qaQuestionCount: 5,
        qaPendingQuestionCount: 0,
        expiresAt: '2026-09-20T06:07:00.000Z',
        qaClosesAt: '2026-09-20T06:07:00.000Z',
        postProcessingEndsAt: '2026-10-04T06:07:00.000Z',
        timeZone: 'Europe/Berlin',
        channels: {
          quiz: { enabled: false },
          quickFeedback: { enabled: false, open: false },
          qa: {
            title: null,
            moderationMode: false,
            enabled: true,
            open: true,
            state: 'OPEN',
            closesAt: '2026-09-20T06:07:00.000Z',
          },
        },
      });
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
              '.home-host-session-cta-row__item .home-host-session-cta__fact',
            ),
          ).some((line) => line.textContent?.trim() === '5 Fragen') === true,
        { timeout: 1000, interval: 10 },
      );

      const descriptions = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-host-session-cta-row__item .home-host-session-cta__fact',
        ),
      ).map((line) => line.textContent?.trim());
      expect(descriptions[2]).toBe('5 Fragen');
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('zeigt Forum geschlossen, wenn die Q&A-Frist vorbei ist', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue({
        id: 'sess-abc',
        code: 'ABC123',
        type: 'QUIZ',
        status: 'FINISHED',
        serverTime: '2026-09-19T12:00:00.000Z',
        quizName: 'Live',
        title: null,
        participantCount: 2,
        qaQuestionCount: 1,
        qaPendingQuestionCount: 1,
        expiresAt: '2026-09-18T12:22:30.000Z',
        qaClosesAt: '2026-09-18T12:22:30.000Z',
        postProcessingEndsAt: '2026-10-01T12:25:00.000Z',
        timeZone: 'Europe/Berlin',
        channels: {
          quiz: { enabled: false },
          quickFeedback: { enabled: false, open: false },
          qa: {
            title: null,
            moderationMode: false,
            enabled: true,
            open: false,
            state: 'DEADLINE_EXPIRED',
            closesAt: '2026-09-18T12:22:30.000Z',
          },
        },
      });
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
              '.home-host-session-cta-row__item .home-host-session-cta__fact',
            ),
          ).some((line) => line.textContent?.trim() === 'Forum geschlossen') === true,
        { timeout: 1000, interval: 10 },
      );

      const descriptions = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-host-session-cta-row__item .home-host-session-cta__fact',
        ),
      ).map((line) => line.textContent?.trim());
      expect(descriptions[0]).toMatch(/^Zugang bis /);
      expect(descriptions[1]).toBe('Forum geschlossen');
      expect(descriptions[2]).toBe('1 Frage');
      expect(descriptions[3]).toBe('In Moderation: 1');
      expect(
        fixture.nativeElement
          .querySelector('.home-host-session-cta-row [data-testid="home-host-recovery"]')
          ?.classList.contains('mat-mdc-outlined-button'),
      ).toBe(true);

      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('zeigt freigegebene Fragen und Moderationszähler gemeinsam in den Session-Details', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue(
        hostSessionGetInfo('ABC123', true, {
          qaQuestionCount: 1552,
          qaPendingQuestionCount: 1,
        }),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
              '.home-host-session-cta-row__item .home-host-session-cta__fact',
            ),
          ).some((line) => line.textContent?.trim() === 'In Moderation: 1') === true,
        { timeout: 1000, interval: 10 },
      );

      const descriptions = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-host-session-cta-row__item .home-host-session-cta__fact',
        ),
      ).map((line) => line.textContent?.trim());
      expect(descriptions).toEqual(
        expect.arrayContaining([expect.stringMatching(/1([.,])552 Fragen/), 'In Moderation: 1']),
      );

      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('hält den CTA offen, wenn die Geräteuhr voraus ist, die Serverzeit aber noch vor den Fristen liegt', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.setSystemTime(new Date('2026-10-05T00:00:00.000Z'));
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue(
        hostSessionGetInfo('ABC123', true, {
          qaClosesAt: '2026-09-20T06:07:00.000Z',
          postProcessingEndsAt: '2026-10-04T06:07:00.000Z',
        }),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector(
            '.home-host-session-cta-row [data-session-code="ABC123"].home-host-session-cta--open',
          ) !== null,
        { timeout: 1000, interval: 10 },
      );

      expect(
        fixture.nativeElement.querySelectorAll(
          '.home-host-session-cta-row [data-testid="home-host-recovery"]',
        ),
      ).toHaveLength(1);

      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('entfernt den CTA, wenn die Serverzeit die Zugangsfrist überschritten hat', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue({
        ...hostSessionGetInfo('ABC123', true, {
          postProcessingEndsAt: '2026-10-04T06:07:00.000Z',
        }),
        serverTime: '2026-10-05T00:00:00.000Z',
      });
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector('.home-host-session-cta-row') === null &&
          vi.mocked(trpc.session.getInfo.query).mock.calls.length > 0,
        { timeout: 1000, interval: 10 },
      );

      expect(
        fixture.nativeElement.querySelector(
          '.home-host-session-cta-row [data-testid="home-host-recovery"]',
        ),
      ).toBeNull();

      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('füllt die zuletzt gehostete Session nur bei offenem Forum, sonst die nächste offene', async () => {
      const { trpc } = await import('../../core/trpc.client');
      storeHostBrowserCapability('AAA111', 'older-browser-capability-abcdefghijklmnopqrstuvwxyz');
      storeHostBrowserCapability('BBB222', 'newer-browser-capability-abcdefghijklmnopqrstuvwxyz');
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(
        async (input: { code: string }) => hostSessionGetInfo(input.code, input.code === 'AAA111'),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector(
            '.home-host-session-cta-row [data-session-code="AAA111"].home-host-session-cta--open',
          ) !== null,
        { timeout: 1000, interval: 10 },
      );

      const recoveryActions = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-host-session-cta-row [data-testid="home-host-recovery"]',
        ),
      );
      expect(recoveryActions.map((action) => action.getAttribute('data-session-code'))).toEqual([
        'AAA111',
        'BBB222',
      ]);
      expect(recoveryActions[0]?.classList.contains('home-host-session-cta--open')).toBe(true);
      expect(recoveryActions[1]?.classList.contains('mat-mdc-outlined-button')).toBe(true);

      vi.mocked(trpc.session.getInfo.query).mockResolvedValue({
        id: 'sess-1',
        code: 'TEST01',
        type: 'QUIZ',
        status: 'LOBBY',
        serverTime: new Date().toISOString(),
        quizName: 'Test',
        title: null,
        participantCount: 0,
      });
    });

    it('füllt die zuletzt gehostete Session, wenn deren Forum noch offen ist', async () => {
      const { trpc } = await import('../../core/trpc.client');
      storeHostBrowserCapability('AAA111', 'older-browser-capability-abcdefghijklmnopqrstuvwxyz');
      storeHostBrowserCapability('BBB222', 'newer-browser-capability-abcdefghijklmnopqrstuvwxyz');
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(
        async (input: { code: string }) => hostSessionGetInfo(input.code, true),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector(
            '.home-host-session-cta-row [data-session-code="BBB222"].home-host-session-cta--open',
          ) !== null,
        { timeout: 1000, interval: 10 },
      );

      const recoveryActions = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-host-session-cta-row [data-testid="home-host-recovery"]',
        ),
      );
      expect(recoveryActions[0]?.getAttribute('data-session-code')).toBe('BBB222');
      expect(recoveryActions[0]?.classList.contains('home-host-session-cta--open')).toBe(true);
      expect(recoveryActions[1]?.classList.contains('mat-mdc-outlined-button')).toBe(true);

      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('ordnet offene Foren vor geschlossenen über direkte CTAs und Pulldown hinweg', async () => {
      const { trpc } = await import('../../core/trpc.client');
      storeHostBrowserCapability('ZZZ999', 'later-browser-capability-abcdefghijklmnopqrstuvwxyz');
      storeHostBrowserCapability('MMM555', 'mid-browser-capability-abcdefghijklmnopqrstuvwxyz');
      storeHostBrowserCapability('AAA111', 'closed-browser-capability-abcdefghijklmnopqrstuvwxyz');
      localStorage.removeItem('arsnova-last-hosted-session');
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(
        async (input: { code: string }) => {
          if (input.code === 'AAA111') {
            return hostSessionGetInfo(input.code, false, {
              postProcessingEndsAt: '2026-10-01T12:00:00.000Z',
            });
          }
          if (input.code === 'ZZZ999') {
            return hostSessionGetInfo(input.code, true, {
              qaClosesAt: '2026-09-20T10:00:00.000Z',
            });
          }
          return hostSessionGetInfo(input.code, true, {
            qaClosesAt: '2026-09-19T18:00:00.000Z',
          });
        },
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector('[data-testid="home-host-session-menu-trigger"]') !==
          null,
        { timeout: 1000, interval: 10 },
      );

      const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '[data-testid="home-host-session-menu-trigger"]',
      )!;
      expect(
        Array.from(
          (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
            '[data-testid="home-host-recovery"]',
          ),
        ).map((action) => action.getAttribute('data-session-code')),
      ).toEqual(['MMM555', 'ZZZ999']);
      trigger.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(
        Array.from(
          document.querySelectorAll<HTMLElement>('[data-testid="home-host-recovery-menu"]'),
        ).map((action) => action.getAttribute('data-session-code')),
      ).toEqual(['AAA111']);

      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('behält ein späteres offenes Forum in der auf acht begrenzten Pulldown-Liste', async () => {
      const { trpc } = await import('../../core/trpc.client');
      const closedCodes = [
        'AAA111',
        'BBB222',
        'CCC333',
        'DDD444',
        'EEE555',
        'FFF666',
        'GGG777',
        'HHH888',
      ];
      for (const code of closedCodes) {
        storeHostBrowserCapability(code, `${code}-browser-capability-abcdefghijklmnopqrstuvwxyz`);
      }
      storeHostBrowserCapability('ZZZ999', 'open-browser-capability-abcdefghijklmnopqrstuvwxyz');
      localStorage.removeItem('arsnova-last-hosted-session');
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(
        async (input: { code: string }) => hostSessionGetInfo(input.code, input.code === 'ZZZ999'),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector('[data-testid="home-host-session-menu-trigger"]') !==
          null,
        { timeout: 1000, interval: 10 },
      );

      const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '[data-testid="home-host-session-menu-trigger"]',
      )!;
      const directCodes = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '[data-testid="home-host-recovery"]',
        ),
      ).map((action) => action.getAttribute('data-session-code'));
      trigger.click();
      fixture.detectChanges();
      await fixture.whenStable();

      const menuCodes = Array.from(
        document.querySelectorAll<HTMLElement>('[data-testid="home-host-recovery-menu"]'),
      ).map((action) => action.getAttribute('data-session-code'));
      const codes = [...directCodes, ...menuCodes];
      expect(codes).toHaveLength(8);
      expect(codes[0]).toBe('ZZZ999');
      expect(codes).not.toContain('HHH888');

      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('zeigt mit Wiederherstellungskandidat keinen Host-CTA auf der Live-Karte', () => {
      storeHostRecoveryCandidate('XYZ789', 'candidate-capability-abcdefghijklmnopqrstuvwxyz');
      const fixture = createHomeFixture();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[data-testid="home-host-recovery"]')).toBeNull();
      expect(
        fixture.nativeElement.querySelector('[data-testid="home-host-recovery-link"]'),
      ).toBeNull();
      expect(fixture.nativeElement.querySelector('a[href*="host-recovery"]')).toBeNull();
    });

    it('reiht mehrere gespeicherte Host-Sessions, zuletzt gehostete zuerst', async () => {
      const { trpc } = await import('../../core/trpc.client');
      storeHostBrowserCapability('AAA111', 'older-browser-capability-abcdefghijklmnopqrstuvwxyz');
      storeHostBrowserCapability('BBB222', 'newer-browser-capability-abcdefghijklmnopqrstuvwxyz');
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(
        async (input: { code: string }) => hostSessionGetInfo(input.code, true),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelectorAll(
            '.home-host-session-cta-row [data-testid="home-host-recovery"]',
          ).length === 2,
        { timeout: 1000, interval: 10 },
      );

      const recoveryActions = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-host-session-cta-row [data-testid="home-host-recovery"]',
        ),
      );
      expect(recoveryActions).toHaveLength(2);
      expect(recoveryActions[0]?.getAttribute('data-session-code')).toBe('BBB222');
      expect(recoveryActions[1]?.getAttribute('data-session-code')).toBe('AAA111');
      expect(
        fixture.nativeElement.querySelector('[data-testid="home-host-session-menu-trigger"]'),
      ).toBeNull();
      expect(recoveryActions[0]?.getAttribute('href') ?? '').toContain('session/BBB222/host');
      expect(recoveryActions[0]?.getAttribute('href') ?? '').toContain('tab=qa');
      expect(
        recoveryActions[0]?.querySelector('.home-choice-button__label')?.textContent?.trim(),
      ).toBe('Q&A-Session BBB222');
      expect(
        fixture.nativeElement.querySelector('[data-testid="home-host-recovery-link"]'),
      ).toBeNull();
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('zeigt unabhängig vom Forenstatus höchstens zwei CTAs direkt und den Rest im Pulldown', async () => {
      const { trpc } = await import('../../core/trpc.client');
      for (const code of ['AAA111', 'BBB222', 'CCC333']) {
        storeHostBrowserCapability(code, `${code}-browser-capability-abcdefghijklmnopqrstuvwxyz`);
      }
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(
        async (input: { code: string }) => hostSessionGetInfo(input.code, input.code === 'AAA111'),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector('[data-testid="home-host-session-menu-trigger"]') !==
          null,
        { timeout: 1000, interval: 10 },
      );

      const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '[data-testid="home-host-session-menu-trigger"]',
      )!;
      const directCodes = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-host-session-cta-row [data-testid="home-host-recovery"]',
        ),
      ).map((action) => action.getAttribute('data-session-code'));

      expect(trigger.textContent).toContain('Deine Q&A-Sessions');
      expect(trigger.textContent).toContain('(1)');
      expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
      expect(directCodes).toEqual(['AAA111', 'BBB222']);
      expect(
        Array.from(
          trigger.closest('.home-host-session-cta-row')?.children ?? [],
          (item) =>
            item.querySelector<HTMLElement>(
              '[data-testid="home-host-recovery"], [data-testid="home-host-session-menu-trigger"]',
            )?.dataset['testid'],
        ),
      ).toEqual(['home-host-recovery', 'home-host-recovery', 'home-host-session-menu-trigger']);

      trigger.click();
      fixture.detectChanges();
      await fixture.whenStable();

      const menuCodes = Array.from(
        document.querySelectorAll<HTMLElement>('[data-testid="home-host-recovery-menu"]'),
      ).map((action) => action.getAttribute('data-session-code'));
      expect(menuCodes).toEqual(['CCC333']);
      expect(
        document.querySelectorAll('[data-testid="home-host-session-menu-remove"]'),
      ).toHaveLength(1);
      const closedMenuAction = document.querySelector<HTMLElement>(
        '[data-testid="home-host-recovery-menu"][data-session-code="CCC333"]',
      );
      expect(closedMenuAction?.textContent).toContain('Forum geschlossen');
      expect(closedMenuAction?.querySelector('.home-host-session-cta__dot')).toBeNull();
      expect(document.querySelector('.cdk-overlay-container [role="menu"]')).not.toBeNull();

      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('schließt das Host-Session-Menü und stellt dessen Fokus vor dem Löschdialog wieder her', async () => {
      const { trpc } = await import('../../core/trpc.client');
      for (const code of ['AAA111', 'BBB222', 'CCC333']) {
        storeHostBrowserCapability(code, `${code}-browser-capability-abcdefghijklmnopqrstuvwxyz`);
      }
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(
        async (input: { code: string }) => hostSessionGetInfo(input.code, true),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector('[data-testid="home-host-session-menu-trigger"]') !==
          null,
        { timeout: 1000, interval: 10 },
      );

      const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
        '[data-testid="home-host-session-menu-trigger"]',
      )!;
      trigger.click();
      fixture.detectChanges();
      await fixture.whenStable();

      const closed = new Subject<boolean | 'alternate' | undefined>();
      let focusAtDialogOpen: Element | null = null;
      matDialogMock.open.mockImplementationOnce(() => {
        focusAtDialogOpen = document.activeElement;
        return { afterClosed: () => closed };
      });
      document
        .querySelector<HTMLButtonElement>('[data-testid="home-host-session-menu-remove"]')!
        .click();
      await vi.waitUntil(() => matDialogMock.open.mock.calls.length === 1, {
        timeout: 1000,
        interval: 10,
      });

      expect(focusAtDialogOpen).toBe(trigger);
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      closed.next(undefined);
      closed.complete();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(document.activeElement).toBe(trigger);

      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('zeigt alle gespeicherten Host-Sessions auch ohne last-hosted-Zeiger', async () => {
      const { trpc } = await import('../../core/trpc.client');
      storeHostBrowserCapability('AAA111', 'older-browser-capability-abcdefghijklmnopqrstuvwxyz');
      storeHostBrowserCapability('BBB222', 'newer-browser-capability-abcdefghijklmnopqrstuvwxyz');
      localStorage.removeItem('arsnova-last-hosted-session');
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(
        async (input: { code: string }) => hostSessionGetInfo(input.code, true),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelectorAll(
            '.home-host-session-cta-row [data-testid="home-host-recovery"]',
          ).length === 2,
        { timeout: 1000, interval: 10 },
      );

      const recoveryActions = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-host-session-cta-row [data-testid="home-host-recovery"]',
        ),
      );
      expect(recoveryActions.map((action) => action.getAttribute('data-session-code'))).toEqual([
        'AAA111',
        'BBB222',
      ]);
      expect(
        fixture.nativeElement.querySelector('[data-testid="home-host-recovery-link"]'),
      ).toBeNull();
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('zeigt keinen Host-CTA für Quiz oder Blitzlicht ohne eingerichtetes Q&A', async () => {
      const { trpc } = await import('../../core/trpc.client');
      storeHostBrowserCapability('QUIZ01', 'quiz-browser-capability-abcdefghijklmnopqrstuvwxyz');
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue({
        id: 'sess-quiz',
        code: 'QUIZ01',
        type: 'QUIZ',
        status: 'FINISHED',
        serverTime: '2026-09-19T12:00:00.000Z',
        quizName: 'Live',
        title: null,
        participantCount: 3,
        qaClosesAt: null,
        expiresAt: '2026-09-20T12:00:00.000Z',
        channels: {
          quiz: { enabled: true },
          qa: {
            title: null,
            moderationMode: false,
            enabled: false,
            open: false,
            state: 'DISABLED' as const,
          },
          quickFeedback: { enabled: false, open: false },
        },
      });
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.home-host-session-cta-row')).toBeNull();
      expect(
        fixture.nativeElement.querySelector(
          '.home-live-grid > button + p[data-testid="home-qa-session-ghost"]',
        )?.textContent,
      ).toContain('Direktzugänge erscheinen hier');
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('bietet neben jedem Host-CTA eine Lösch-Aktion mit Sessionende als Hauptoption', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue(
        hostSessionGetInfo('ABC123', true, { qaQuestionCount: 4, qaPendingQuestionCount: 4 }),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () =>
          fixture.nativeElement.querySelector(
            '[data-testid="home-host-session-remove"][data-session-code="ABC123"]',
          ) !== null,
        { timeout: 1000, interval: 10 },
      );

      const remove = fixture.nativeElement.querySelector(
        '[data-testid="home-host-session-remove"][data-session-code="ABC123"]',
      ) as HTMLButtonElement;
      expect(remove.getAttribute('aria-label')).toBe('Q&A-Session ABC123 löschen');
      expect(remove.querySelector('mat-icon')?.textContent?.trim()).toBe('delete');

      const item = fixture.componentInstance.hostSessionCtas()[0];
      expect(item?.code).toBe('ABC123');
      matDialogMock.open.mockImplementationOnce(() => ({
        afterClosed: () => of(true),
      }));
      await fixture.componentInstance.removeHostSessionCta(item);

      expect(matDialogMock.open).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          restoreFocus: false,
          data: expect.objectContaining({
            title: 'Q&A-Session ABC123 löschen?',
            confirmLabel: 'Session löschen',
            alternateLabel: 'Nur Schnellzugang entfernen',
            cancelLabel: 'Abbrechen',
            note: expect.stringContaining('Wiederherstellungskarte'),
            consequences: expect.arrayContaining([
              expect.stringContaining('Offen bis'),
              '4 Fragen · In Moderation: 4',
              expect.stringContaining('Zugang bis'),
            ]),
          }),
        }),
      );
      expect(trpc.session.issueHostAccessToken.mutate).toHaveBeenCalledWith({
        code: 'ABC123',
        browserCapability: 'browser-capability-abcdefghijklmnopqrstuvwxyz',
      });
      expect(trpc.session.closeQaChannel.mutate).not.toHaveBeenCalled();
      expect(trpc.session.end.mutate).toHaveBeenCalledWith({ code: 'ABC123' });
      expect(getHostBrowserCapability('ABC123')).toBeNull();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.home-host-session-cta-row')).toBeNull();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(document.activeElement).toBe(
        fixture.nativeElement.querySelector('[data-testid="home-live-qa-create"]'),
      );
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('behält beim Entfernen des Schnellzugangs die Lauf-ID und öffnet den zugehörigen Bericht', async () => {
      TestBed.overrideProvider(LOCALE_ID, { useValue: 'de' });
      const { trpc } = await import('../../core/trpc.client');
      const { ClosingReportDialogComponent } =
        await import('../session/closing-report-actions.component');
      const quizRunId = '91000000-0000-4000-8000-000000000001';
      const closingReport = {
        quizRunId,
        sessionId: quizRunId,
        sessionCode: 'ABC123',
        quizName: 'Live',
        finishedAt: finishedHostSession().endedAt,
        participantCount: 1,
        teamMode: false,
        questionProgressAvailable: true,
        totalQuestionCount: 1,
        conductedQuestionCount: 1,
        skippedQuestionCount: 0,
        questions: [],
        enableLearningDebrief: true,
        origin: 'PUBLISHER' as const,
        publisher: { name: 'Schule', domain: 'schule.test' },
      };
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue({
        ...hostSessionGetInfo('ABC123', true),
        quizRunId,
      });
      mockTrpcRequest(trpc.session.end.mutate).mockResolvedValueOnce({
        ...finishedHostSession(),
        closingReport,
      });
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      await vi.waitUntil(() => fixture.componentInstance.hostSessionCtas().length > 0);
      const item = fixture.componentInstance.hostSessionCtas()[0]!;
      expect(item.quizRunId).toBe(quizRunId);
      matDialogMock.open.mockImplementationOnce(() => ({ afterClosed: () => of(true) }));
      await fixture.componentInstance.removeHostSessionCta(item);
      expect(trpc.session.end.mutate).toHaveBeenCalledWith({
        code: 'ABC123',
        quizRunId,
        closingPdfLocale: 'de',
      });
      expect(matDialogMock.open).toHaveBeenCalledWith(
        ClosingReportDialogComponent,
        expect.objectContaining({ data: closingReport }),
      );
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('blockiert parallele Host-CTA-Löschungen bis session.end abgeschlossen ist', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      storeHostBrowserCapability('XYZ789', 'other-browser-capability-abcdefghijklmnopqrstuvwxyz');
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation((input: { code: string }) =>
        Promise.resolve(hostSessionGetInfo(input.code, true, { qaQuestionCount: 1 })),
      );
      let releaseEnd!: (value: ReturnType<typeof finishedHostSession>) => void;
      const pendingEnd = new Promise<ReturnType<typeof finishedHostSession>>((resolve) => {
        releaseEnd = resolve;
      });
      mockTrpcRequest(trpc.session.end.mutate).mockImplementationOnce(() => pendingEnd);
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(() => fixture.componentInstance.hostSessionCtas().length >= 1, {
        timeout: 1000,
        interval: 10,
      });

      matDialogMock.open.mockImplementation(() => ({
        afterClosed: () => of(true),
      }));
      const first = fixture.componentInstance.hostSessionCtas()[0];
      const pendingRemove = fixture.componentInstance.removeHostSessionCta(first);
      await Promise.resolve();
      expect(fixture.componentInstance.hostSessionCtaBusy()).toBe(true);
      await fixture.componentInstance.removeHostSessionCta({
        ...first,
        code: first.code === 'ABC123' ? 'XYZ789' : 'ABC123',
      });
      expect(trpc.session.end.mutate).toHaveBeenCalledTimes(1);
      releaseEnd(finishedHostSession());
      await pendingRemove;
      expect(fixture.componentInstance.hostSessionCtaBusy()).toBe(false);
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('entfernt optional nur den lokalen Host-CTA ohne session.end', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      vi.mocked(trpc.session.getInfo.query).mockResolvedValue(
        hostSessionGetInfo('ABC123', true, { qaQuestionCount: 4, qaPendingQuestionCount: 4 }),
      );
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await vi.waitUntil(
        () => fixture.componentInstance.hostSessionCtas().some((entry) => entry.code === 'ABC123'),
        { timeout: 1000, interval: 10 },
      );

      matDialogMock.open.mockImplementationOnce(() => ({
        afterClosed: () => of('alternate'),
      }));
      await fixture.componentInstance.removeHostSessionCta(
        fixture.componentInstance.hostSessionCtas()[0],
      );

      expect(trpc.session.end.mutate).not.toHaveBeenCalled();
      expect(getHostBrowserCapability('ABC123')).toBeNull();
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('stellt den Host-CTA nach Session-Löschen nicht durch eine veraltete Infosuche wieder her', async () => {
      const { trpc } = await import('../../core/trpc.client');
      seedHostCapability();
      let releaseInfo!: (value: ReturnType<typeof hostSessionGetInfo>) => void;
      const pendingInfo = new Promise<ReturnType<typeof hostSessionGetInfo>>((resolve) => {
        releaseInfo = resolve;
      });
      let infoCalls = 0;
      mockTrpcRequest(trpc.session.getInfo.query).mockImplementation(() => {
        infoCalls += 1;
        if (infoCalls === 1) {
          return pendingInfo;
        }
        return Promise.resolve(hostSessionGetInfo('ABC123', true, { qaQuestionCount: 0 }));
      });
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await Promise.resolve();

      matDialogMock.open.mockImplementationOnce(() => ({
        afterClosed: () => of(true),
      }));
      await fixture.componentInstance.removeHostSessionCta({
        code: 'ABC123',
        deadlineLabel: '5.10.2026, 11:29',
        openUntilLabel: '21.9.2026, 12:29',
        questionCount: 0,
        pendingQuestionCount: 0,
        qaOpen: true,
        openUntilMs: Date.parse('2026-09-21T10:29:00.000Z'),
        accessUntilMs: Date.parse('2026-10-05T09:29:00.000Z'),
        primary: true,
      });

      releaseInfo(hostSessionGetInfo('ABC123', true, { qaQuestionCount: 0 }));
      await Promise.resolve();
      await Promise.resolve();
      fixture.detectChanges();

      expect(getHostBrowserCapability('ABC123')).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-host-session-cta-row')).toBeNull();
      restoreDefaultSessionGetInfo(vi.mocked(trpc.session.getInfo.query));
    });

    it('überlässt den Preset-Wechsel der globalen Toolbar', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.home-hero-preset-mobile')).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-hero-preset-toggle')).toBeNull();
    });

    it('hält den mobilen Hero kompakt und die Titeltypografie lesbar', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');

      expect(scss).toMatch(
        /@media \(max-width:\s*599px\)\s*\{[\s\S]*?\.home-hero\s*\{[^}]*font:\s*var\(--mat-sys-title-large\)/,
      );
      expect(scss).toMatch(
        /@media \(min-width:\s*600px\)\s*\{[\s\S]*?\.home-hero\s*\{[^}]*font:\s*var\(--mat-sys-display-medium\)/,
      );
      // Bei 443 × 783 px stehen nach dem Seitenabstand 411 px für die Kanalwahl bereit.
      expect(scss).toMatch(
        /\.home-hero:lang\(fr\)\s*\{[^}]*font-size:\s*clamp\(1\.25rem, 4\.5vw, 1\.375rem\)/,
      );
      expect(scss).toMatch(
        /@container \(22rem <= width < 27rem\)\s*\{\s*\.home-scenario__option:not\(:lang\(de\)\)\s*\{[^}]*padding-inline:\s*1rem/,
      );
      expect(scss).not.toContain('.home-hero-preset-toggle');
    });

    it('hält den Teilnahme-CTA auf Desktop und im Smartphone-Landscape kompakt', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');
      const responsiveJoin = scss.slice(
        scss.indexOf('@media (min-width: 600px) {\n  .home-join-row'),
        scss.indexOf('.home-recent-panel'),
      );

      expect(responsiveJoin).toMatch(
        /\.home-join-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\) auto/,
      );
      expect(responsiveJoin).toMatch(
        /\.home-cta--join\s*\{[^}]*width:\s*auto[^}]*min-width:\s*8rem[^}]*min-height:\s*2\.75rem/,
      );
      expect(responsiveJoin).not.toContain('min-height: 100%');
    });

    it('trennt Teilnahme und Veranstalten mit einer zurückhaltenden, luftig gesetzten Linie', async () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('.home-role-divider')).not.toBeNull();

      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');
      const dividerRule = scss.slice(
        scss.indexOf('.home-role-divider {'),
        scss.indexOf('.home-host-intro {'),
      );

      expect(dividerRule).toMatch(/margin:\s*0 auto/);
      expect(dividerRule).toMatch(/width:\s*min\(72%,\s*26rem\)/);
      expect(dividerRule).toMatch(
        /border-block-start:\s*1px solid[\s\S]*?color-mix\(in srgb,\s*var\(--mat-sys-outline\) 70%,\s*var\(--mat-sys-primary\)\)/,
      );
    });

    it('zentriert die Karten und begrenzt die Kanalaktionen auf eine schmale Spalte', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');
      const layout = scss.slice(0, scss.indexOf(':host-context(html.preset-playful)'));
      const desktopLayoutStart = layout.indexOf('@media (min-width: 1200px)');
      const compactLayout = layout.slice(0, desktopLayoutStart);
      const desktopLayout = layout.slice(desktopLayoutStart);

      expect(desktopLayoutStart).toBeGreaterThan(-1);
      expect(compactLayout).toMatch(
        /:host\.route-home \.l-page:first-child\s*\{[^}]*max-width:\s*40rem/,
      );
      expect(layout).toMatch(/\.home-main\s*\{[^}]*flex-direction:\s*column/);
      expect(compactLayout).toContain('padding-block-start: var(--home-extra-space)');
      expect(compactLayout).toContain('gap: calc(0.75rem + var(--home-extra-space))');
      expect(compactLayout).toMatch(
        /\.home-host-chooser\s*\{[^}]*gap:\s*0\.875rem[^}]*width:\s*min\(100%,\s*40rem\)/,
      );
      expect(compactLayout).toMatch(
        /@media \(min-width: 600px\) and \(min-height: 600px\)\s*\{\s*\.home-scenario\s*\{[^}]*position:\s*sticky/,
      );
      expect(compactLayout).toMatch(
        /\.home-host-stack\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/,
      );
      expect(compactLayout).toMatch(
        /\.home-product-video,\s*\.home-host-stack > \.home-card\s*\{[^}]*scroll-margin-top:\s*calc\([^)]*6\.5rem/,
      );
      expect(layout).toMatch(
        /@media \(min-width:\s*840px\)[\s\S]*?\.home-product-video,\s*\.home-host-stack > \.home-card\s*\{[^}]*scroll-margin-top:\s*calc\([^)]*8rem/,
      );
      expect(desktopLayout).toMatch(
        /:host\.route-home \.l-page:first-child\s*\{[^}]*max-width:\s*var\(--app-toolbar-max-width\)[^}]*padding-inline:\s*0/,
      );
      expect(desktopLayout).toMatch(
        /:host\.route-home \.l-page:first-child\s*\{[^}]*margin-top:\s*0;/,
      );
      expect(desktopLayout).toMatch(
        /\.home-hero-band\s*\{[^}]*margin-block:\s*calc\([^}]*var\(--home-section-gap\)[^}]*padding:\s*0\.75rem 1rem 0\.9rem/,
      );
      expect(desktopLayout).not.toMatch(
        /\.home-host-stack\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
      );
      expect(compactLayout).toMatch(
        /\.home-host-stack\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/,
      );
      expect(desktopLayout).toMatch(
        /\.home-main\s*\{[^}]*--home-host-card-bleed:\s*1\.5rem[^}]*--home-host-card-pad:\s*calc\(1rem \+ \(var\(--home-host-card-bleed\) \/ 2\)\)/,
      );
      expect(desktopLayout).not.toMatch(/width:\s*min\(72rem,\s*calc\(100vw - 4rem\)\)/);
      expect(desktopLayout).toMatch(
        /\.home-card--create \.home-card__header,[\s\S]*?padding-top:\s*var\(--home-host-card-pad\)[^}]*padding-inline:\s*var\(--home-host-card-pad\)/,
      );
      expect(desktopLayout).toMatch(
        /\.home-card#participant-entry \.home-card__content,[\s\S]*?\.home-card--feedback \.home-card__content\s*\{[^}]*padding-bottom:\s*var\(--home-host-card-pad\)/,
      );
      expect(compactLayout).toMatch(
        /\.home-card\s*\{[^}]*width:\s*min\(100%,\s*36rem\)[^}]*margin-inline:\s*auto/,
      );
      expect(compactLayout).toMatch(/\.home-host-stack > \.home-card\s*\{[^}]*max-width:\s*25rem/);
      expect(desktopLayout).toMatch(/\.home-main\s*\{[^}]*gap:\s*clamp\([^)]*svh[^)]*\)/);
      expect(layout).not.toMatch(
        /\.home-main\s*\{[^}]*grid-template-columns:\s*repeat|\.home-main\s*\{[^}]*grid-template-columns:\s*minmax/,
      );
    });

    it('ordnet Kartenaktionen passend zur verfügbaren Kartenbreite an', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');
      const desktopLayout = scss.slice(
        scss.indexOf('@media (min-width: 1200px)'),
        scss.indexOf('.home-cta--ready'),
      );

      expect(scss).toMatch(
        /\.home-choice-button,\s*\.home-feedback-chip,\s*\.home-qa-session-ghost,\s*\.home-host-session-cta-row__item\s*\{[^}]*max-width:\s*16rem[^}]*margin-inline:\s*auto/,
      );
      expect(scss).toMatch(
        /\.home-card__actions--stack\s*\{[^}]*flex-direction:\s*column[^}]*justify-content:\s*center/,
      );
      expect(scss).toMatch(
        /\.home-live-grid\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit, minmax\(min\(100%, 9\.5rem\), 1fr\)\)[^}]*grid-auto-rows:\s*1fr/,
      );
      expect(scss).toMatch(
        /\.home-host-session-cta-row\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit, minmax\(min\(100%, 9\.5rem\), 1fr\)\)/,
      );
      expect(scss).not.toMatch(
        /\.home-host-session-cta-row__item > \.home-choice-button\s*\{[^}]*justify-content:\s*flex-start/,
      );
      expect(scss).not.toMatch(
        /\.home-host-session-cta-row__item > \.home-choice-button\s*\{[^}]*text-align:\s*start/,
      );
      expect(scss).not.toMatch(
        /\.home-host-session-cta-row__item > \.home-choice-button \.home-choice-button__copy\s*\{[^}]*align-items:\s*flex-start/,
      );
      expect(scss).toMatch(
        /\.home-host-session-cta-row__item\.home-host-session-cta-row__menu-trigger > \.home-choice-button\s*\{[^}]*position:\s*relative[^}]*justify-content:\s*center[^}]*padding-inline:\s*2\.75rem[^}]*text-align:\s*center/,
      );
      expect(scss).toMatch(
        /\.home-host-session-cta-row__item\.home-host-session-cta-row__menu-trigger\s*> \.home-choice-button\s*\.home-choice-button__copy\s*\{[^}]*width:\s*100%[^}]*align-items:\s*center/,
      );
      expect(scss).toMatch(
        /\.home-host-session-cta-row__item\.home-host-session-cta-row__menu-trigger\s*> \.home-choice-button\s*> mat-icon\s*\{[^}]*position:\s*absolute[^}]*inset-inline-start:\s*0\.75rem/,
      );
      expect(scss).toMatch(
        /\.home-card__cta-stack,\s*\.home-live-grid\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit,/,
      );
      expect(scss).toMatch(
        /@container \(min-width: 20rem\)\s*\{\s*\.home-card__cta-stack:has\(\.home-live-last-quiz\)\s*\{[^}]*grid-template-columns:\s*repeat\(3,/,
      );
      expect(scss).toMatch(
        /\.home-feedback-chip-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)[^}]*grid-auto-rows:\s*1fr/,
      );
      expect(scss.match(/\.home-feedback-chip-grid\s*\{/g)).toHaveLength(1);
      expect(scss.match(/\.home-host-session-cta-row\s*\{/g)).toHaveLength(1);
      expect(scss).toMatch(
        /\.home-host-session-cta-row__menu-trigger\s*\{[^}]*grid-column:\s*1 \/ -1/,
      );
      expect(scss.match(/\.home-sync-entry__form\s*\{/g)).toHaveLength(1);
      expect(scss).toMatch(
        /^\.home-sync-entry__form\s*\{[^}]*flex-direction:\s*column[^}]*align-items:\s*stretch/m,
      );
      expect(desktopLayout).toMatch(
        /\.home-join-row\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*25rem\) auto[^}]*justify-content:\s*start/,
      );
      expect(desktopLayout).toMatch(
        /\.home-card--feedback \.home-card__content\s*\{[^}]*flex:\s*1 1 auto[^}]*justify-content:\s*center/,
      );
      expect(desktopLayout).toMatch(
        /\.home-card--live,\s*\.home-card--feedback,\s*\.home-card--create\s*\{[^}]*flex-direction:\s*column[^}]*height:\s*100%/,
      );
      expect(desktopLayout).toMatch(
        /\.home-card--live \.home-card__actions,\s*\.home-card--create \.home-card__actions\s*\{[^}]*flex:\s*1 1 auto[^}]*justify-content:\s*center[^}]*align-content:\s*center/,
      );
      expect(desktopLayout).toMatch(
        /\.home-card \.home-card__content,\s*\.home-card \.home-card__actions\s*\{[^}]*padding-bottom:\s*1\.25rem/,
      );
      expect(scss).not.toMatch(/\.home-scenario-feedback/);
      expect(scss).toMatch(/\.home-feedback-chip__label--wide-compact\s*\{[^}]*display:\s*none/);
      expect(desktopLayout).not.toMatch(
        /\.home-feedback-chip__label--wide-full\s*\{[^}]*display:\s*none/,
      );
    });

    it('rendert die reduzierte Blitzlicht-Auswahl und zweizeilige Host-Aktionen', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();

      const liveGrid = fixture.nativeElement.querySelector('.home-live-grid') as HTMLElement | null;
      expect(liveGrid?.classList.contains('home-live-grid--with-recovery')).toBe(false);

      const liveButtons = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-live-grid .home-choice-button',
        ),
      );
      expect(liveButtons).toHaveLength(1);
      expect(liveButtons.every((button) => button.classList.contains('home-cta'))).toBe(true);
      expect(
        liveButtons.map((button) =>
          button.querySelector('.home-choice-button__label')?.textContent?.trim(),
        ),
      ).toEqual(['Neue Q&A-Session']);
      expect(liveButtons[0]?.classList.contains('mat-tonal-button')).toBe(true);
      expect(liveButtons[0]?.classList.contains('home-live-qa')).toBe(false);
      expect(
        liveButtons.map((button) =>
          button.querySelector('.home-choice-button__description')?.textContent?.trim(),
        ),
      ).toEqual(['Fragen & Wortwolke']);
      for (const button of liveButtons) {
        expect(button.querySelector('.home-choice-button__label')).not.toBeNull();
        expect(button.querySelector('.home-choice-button__description')).not.toBeNull();
      }
      expect(fixture.nativeElement.querySelector('.home-card__description')).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-host-intro__description')).toBeNull();

      const quickFeedbackButtons = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-feedback-chip-grid .home-feedback-chip',
        ),
      );
      expect(quickFeedbackButtons.map((button) => button.getAttribute('aria-label'))).toEqual([
        'Tempo',
        'Stimmungsbild',
        'Ja · Nein · Vielleicht',
        'Sterne',
      ]);
      const compactMaybeLabel = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
        '.home-feedback-chip__label--wide-compact',
      );
      expect(compactMaybeLabel?.textContent?.trim()).toBe('Ja · Nein · ?');
      expect(compactMaybeLabel?.getAttribute('aria-hidden')).toBe('true');
      const yesNoMaybeButton = quickFeedbackButtons.find(
        (button) => button.getAttribute('aria-label') === 'Ja · Nein · Vielleicht',
      );
      expect(yesNoMaybeButton?.classList.contains('home-feedback-chip--yes-no')).toBe(true);

      const prepareButtons = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.home-card--create .home-choice-button',
        ),
      );
      expect(prepareButtons).toHaveLength(2);
      for (const button of prepareButtons) {
        expect(button.querySelector('.home-choice-button__label')).not.toBeNull();
        expect(button.querySelector('.home-choice-button__description')).not.toBeNull();
      }
    });

    it('trennt den englischen Hero-Begriff vom Namen des Blitzlicht-Features', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const homeDir = dirname(fileURLToPath(import.meta.url));
      const templatePath = join(homeDir, 'home.component.html');
      const englishCatalogPath = join(homeDir, '../../../locale/messages.en.xlf');
      const template = readFileSync(templatePath, 'utf8');
      const englishCatalog = readFileSync(englishCatalogPath, 'utf8');

      expect(template.match(/@@homeHero\.channelBlitzlicht/g)).toHaveLength(1);
      expect(template.match(/@@homeFeedbackCard\.title/g)).toHaveLength(1);
      expect(englishCatalog).toMatch(
        /id="homeHero\.channelBlitzlicht"[\s\S]*?<target>live polls<\/target>/,
      );
      expect(englishCatalog).toMatch(
        /id="homeFeedbackCard\.title"[\s\S]*?<target>Pulse Check<\/target>/,
      );
      expect(template).not.toContain('startQuickFeedback(');
    });

    it('hält Buttontexte bei mindestens M3 Body-Small und reduziert ihren Kontrast nicht', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');
      const descriptionRule = scss
        .slice(scss.indexOf('.home-choice-button__description {'))
        .split('}')[0];
      expect(scss).toMatch(
        /\.home-choice-button__label\s*\{[^}]*font:\s*var\(--mat-sys-label-large\)/,
      );
      expect(descriptionRule).toMatch(/font:\s*var\(--mat-sys-body-small\)/);
      expect(descriptionRule).toMatch(/color:\s*inherit/);
      expect(descriptionRule).not.toMatch(/opacity|color-mix/);
      expect(scss).toMatch(/\.home-host-stack\s*\{[^}]*--home-host-action-min-height:\s*4\.75rem/);
      expect(scss).toMatch(
        /\.home-choice-button\s*\{[^}]*min-height:\s*var\(--home-host-action-min-height/,
      );
      expect(scss).toMatch(
        /\.home-host-session-cta-row__item > \.home-choice-button\s*\{[\s\S]*?justify-content:\s*center[\s\S]*?--mdc-filled-button-container-shape:\s*var\(--mat-sys-corner-medium\)/,
      );
      expect(scss).not.toMatch(
        /@media \(min-width:\s*600px\)\s*\{[\s\S]*?\.home-host-session-cta-row__item > \.home-choice-button\s*\{[\s\S]*?justify-content:\s*flex-start[\s\S]*?text-align:\s*start/,
      );
      expect(scss).toMatch(
        /\.home-feedback-chip\s*\{[^}]*min-height:\s*var\(--home-host-action-min-height/,
      );
      expect(scss).toMatch(/\.home-feedback-chip__icons\s*\{[^}]*gap:\s*0\.6rem/);
      expect(scss).not.toContain('var(--mat-sys-label-small)');
      expect(scss).not.toContain('.home-library-button.mat-mdc-outlined-button');
      expect(scss).toMatch(
        /\.home-card__sync-btn\s*\{[^}]*--mat-button-text-label-text-color:\s*var\(--mat-sys-primary\)/,
      );
    });

    it('verwendet neutrale Kanalkarten und behält die Akzente für Teilnahme und Aktionen', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');
      const playful = scss.slice(scss.indexOf(':host-context(html.preset-playful)'));

      expect(playful).toMatch(
        /\.home-card--stage-main#participant-entry\s*\{[\s\S]*?var\(--mat-sys-primary-container\)[\s\S]*?var\(--mat-sys-tertiary\)/,
      );
      expect(playful).toMatch(
        /\.home-card\.home-card--stage-side\s*\{[^}]*background:\s*var\(--mat-sys-surface-container\);/,
      );
      expect(scss).not.toMatch(
        /\.home-card--(?:create|live|feedback)\.home-card--stage-side\s*\{[^}]*(?:background|card-container-color)/,
      );
      expect(scss).toMatch(
        /:host-context\(html:not\(\.preset-playful\)\) \.home-card#participant-entry\s*\{[^}]*border-top-color:\s*var\(--mat-sys-primary\)[^}]*inset 0 2px var\(--mat-sys-primary\)/,
      );
      expect(scss).toMatch(
        /\.home-card--stage-side\s*\{[^}]*--mat-card-elevated-container-color:\s*var\(--mat-sys-surface-container\);/,
      );
      expect(scss).not.toMatch(/\.home-live-last-quiz\s*\{[^}]*container-color/);
      expect(playful).toMatch(
        /\.home-card--stage-side \.mat-tonal-button\s*\{[^;]*\$violet-palette[^;]*;\s*--mat-button-tonal-label-text-color:\s*var\(--mat-sys-on-surface\)/,
      );
      for (const token of ['--app-status-healthy', '--app-rating-star']) {
        expect(scss).toContain(`color-mix(in srgb, var(${token})`);
      }
      expect(scss).toMatch(
        /\.home-code-segment--active\s*\{[^}]*border:\s*2px solid var\(--mat-sys-tertiary\)/,
      );
      expect(scss).toMatch(
        /\.home-cta--join\.home-cta--armed\s*\{[^}]*--mat-button-filled-container-color:\s*var\(--app-cta-bg\)/,
      );
      expect(scss).toMatch(
        /:host-context\(html:not\(\.preset-playful\)\)\s+\.home-card#participant-entry\s+\.home-cta--join\.home-cta--armed:not\(:disabled\)\s*\{[^}]*background-color:\s*transparent/,
      );
      expect(scss).not.toContain('.home-prepare-create.mat-tonal-button:hover');
      expect(scss).toMatch(
        /@media \(prefers-reduced-motion:\s*no-preference\)[\s\S]*\.home-cta--ready\s*\{[^}]*home-cta-arm/,
      );
      expect(scss).toMatch(/@keyframes home-cta-arm \{[\s\S]*scale\(0\.96\)[\s\S]*scale\(1\)/);
      expect(scss).toMatch(
        /@media \(prefers-reduced-motion:\s*no-preference\)[\s\S]*\.home-code-segments--shake \.home-code-segment\s*\{[^}]*home-shake/,
      );
      expect(scss).not.toMatch(
        /@media \(prefers-reduced-motion:\s*no-preference\)[\s\S]*\.home-code-segments--shake\s*\{\s*animation:/,
      );
      expect(scss).toMatch(
        /\.home-card__icon-wrap\s*\{[^}]*background:\s*transparent[^}]*color:\s*var\(--mat-sys-primary\)/,
      );
      expect(scss).not.toMatch(/\.home-host-session-cta--open\s*\{/);
      expect(scss).toMatch(
        /\.home-card\s*\{[^}]*--mat-card-elevated-container-shape:\s*var\(--mat-sys-corner-extra-large\)/,
      );
      expect(scss).toMatch(
        /\.home-card--stage-main#participant-entry\s*\{[^}]*outline:\s*1px solid/,
      );
      expect(scss).toMatch(
        /\.home-code-segment\s*\{[^}]*background:\s*var\(--mat-sys-surface-container-highest\)/,
      );
    });

    it('hält Session-Code-Zellen in beiden Presets quadratisch und volle Breite', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');
      const playful = scss.slice(scss.indexOf(':host-context(html.preset-playful)'));
      const shared = scss.slice(0, scss.indexOf(':host-context(html.preset-playful)'));
      const sharedSegment = shared.slice(shared.indexOf('.home-code-segment {'));
      const sharedSegmentRule = sharedSegment.slice(0, sharedSegment.indexOf('}'));

      expect(sharedSegmentRule).toMatch(/flex:\s*1 1 0/);
      expect(sharedSegmentRule).toMatch(/aspect-ratio:\s*1/);
      expect(sharedSegmentRule).toMatch(/border-radius:\s*var\(--mat-sys-corner-medium\)/);
      expect(shared).toMatch(/\.home-code-entry\s*\{[^}]*max-width:\s*20\.5rem/);
      expect(sharedSegmentRule).not.toMatch(/height:\s*3(\.5)?rem/);
      expect(playful).not.toMatch(/\.home-code-segment\s*\{[^}]*max-width:\s*2\.5rem/);
      expect(playful).not.toMatch(/\.home-code-segment\s*\{[^}]*width:\s*3rem/);
      expect(scss).not.toContain('home-spotlight-panel');
      expect(sharedSegmentRule).toMatch(/border:\s*2px solid var\(--mat-sys-outline\)/);
      expect(playful).not.toMatch(/\.home-code-segment\s*\{[^}]*border-color:\s*color-mix/);
    });
  });

  it('begrenzt den Fokusindikator von Ja/Nein/Vielleicht auf den sichtbaren Inhalt', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
    const scss = readFileSync(scssPath, 'utf8');

    expect(scss).toMatch(
      /\.home-feedback-chip--yes-no:focus-visible\s*\{[^}]*--mat-focus-indicator-display:\s*none/,
    );
    expect(scss).toMatch(
      /\.home-feedback-chip--yes-no:focus-visible \.home-feedback-chip__body\s*\{[^}]*width:\s*fit-content[^}]*outline:\s*2px solid var\(--mat-sys-primary\)/,
    );
    expect(scss).toMatch(
      /\.home-scenario__option\s*\{[^}]*background:\s*transparent[^}]*&\[aria-pressed='true'\]\s*\{[^}]*background:\s*transparent[^}]*box-shadow:\s*inset 0 0 0 2px var\(--mat-sys-primary\)/,
    );
    expect(scss).toMatch(
      /@media \(prefers-reduced-motion:\s*no-preference\)\s*\{[^}]*\.home-host-stack\s*\{[^}]*opacity 520ms cubic-bezier\(0\.4,\s*0,\s*0\.2,\s*1\)/,
    );
    expect(scss).not.toContain('home-scenario__option-mark');
    expect(scss).toMatch(
      /\.home-host-stack\[hidden\],\s*\.home-host-stack > \.home-card\[hidden\]\s*\{[^}]*display:\s*none !important/,
    );
    expect(scss).toMatch(
      /\.home-card__scenario-focus-target\s*\{[^}]*display:\s*inline-block[^}]*width:\s*fit-content[^}]*max-width:\s*100%/,
    );
    expect(scss).toMatch(
      /\.home-card__scenario-focus-target:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--mat-sys-primary\)/,
    );
  });

  describe('isValidSessionCode', () => {
    it('akzeptiert gültigen 6-stelligen alphanumerischen Code', () => {
      const comp = createHomeComponent();
      comp.sessionCode.set('ABC123');
      expect(comp.isValidSessionCode()).toBe(true);
    });

    it('lehnt zu kurzen Code ab', () => {
      const comp = createHomeComponent();
      comp.sessionCode.set('ABC');
      expect(comp.isValidSessionCode()).toBe(false);
    });

    it('lehnt zu langen Code ab', () => {
      const comp = createHomeComponent();
      comp.sessionCode.set('ABCDEFG');
      expect(comp.isValidSessionCode()).toBe(false);
    });

    it('lehnt Kleinbuchstaben ab', () => {
      const comp = createHomeComponent();
      comp.sessionCode.set('abc123');
      expect(comp.isValidSessionCode()).toBe(false);
    });

    it('lehnt Sonderzeichen ab', () => {
      const comp = createHomeComponent();
      comp.sessionCode.set('ABC-12');
      expect(comp.isValidSessionCode()).toBe(false);
    });

    it('lehnt leeren String ab', () => {
      const comp = createHomeComponent();
      comp.sessionCode.set('');
      expect(comp.isValidSessionCode()).toBe(false);
    });
  });

  describe('Session-Code-Segmente (Template)', () => {
    it('zeigt keinen Erfolgs-Haken bereits für einen rein formal vollständigen Code', () => {
      const fixture = createHomeFixture();
      const el = fixture.nativeElement as HTMLElement;
      fixture.detectChanges();

      fixture.componentInstance.sessionCode.set('ABC12');
      fixture.detectChanges();
      expect(el.querySelector('.home-code-segment__check')).toBeNull();

      fixture.componentInstance.sessionCode.set('ABC123');
      fixture.detectChanges();
      expect(el.querySelector('.home-code-segment__check')).toBeNull();
    });
  });

  describe('onSessionCodeInput', () => {
    it('normalisiert Eingabe zu Großbuchstaben', () => {
      const comp = createHomeComponent();
      const event = { target: { value: 'abc123' } } as unknown as Event;
      comp.onSessionCodeInput(event);
      expect(comp.sessionCode()).toBe('ABC123');
    });

    it('entfernt ungültige Zeichen', () => {
      const comp = createHomeComponent();
      const event = { target: { value: 'AB-C!1@2' } } as unknown as Event;
      comp.onSessionCodeInput(event);
      expect(comp.sessionCode()).toBe('ABC12');
    });

    it('kürzt auf maximal 6 Zeichen', () => {
      const comp = createHomeComponent();
      const event = { target: { value: 'ABCDEFGH' } } as unknown as Event;
      comp.onSessionCodeInput(event);
      expect(comp.sessionCode()).toBe('ABCDEF');
    });

    it('löscht joinError bei neuer Eingabe', () => {
      const comp = createHomeComponent();
      comp.joinError.set('Alter Fehler');
      const event = { target: { value: 'X' } } as unknown as Event;
      comp.onSessionCodeInput(event);
      expect(comp.joinError()).toBeNull();
    });
  });

  describe('joinSession', () => {
    it('setzt joinError bei ungültigem Code', async () => {
      const comp = createHomeComponent();
      comp.sessionCode.set('AB');
      await comp.joinSession();
      expect(comp.joinError()).toBeTruthy();
    });

    it('navigiert zu /join/:code bei gültigem Code', async () => {
      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      comp.sessionCode.set('TEST01');
      await comp.joinSession();

      expect(navSpy).toHaveBeenCalledWith(['join', 'TEST01']);
    });

    it('nutzt den kombinierten Resolver ohne zweiten Session-Lookup', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.quickFeedback.isActive.query).mockResolvedValueOnce({
        active: false,
        sessionStatus: 'LOBBY',
      });
      vi.mocked(trpc.session.getInfo.query).mockClear();

      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      comp.sessionCode.set('TEST01');
      await comp.joinSession();

      expect(trpc.quickFeedback.isActive.query).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionCode: 'TEST01',
          anonymousClientId: expect.any(String),
        }),
      );
      expect(trpc.session.getInfo.query).not.toHaveBeenCalled();
      expect(navSpy).toHaveBeenCalledWith(['join', 'TEST01']);
    });

    it('navigiert zur Blitzlicht-Abstimmung wenn eine aktive Runde existiert', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.quickFeedback.isActive.query).mockResolvedValueOnce({ active: true });

      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      comp.sessionCode.set('QF1234');
      await comp.joinSession();

      expect(navSpy).toHaveBeenCalledWith(['session', 'QF1234', 'vote'], {
        queryParams: { tab: 'quickFeedback' },
      });
    });

    it('öffnet bei geschlossenem Blitzlicht den normalen Session-Beitritt', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.quickFeedback.isActive.query).mockResolvedValueOnce({
        active: false,
        sessionStatus: 'ACTIVE',
        sessionType: 'QUIZ',
        qaJoinable: false,
      });

      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      comp.sessionCode.set('QF1234');
      await comp.joinSession();

      expect(navSpy).toHaveBeenCalledWith(['join', 'QF1234']);
    });

    it('öffnet ein aktives Session-Blitzlicht direkt im Session-Vote', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.quickFeedback.isActive.query).mockResolvedValueOnce({
        active: true,
        sessionStatus: 'ACTIVE',
        sessionType: 'QUIZ',
        qaJoinable: false,
      });

      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      comp.sessionCode.set('QF1234');
      await comp.joinSession();

      expect(navSpy).toHaveBeenCalledWith(['session', 'QF1234', 'vote'], {
        queryParams: { tab: 'quickFeedback' },
      });
      expect(navSpy).not.toHaveBeenCalledWith(['join', 'QF1234']);
    });

    it('speichert Code in recentSessionCodes', async () => {
      const comp = createHomeComponent();
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      comp.sessionCode.set('NEW001');
      await comp.joinSession();

      expect(comp.recentSessionCodes().some((r) => r.code === 'NEW001')).toBe(true);
    });

    it('holt nach verspätetem Wegfall von drei Sessions das Codefeld ohne Resize zurück', async () => {
      const { trpc } = await import('../../core/trpc.client');
      const viewport = Object.assign(new EventTarget(), { height: 784, scale: 1, offsetTop: 0 });
      vi.stubGlobal('visualViewport', viewport);
      vi.stubGlobal('innerHeight', 784);
      vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
      const frames: FrameRequestCallback[] = [];
      vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
        frames.push(callback),
      );
      const renderFrame = () => {
        for (const callback of frames.splice(0)) callback(performance.now());
      };
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const comp = fixture.componentInstance;
      comp.recentSessionCodes.set(
        ['OLD001', 'OLD002', 'OLD003'].map((code) => ({ code, usedAt: Date.now() })),
      );
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      const main = document.createElement('main');
      const toolbar = document.createElement('header');
      toolbar.className = 'top-toolbar';
      root.before(main);
      main.append(toolbar, root);
      try {
        const input = root.querySelector<HTMLInputElement>('#home-session-code-input')!;
        const row = root.querySelector<HTMLElement>('.home-join-row')!;
        vi.spyOn(toolbar, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 80));
        vi.spyOn(main, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 300));
        main.scrollTop = 200;
        vi.spyOn(row, 'getBoundingClientRect').mockImplementation(
          () =>
            new DOMRect(
              0,
              (root.querySelector('.home-recent-panel') ? 378 : 198) - main.scrollTop,
              310,
              110,
            ),
        );
        const resolver = vi.mocked(trpc.quickFeedback.isActiveForReconnect.query);
        for (let i = 0; i < 3; i++)
          resolver.mockResolvedValueOnce({
            active: false,
            sessionStatus: 'FINISHED',
            sessionType: 'QUIZ',
            qaJoinable: false,
          });
        const validation = (
          comp as unknown as { validateRecentSessions(): Promise<void> }
        ).validateRecentSessions();
        input.focus();
        viewport.height = 300;
        viewport.dispatchEvent(new Event('resize'));
        fixture.detectChanges();
        renderFrame();
        expect(row.getBoundingClientRect().top).toBe(178);
        await validation;
        fixture.detectChanges();
        expect(root.querySelector('.home-recent-panel')).toBeNull();
        expect(row.getBoundingClientRect().top).toBe(-2);
        renderFrame();
        expect(row.getBoundingClientRect().top).toBe(92);
        expect(document.activeElement).toBe(input);
      } finally {
        main.replaceWith(root);
      }
    });

    it('prüft abgelaufene Recent-Codes ausschließlich über den Reconnect-Resolver', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.quickFeedback.isActive.query).mockClear();
      vi.mocked(trpc.quickFeedback.isActiveForReconnect.query).mockRejectedValueOnce(
        new Error('Session nicht gefunden.'),
      );
      const comp = createHomeComponent();
      comp.recentSessionCodes.set([{ code: 'OLD999', usedAt: Date.now() }]);

      await (
        comp as unknown as {
          validateRecentSessions: () => Promise<void>;
        }
      ).validateRecentSessions();

      expect(trpc.quickFeedback.isActiveForReconnect.query).toHaveBeenCalledWith({
        sessionCode: 'OLD999',
        anonymousClientId: expect.any(String),
      });
      expect(trpc.quickFeedback.isActive.query).not.toHaveBeenCalled();
      expect(comp.recentSessionCodes()).toEqual([]);
    });

    it('behält Recent-Codes nach Quiz-FINISHED, solange Q&A joinbar ist', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.quickFeedback.isActiveForReconnect.query).mockResolvedValueOnce({
        active: false,
        sessionStatus: 'FINISHED',
        sessionType: 'QUIZ',
        qaJoinable: true,
      });
      const kept = { code: 'QAOPEN', usedAt: Date.now() };
      const comp = createHomeComponent();
      comp.recentSessionCodes.set([kept]);

      await (
        comp as unknown as {
          validateRecentSessions: () => Promise<void>;
        }
      ).validateRecentSessions();

      expect(comp.recentSessionCodes()).toEqual([kept]);
    });

    it('entfernt Recent-Codes nach Quiz-FINISHED, wenn Q&A nicht mehr joinbar ist', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.quickFeedback.isActiveForReconnect.query).mockResolvedValueOnce({
        active: false,
        sessionStatus: 'FINISHED',
        sessionType: 'QUIZ',
        qaJoinable: false,
      });
      const comp = createHomeComponent();
      comp.recentSessionCodes.set([{ code: 'QADONE', usedAt: Date.now() }]);

      await (
        comp as unknown as {
          validateRecentSessions: () => Promise<void>;
        }
      ).validateRecentSessions();

      expect(comp.recentSessionCodes()).toEqual([]);
    });

    it('verhindert doppelten Join während isJoining', async () => {
      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      comp.sessionCode.set('TEST01');
      comp.isJoining.set(true);
      await comp.joinSession();

      expect(navSpy).not.toHaveBeenCalled();
    });

    it('setzt joinError wenn getInfo Session nicht findet (Story 3.1)', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.getInfo.query).mockRejectedValueOnce(
        new Error('Session nicht gefunden.'),
      );

      const comp = createHomeComponent();
      comp.sessionCode.set('NOTFND');
      await comp.joinSession();

      expect(comp.joinError()).toBe('Session nicht gefunden.');
      expect(comp.sessionCode()).toBe('NOTFND');
    });

    it('markiert nach Lookup-Fehler den bestehenden Code fuer direkte Neueingabe', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.getInfo.query).mockRejectedValueOnce(
        new Error('Session nicht gefunden.'),
      );

      const fixture = createHomeFixture();
      fixture.detectChanges();
      const comp = fixture.componentInstance;
      const input = fixture.nativeElement.querySelector(
        '.home-code-segments__input',
      ) as HTMLInputElement;

      comp.sessionCode.set('NOTFND');
      fixture.detectChanges();

      await comp.joinSession();
      vi.runOnlyPendingTimers();
      fixture.detectChanges();

      expect(comp.joinError()).toBe('Session nicht gefunden.');
      expect(document.activeElement).toBe(input);
      expect(input.selectionStart).toBe(0);
      expect(input.selectionEnd).toBe(6);
    });
  });

  describe('startSessionBoundQuickFeedback', () => {
    it.each(QUICK_FEEDBACK_HOME_CHIPS)(
      'startet den sichtbaren $type-Chip ohne Dialog genau einmal in einer Session',
      async ({ type, label }) => {
        const { trpc } = await import('../../core/trpc.client');
        vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
          sessionId: '00000000-0000-4000-8000-000000000001',
          status: 'LOBBY',
          quizName: null,
          hostBrowserCapability: '',
          hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
          code: 'CHP123',
          hostToken: 'chip-host-token',
        });
        const fixture = createHomeFixture();
        fixture.detectChanges();
        const navSpy = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
        const startSpy = vi.spyOn(fixture.componentInstance, 'startSessionBoundQuickFeedback');
        const chip = [
          ...fixture.nativeElement.querySelectorAll('#host-quick-feedback .home-feedback-chip'),
        ].find((button) => button.getAttribute('aria-label') === label) as HTMLButtonElement;
        expect(chip).toBeTruthy();
        matDialogMock.open.mockClear();
        chip.click();
        expect(startSpy).toHaveBeenCalledExactlyOnceWith(type);
        await startSpy.mock.results[0]!.value;
        expect(trpc.session.create.mutate).toHaveBeenCalledTimes(1);
        expect(trpc.session.create.mutate).toHaveBeenCalledWith(
          expect.objectContaining({ type: 'QUIZ', quickFeedbackEnabled: true }),
        );
        expect(trpc.quickFeedback.create.mutate).not.toHaveBeenCalled();
        expect(matDialogMock.open).not.toHaveBeenCalled();
        expect(navSpy).toHaveBeenCalledTimes(1);
        expect(navSpy).toHaveBeenCalledWith(
          `/session/CHP123/host?tab=quickFeedback&feedbackType=${type}`,
        );
      },
    );

    it('startet Tempo über den Startseiten-Chip als sitzungsgebundenes Blitzlicht', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'TMP123',
        hostToken: 'tempo-host-token',
      });

      const fixture = createHomeFixture();
      fixture.detectChanges();
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      const tempoChip = fixture.nativeElement.querySelector(
        '#host-quick-feedback .home-feedback-chip[aria-label="Tempo"]',
      ) as HTMLButtonElement | null;

      expect(tempoChip).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.home-feedback-tempo-spotlight')).toBeNull();
      expect(fixture.nativeElement.textContent).not.toContain('Tempo-Blitzlicht');
      expect(fixture.nativeElement.textContent).not.toContain('Tempo starten');

      await fixture.componentInstance.startSessionBoundQuickFeedback('TEMPO');

      expect(trpc.session.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'QUIZ', quickFeedbackEnabled: true }),
      );
      expect(trpc.quickFeedback.create.mutate).not.toHaveBeenCalled();
      expect(navSpy).toHaveBeenCalledWith(
        '/session/TMP123/host?tab=quickFeedback&feedbackType=TEMPO',
      );
    });
  });

  describe('openHeroHostTab', () => {
    it('legt über Quiz eine leere Host-Session an und öffnet die Auswahl', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QZ0001',
        hostToken: 'quiz-new-token',
      });
      const comp = createHomeComponent();
      const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      await comp.openHeroHostTab('quiz');

      const created = vi.mocked(trpc.session.create.mutate).mock.calls.at(-1)?.[0] as {
        type?: string;
        qaEnabled?: boolean;
        quickFeedbackEnabled?: boolean;
      };
      expect(created).toMatchObject({ type: 'QUIZ' });
      expect(created.qaEnabled).not.toBe(true);
      expect(created.quickFeedbackEnabled).not.toBe(true);
      expect(navigateSpy).toHaveBeenCalledWith('/session/QZ0001/host?tab=quiz');
    });

    it('öffnet eine vorhandene Host-Session über Quiz mit Auswahl-Tab', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.getInfoForReconnect.query).mockResolvedValueOnce({
        id: 'sess-existing',
        code: 'TEST01',
        type: 'QUIZ',
        status: 'ACTIVE',
        serverTime: '2026-09-20T12:00:00.000Z',
        quizName: null,
        title: null,
        participantCount: 0,
        channels: {
          quiz: { enabled: false },
          qa: {
            title: null,
            moderationMode: false,
            enabled: true,
            open: true,
            state: 'OPEN' as const,
          },
          quickFeedback: { enabled: false, open: false },
        },
      });
      setHostToken('TEST01', 'host-token-test01');
      const comp = createHomeComponent();
      comp.sessionCode.set('TEST01');
      const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

      await comp.openHeroHostTab('quiz');

      expect(trpc.session.create.mutate).not.toHaveBeenCalled();
      expect(navigateSpy).toHaveBeenCalledWith(['session', 'TEST01', 'host'], {
        queryParams: { tab: 'quiz' },
      });
      clearHostToken('TEST01');
    });

    it('legt über Q&A immer eine neue Host-Session an, auch mit vorhandenem Host-Token', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QA9999',
        hostToken: 'qa-forced-token',
      });
      vi.mocked(trpc.session.getInfoForReconnect.query).mockClear();
      setHostToken('TEST01', 'host-token-test01');
      const comp = createHomeComponent();
      comp.sessionCode.set('TEST01');
      const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      await comp.openHeroHostTab('qa');

      expect(trpc.session.create.mutate).toHaveBeenCalled();
      expect(trpc.session.getInfoForReconnect.query).not.toHaveBeenCalled();
      expect(navigateSpy).toHaveBeenCalledWith('/session/QA9999/host?tab=qa&qaSetup=1');
      clearHostToken('TEST01');
    });

    it('prüft vorhandene oder kürzlich verwendete Codes über den Reconnect-Pfad', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.getInfo.query).mockClear();
      vi.mocked(trpc.session.getInfoForReconnect.query).mockClear();
      setHostToken('TEST01', 'host-token-test01');
      const comp = createHomeComponent();
      comp.sessionCode.set('TEST01');
      vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
      const snackSpy = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await comp.openHeroHostTab('quickFeedback');

      expect(trpc.session.getInfoForReconnect.query).toHaveBeenCalledWith({
        code: 'TEST01',
        anonymousClientId: expect.any(String),
      });
      expect(trpc.session.create.mutate).not.toHaveBeenCalled();
      expect(snackSpy).not.toHaveBeenCalled();
      clearHostToken('TEST01');
    });

    it('legt bei beendeter Session trotz offenem Q&A ein neues Blitzlicht an', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QF0003',
        hostToken: 'qf-finished-qa-token',
      });
      vi.mocked(trpc.session.getInfoForReconnect.query).mockResolvedValueOnce({
        id: 'sess-finished-qa',
        code: 'TEST01',
        type: 'QUIZ',
        status: 'FINISHED',
        serverTime: '2026-09-19T12:00:00.000Z',
        quizName: 'Live',
        title: null,
        participantCount: 2,
        qaClosesAt: '2026-09-20T12:00:00.000Z',
        channels: {
          quiz: { enabled: true },
          qa: {
            title: null,
            moderationMode: false,
            enabled: true,
            open: true,
            state: 'OPEN' as const,
          },
          quickFeedback: { enabled: true, open: false },
        },
      });
      setHostToken('TEST01', 'host-token-test01');
      const comp = createHomeComponent();
      comp.sessionCode.set('TEST01');
      const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      await comp.openHeroHostTab('quickFeedback', 'MOOD');

      expect(trpc.session.create.mutate).toHaveBeenCalled();
      expect(navigateSpy).toHaveBeenCalledWith(
        '/session/QF0003/host?tab=quickFeedback&feedbackType=MOOD',
      );
      clearHostToken('TEST01');
    });

    it('legt ein neues Blitzlicht an, wenn die letzte Host-Session ohne Q&A beendet ist', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QF0002',
        hostToken: 'qf-new-token',
      });
      vi.mocked(trpc.session.getInfoForReconnect.query).mockResolvedValueOnce({
        id: 'sess-finished',
        code: 'TEST01',
        type: 'QUIZ',
        status: 'FINISHED',
        serverTime: '2026-09-19T12:00:00.000Z',
        quizName: 'Live',
        title: null,
        participantCount: 2,
        qaClosesAt: null,
        channels: {
          quiz: { enabled: true },
          qa: {
            title: null,
            moderationMode: false,
            enabled: false,
            open: false,
            state: 'DISABLED' as const,
          },
          quickFeedback: { enabled: false, open: false },
        },
      });
      setHostToken('TEST01', 'host-token-test01');
      const comp = createHomeComponent();
      comp.sessionCode.set('TEST01');
      const router = TestBed.inject(Router);
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      const snackSpy = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await comp.openHeroHostTab('quickFeedback');

      expect(trpc.session.create.mutate).toHaveBeenCalled();
      expect(navigateSpy).toHaveBeenCalledWith('/session/QF0002/host?tab=quickFeedback');
      expect(snackSpy).toHaveBeenCalledWith(
        'Neue Blitzlicht-Session gestartet.',
        '',
        expect.objectContaining({ duration: 4500 }),
      );
      clearHostToken('TEST01');
    });

    it('startet eine neue Host-Session wenn nur ein Teilnehmer-Code ohne Host-Token bekannt ist', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QA0001',
        hostToken: 'qa-new-token',
      });
      const comp = createHomeComponent();
      comp.sessionCode.set('PART01');
      comp.recentSessionCodes.set([{ code: 'PART01', usedAt: Date.now() }]);
      const router = TestBed.inject(Router);
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      await comp.openHeroHostTab('qa');

      expect(trpc.session.create.mutate).toHaveBeenCalled();
      expect(navigateSpy).toHaveBeenCalledWith('/session/QA0001/host?tab=qa&qaSetup=1');
    });

    it('startet ohne vorhandenen Code eine neue Q&A-Host-Session', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QA1234',
        hostToken: 'qa-host-token',
      });

      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      await comp.openHeroHostTab('qa');

      expect(matDialogMock.open).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          data: expect.objectContaining({ setupStep: 1, setupStepCount: 2 }),
        }),
      );
      expect(trpc.session.create.mutate).toHaveBeenCalledWith({
        type: 'QUIZ',
        qaEnabled: true,
        qaTitle: 'Fragen der Teilnehmenden',
        nicknameTheme: 'KINDERGARTEN',
        allowCustomNicknames: false,
        anonymousMode: false,
        teamMode: false,
        teamCount: null,
        teamAssignment: 'AUTO',
        teamNames: [],
        preset: 'PLAYFUL',
        timeZone: expect.any(String),
      });
      expect(navigateSpy).toHaveBeenCalledWith('/session/QA1234/host?tab=qa&qaSetup=1');
      expect(comp.joinError()).toBeNull();
    });

    it('sperrt die Live-Aktionen während eine Host-Session angelegt wird', async () => {
      const { trpc } = await import('../../core/trpc.client');
      let resolveCreate!: (value: ReturnType<typeof createdHostSession>) => void;
      mockTrpcRequest(trpc.session.create.mutate).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveCreate = resolve;
          }),
      );
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      const comp = createHomeComponent();

      const firstStart = comp.openHeroHostTab('qa');
      await vi.waitUntil(() => vi.mocked(trpc.session.create.mutate).mock.calls.length === 1);

      expect(comp.hostSessionStarting()).toBe('qa');
      await comp.openHeroHostTab('quickFeedback');
      expect(trpc.session.create.mutate).toHaveBeenCalledTimes(1);

      resolveCreate(createdHostSession('QAWAIT', 'pending-token'));
      await firstStart;

      expect(comp.hostSessionStarting()).toBeNull();
    });

    it('zeigt beim gedrosselten Q&A-Schnellstart die konkrete Wartezeit', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockRejectedValueOnce({
        message: 'Zu viele Session-Erstellungen. Bitte später erneut versuchen.',
        data: { retryAfterSeconds: 23 },
      });

      const comp = createHomeComponent();

      await comp.openHeroHostTab('qa');

      expect(comp.hostSessionError()).toBe(
        'Zu viele Sessions wurden erstellt. Bitte versuche es später erneut.\n' +
          'Versuche es bitte in 23 Sekunden erneut.',
      );
      expect(comp.joinError()).toBeNull();
    });

    it('startet im seriösen Preset eine neue Q&A-Host-Session mit Oberstufen-Pseudonymen', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QA5678',
        hostToken: 'qa-host-token-2',
      });

      const comp = createHomeComponent();
      comp.themePreset.setPreset('serious');
      const router = TestBed.inject(Router);
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      await comp.openHeroHostTab('qa');

      expect(trpc.session.create.mutate).toHaveBeenCalledWith({
        type: 'QUIZ',
        qaEnabled: true,
        qaTitle: 'Fragen der Teilnehmenden',
        nicknameTheme: 'HIGH_SCHOOL',
        allowCustomNicknames: false,
        anonymousMode: false,
        teamMode: false,
        teamCount: null,
        teamAssignment: 'AUTO',
        teamNames: [],
        preset: 'SERIOUS',
        timeZone: expect.any(String),
      });
      expect(navigateSpy).toHaveBeenCalledWith('/session/QA5678/host?tab=qa&qaSetup=1');
      expect(comp.joinError()).toBeNull();
    });

    it('übernimmt den gewählten Anonymmodus in den direkten Q&A-Start', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QAANON',
        hostToken: 'qa-anonymous-token',
      });
      matDialogMock.open.mockReturnValueOnce({
        afterClosed: () =>
          of({
            identityMode: 'ANONYMOUS',
            nicknameTheme: 'MIDDLE_SCHOOL',
          }),
      } as unknown as ReturnType<(typeof matDialogMock)['open']>);
      const comp = createHomeComponent();
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      await comp.openHeroHostTab('qa');

      expect(trpc.session.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          qaEnabled: true,
          nicknameTheme: 'MIDDLE_SCHOOL',
          allowCustomNicknames: false,
          anonymousMode: true,
        }),
      );
    });

    it('übernimmt selbst gewählte Nicknames in den direkten Q&A-Start', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QACSTM',
        hostToken: 'qa-custom-token',
      });
      matDialogMock.open.mockReturnValueOnce({
        afterClosed: () =>
          of({
            identityMode: 'CUSTOM_NICKNAME',
            nicknameTheme: 'HIGH_SCHOOL',
          }),
      } as unknown as ReturnType<(typeof matDialogMock)['open']>);
      const comp = createHomeComponent();
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      await comp.openHeroHostTab('qa');

      expect(trpc.session.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          qaEnabled: true,
          nicknameTheme: 'HIGH_SCHOOL',
          allowCustomNicknames: true,
          anonymousMode: false,
        }),
      );
    });

    it('legt nach Abbruch der Teilnahmeauswahl keine Q&A-Session an', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockClear();
      matDialogMock.open.mockReturnValueOnce({
        afterClosed: () => of(undefined),
      } as ReturnType<(typeof matDialogMock)['open']>);
      const comp = createHomeComponent();
      const navigateSpy = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

      await comp.openHeroHostTab('qa');

      expect(trpc.session.create.mutate).not.toHaveBeenCalled();
      expect(navigateSpy).not.toHaveBeenCalled();
      expect(comp.joinError()).toBeNull();
    });

    it('startet ohne vorhandenen Code eine neue Blitzlicht-Host-Session', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QF1234',
        hostToken: 'qf-host-token',
      });

      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
      const snackSpy = vi.spyOn(TestBed.inject(MatSnackBar), 'open');

      await comp.openHeroHostTab('quickFeedback');

      expect(trpc.session.create.mutate).toHaveBeenCalledWith({
        type: 'QUIZ',
        quickFeedbackEnabled: true,
        nicknameTheme: 'KINDERGARTEN',
        allowCustomNicknames: false,
        anonymousMode: false,
        teamMode: false,
        teamCount: null,
        teamAssignment: 'AUTO',
        teamNames: [],
        preset: 'PLAYFUL',
        timeZone: expect.any(String),
      });
      expect(navigateSpy).toHaveBeenCalledWith('/session/QF1234/host?tab=quickFeedback');
      expect(comp.joinError()).toBeNull();
      expect(snackSpy).toHaveBeenCalledWith(
        'Neue Blitzlicht-Session gestartet.',
        '',
        expect.objectContaining({ duration: 4500 }),
      );
    });

    it('startet im seriösen Preset eine neue Blitzlicht-Host-Session mit Oberstufen-Pseudonymen', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QF5678',
        hostToken: 'qf-host-token-2',
      });

      const comp = createHomeComponent();
      comp.themePreset.setPreset('serious');
      const router = TestBed.inject(Router);
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      await comp.openHeroHostTab('quickFeedback');

      expect(trpc.session.create.mutate).toHaveBeenCalledWith({
        type: 'QUIZ',
        quickFeedbackEnabled: true,
        nicknameTheme: 'HIGH_SCHOOL',
        allowCustomNicknames: false,
        anonymousMode: false,
        teamMode: false,
        teamCount: null,
        teamAssignment: 'AUTO',
        teamNames: [],
        preset: 'SERIOUS',
        timeZone: expect.any(String),
      });
      expect(navigateSpy).toHaveBeenCalledWith('/session/QF5678/host?tab=quickFeedback');
      expect(comp.joinError()).toBeNull();
    });
  });

  describe('PWA-Homescreen-Shortcuts', () => {
    it('öffnet Q&A aus ?host=qa über denselben Host-Flow wie der Hero-Chip', async () => {
      setRouteQueryParams({ host: 'qa', homescreen: '1' });
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QA9999',
        hostToken: 'qa-shortcut-token',
      });
      const router = TestBed.inject(Router);
      vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      const fixture = createHomeFixture();
      fixture.detectChanges();
      vi.runOnlyPendingTimers();
      await vi.waitUntil(() => navigateSpy.mock.calls.length === 1, {
        timeout: 1000,
        interval: 10,
      });

      expect(trpc.session.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ qaEnabled: true }),
      );
      expect(navigateSpy).toHaveBeenCalledWith('/session/QA9999/host?tab=qa&qaSetup=1');
    });

    it('erstellt bei PWA-Shortcut eine neue Session trotz bekanntem Teilnehmer-Code ohne Host-Token', async () => {
      localStorage.setItem(
        'home-recent-sessions',
        JSON.stringify([{ code: 'PART01', usedAt: Date.now() }]),
      );
      setRouteQueryParams({ host: 'qa', homescreen: '1' });
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QA8888',
        hostToken: 'qa-shortcut-part-token',
      });
      const router = TestBed.inject(Router);
      vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      const fixture = createHomeFixture();
      fixture.detectChanges();
      vi.runOnlyPendingTimers();
      await vi.waitUntil(() => navigateSpy.mock.calls.length === 1, {
        timeout: 1000,
        interval: 10,
      });

      expect(trpc.session.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ qaEnabled: true }),
      );
      expect(navigateSpy).toHaveBeenCalledWith('/session/QA8888/host?tab=qa&qaSetup=1');
      expect(navigateSpy).not.toHaveBeenCalledWith(expect.stringContaining('PART01'));
    });

    it('startet Blitzlicht aus ?host=quickFeedback über denselben Host-Flow wie der Hero-Chip', async () => {
      setRouteQueryParams({ host: 'quickFeedback', homescreen: '1' });
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.create.mutate).mockResolvedValueOnce({
        sessionId: '00000000-0000-4000-8000-000000000001',
        status: 'LOBBY',
        quizName: null,
        hostBrowserCapability: '',
        hostRecoveryCard: { supportId: '00000000-0000-4000-8000-000000000001', recoveryCode: '' },
        code: 'QF9999',
        hostToken: 'qf-shortcut-token',
      });
      const router = TestBed.inject(Router);
      vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      const fixture = createHomeFixture();
      fixture.detectChanges();
      vi.runOnlyPendingTimers();
      await vi.waitUntil(() => navigateSpy.mock.calls.length === 1, {
        timeout: 1000,
        interval: 10,
      });

      expect(trpc.session.create.mutate).toHaveBeenCalledWith(
        expect.objectContaining({ quickFeedbackEnabled: true }),
      );
      expect(navigateSpy).toHaveBeenCalledWith('/session/QF9999/host?tab=quickFeedback');
    });

    it('startet keine Session bei unbekanntem host-Query', async () => {
      setRouteQueryParams({ host: 'quiz' });
      const { trpc } = await import('../../core/trpc.client');
      const router = TestBed.inject(Router);
      vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

      const fixture = createHomeFixture();
      fixture.detectChanges();
      vi.runOnlyPendingTimers();

      expect(trpc.session.create.mutate).not.toHaveBeenCalled();
      expect(navigateSpy).not.toHaveBeenCalled();
    });
  });

  describe('MOTD overlay', () => {
    it('unterdrückt MOTD auf Mobilgeräten beim ersten Startseiten-Besuch inklusive Reload', async () => {
      vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
      const { trpc } = await import('../../core/trpc.client');
      const fixture = createHomeFixture();

      await fixture.componentInstance['loadMotdOverlay']();
      await fixture.componentInstance['loadMotdOverlay']();

      expect(vi.mocked(trpc.motd.getCurrent.query)).not.toHaveBeenCalled();
      expect(fixture.componentInstance.motd()).toBeNull();
    });

    it.each([false, true])(
      'schützt den schmalen Einstieg vor dem Idle-Callback und nach Reload (Reload-Marker: %s)',
      async (suppressReload) => {
        const { trpc } = await import('../../core/trpc.client');
        const {
          markMotdOverlayReloadSuppress,
          MOTD_SUPPRESS_OVERLAY_AFTER_RELOAD_KEY,
          MOTD_MOBILE_FIRST_HOME_SESSION_KEY,
        } = await import('../../core/motd-storage');
        if (suppressReload) markMotdOverlayReloadSuppress();
        let width = 390;
        vi.stubGlobal('matchMedia', (query: string) => ({
          matches: query === '(max-width: 599px)' && width <= 599,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        }));
        vi.stubGlobal('requestIdleCallback', undefined);
        const first = createHomeFixture();
        first.detectChanges();
        expect(sessionStorage.getItem(MOTD_MOBILE_FIRST_HOME_SESSION_KEY)).toBe('1');
        width = 900;
        await vi.advanceTimersByTimeAsync(1700);
        expect(sessionStorage.getItem(MOTD_SUPPRESS_OVERLAY_AFTER_RELOAD_KEY)).toBeNull();
        expect(first.componentInstance.motd()).toBeNull();
        first.destroy();
        const reload = createHomeFixture();
        reload.detectChanges();
        await vi.advanceTimersByTimeAsync(1700);
        expect(reload.componentInstance.motd()).toBeNull();
        expect(trpc.motd.getCurrent.query).not.toHaveBeenCalled();
      },
    );

    it('zeigt MOTD auf Mobilgeräten nach einem späteren Besuch', async () => {
      vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: true }));
      localStorage.setItem('arsnova-motd-mobile-home-seen', '1');
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 1,
          markdown: 'Hallo',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });
      const fixture = createHomeFixture();

      await fixture.componentInstance['loadMotdOverlay']();

      expect(vi.mocked(trpc.motd.getCurrent.query)).toHaveBeenCalled();
    });

    it('unterdrückt die MOTD am dedizierten Join-Einstieg', async () => {
      setRouteData({ focusSessionCode: true });
      const { trpc } = await import('../../core/trpc.client');

      const fixture = createHomeFixture();
      fixture.detectChanges();
      vi.runOnlyPendingTimers();

      expect(vi.mocked(trpc.motd.getCurrent.query)).not.toHaveBeenCalled();
      expect(fixture.componentInstance.motd()).toBeNull();
    });

    it('überspringt MOTD und leitet bei join-Query sofort in den Onboarding-Flow um', async () => {
      setRouteQueryParams({ join: 'abc123' });
      const { trpc } = await import('../../core/trpc.client');
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      const fixture = createHomeFixture();
      fixture.detectChanges();
      vi.runOnlyPendingTimers();
      await vi.waitUntil(() => navSpy.mock.calls.length === 1, {
        timeout: 1000,
        interval: 10,
      });

      expect(navSpy).toHaveBeenCalledWith(['join', 'ABC123'], { replaceUrl: true });
      expect(vi.mocked(trpc.motd.getCurrent.query)).not.toHaveBeenCalled();
    });

    it('unterbindet bei join-Query das Onboarding für bereits beendete Sessions', async () => {
      setRouteQueryParams({ join: 'abc123' });
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.session.getInfo.query).mockResolvedValueOnce({
        id: 'sess-finished',
        code: 'ABC123',
        type: 'QUIZ',
        status: 'FINISHED',
        serverTime: new Date().toISOString(),
        quizName: 'Test',
        title: null,
        participantCount: 0,
      });
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      const fixture = createHomeFixture();
      fixture.detectChanges();
      vi.runOnlyPendingTimers();
      await vi.waitUntil(
        () =>
          navSpy.mock.calls.length === 1 &&
          fixture.componentInstance.joinErrorSessionFinished() === true,
        {
          timeout: 1000,
          interval: 10,
        },
      );
      fixture.detectChanges();

      expect(navSpy).toHaveBeenCalledWith([], {
        replaceUrl: true,
        queryParams: {},
        queryParamsHandling: '',
      });
      expect(fixture.componentInstance.joinErrorSessionFinished()).toBe(true);
      expect(fixture.componentInstance.joinError()).toBe('Diese Session wurde gelöscht.');
      expect(fixture.componentInstance.sessionCode()).toBe('ABC123');
      expect(fixture.nativeElement.textContent ?? '').not.toContain('Als Host anzeigen');
      expect(fixture.nativeElement.querySelector('.home-error-link')).toBeNull();
      expect(vi.mocked(trpc.motd.getCurrent.query)).not.toHaveBeenCalled();
    });

    it('leitet nach Quiz-FINISHED ins Q&A-Onboarding, solange der Kanal offen ist', async () => {
      setRouteQueryParams({ join: 'abc123' });
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.quickFeedback.isActive.query).mockResolvedValueOnce({
        active: false,
        sessionStatus: 'FINISHED',
        sessionType: 'QUIZ',
        qaJoinable: true,
      });
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      const fixture = createHomeFixture();
      fixture.detectChanges();
      vi.runOnlyPendingTimers();
      await vi.waitUntil(() => navSpy.mock.calls.length === 1, {
        timeout: 1000,
        interval: 10,
      });

      expect(navSpy).toHaveBeenCalledWith(['join', 'ABC123'], { replaceUrl: true });
      expect(fixture.componentInstance.joinError()).toBeNull();
    });

    it('rendert MOTD-Bilder relativ zur aktuellen Locale-Basis und hängt die contentVersion an', async () => {
      const baseEl =
        document.querySelector('base') ?? document.head.appendChild(document.createElement('base'));
      const previousBaseHref = baseEl.getAttribute('href');
      baseEl.setAttribute('href', '/de/');

      try {
        const { trpc } = await import('../../core/trpc.client');
        vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
          motd: {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            contentVersion: 7,
            markdown: '![Banner](/assets/images/AI-REVOLUTION.png)',
            endsAt: '2099-12-31T12:00:00.000Z',
          },
        });

        const fixture = createHomeFixture();
        const comp = fixture.componentInstance;

        await comp['loadMotdOverlay']();

        const safeHtml = comp.motdBodyHtml() as unknown as {
          changingThisBreaksApplicationSecurity?: string;
        } | null;
        expect(safeHtml?.changingThisBreaksApplicationSecurity).toContain(
          '/de/assets/images/AI-REVOLUTION.png?cv=7',
        );
      } finally {
        if (previousBaseHref === null) {
          baseEl.removeAttribute('href');
        } else {
          baseEl.setAttribute('href', previousBaseHref);
        }
      }
    });

    it('markiert das Puzzle-Emoji einer Feature-MOTD als dekorativ', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'c0444444-c444-4c44-8c44-c04444444444',
          contentVersion: 1,
          markdown: '### 🧩 Neu: Zuordnen. Sortieren. Kategorisieren.\n\nText.',
          endsAt: '2027-03-31T23:59:59.999Z',
        },
      });
      const fixture = createHomeFixture();

      await fixture.componentInstance['loadMotdOverlay']();

      const safeHtml = fixture.componentInstance.motdBodyHtml() as unknown as {
        changingThisBreaksApplicationSecurity?: string;
      } | null;
      expect(safeHtml?.changingThisBreaksApplicationSecurity).toContain(
        '<span aria-hidden="true">🧩</span>',
      );
    });

    it('sperrt den Hintergrund und hält den Tastaturfokus im MOTD-Dialog', () => {
      const fixture = createHomeFixture();
      fixture.componentInstance.motd.set({
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        contentVersion: 7,
        markdown: 'Meldung',
        endsAt: '2099-12-31T12:00:00.000Z',
      });
      fixture.detectChanges();

      const background = fixture.nativeElement.querySelector('.home-main') as HTMLElement;
      const dialog = fixture.nativeElement.querySelector('.home-motd-sheet') as HTMLElement;

      expect(background.hasAttribute('inert')).toBe(true);
      expect(dialog).not.toBeNull();
      expect(
        fixture.nativeElement.querySelectorAll('.cdk-focus-trap-anchor[tabindex="0"]'),
      ).toHaveLength(2);
    });

    it('rendert MOTD nicht solange der Fokus in der Toolbar liegt', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const toolbar = document.createElement('app-top-toolbar');
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.textContent = 'Seriös';
      toolbar.append(toggle);
      document.body.append(toolbar);
      toggle.focus();
      expect(document.activeElement).toBe(toggle);

      const fixture = createHomeFixture();
      await fixture.componentInstance['loadMotdOverlay']();
      fixture.detectChanges();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(fixture.componentInstance.motd()).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-motd-layer')).toBeNull();
      expect(document.activeElement).toBe(toggle);

      const outside = document.createElement('button');
      outside.type = 'button';
      outside.textContent = 'Außerhalb';
      document.body.append(outside);
      outside.focus();
      fixture.detectChanges();
      // restoreFocus-Grace (50ms) vor MOTD-Open abwarten
      await vi.advanceTimersByTimeAsync(260);
      fixture.detectChanges();

      expect(fixture.componentInstance.motd()).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.home-motd-layer')).not.toBeNull();

      toolbar.remove();
      outside.remove();
    });

    it('rendert MOTD nicht solange der Fokus auf Footer-Mehr liegt', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const footer = document.createElement('footer');
      footer.className = 'app-footer';
      const more = document.createElement('button');
      more.type = 'button';
      more.setAttribute('data-footer-focus', 'footer-more');
      more.textContent = 'Mehr';
      footer.append(more);
      document.body.append(footer);
      more.focus();
      expect(document.activeElement).toBe(more);

      const fixture = createHomeFixture();
      await fixture.componentInstance['loadMotdOverlay']();
      fixture.detectChanges();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(fixture.componentInstance.motd()).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-motd-layer')).toBeNull();
      expect(document.activeElement).toBe(more);

      const outside = document.createElement('button');
      outside.type = 'button';
      outside.textContent = 'Außerhalb';
      document.body.append(outside);
      outside.focus();
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(260);
      fixture.detectChanges();

      expect(fixture.componentInstance.motd()).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.home-motd-layer')).not.toBeNull();

      footer.remove();
      outside.remove();
    });

    it('öffnet aufgeschobenes MOTD nicht wenn Fokus nach Overlay kurz auf body und dann Footer-Mehr zurückkehrt', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const footer = document.createElement('footer');
      footer.className = 'app-footer';
      const more = document.createElement('button');
      more.type = 'button';
      more.setAttribute('data-footer-focus', 'footer-more');
      more.textContent = 'Mehr';
      footer.append(more);
      document.body.append(footer);
      more.focus();

      const fixture = createHomeFixture();
      await fixture.componentInstance['loadMotdOverlay']();
      expect(fixture.componentInstance.motd()).toBeNull();

      const overlay = document.createElement('div');
      overlay.className = 'cdk-overlay-pane';
      const menuItem = document.createElement('button');
      menuItem.type = 'button';
      menuItem.textContent = 'Impressum';
      overlay.append(menuItem);
      document.body.append(overlay);
      menuItem.focus();
      expect(fixture.componentInstance.motd()).toBeNull();

      // MatMenu-Escape: Fokus kurz auf body, dann restoreFocus auf Mehr.
      document.body.setAttribute('tabindex', '-1');
      document.body.focus();
      document.body.removeAttribute('tabindex');
      more.focus();
      await vi.advanceTimersByTimeAsync(260);
      fixture.detectChanges();

      expect(fixture.componentInstance.motd()).toBeNull();
      expect(document.activeElement).toBe(more);

      footer.remove();
      overlay.remove();
    });

    it('öffnet aufgeschobenes MOTD nicht bei Fokus im Sprachmenü-Overlay', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const toolbar = document.createElement('app-top-toolbar');
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.textContent = 'Seriös';
      toolbar.append(toggle);
      document.body.append(toolbar);
      toggle.focus();

      const fixture = createHomeFixture();
      await fixture.componentInstance['loadMotdOverlay']();
      fixture.detectChanges();
      expect(fixture.componentInstance.motd()).toBeNull();

      const overlay = document.createElement('div');
      overlay.className = 'cdk-overlay-pane';
      const menuItem = document.createElement('button');
      menuItem.type = 'button';
      menuItem.textContent = 'Deutsch';
      overlay.append(menuItem);
      document.body.append(overlay);
      menuItem.focus();
      fixture.detectChanges();
      await Promise.resolve();
      await Promise.resolve();

      expect(fixture.componentInstance.motd()).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-motd-layer')).toBeNull();
      expect(document.activeElement).toBe(menuItem);

      toolbar.remove();
      overlay.remove();
    });

    it('öffnet aufgeschobenes MOTD nicht bei Fokus im News-Archiv-Dialog', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const toolbar = document.createElement('app-top-toolbar');
      const newsBtn = document.createElement('button');
      newsBtn.type = 'button';
      newsBtn.textContent = 'News';
      toolbar.append(newsBtn);
      document.body.append(toolbar);
      newsBtn.focus();

      const fixture = createHomeFixture();
      await fixture.componentInstance['loadMotdOverlay']();
      expect(fixture.componentInstance.motd()).toBeNull();

      const overlay = document.createElement('div');
      overlay.className = 'cdk-overlay-pane mat-mdc-dialog-panel';
      const dialogClose = document.createElement('button');
      dialogClose.type = 'button';
      dialogClose.textContent = 'Schließen';
      overlay.append(dialogClose);
      document.body.append(overlay);
      dialogClose.focus();
      fixture.detectChanges();
      await Promise.resolve();
      await Promise.resolve();

      expect(fixture.componentInstance.motd()).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-motd-layer')).toBeNull();
      expect(document.activeElement).toBe(dialogClose);

      toolbar.remove();
      overlay.remove();
    });

    it.each([false, true])(
      'verwirft die Vormerkung sofort beim Archivbesuch (Speicher voll: %s)',
      async (full) => {
        const { trpc } = await import('../../core/trpc.client');
        vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
          motd: {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            contentVersion: 7,
            markdown: 'Meldung',
            endsAt: '2099-12-31T12:00:00.000Z',
          },
        });
        const toolbar = document.createElement('app-top-toolbar');
        const news = document.createElement('button');
        const next = document.createElement('button');
        toolbar.append(news);
        document.body.append(toolbar, next);
        try {
          news.focus();
          const comp = createHomeComponent();
          const header = TestBed.inject(MotdHeaderStateService);
          header.beginOverlayDecision();
          await comp['loadMotdOverlay']();
          expect(comp['pendingToolbarDeferredMotd']).not.toBeNull();
          expect(header.blocksUpdateNotice()).toBe(true);
          if (full) {
            vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
              throw new DOMException('Voll', 'QuotaExceededError');
            });
          }
          header.acknowledgeUnseenCurrentMotd();
          news.blur();
          news.focus();
          expect(document.activeElement).toBe(news);
          expect(header.blocksUpdateNotice()).toBe(false);
          expect(comp['pendingToolbarDeferredMotd']).toBeNull();
          expect(comp['toolbarMotdFocusListener']).toBeNull();
          next.focus();
          vi.advanceTimersByTime(300);
          expect(comp.motd()).toBeNull();
          expect(header.blocksUpdateNotice()).toBe(false);
          expect(document.activeElement).toBe(next);
          await comp['loadMotdOverlay']();
          expect(comp.motd()).toBeNull();
        } finally {
          toolbar.remove();
          next.remove();
        }
      },
    );

    it('verwirft eine erst nach dem Archivbesuch eintreffende Antwort auch bei voller Quota', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });
      const comp = createHomeComponent();
      const header = TestBed.inject(MotdHeaderStateService);
      header.beginOverlayDecision();
      const loading = comp['loadMotdOverlay']();
      expect(trpc.motd.getCurrent.query).toHaveBeenCalledTimes(1);
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('Voll', 'QuotaExceededError');
      });
      header.acknowledgeUnseenCurrentMotd();
      expect(header.blocksUpdateNotice()).toBe(false);
      await loading;
      expect(comp.motd()).toBeNull();
      expect(header.overlayOpen()).toBe(false);
    });

    it('öffnet MOTD mit Fokus-Capture wenn der Fokus nicht in der Toolbar liegt', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const fixture = createHomeFixture();
      await fixture.componentInstance['loadMotdOverlay']();
      fixture.detectChanges();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(fixture.componentInstance.motd()).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.home-motd-layer')).not.toBeNull();
    });

    it('zieht nach MOTD-Dismiss nicht in die Code-Eingabe wenn bereits ein anderer Fokus existiert', async () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector(
        '.home-code-segments__input',
      ) as HTMLInputElement;
      const inputFocus = vi.spyOn(input, 'focus');

      const other = document.createElement('button');
      other.type = 'button';
      other.textContent = 'Anders';
      document.body.append(other);

      fixture.componentInstance['motdFocusReturn'] = null;
      fixture.componentInstance.motd.set({
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        contentVersion: 7,
        markdown: 'Meldung',
        endsAt: '2099-12-31T12:00:00.000Z',
      });
      other.focus();
      fixture.componentInstance['clearMotdOverlay']();
      fixture.detectChanges();
      await Promise.resolve();

      expect(document.activeElement).toBe(other);
      expect(inputFocus).not.toHaveBeenCalled();
      other.remove();
    });

    it('setzt nach MOTD-Dismiss per Tastatur den Fokus auf das Codefeld', async () => {
      const skip = document.createElement('a');
      skip.href = '#main';
      skip.className = 'app-skip-link';
      skip.textContent = 'Zum Inhalt springen';
      document.body.prepend(skip);

      const fixture = createHomeFixture();
      fixture.componentInstance['motdFocusReturn'] = null;
      fixture.componentInstance.motd.set({
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        contentVersion: 7,
        markdown: 'Meldung',
        endsAt: '2099-12-31T12:00:00.000Z',
      });
      fixture.detectChanges();

      const input = fixture.nativeElement.querySelector(
        '.home-code-segments__input',
      ) as HTMLInputElement;
      const closeInMotd = fixture.nativeElement.querySelector(
        '.home-motd-sheet button',
      ) as HTMLButtonElement | null;
      expect(closeInMotd).not.toBeNull();
      closeInMotd?.focus();
      expect(document.activeElement).toBe(closeInMotd);

      fixture.componentInstance['clearMotdOverlay']('keyboard');
      fixture.detectChanges();
      await Promise.resolve();

      expect(document.activeElement).toBe(input);
      expect(document.activeElement).not.toBe(skip);
      skip.remove();
    });

    it('kehrt vom automatisch überlagerten Codefeld nach dem Schließen dorthin zurück', async () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const comp = fixture.componentInstance;
      const input = fixture.nativeElement.querySelector(
        '.home-code-segments__input',
      ) as HTMLInputElement;
      input.focus();
      expect(document.activeElement).toBe(input);

      const motdHeader = TestBed.inject(MotdHeaderStateService);
      motdHeader.hasActiveOverlay.set(true);
      expect(motdHeader.motdToolbarAttention()).toBe(true);

      comp['openMotdOverlay'](
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
        input,
      );
      fixture.detectChanges();
      expect(motdHeader.overlayOpen()).toBe(true);
      expect(motdHeader.motdToolbarAttention()).toBe(false);
      document.body.setAttribute('tabindex', '-1');
      document.body.focus();
      document.body.removeAttribute('tabindex');
      expect(document.activeElement).toBe(document.body);
      comp['clearMotdOverlay']('mouse');
      fixture.detectChanges();
      await Promise.resolve();

      expect(document.activeElement).toBe(input);
      expect(motdHeader.overlayOpen()).toBe(false);
    });

    it('setzt overlayOpen nach Home-Teardown nicht mehr aus einem offenen getCurrent', async () => {
      const { trpc } = await import('../../core/trpc.client');
      let resolveCurrent!: (value: {
        motd: {
          id: string;
          contentVersion: number;
          markdown: string;
          endsAt: string;
        };
      }) => void;
      mockTrpcRequest(trpc.motd.getCurrent.query).mockReturnValueOnce(
        new Promise((resolve) => {
          resolveCurrent = resolve;
        }),
      );
      const fixture = createHomeFixture();
      const motdHeader = TestBed.inject(MotdHeaderStateService);
      const pending = fixture.componentInstance['loadMotdOverlay']();
      fixture.destroy();
      expect(motdHeader.overlayOpen()).toBe(false);
      expect(motdHeader.blocksUpdateNotice()).toBe(false);

      resolveCurrent({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 1,
          markdown: 'Hallo',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });
      await pending;

      expect(motdHeader.overlayOpen()).toBe(false);
      expect(motdHeader.blocksUpdateNotice()).toBe(false);
      expect(motdHeader.overlayDecisionPending()).toBe(false);
    });

    it('zeigt nach Pointer-Dismiss keinen Tastatur-Fokusrahmen', async () => {
      const fixture = createHomeFixture();
      fixture.componentInstance['motdFocusReturn'] = null;
      fixture.componentInstance.motd.set({
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        contentVersion: 7,
        markdown: 'Meldung',
        endsAt: '2099-12-31T12:00:00.000Z',
      });
      fixture.detectChanges();

      const input = fixture.nativeElement.querySelector(
        '.home-code-segments__input',
      ) as HTMLInputElement;
      fixture.componentInstance['clearMotdOverlay']('mouse');
      fixture.detectChanges();
      await Promise.resolve();

      expect(document.activeElement).toBe(input);
      expect(input.classList.contains('cdk-keyboard-focused')).toBe(false);
    });

    it('schließt per Mausklick auch wenn Desktop-Safari keinen TouchEvent-Konstruktor anbietet', async () => {
      vi.stubGlobal('TouchEvent', undefined);
      const fixture = createHomeFixture();
      const comp = fixture.componentInstance;
      comp.motd.set({
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        contentVersion: 7,
        markdown: 'Meldung',
        endsAt: '2099-12-31T12:00:00.000Z',
      });
      fixture.detectChanges();

      const ackButton = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
          '.home-motd-sheet button',
        ),
      ).find((button) => button.textContent?.includes('Alles klar'));
      expect(ackButton).toBeDefined();

      ackButton?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      fixture.detectChanges();
      await Promise.resolve();

      expect(comp.motd()).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-motd-sheet')).toBeNull();
      const input = fixture.nativeElement.querySelector(
        '.home-code-segments__input',
      ) as HTMLInputElement;
      expect(document.activeElement).toBe(input);
    });

    it('zeichnet den Codefeld-Fokus nur um die Segmente', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');

      expect(scss).not.toMatch(/home-hero-code-enter/);
      expect(scss).toMatch(
        /\.home-code-segments--focused\s*\{[^}]*outline:\s*3px solid var\(--mat-sys-primary\)/,
      );
      expect(scss).toMatch(
        /\.home-main a\.mat-mdc-button-base:focus-visible\s*\{[^}]*outline:\s*none/,
      );
    });

    it('zeigt nach einem Overlay in derselben Sitzung keine weitere MOTD automatisch', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValue({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Erste Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const comp = createHomeComponent();
      await comp['loadMotdOverlay']();
      expect(comp.motd()).not.toBeNull();
      const getCurrentCallsAfterFirst = vi.mocked(trpc.motd.getCurrent.query).mock.calls.length;

      comp.motd.set(null);
      await comp['loadMotdOverlay']();

      expect(vi.mocked(trpc.motd.getCurrent.query).mock.calls.length).toBe(
        getCurrentCallsAfterFirst,
      );
      expect(comp.motd()).toBeNull();
    });

    it('öffnet in einer neuen Sitzung die aktuelle ungelesene MOTD, auch wenn eine andere bereits dismissed ist', async () => {
      const { trpc } = await import('../../core/trpc.client');
      const { markMotdDismissed } = await import('../../core/motd-storage');
      markMotdDismissed('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 7);
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          contentVersion: 1,
          markdown: 'Nächste Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const comp = createHomeComponent();
      await comp['loadMotdOverlay']();

      expect(comp.motd()?.id).toBe('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    });

    it('öffnet eine neue Inhaltsversion derselben MOTD nach Dismiss weiterhin automatisch', async () => {
      const { trpc } = await import('../../core/trpc.client');
      const { markMotdDismissed } = await import('../../core/motd-storage');
      markMotdDismissed('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 7);
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 8,
          markdown: 'Aktualisierte Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const comp = createHomeComponent();
      await comp['loadMotdOverlay']();

      expect(comp.motd()?.contentVersion).toBe(8);
    });

    it('lädt nach dem Schließen nicht sofort die nächste MOTD nach', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Erste Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const comp = createHomeComponent();

      await comp['loadMotdOverlay']();
      const getCurrentCallsBeforeDismiss = vi.mocked(trpc.motd.getCurrent.query).mock.calls.length;
      await comp.dismissMotdOverlay('DISMISS_CLOSE');

      expect(vi.mocked(trpc.motd.getCurrent.query).mock.calls.length).toBe(
        getCurrentCallsBeforeDismiss,
      );
      expect(comp.motd()).toBeNull();
    });

    it('schließt das MOTD-Overlay sofort, auch wenn recordInteraction noch hängt', async () => {
      const { trpc } = await import('../../core/trpc.client');
      let resolveRecord!: (value: { ok: true }) => void;
      mockTrpcRequest(trpc.motd.recordInteraction.mutate).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRecord = resolve;
          }),
      );

      const fixture = createHomeFixture();
      const comp = fixture.componentInstance;
      comp.motd.set({
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        contentVersion: 7,
        markdown: 'Meldung',
        endsAt: '2099-12-31T12:00:00.000Z',
      });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.home-motd-sheet')).not.toBeNull();

      const dismissPromise = comp.dismissMotdOverlay('DISMISS_CLOSE');
      await Promise.resolve();
      fixture.detectChanges();

      expect(comp.motd()).toBeNull();
      expect(fixture.nativeElement.querySelector('.home-motd-sheet')).toBeNull();

      resolveRecord({ ok: true });
      await dismissPromise;
    });

    it('unterdrückt MOTD-Overlay nach Locale-Reload (Sprachwechsel)', async () => {
      const { trpc } = await import('../../core/trpc.client');
      const { markMotdOverlayReloadSuppress } = await import('../../core/motd-storage');
      markMotdOverlayReloadSuppress();
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          contentVersion: 1,
          markdown: 'Nächste Meldung nach Dismiss',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      vi.stubGlobal('requestIdleCallback', undefined);
      const fixture = createHomeFixture();
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(1700);

      expect(trpc.motd.getCurrent.query).not.toHaveBeenCalled();
      expect(fixture.componentInstance.motd()).toBeNull();
    });

    it('unterdrückt die MOTD nach Interaktion mit der Session-Eingabe', async () => {
      const { trpc } = await import('../../core/trpc.client');
      vi.mocked(trpc.motd.getCurrent.query).mockResolvedValueOnce({
        motd: {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          contentVersion: 7,
          markdown: 'Meldung',
          endsAt: '2099-12-31T12:00:00.000Z',
        },
      });

      const comp = createHomeComponent();
      comp.onSessionCodeInput({ target: { value: 'A' } } as unknown as Event);

      await comp['loadMotdOverlay']();

      expect(vi.mocked(trpc.motd.getCurrent.query)).not.toHaveBeenCalled();
      expect(comp.motd()).toBeNull();
    });
  });

  describe('openSyncLink', () => {
    it('zeigt Sync als Textaktion unter den Vorbereiten-CTAs statt als Kopf-Icon', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();

      const header = fixture.nativeElement.querySelector(
        '.home-card--create .home-card__header',
      ) as HTMLElement;
      const btn = fixture.nativeElement.querySelector(
        '.home-card--create .home-card__sync-btn',
      ) as HTMLButtonElement | null;

      expect(header?.querySelector('.home-card__sync-btn')).toBeNull();
      expect(btn).not.toBeNull();
      expect(btn?.textContent).toContain('Geteilte Sammlung nutzen');
      expect(btn?.querySelector('mat-icon')?.textContent?.trim()).toBe('devices');
      expect(header?.querySelector('.home-card__icon')?.textContent?.trim()).toBe('quiz');
      expect(
        fixture.nativeElement.querySelector('#home-host-quiz app-info-landing-link'),
      ).toBeNull();

      btn?.click();
      fixture.detectChanges();

      expect(fixture.componentInstance.syncLinkVisible()).toBe(true);
      expect(fixture.nativeElement.querySelector('#home-sync-entry')).not.toBeNull();
      expect(fixture.nativeElement.querySelector('.home-sync-backdrop')).not.toBeNull();
      expect(
        fixture.nativeElement
          .querySelector('.home-card--create')
          ?.classList.contains('home-card--sync-open'),
      ).toBe(true);
      expect(fixture.nativeElement.querySelector('.home-hero-band')?.hasAttribute('inert')).toBe(
        true,
      );
      expect(fixture.nativeElement.querySelector('#participant-entry')?.hasAttribute('inert')).toBe(
        true,
      );
      expect(
        fixture.nativeElement.querySelector('#host-quick-feedback')?.hasAttribute('inert'),
      ).toBe(true);
      expect(
        fixture.nativeElement.querySelector('.home-card__cta-stack')?.hasAttribute('inert'),
      ).toBe(true);
      expect(
        fixture.nativeElement.querySelectorAll('.cdk-focus-trap-anchor[tabindex="0"]'),
      ).toHaveLength(2);
    });

    it('begrenzt den Fokus beim Öffnen der geteilten Sammlung auf die Sync-Aktion und das Formular', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const root: HTMLElement = fixture.nativeElement;
      root.querySelector<HTMLButtonElement>('#home-host-tab-quiz')!.click();
      fixture.detectChanges();

      const toggle = root.querySelector<HTMLButtonElement>('.home-card__sync-btn')!;
      const actions = toggle.closest('mat-card-actions')!;

      expect(actions.previousElementSibling?.getAttribute('tabindex')).toBeNull();

      fixture.componentInstance.toggleSyncLinkEntry();
      fixture.detectChanges();

      const syncEntry = root.querySelector('#home-sync-entry');
      expect(actions.querySelector('a[href*="#workflow"]')).toBeNull();
      expect(toggle.closest('[inert]')).toBeNull();
      expect(actions.contains(syncEntry)).toBe(true);
      expect(actions.previousElementSibling?.getAttribute('tabindex')).toBe('0');
      expect(actions.nextElementSibling?.getAttribute('tabindex')).toBe('0');

      fixture.componentInstance.closeSyncLinkEntry();
      fixture.detectChanges();

      expect(actions.previousElementSibling?.getAttribute('tabindex')).toBeNull();
      expect(toggle.closest('[inert]')).toBeNull();
    });

    it('legt die offene Sync-Karte im Preset Spielerisch ueber den Backdrop', async () => {
      const { readFileSync } = await import('node:fs');
      const { fileURLToPath } = await import('node:url');
      const { dirname, join } = await import('node:path');
      const scssPath = join(dirname(fileURLToPath(import.meta.url)), 'home.component.scss');
      const scss = readFileSync(scssPath, 'utf8');
      const playful = scss.slice(scss.indexOf(':host-context(html.preset-playful)'));

      expect(scss).toMatch(/\.home-sync-backdrop\s*\{[^}]*z-index:\s*1080/);
      expect(scss).toMatch(/\.home-card\.home-card--sync-open\s*\{[^}]*z-index:\s*1081/);
      expect(playful).toMatch(
        /\.home-card\.home-card--stage-side\.home-card--sync-open\s*\{[^}]*z-index:\s*1081/,
      );
    });

    it('schliesst das Sync-Panel per Backdrop und legt den Fokus auf das Icon zurueck', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const btn = fixture.nativeElement.querySelector(
        '.home-card--create .home-card__sync-btn',
      ) as HTMLButtonElement;

      btn.click();
      fixture.detectChanges();
      expect(fixture.componentInstance.syncLinkVisible()).toBe(true);

      const backdrop = fixture.nativeElement.querySelector(
        '.home-sync-backdrop',
      ) as HTMLButtonElement;
      backdrop.click();
      fixture.detectChanges();
      vi.advanceTimersByTime(0);

      expect(fixture.componentInstance.syncLinkVisible()).toBe(false);
      expect(fixture.nativeElement.querySelector('#home-sync-entry')).toBeNull();
      expect(document.activeElement).toBe(btn);
    });

    it('schliesst das Sync-Panel per Escape', () => {
      const fixture = createHomeFixture();
      const comp = fixture.componentInstance;
      fixture.detectChanges();

      comp.toggleSyncLinkEntry();
      fixture.detectChanges();
      expect(comp.syncLinkVisible()).toBe(true);

      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();

      expect(comp.syncLinkVisible()).toBe(false);
    });

    it('bietet auf der Startseite nur das Nutzen einer geteilten Sammlung', () => {
      const fixture = createHomeFixture();
      const comp = fixture.componentInstance;

      comp.toggleSyncLinkEntry();
      fixture.detectChanges();

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('Füge den Link ein, den du von einem anderen Gerät bekommen hast');
      expect(text).toContain('Sammlung nutzen');
      expect(text).not.toContain('Sync-Link anzeigen');
      expect(text).not.toContain('Sammlung teilen');
      expect(fixture.nativeElement.querySelector('.home-sync-entry__share-link')).toBeNull();
    });

    it('aktiviert mit kompletter Sync-URL den Raum und oeffnet die Quiz-Sammlung', async () => {
      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const quizStore = TestBed.inject(QuizStoreService);
      const activateSpy = vi.spyOn(quizStore, 'activateSyncRoom').mockImplementation(() => {});
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      comp.syncLinkValue.set('https://arsnova.eu/quiz/sync/sync-room-12345678');
      await comp.openSyncLink();

      expect(activateSpy).toHaveBeenCalledWith('sync-room-12345678', {
        markShared: true,
        shareToken: null,
      });
      expect(navSpy).toHaveBeenCalledWith(['quiz'], {
        queryParams: { syncImported: 1 },
      });
      expect(comp.syncLinkError()).toBeNull();
    });

    it('akzeptiert auch nur die rohe Sync-ID und oeffnet die Quiz-Sammlung', async () => {
      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const quizStore = TestBed.inject(QuizStoreService);
      const activateSpy = vi.spyOn(quizStore, 'activateSyncRoom').mockImplementation(() => {});
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      comp.syncLinkValue.set('sync-room-12345678');
      await comp.openSyncLink();

      expect(activateSpy).toHaveBeenCalledWith('sync-room-12345678', {
        markShared: true,
        shareToken: null,
      });
      expect(navSpy).toHaveBeenCalledWith(['quiz'], {
        queryParams: { syncImported: 1 },
      });
      expect(comp.syncLinkError()).toBeNull();
    });

    it('liest Share-Tokens aus einem serverunsichtbaren URL-Fragment', async () => {
      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const quizStore = TestBed.inject(QuizStoreService);
      const activateSpy = vi.spyOn(quizStore, 'activateSyncRoom').mockImplementation(() => {});
      vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const roomId = '6a8edced-5f8f-4cfa-9176-454fac9570ad';
      const token = `v1.${roomId}.2.${'a'.repeat(43)}`;

      comp.syncLinkValue.set(`https://arsnova.eu/quiz/sync/${roomId}#s=${token}`);
      await comp.openSyncLink();

      expect(activateSpy).toHaveBeenCalledWith(roomId, {
        markShared: true,
        shareToken: token,
      });
    });

    it('lehnt den eigenen Sync-Link der aktuellen Sammlung ab', async () => {
      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const quizStore = TestBed.inject(QuizStoreService);
      const activateSpy = vi.spyOn(quizStore, 'activateSyncRoom').mockImplementation(() => {});
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const ownId = quizStore.syncRoomId();

      comp.syncLinkValue.set(`https://arsnova.eu/quiz/sync/${ownId}`);
      await comp.openSyncLink();

      expect(activateSpy).not.toHaveBeenCalled();
      expect(navSpy).not.toHaveBeenCalled();
      expect(comp.syncLinkError()).toBe(
        'Das ist dein eigener Sync-Link. Hier fügst du den Link einer anderen Sammlung ein.',
      );
    });

    it('laesst denselben Raum mit rotiertem Share-Token zu', async () => {
      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const quizStore = TestBed.inject(QuizStoreService);
      const activateSpy = vi.spyOn(quizStore, 'activateSyncRoom').mockImplementation(() => {});
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      const ownId = quizStore.syncRoomId();
      const currentToken = `v1.${ownId}.1.${'a'.repeat(43)}`;
      const rotatedToken = `v1.${ownId}.2.${'b'.repeat(43)}`;
      quizStore.syncShareToken.set(currentToken);

      comp.syncLinkValue.set(`https://arsnova.eu/quiz/sync/${ownId}#s=${rotatedToken}`);
      await comp.openSyncLink();

      expect(activateSpy).toHaveBeenCalledWith(ownId, {
        markShared: true,
        shareToken: rotatedToken,
      });
      expect(navSpy).toHaveBeenCalledWith(['quiz'], {
        queryParams: { syncImported: 1 },
      });
      expect(comp.syncLinkError()).toBeNull();
    });

    it('zeigt einen Fehler bei ungueltigem Sync-Link', async () => {
      const comp = createHomeComponent();
      const router = TestBed.inject(Router);
      const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      comp.syncLinkValue.set('https://arsnova.eu/quiz/test');
      await comp.openSyncLink();

      expect(navSpy).not.toHaveBeenCalled();
      expect(comp.syncLinkError()).toBe('Füge bitte einen gültigen Sync-Link ein.');
    });
  });

  describe('Host-Sharing-Hinweis', () => {
    it('zeigt ohne Verlinkung keinen Hinweis auf der Host-Karte', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();

      const hint = fixture.nativeElement.querySelector('.home-host-sharing-hint');
      expect(hint).toBeNull();
    });

    it('zeigt bei verlinkter Sammlung den Hinweis mit Gerätekontext', () => {
      const quizStore = TestBed.inject(QuizStoreService);
      quizStore.librarySharingMode.set('shared');
      quizStore.originDeviceLabel.set('Mac');
      quizStore.originBrowserLabel.set('Chrome');
      quizStore.syncPeerInfos.set([
        {
          deviceId: 'peer-device-context',
          deviceLabel: 'Mac',
          browserLabel: 'Chrome',
        },
      ]);

      const fixture = createHomeFixture();
      fixture.detectChanges();

      const hint = fixture.nativeElement.querySelector(
        '.home-host-sharing-hint',
      ) as HTMLElement | null;
      expect(hint).not.toBeNull();
      expect(hint?.textContent).toContain('Du nutzt die Sammlung von');
      expect(hint?.textContent).toContain('Chrome auf Mac');
    });

    it('zeigt die Origin der geteilten Sammlung, nicht den verbundenen Peer', () => {
      const quizStore = TestBed.inject(QuizStoreService);
      quizStore.librarySharingMode.set('shared');
      quizStore.originDeviceLabel.set('Mac');
      quizStore.originBrowserLabel.set('Firefox');
      quizStore.syncPeerInfos.set([
        {
          deviceId: 'peer-device',
          deviceLabel: 'Mac',
          browserLabel: 'Chrome',
        },
      ]);

      const fixture = createHomeFixture();
      fixture.detectChanges();

      const hint = fixture.nativeElement.querySelector(
        '.home-host-sharing-hint',
      ) as HTMLElement | null;
      expect(hint).not.toBeNull();
      expect(hint?.textContent).toContain('Firefox auf Mac');
      expect(hint?.textContent).not.toContain('Chrome auf Mac');
    });

    it('zeigt auf dem Origin-Geraet keinen Nutzen-Hinweis, auch wenn Peers verbunden sind', () => {
      const quizStore = TestBed.inject(QuizStoreService);
      quizStore.librarySharingMode.set('shared');
      quizStore.originDeviceLabel.set(quizStore.currentDeviceLabel());
      quizStore.originBrowserLabel.set(quizStore.currentBrowserLabel());
      quizStore.syncPeerInfos.set([
        {
          deviceId: 'peer-device',
          deviceLabel: 'iPhone',
          browserLabel: 'Safari',
        },
      ]);

      const fixture = createHomeFixture();
      fixture.detectChanges();

      const hint = fixture.nativeElement.querySelector(
        '.home-host-sharing-hint',
      ) as HTMLElement | null;
      expect(hint).toBeNull();
    });

    it('zeigt nie das eigene Gerät als Gegenstelle im Hinweis', () => {
      const quizStore = TestBed.inject(QuizStoreService);
      quizStore.librarySharingMode.set('shared');
      quizStore.originDeviceLabel.set(quizStore.currentDeviceLabel());
      quizStore.originBrowserLabel.set(quizStore.currentBrowserLabel());
      quizStore.syncPeerInfos.set([]);

      const fixture = createHomeFixture();
      fixture.detectChanges();

      const hint = fixture.nativeElement.querySelector(
        '.home-host-sharing-hint',
      ) as HTMLElement | null;
      expect(hint).toBeNull();
    });

    it('löst Verknüpfung nach Bestätigung und ruft Entlinken im Store auf', () => {
      const quizStore = TestBed.inject(QuizStoreService);
      const comp = createHomeComponent();
      const confirmSpy = vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
      const unlinkSpy = vi.spyOn(quizStore, 'unlinkSharedLibrary');

      comp.unlinkSharedLibrary();

      expect(confirmSpy).toHaveBeenCalled();
      expect(unlinkSpy).toHaveBeenCalledTimes(1);
      confirmSpy.mockRestore();
    });

    it('belässt Verknüpfung bei Abbruch und ruft Entlinken nicht auf', () => {
      const quizStore = TestBed.inject(QuizStoreService);
      const comp = createHomeComponent();
      const confirmSpy = vi.spyOn(globalThis, 'confirm').mockReturnValue(false);
      const unlinkSpy = vi.spyOn(quizStore, 'unlinkSharedLibrary');

      comp.unlinkSharedLibrary();

      expect(confirmSpy).toHaveBeenCalled();
      expect(unlinkSpy).not.toHaveBeenCalled();
      confirmSpy.mockRestore();
    });
  });

  describe('latestHostedQuizId', () => {
    it('ist null, wenn noch kein eigenes Quiz vorhanden ist', () => {
      const comp = createHomeComponent();

      expect(comp.latestHostedQuizId()).toBeNull();
      expect(comp.hasHostedQuiz()).toBe(false);
    });

    it('verwendet fuer "Letztes Quiz starten" das zuletzt geaenderte Quiz', () => {
      const quizStore = TestBed.inject(QuizStoreService);
      const olderQuiz = quizStore.createQuiz({
        name: 'Aelteres Quiz',
        description: '',
      });
      const newerQuiz = quizStore.createQuiz({
        name: 'Neueres Quiz',
        description: '',
      });

      quizStore.updateQuizMetadata(olderQuiz.id, { name: 'Aelteres Quiz', description: '' });
      quizStore.updateQuizMetadata(newerQuiz.id, {
        name: 'Neueres Quiz',
        description: 'Aktualisiert',
      });

      const comp = createHomeComponent();

      expect(comp.latestHostedQuizId()).toBe(newerQuiz.id);
      expect(comp.hasHostedQuiz()).toBe(true);
    });

    it('zeigt ohne eigenes Quiz Erstellen tonal und die Sammlung outlined', () => {
      const fixture = createHomeFixture();
      fixture.detectChanges();
      const card = fixture.nativeElement.querySelector('.home-card--create') as HTMLElement;

      expect(card.querySelectorAll('.mat-mdc-unelevated-button')).toHaveLength(0);
      expect(fixture.nativeElement.textContent).not.toContain('Letztes Quiz starten');

      const create = Array.from(card.querySelectorAll('.home-cta')).find((el) =>
        el.textContent?.includes('Neues Quiz'),
      ) as HTMLAnchorElement;
      const library = Array.from(card.querySelectorAll('.home-cta')).find((el) =>
        el.textContent?.includes('Quiz-Sammlung öffnen'),
      ) as HTMLAnchorElement;

      expect(create.classList.contains('mat-tonal-button')).toBe(true);
      expect(library.classList.contains('home-library-button')).toBe(true);
      expect(library.classList.contains('mat-mdc-outlined-button')).toBe(true);
      expect(library.classList.contains('mat-tonal-button')).toBe(false);
    });

    it('zeigt mit eigenem Quiz Starten auf der Quiz-Karte', () => {
      const quizStore = TestBed.inject(QuizStoreService);
      quizStore.createQuiz({ name: 'Live-Quiz', description: '' });

      const fixture = createHomeFixture();
      fixture.detectChanges();
      const prepareCard = fixture.nativeElement.querySelector('.home-card--create') as HTMLElement;
      const liveCard = fixture.nativeElement.querySelector('.home-card--live') as HTMLElement;

      const lastQuiz = prepareCard.querySelector(
        '[data-testid="home-live-last-quiz"]',
      ) as HTMLAnchorElement | null;
      expect(lastQuiz).not.toBeNull();
      expect(lastQuiz?.textContent).toContain('Letztes Quiz starten');
      expect(lastQuiz?.classList.contains('mat-mdc-unelevated-button')).toBe(true);
      expect(lastQuiz?.getAttribute('href') ?? '').toContain('startLiveQuiz');
      expect(liveCard.querySelector('[data-testid="home-live-last-quiz"]')).toBeNull();
      expect(prepareCard.textContent).toContain('Neues Quiz');

      const create = Array.from(prepareCard.querySelectorAll('.home-cta')).find((el) =>
        el.textContent?.includes('Neues Quiz'),
      ) as HTMLAnchorElement | undefined;
      const library = Array.from(prepareCard.querySelectorAll('.home-cta')).find((el) =>
        el.textContent?.includes('Quiz-Sammlung öffnen'),
      ) as HTMLAnchorElement | undefined;
      expect(create?.classList.contains('home-cta--secondary')).toBe(true);
      expect(create?.classList.contains('mat-mdc-unelevated-button')).toBe(false);
      expect(create?.classList.contains('mat-tonal-button')).toBe(true);
      expect(library?.classList.contains('home-library-button')).toBe(true);
      expect(library?.classList.contains('mat-mdc-outlined-button')).toBe(true);
      expect(library?.classList.contains('mat-tonal-button')).toBe(false);
      expect(library?.textContent).toContain('Quizze verwalten');
      expect(library?.textContent).not.toContain('Quizzes');
    });
  });
});
