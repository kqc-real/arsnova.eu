import { PrivateInferenceService } from '../../../core/private-inference.service';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { QuizStoreService } from '../data/quiz-store.service';
import { LearningObjectiveJobClient } from './learning-objective-job.client';
import { LearningObjectiveJobComponent } from './learning-objective-job.component';

describe('LearningObjectiveJobComponent', () => {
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
});
