import { TestBed } from '@angular/core/testing';
import type { StartLearningObjectiveJobOutput } from '@arsnova/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { QuizStoreService } from '../data/quiz-store.service';
import { LearningObjectiveJobClient } from './learning-objective-job.client';
import { LearningObjectiveJobComponent } from './learning-objective-job.component';

describe('LearningObjectiveJobComponent', () => {
  it('keeps focus in the editor and announces a pending or full queue once', async () => {
    let finish!: (result: StartLearningObjectiveJobOutput) => void;
    const start = vi.fn(
      () =>
        new Promise<StartLearningObjectiveJobOutput>((resolve) => {
          finish = resolve;
        }),
    );
    TestBed.configureTestingModule({
      imports: [LearningObjectiveJobComponent],
      providers: [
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
    finish({ status: 'full' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(status);
    expect(status.textContent).toContain('Die Warteschlange ist voll');
    expect(startButton.disabled).toBe(false);
    expect(start).toHaveBeenCalledTimes(1);
  });
});
