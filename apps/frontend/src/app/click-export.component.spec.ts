import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClickExportComponent, EXPORT_DEADLINE } from './click-export.component';
import { QuizStoreService } from './features/quiz/data/quiz-store.service';

describe('ClickExportComponent', () => {
  beforeEach(() => {
    const lang = document.documentElement.lang;
    document.documentElement.lang = 'de';
    return () => {
      document.documentElement.lang = lang;
    };
  });

  function setup() {
    const state = signal<'loading' | 'ready' | 'fallback'>('loading');
    const quizzes = signal<{ id: string; name: string }[]>([]);
    const exportQuiz = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: EXPORT_DEADLINE, useValue: '2027-02-19T00:00:00+01:00' },
        { provide: QuizStoreService, useValue: { localExportState: state, quizzes, exportQuiz } },
      ],
    });
    const fixture = TestBed.createComponent(ClickExportComponent);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    return { state, quizzes, exportQuiz, fixture, page };
  }

  it('trennt den Fristtext und das Datum durch ein Leerzeichen', () => {
    const { page } = setup();
    expect(page.querySelector('main p b')?.parentElement?.textContent?.trim()).toBe(
      'Download möglich bis einschließlich 18. Februar 2027',
    );
  });

  it('zeigt bis zum Abgleich weder eine leere Sammlung noch veraltete Downloads', () => {
    const { state, quizzes, fixture, page } = setup();
    expect(page.querySelector('[role=status]')?.textContent).toContain('werden geladen');
    expect(page.textContent).not.toContain('Kein Quiz gefunden');
    quizzes.set([{ id: 'a', name: 'Vorlesung 1' }]);
    fixture.detectChanges();
    expect(page.querySelector('button')).toBeNull();
    quizzes.set([{ id: 'a', name: 'Vorlesung 2' }]);
    state.set('ready');
    fixture.detectChanges();
    expect(page.querySelector('button')?.getAttribute('aria-label')).toBe(
      'Herunterladen – Vorlesung 2',
    );
    expect(page.textContent).not.toContain('werden geladen');
  });

  it('zeigt den Hinweis zur leeren Sammlung erst nach dem Laden', () => {
    const { state, fixture, page } = setup();
    state.set('ready');
    fixture.detectChanges();
    expect(page.textContent).toContain('Kein Quiz gefunden');
    expect(page.querySelector('button')).toBeNull();
  });

  it('bietet die lokale Kopie mit Warnung an und behält bei einem Fehler den Fokus', () => {
    const { state, quizzes, exportQuiz, fixture, page } = setup();
    quizzes.set([{ id: 'a', name: 'Lokaler Stand' }]);
    state.set('fallback');
    fixture.detectChanges();
    expect(page.querySelector('[role=status]')?.textContent).toContain('nicht vollständig');
    const button = page.querySelector('button')!;
    exportQuiz.mockImplementation(() => {
      throw new Error('test');
    });
    button.focus();
    button.click();
    fixture.detectChanges();
    expect(exportQuiz).toHaveBeenCalledWith('a');
    expect(page.querySelector('[role=alert]')?.textContent).toContain('fehlgeschlagen');
    expect(document.activeElement).toBe(button);
    expect(button.disabled).toBe(false);
  });
});
