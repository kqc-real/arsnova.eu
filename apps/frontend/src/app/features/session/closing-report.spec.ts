import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { it, expect, vi } from 'vitest';
import { ClosingReportSchema, type SessionInfoDTO } from '@arsnova/shared-types';
import { closingRows, ClosingReportStore } from './closing-report';
import { ClosingReportActionsComponent } from './closing-report-actions.component';

const id = '91000000-0000-4000-8000-000000000001';
const report = ClosingReportSchema.parse({
  sessionId: id,
  sessionCode: 'ABCDEF',
  quizName: '=Test',
  finishedAt: new Date(0).toISOString(),
  participantCount: 1,
  teamMode: false,
  questionProgressAvailable: true,
  totalQuestionCount: 1,
  conductedQuestionCount: 0,
  skippedQuestionCount: 1,
  questions: [],
  quizRunId: id,
  origin: 'PUBLISHER',
  publisher: { name: 'Schule', domain: 'schule.test' },
  enableLearningDebrief: true,
});

const session = {
  id,
  code: report.sessionCode,
  quizRunId: id,
  publisherResults: { policy: { retention: 'NONE', laterExport: false }, endsAt: null },
} as SessionInfoDTO;

it('schützt Formeln und maskiert die Markenzeilen der CSV', () => {
  const csv = closingRows(report, 'de').join('\n');
  expect(csv).toContain('schule.test');
  expect(csv).toContain("'=Test");
  const branded = closingRows(report, 'de', {
    reportHeader: '=Titel',
    reportFooter: 'Test "Ende"',
  });
  expect(branded[0]).toContain("'=Titel");
  expect(branded.at(-1)).toContain('""Ende""');
});

it('trennt Daten und Status, verwirft den Bericht beim Verlassen und ignoriert verspätete Antworten', async () => {
  TestBed.configureTestingModule({ providers: [ClosingReportStore] });
  const store = TestBed.inject(ClosingReportStore);
  const reply = { status: 'FINISHED', closingReport: report };
  const pending = store.receive(session, Promise.resolve(reply));
  expect(store.pending(session)).toBe(true);
  expect(await pending).toEqual({ status: 'FINISHED' });
  expect(store.pending(session)).toBe(false);
  expect(store.forSession(session)).toBe(report);
  expect(store.forSession({ ...session, quizRunId: 'B' })).toBeNull();
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false);
  window.dispatchEvent(new Event('pagehide'));
  expect(store.forSession(session)).toBeNull();
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);
  const stale = store.receive(session, Promise.resolve(reply));
  store.clear();
  await stale;
  expect(store.forSession(session)).toBeNull();
  await store.receive({ ...session, quizRunId: 'B' }, Promise.resolve(reply));
  expect(store.forSession(session)).toBeNull();
  await expect(store.receive(session, Promise.reject(new Error('offline')))).rejects.toThrow(
    'offline',
  );
  expect(store.pending(session)).toBe(false);
});

it('verwirft den Bericht bei Rechteverlust und löst die Sperre bei ausbleibender Antwort', async () => {
  TestBed.configureTestingModule({ providers: [ClosingReportStore] });
  const store = TestBed.inject(ClosingReportStore);
  await store.receive(session, Promise.resolve({ closingReport: report }));
  store.keepForSession(session);
  expect(store.forSession(session)).toBe(report);
  store.keepForSession({ ...session, publisherResults: undefined });
  expect(store.forSession(session)).toBeNull();
  vi.useFakeTimers();
  try {
    const stalled = store.receive(session, new Promise<never>(() => {}));
    const failed = expect(stalled).rejects.toThrow('timeout');
    expect(store.pending(session)).toBe(true);
    await vi.advanceTimersByTimeAsync(25_000);
    await failed;
    expect(store.pending(session)).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

it.each([true, false])(
  'erklärt ein fehlendes PDF und erlaubt erneutes Speichern nach Fehler (Lernstand %s)',
  (enabled) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ClosingReportActionsComponent);
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('report', { ...report, enableLearningDebrief: enabled });
    fixture.detectChanges();
    expect(host.querySelector('.session-host__export-pdf-btn')).toBeNull();
    expect(host.textContent).toContain(enabled ? 'nicht erstellt' : 'ausgeschaltet');
    const csv = host.querySelector<HTMLButtonElement>('.closing-csv')!;
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementationOnce(() => {
        throw new Error('blocked');
      })
      .mockImplementation(() => undefined);
    const url = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.useFakeTimers();
    try {
      csv.focus();
      csv.click();
      fixture.detectChanges();
      expect(host.querySelector('[role=status]')?.textContent).toContain('fehlgeschlagen');
      csv.click();
      fixture.detectChanges();
      expect(host.querySelector('[role=status]')?.textContent).toContain('CSV-Download');
      expect(document.activeElement).toBe(csv);
      expect(click).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(1000);
      expect(revoke).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
      click.mockRestore();
      url.mockRestore();
      revoke.mockRestore();
      fixture.destroy();
    }
  },
);
