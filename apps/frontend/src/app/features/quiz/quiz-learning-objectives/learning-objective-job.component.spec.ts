import { PrivateInferenceService } from '../../../core/private-inference.service';
import { signal } from '@angular/core';
import type { LearningObjectiveJobStatus } from '@arsnova/shared-types';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { QuizStoreService } from '../data/quiz-store.service';
import { LearningObjectiveJobClient } from './learning-objective-job.client';
import { LearningObjectiveJobComponent } from './learning-objective-job.component';

describe('LearningObjectiveJobComponent', () => {
  it('announces that the request to generate learning objectives is no longer available', async () => {
    const access = { operationId: 'previous-request' };
    const read = vi.fn().mockResolvedValue({ status: 'missing' });
    TestBed.configureTestingModule({
      imports: [LearningObjectiveJobComponent],
      providers: [
        { provide: PrivateInferenceService, useValue: { available: () => false } },
        { provide: LearningObjectiveJobClient, useValue: { read, getHandle: () => ({ access }) } },
        { provide: QuizStoreService, useValue: { syncRoomId: () => 'test' } },
      ],
    });
    const fixture = TestBed.createComponent(LearningObjectiveJobComponent);
    fixture.componentRef.setInput('quizId', '00000000-0000-4000-8000-000000000710');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(read).toHaveBeenCalledWith(access, true);
    expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Der Auftrag zum Erstellen von Lernzielen ist nicht mehr verfügbar.',
    );
  });

  it.each([
    ['full', 'Die Warteschlange ist voll'],
    ['source_conflict', 'Lade den Editor neu'],
  ] as const)('keeps focus and announces the start outcome %s', async (outcome, message) => {
    type Result = Awaited<ReturnType<LearningObjectiveJobClient['start']>>;
    let finish!: (result: Result) => void;
    const start = vi.fn(
      () =>
        new Promise<Result>((resolve) => {
          finish = resolve;
        }),
    );
    TestBed.configureTestingModule({
      imports: [LearningObjectiveJobComponent],
      providers: [
        { provide: PrivateInferenceService, useValue: { available: () => true } },
        { provide: LearningObjectiveJobClient, useValue: { start, getHandle: () => null } },
        {
          provide: QuizStoreService,
          useValue: {
            syncRoomId: () => 'test',
            getQuizById: () => ({
              questions: [
                {
                  enabled: true,
                  type: 'SINGLE_CHOICE',
                  answers: [{ isCorrect: true }],
                },
              ],
            }),
            getLearningObjectiveBundle: () => ({ objectives: [] }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(LearningObjectiveJobComponent);
    fixture.componentRef.setInput('quizId', '00000000-0000-4000-8000-000000000710');
    fixture.componentRef.setInput('editor', true);
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    const startButton = host.querySelector('button')!;
    const status = host.querySelector('[role="status"]')!;
    startButton.focus();
    startButton.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(status);
    expect(startButton.disabled).toBe(true);
    expect(status.textContent).toContain('Lernzielauftrag wird gestartet');
    finish({ status: outcome });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(status);
    expect(status.textContent).toContain(message);
    expect(startButton.disabled).toBe(false);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('lässt einen laufenden Hintergrundauftrag nach Ausfall über die Oberfläche abbrechen', async () => {
    const available = signal(true);
    const quizId = '00000000-0000-4000-8000-000000000710';
    const operationId = '00000000-0000-4000-8000-000000000711';
    const access = { operationId };
    const job: LearningObjectiveJobStatus = {
      schemaVersion: 1,
      quizId,
      operationId,
      expectedBundleRevision: 0,
      state: 'running',
      completedGroups: 1,
      totalGroups: 3,
      progress: null,
      resultExpiresAt: null,
    };
    const getHandle = vi.fn().mockReturnValue(null);
    const cancel = vi
      .fn()
      .mockResolvedValue({ status: 'found', job: { ...job, state: 'cancelled' } });
    TestBed.configureTestingModule({
      imports: [LearningObjectiveJobComponent],
      providers: [
        { provide: PrivateInferenceService, useValue: { available } },
        {
          provide: LearningObjectiveJobClient,
          useValue: {
            getHandle,
            cancel,
            read: vi
              .fn()
              .mockResolvedValue({ status: 'found', job: { ...job, state: 'cancelled' } }),
            apply: vi.fn(),
          },
        },
        {
          provide: QuizStoreService,
          useValue: {
            syncRoomId: () => 'test',
            getQuizById: () => ({
              questions: [{ enabled: true, type: 'SINGLE_CHOICE', answers: [{ isCorrect: true }] }],
            }),
            getLearningObjectiveBundle: () => ({ objectives: [] }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(LearningObjectiveJobComponent);
    fixture.componentRef.setInput('quizId', quizId);
    fixture.componentRef.setInput('editor', true);
    fixture.detectChanges();
    getHandle.mockReturnValue({ access });
    fixture.componentInstance.job.set(job);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const abort = Array.from(host.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Abbrechen',
    )!;
    abort.focus();
    available.set(false);
    fixture.detectChanges();
    expect(host.textContent).not.toContain('Lernzielauftrag starten');
    expect(host.querySelector('mat-progress-bar')).not.toBeNull();
    expect(document.activeElement).toBe(abort);
    abort.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const status = host.querySelector('[role="status"]');
    expect(cancel).toHaveBeenCalledExactlyOnceWith(access);
    expect(document.activeElement).toBe(status);
    expect(status?.textContent).toContain('Lernzielauftrag abgebrochen');
  });
});
