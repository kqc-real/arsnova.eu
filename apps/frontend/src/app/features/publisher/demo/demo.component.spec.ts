import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { APP_LOCALES, PublisherCreateQuizSchema } from '@arsnova/shared-types';
import { PublisherAppearance } from '../../../core/publisher-appearance';
import { demoDocument } from './demo-document';
import { DemoComponent } from './demo.component';

const api = vi.hoisted(() => ({ start: vi.fn(), host: vi.fn(), go: vi.fn() }));
vi.mock('../../../core/session-host-navigation', () => ({ navigateToHostSession: api.go }));
vi.mock('../../../core/trpc.client', () => ({
  trpc: { publisher: { startDemo: { mutate: api.start } } },
  setHostToken: api.host,
  setPendingHostSessionCode: vi.fn(),
  clearPendingHostSessionCode: vi.fn(),
}));

const profile = {
  creation: 'EDITORIAL' as const,
  version: 12,
  editorialAccess: true,
  locales: [...APP_LOCALES],
  branding: { name: 'Beispiel', logoKey: 'demo', primaryColor: '#007289' },
};
beforeEach(() => {
  vi.resetAllMocks();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  TestBed.inject(PublisherAppearance).apply({ ...profile, demoMode: 'LIVE' });
});
afterEach(() => {
  sessionStorage.clear();
  TestBed.resetTestingModule();
});

it.each(APP_LOCALES)('liefert die vollständige, importierbare Beispielvorlage in %s', (locale) => {
  const document = demoDocument(locale);
  const input = PublisherCreateQuizSchema.parse({ workspaceId: crypto.randomUUID(), document });
  expect(input.document.quiz.questions).toHaveLength(13);
  expect(new Set(document.quiz.questions.map((q) => q.type)).size).toBe(10);
  expect(document.quiz.questions[5].answers.filter((a) => a.isCorrect).map((a) => a.text)).toEqual([
    '26',
  ]);
  const cube = document.quiz.questions[5];
  expect(cube.confidenceEnabled).toBe(true);
  expect(cube.shuffleAnswerOptions).toBe(false);
  expect(cube.answers.map((answer) => answer.text)).toEqual(['19', '27', '26', '54']);
  expect(cube.text).toMatch(/!\[[^\]]+\]\(https:\/\/[^/]+\/assets\/demo\/cube-3x3\.webp\)$/);
  expect(cube.text).not.toMatch(/youtube|(?<!!)\[[^\]]+\]\(/i);
});

it('trennt die Demo-Adresse vom Probelauf und zeigt beide PDF-Varianten und das Würfelbeispiel', () => {
  TestBed.inject(PublisherAppearance).apply({ ...profile, demoMode: 'PREVIEW' });
  const fixture = TestBed.createComponent(DemoComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  expect(el.querySelectorAll('section')).toHaveLength(4);
  expect(el.querySelector('article')?.textContent).toContain('8 + 12 + 6 = 26');
  expect(el.querySelector('.cube-head img')?.getAttribute('src')).toBe(
    '/assets/demo/cube-3x3.webp',
  );
  expect(el.querySelector('#cube + p')?.textContent?.replace(/\s+/g, ' ')).toContain(
    'drei Seiten mit je neun Farbfeldern',
  );
  const results = el.querySelector('article')?.textContent?.replace(/\s+/g, ' ');
  expect(results).toContain('12 wählten 27. Davon gaben 9');
  expect(results).toContain('In der ersten Runde wählten 12 von 30 die richtige Antwort 26 (40 %)');
  expect(results).toContain('Zweite Abstimmung');
  expect(el.querySelectorAll('a[href$=".pdf"]')).toHaveLength(2);
  expect(el.querySelector('.share a')?.getAttribute('href')).toMatch(/\/demo$/);
  expect(el.querySelector('section button')).toBeNull();
  void fixture.componentInstance.start();
  expect(api.start).not.toHaveBeenCalled();
});

it('sperrt doppelte Starts und öffnet nach Antwortverlust und Neuladen denselben Versuch', async () => {
  let fail!: (error: Error) => void;
  api.start.mockImplementationOnce(
    () =>
      new Promise((_, reject) => {
        fail = reject;
      }),
  );
  const fixture = TestBed.createComponent(DemoComponent);
  fixture.detectChanges();
  const view = fixture.componentInstance;
  const starting = view.start();
  await view.start();
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('section button').getAttribute('aria-disabled')).toBe(
    'true',
  );
  expect(api.start).toHaveBeenCalledOnce();
  const previous = api.start.mock.calls[0][0];
  expect(previous).not.toHaveProperty('upload');
  fail(new Error('timeout'));
  await starting;
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('[role=alert]')).toBeTruthy();
  fixture.destroy();
  const after = TestBed.createComponent(DemoComponent);
  after.detectChanges();
  expect(after.componentInstance.retry()).toEqual(previous);
  api.start.mockResolvedValue({ hostToken: 'host', code: 'ABCDEF', resumeAfterClose: false });
  await after.componentInstance.start();
  expect(api.start.mock.calls[1][0]).toEqual(previous);
  expect(api.host).toHaveBeenCalledWith('ABCDEF', 'host');
  expect(api.go).toHaveBeenCalledWith(TestBed.inject(Router), 'ABCDEF', 'quiz');
  expect(after.componentInstance.retry()).toBeNull();
});

it('verwirft gesperrte Versuche, behält den Fokus beim Abbruch und startet nie von allein', async () => {
  const fixture = TestBed.createComponent(DemoComponent);
  fixture.detectChanges();
  const view = fixture.componentInstance;
  api.start
    .mockRejectedValueOnce({ data: { code: 'CONFLICT' } })
    .mockRejectedValueOnce(new Error('timeout'));
  await view.start();
  expect(view.retry()).toBeNull();
  await view.start();
  fixture.detectChanges();
  const [start, dismiss] = fixture.nativeElement.querySelectorAll('section button');
  dismiss.focus();
  dismiss.click();
  fixture.detectChanges();
  expect(document.activeElement).toBe(start);
  expect(view.retry()).toBeNull();
  expect(api.start).toHaveBeenCalledTimes(2);
});
