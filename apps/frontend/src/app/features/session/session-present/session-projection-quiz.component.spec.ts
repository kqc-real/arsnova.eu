import '@angular/common/locales/global/de';
import { LOCALE_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, beforeEach } from 'vitest';
import {
  QuestionTypeEnum,
  type HostCurrentQuestionDTO,
  type QuestionType,
} from '@arsnova/shared-types';
import { ThemePresetService } from '../../../core/theme-preset.service';
import { SessionProjectionQuizComponent } from './session-projection-quiz.component';

const readingHints = {
  SINGLE_CHOICE: 'Gleich wählst du eine Antwort aus.',
  MULTIPLE_CHOICE: 'Gleich wählst du alle zutreffenden Antworten aus.',
  SURVEY: 'Gleich kannst du deine Auswahl treffen.',
  RATING: 'Gleich wählst du einen Wert auf der Skala.',
  NUMERIC_ESTIMATE: 'Gleich gibst du deinen Schätzwert ein.',
  SHORT_TEXT: 'Gleich gibst du eine kurze Antwort ein.',
  FREETEXT: 'Gleich kannst du deine Antwort frei formulieren.',
  MATCHING: 'Gleich ordnest du zusammengehörige Elemente einander zu.',
  ORDERING: 'Gleich bringst du die Elemente in die richtige Reihenfolge.',
  CATEGORIZATION: 'Gleich ordnest du jedes Element einer Kategorie zu.',
} satisfies Record<QuestionType, string>;

function choiceQuestion(overrides: Partial<HostCurrentQuestionDTO> = {}): HostCurrentQuestionDTO {
  return {
    questionId: '11111111-1111-4111-8111-111111111111',
    order: 0,
    totalQuestions: 5,
    text: 'Was ist 2 + 2?',
    type: 'SINGLE_CHOICE',
    difficulty: 'EASY',
    showQuestionTypeIndicators: true,
    answers: [
      { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', text: 'Drei', isCorrect: false },
      { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', text: 'Vier', isCorrect: true },
    ],
    ...overrides,
  };
}

describe('SessionProjectionQuizComponent', () => {
  let fixture: ComponentFixture<SessionProjectionQuizComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SessionProjectionQuizComponent],
      providers: [{ provide: LOCALE_ID, useValue: 'de' }],
    }).compileComponents();
    fixture = TestBed.createComponent(SessionProjectionQuizComponent);
  });

  it('trennt Frage und Antwortoptionen über MD3 primary-container vs. surface-container', () => {
    const styles = readFileSync(
      resolve(__dirname, 'session-projection-quiz.component.scss'),
      'utf8',
    );
    const playful = readFileSync(
      resolve(__dirname, '../../../../styles/playful-inner-chrome.scss'),
      'utf8',
    );

    expect(styles).toMatch(/\.session-projection-quiz__question\s*\{[^}]*primary-container/s);
    expect(styles).toMatch(/\.session-projection-quiz__stage\s*\{[^}]*surface-container-low/s);
    expect(styles).toMatch(/\.session-projection-quiz__answer\s*\{[^}]*surface-container-lowest/s);
    expect(styles).toMatch(
      /\.session-projection-quiz__option-chip\s*\{[^}]*surface-container-lowest/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__answer-head\s*\{[^}]*align-items:\s*center/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__answer-head[\s\S]*?\.markdown-body\s*\{[^}]*display:\s*block/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__answer-head[\s\S]*?\.markdown-body\s*\{[^}]*align-items:\s*center/s,
    );
    expect(styles).toMatch(/\.session-projection-quiz__answer-head[\s\S]*?line-height:\s*1/s);
    expect(styles).toMatch(/\.session-projection-quiz__reading\s*\{\s*flex:\s*0 0 auto/s);
    expect(styles).toMatch(
      /\.session-projection-quiz__reading\s*\{[^}]*min-height:\s*clamp\(12\.5rem, 30vmin, 16\.5rem\)/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz--reading:not\(\.session-projection-quiz--split\)[\s\S]*?\.session-projection-quiz__question-body\s*\{[^}]*justify-content:\s*space-evenly/s,
    );
    expect(styles).toMatch(
      /mat-icon\.session-projection-quiz__reading-icon\s*\{[^}]*clamp\(4\.6rem, 12vmin, 8rem\)/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz--reading\.session-projection-quiz--with-visual[\s\S]*?\.session-projection-quiz__visual\s*\{[^}]*flex:\s*0 1 auto/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__numeric-facts li\s*\{[^}]*display:\s*grid[^}]*align-content:\s*center/s,
    );
    expect(styles).not.toMatch(
      /\.session-projection-quiz__answer\s*\{[^}]*align-self:\s*flex-start/s,
    );
    expect(styles).toMatch(/\.session-projection-quiz__answer\s*\{[^}]*break-inside:\s*avoid/s);
    expect(styles).not.toMatch(/session-projection-quiz__answer-leading-emoji/);
    expect(playful).toMatch(
      /\.session-present mat-card\.session-projection-quiz__question\s*\{[^}]*primary-container/s,
    );
    expect(playful).toMatch(
      /\.session-present mat-card\.session-projection-quiz__stage[\s\S]*?app-playful-inner-panel-muted/,
    );
    expect(playful).toMatch(
      /\.session-present mat-card\.session-present__board-card[\s\S]*?app-playful-inner-card-primary/,
    );
  });

  it('zentriert Presenter-Antwortseiten und gibt den Optionen deutlich mehr Abstand', () => {
    const styles = readFileSync(resolve(__dirname, 'projection-pages.component.scss'), 'utf8');

    expect(styles).toMatch(
      /\.projection-pages__page:has\(\.session-projection-quiz__answers\)[^{]*\{[^}]*justify-content:\s*center/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__answers\s*\{[^}]*gap:\s*clamp\(1\.75rem, 3\.6vh, 3rem\)/s,
    );
    expect(styles).toMatch(
      /\.projection-source--many-units[\s\S]*?\.session-projection-quiz__answers\s*\{[^}]*gap:\s*clamp\(0\.75rem, 1\.6vh, 1\.25rem\)/s,
    );
    expect(styles).toMatch(/app-projection-pages:not\(\[hidden\]\)\s*\{[^}]*display:\s*grid/s);
  });

  it('legt Teilnehmerreaktionen unter die Projektion statt über die Steuerung', () => {
    const styles = readFileSync(
      resolve(__dirname, 'session-projection-quiz.component.scss'),
      'utf8',
    );

    expect(styles).toMatch(
      /\.session-projection-quiz__emoji-reactions\s*\{[^}]*position:\s*static/s,
    );
    expect(styles).toMatch(
      /app-session-projection-quiz:has\(\.session-projection-quiz__emoji-reactions\)\s+app-projection-pages:not\(\[hidden\]\)[\s\S]*?height:\s*auto/,
    );
    expect(styles).not.toMatch(/inset-block-end:\s*0\.2rem/);
    expect(styles).not.toMatch(/--pq-reactions-reserve/);
  });

  it('hält die fünf Zwischenränge auf einer kurzen Projektion in der Bühne', () => {
    const styles = readFileSync(
      resolve(__dirname, 'session-projection-quiz.component.scss'),
      'utf8',
    );

    expect(styles).toMatch(
      /\.session-projection-quiz__leaderboard-page\s*\{[^}]*overflow:\s*hidden/s,
    );
    expect(styles).toMatch(/\.session-projection-quiz__leaderboard-item\s*\{[^}]*min-height:\s*0/s);
    expect(styles).toMatch(/@media \(max-height:\s*820px\)\s*\{/);
    expect(styles).toMatch(
      /@media \(max-height:\s*820px\)[\s\S]*\.session-projection-quiz__leaderboard-item\s*\{[^}]*padding:\s*0\.28rem 0\.65rem/s,
    );
    expect(styles).toMatch(
      /@media \(max-height:\s*820px\)[\s\S]*\.session-projection-quiz__leaderboard-medal--gold[\s\S]*font-size:\s*1\.25rem/,
    );
  });

  it('zeigt bei verborgener Beteiligung auch im zugänglichen Text keine Zähler oder Ersatzzahlen', () => {
    const question = choiceQuestion({
      votesHidden: true,
      type: 'RATING',
      answers: [],
      ratingMin: 1,
      ratingMax: 5,
    });
    fixture.componentRef.setInput('question', question);
    fixture.componentRef.setInput('participantCount', 37);
    fixture.componentRef.setInput('voteProgress', {
      questionId: question.questionId,
      questionOrder: 0,
      round: 1,
      totalVotes: 19,
    });
    for (const phase of ['ACTIVE', 'PAUSED', 'DISCUSSION', 'RESULTS']) {
      fixture.componentRef.setInput('status', phase);
      if (phase === 'RESULTS')
        fixture.componentRef.setInput('question', {
          ...question,
          ratingPercentages: { '3': 40, '5': 60 },
          ratingAvg: 4.2,
        });
      fixture.detectChanges();
      const root = fixture.nativeElement as HTMLElement;
      expect(root.querySelector('.session-projection-quiz__progress')).toBeNull();
      const labels = Array.from(root.querySelectorAll('[aria-label],[title]'), (element) =>
        [element.getAttribute('aria-label'), element.getAttribute('title')].join(' '),
      );
      expect([root.textContent, ...labels].join(' ')).not.toMatch(
        /\b(37|19)\b|hat bewertet|haben bewertet|Stimmen|abgestimmt/,
      );
      expect(fixture.componentInstance.hasLiveRatingPages()).toBe(false);
      expect(fixture.componentInstance.showLiveRatingDistribution()).toBe(false);
      expect(root.textContent).not.toContain(
        'Auf der nächsten Seite siehst du die Verteilung live.',
      );
      if (phase === 'ACTIVE') {
        expect(root.querySelectorAll('.session-projection-quiz__rating-scale-value')).toHaveLength(
          5,
        );
        expect(root.querySelector('.session-projection-quiz__bar-fill')).toBeNull();
      }
      if (phase === 'RESULTS') expect(root.textContent).toMatch(/40\s*%[\s\S]*60\s*%/);
    }
  });

  it('zeigt in der Lesephase den Fragetext ohne Antwortoptionen', () => {
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'QUESTION_OPEN');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Was ist 2 + 2?');
    expect(text).toContain('Lesephase');
    expect(text).toContain('Lesephase – Gleich wählst du eine Antwort aus.');
    expect(text).toContain('menu_book');
    expect(fixture.nativeElement.querySelector('.session-projection-quiz__reading')).toBeTruthy();
    expect(text).not.toContain('Drei');
    expect(text).not.toContain('Vier');
  });

  it.each(QuestionTypeEnum.options)('zeigt den passenden Lesehinweis für %s', (type) => {
    fixture.componentRef.setInput('question', choiceQuestion({ type, answers: [] }));
    fixture.componentRef.setInput('status', 'QUESTION_OPEN');
    fixture.detectChanges();

    const hint = fixture.nativeElement.querySelector('.session-projection-quiz__reading span');
    expect(hint?.textContent).toBe(`Lesephase – ${readingHints[type]}`);
  });

  it('zeigt den Lesefortschritt und Alle sind bereit nur für die ganze Session', async () => {
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'QUESTION_OPEN');
    fixture.componentRef.setInput('participantCount', 4);
    fixture.componentRef.setInput('readingReady', {
      readyCount: 2,
      connectedCount: 3,
      allConnectedReady: false,
    });
    fixture.detectChanges();
    const status = (fixture.nativeElement as HTMLElement).querySelector(
      '.projection-pages__status',
    );

    expect(status?.textContent).toContain('2 von 4 bereit');
    expect(status?.querySelector('[data-testid="presenter-all-ready"]')).toBeNull();

    fixture.componentRef.setInput('readingReady', {
      readyCount: 3,
      connectedCount: 3,
      allConnectedReady: true,
    });
    fixture.detectChanges();
    await Promise.resolve();
    expect(status?.querySelector('[data-testid="presenter-all-ready"]')).toBeNull();

    fixture.componentRef.setInput('readingReady', {
      readyCount: 4,
      connectedCount: 4,
      allConnectedReady: true,
    });
    fixture.detectChanges();
    await Promise.resolve();
    expect(status?.querySelector('[data-testid="presenter-all-ready"]')?.textContent).toContain(
      'Alle sind bereit',
    );
    expect(status?.querySelector('[data-testid="presenter-reading-progress"]')).toBeNull();
  });

  it('wechselt die Phase auf Abstimmung beendet und markiert volle Abstimmung', () => {
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.componentRef.setInput('participantCount', 3);
    fixture.componentRef.setInput('countdownSeconds', 0);
    fixture.componentRef.setInput('voteProgress', {
      questionId: '11111111-1111-4111-8111-111111111111',
      questionOrder: 0,
      round: 1,
      totalVotes: 2,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Abstimmung beendet');
    expect(fixture.nativeElement.querySelector('[data-testid="presenter-all-voted"]')).toBeNull();

    fixture.componentRef.setInput('voteProgress', {
      questionId: '11111111-1111-4111-8111-111111111111',
      questionOrder: 0,
      round: 1,
      totalVotes: 3,
    });
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="presenter-all-voted"]')?.textContent,
    ).toContain('Alle haben abgestimmt');
  });

  it('zeigt in der neuen Abstimmungsrunde keinen Fortschritt aus der vorherigen Runde oder Frage', () => {
    const question = choiceQuestion({ currentRound: 2, totalVotes: 0 });
    const progress = {
      questionId: question.questionId,
      questionOrder: question.order,
      round: 2,
      totalVotes: 3,
    };
    fixture.componentRef.setInput('question', question);
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.componentRef.setInput('participantCount', 3);

    fixture.componentRef.setInput('voteProgress', { ...progress, round: 1 });
    fixture.detectChanges();
    expect(fixture.componentInstance.liveVoteCount()).toBe(0);

    fixture.componentRef.setInput('voteProgress', {
      ...progress,
      questionId: '22222222-2222-4222-8222-222222222222',
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.liveVoteCount()).toBe(0);

    fixture.componentRef.setInput('voteProgress', progress);
    fixture.detectChanges();
    expect(fixture.componentInstance.liveVoteCount()).toBe(3);
    expect(fixture.nativeElement.querySelector('[data-testid="presenter-all-voted"]')).toBeTruthy();
  });

  it('blendet optionale Impulse in der Lesephase aus', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        text: '### Wie groß ist die Fläche des Rechtecks?\n\nDie Seiten sind 3 cm und 5 cm lang.\n\nOptionaler Impuls: [Lösungsweg](https://example.org/rectangle).',
      }),
    );
    fixture.componentRef.setInput('status', 'QUESTION_OPEN');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Rechtecks');
    expect(text).toContain('3 cm und 5 cm');
    expect(text).not.toContain('Optionaler Impuls');
    expect(text).not.toContain('Lösungsweg');
    expect(text).not.toContain('example.org/rectangle');
  });

  it('zeigt während der Abstimmung die Optionen ohne Lösung', () => {
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.componentRef.setInput('participantCount', 20);
    fixture.componentRef.setInput('voteProgress', {
      questionId: '11111111-1111-4111-8111-111111111111',
      questionOrder: 0,
      round: 1,
      totalVotes: 10,
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Drei');
    expect(text).toContain('Vier');
    expect(text).toContain('50');
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__progress mat-icon')
        ?.textContent,
    ).toContain('how_to_vote');
    expect(text).not.toContain('check_circle');
    expect(text).not.toContain('cancel');
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__answer-result-icon'),
    ).toBeNull();
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__answer--correct'),
    ).toBeNull();
    expect(fixture.nativeElement.querySelector('button, input, select, textarea, form')).toBeNull();
  });

  it('harmonisiert führende Emoji-Shortcuts mit dem Optionstext', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'SURVEY',
        answers: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            text: '😐 Ganz okay',
            isCorrect: false,
          },
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            text: 'Bereit 😄',
            isCorrect: false,
          },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const emoji = fixture.nativeElement.querySelector(
      '.session-projection-quiz__answer-head .answer-leading-emoji',
    ) as HTMLElement | null;
    const text = fixture.nativeElement.querySelector(
      '.session-projection-quiz__answer-head .answer-leading-emoji-text',
    ) as HTMLElement | null;
    expect(emoji?.textContent).toBe('😐');
    expect(text?.textContent).toContain('Ganz okay');
    expect(
      fixture.nativeElement.querySelectorAll(
        '.session-projection-quiz__answer-head .answer-leading-emoji',
      ).length,
    ).toBe(1);
  });

  it('verdichtet vier lange Antwortoptionen für eine überlauffreie Presenter-Bühne', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'MULTIPLE_CHOICE',
        answers: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            text: 'Vorwissen zu Beginn einer Stunde aktivieren',
            isCorrect: true,
          },
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            text: 'Prüfungsnoten ohne Identitätsnachweis erheben',
            isCorrect: false,
          },
          {
            id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            text: 'Ziel anhand einer einzigen Abstimmung abschließend bewerten',
            isCorrect: false,
          },
          {
            id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
            text: 'Missverständnisse mitten in der Stunde sichtbar machen',
            isCorrect: true,
          },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="presenter-quiz-stage"]',
    ) as HTMLElement;
    expect(stage.classList.contains('session-projection-quiz--dense-answers')).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('.session-projection-quiz__answer')).toHaveLength(
      4,
    );
  });

  it('zeigt Bewertungsskala und laufende Verteilung auf zwei synchronisierten Seiten', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'RATING',
        answers: [],
        ratingMin: 1,
        ratingMax: 5,
        ratingLabelMin: 'Sehr unwahrscheinlich',
        ratingLabelMax: 'Sehr wahrscheinlich',
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const labels = fixture.nativeElement.querySelector(
      '.session-projection-quiz__rating-labels',
    ) as HTMLElement | null;
    const poles = fixture.nativeElement.querySelectorAll(
      '.session-projection-quiz__rating-pole',
    ) as NodeListOf<HTMLElement>;
    const icons = labels?.querySelectorAll(
      ':scope > .session-projection-quiz__rating-pole-icon',
    ) as NodeListOf<HTMLElement> | undefined;
    const scaleGroup = labels?.closest('[data-projection-unit]');
    expect(
      scaleGroup?.querySelectorAll('.session-projection-quiz__rating-scale-value'),
    ).toHaveLength(5);
    expect(poles).toHaveLength(2);
    expect(icons).toHaveLength(2);
    expect(icons?.[0]?.textContent).toContain('first_page');
    expect(icons?.[1]?.textContent).toContain('last_page');
    expect(poles[0]?.querySelector('.session-projection-quiz__rating-pole-icon')).toBeNull();
    expect(poles[0]?.textContent).toContain('Sehr unwahrscheinlich');
    expect(poles[1]?.textContent).toContain('Sehr wahrscheinlich');
    expect(fixture.componentInstance.hasLiveRatingPages()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain(
      'Auf der nächsten Seite siehst du die Verteilung live.',
    );
    expect(fixture.componentInstance.currentContentPageCount()).toBe(2);
    expect(
      fixture.nativeElement.querySelectorAll('.session-projection-quiz__rating-scale-value'),
    ).toHaveLength(5);
    expect(fixture.nativeElement.querySelector('.session-projection-quiz__bar-fill')).toBeNull();

    fixture.componentInstance.onContentPageCount(3);
    expect(fixture.componentInstance.currentContentPageCount()).toBe(4);
    fixture.componentRef.setInput('pageIndex', 2);
    expect(fixture.componentInstance.contentPageIndex()).toBe(2);
    expect(fixture.componentInstance.showLiveRatingDistribution()).toBe(false);
    fixture.componentRef.setInput('pageIndex', 3);
    expect(fixture.componentInstance.contentPageIndex()).toBe(0);
    expect(fixture.componentInstance.showLiveRatingDistribution()).toBe(true);
    fixture.componentInstance.onContentPageCount(2);
    expect(fixture.componentInstance.currentContentPageCount()).toBe(5);
    fixture.componentRef.setInput('pageIndex', 4);
    expect(fixture.componentInstance.contentPageIndex()).toBe(1);

    fixture.componentRef.setInput('pageIndex', 3);
    fixture.componentRef.setInput('voteProgress', {
      questionId: '11111111-1111-4111-8111-111111111111',
      questionOrder: 0,
      round: 1,
      totalVotes: 3,
      ratingDistribution: { '1': 1, '5': 2 },
      ratingAvg: 3.7,
      ratingMedian: 5,
      ratingStdDev: 1.9,
    });
    fixture.detectChanges();

    const bars = fixture.nativeElement.querySelectorAll('.session-projection-quiz__bar-fill');
    expect(bars).toHaveLength(5);
    expect(bars[0]?.style.width).toBe('33%');
    expect(bars[4]?.style.width).toBe('67%');
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__rating-statistics'),
    ).toBeNull();

    fixture.componentRef.setInput('voteProgress', {
      questionId: '11111111-1111-4111-8111-111111111111',
      questionOrder: 0,
      round: 1,
      totalVotes: 4,
      ratingDistribution: { '1': 1, '5': 3 },
      ratingAvg: 4,
      ratingMedian: 5,
      ratingStdDev: 1.7,
    });
    fixture.componentRef.setInput('countdownSeconds', 0);
    fixture.detectChanges();
    expect(bars[4]?.style.width).toBe('75%');
    const statistics = fixture.nativeElement.querySelector(
      '.session-projection-quiz__rating-statistics',
    ) as HTMLElement | null;
    expect(statistics?.textContent).toContain('Stimmen');
    expect(statistics?.textContent).toContain('Mittelwert');
    expect(statistics?.textContent).toContain('Median');
    expect(statistics?.textContent).toContain('Standardabweichung');
    expect(statistics?.textContent).toContain('4,0');
    expect(statistics?.textContent).toContain('5,0');
    expect(statistics?.textContent).toContain('1,7');

    const styles = readFileSync(
      resolve(__dirname, 'session-projection-quiz.component.scss'),
      'utf8',
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__rating-labels\s*\{[^}]*clamp\(1rem, 2\.2vmin, 1\.4rem\)/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__rating\s*\{[^}]*--pq-rating-pole-icon:\s*clamp\(1\.75rem, 4\.4vmin, 2\.75rem\)/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__rating-pole-icon--min\s*\{[^}]*grid-column:\s*1/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__rating-pole-icon--max\s*\{[^}]*grid-column:\s*3/s,
    );
    expect(styles).toMatch(
      /mat-icon\.session-projection-quiz__rating-pole-icon\s*\{[^}]*width:\s*var\(--pq-rating-pole-icon\)/s,
    );
    expect(styles).not.toMatch(
      /\.session-projection-quiz__rating-pole[^}]*margin-inline-(?:start|end):\s*-/s,
    );
    expect(styles).toMatch(/\.session-projection-quiz__rating\s*\{[^}]*--pq-rating-index:/s);
    expect(styles).toMatch(
      /\.session-projection-quiz__bar,\s*\.session-projection-quiz__rating-labels\s*\{[^}]*grid-template-columns:\s*subgrid/s,
    );
    expect(styles).toMatch(/\.session-projection-quiz__rating-axis\s*\{[^}]*grid-column:\s*2/s);
  });

  it('hält Bewertungsfrage, Ergebnis und Statistik in der breiten Ergebnisübersicht zusammen', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'RATING',
        answers: [],
        ratingMin: 1,
        ratingMax: 10,
        ratingCount: 4,
        ratingDistribution: { '1': 1, '5': 1, '9': 2 },
        ratingAvg: 6,
      }),
    );
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz--rating-overview'),
    ).not.toBeNull();
    expect(fixture.componentInstance.displayedRatingAverage()).toBe(6);
    expect(fixture.componentInstance.displayedRatingMedian()).toBe(7);
    expect(fixture.componentInstance.displayedRatingStdDev()).toBeCloseTo(3.32, 2);

    const paginationStyles = readFileSync(
      resolve(__dirname, 'projection-pages.component.scss'),
      'utf8',
    );
    expect(paginationStyles).toMatch(
      /\.session-projection-quiz--rating-overview\s*\{[^}]*grid-template-areas:\s*'question stage'/s,
    );
  });

  it('zeigt nach der Freigabe Verteilung und richtige Antwort', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        voteDistribution: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            text: 'Drei',
            isCorrect: false,
            voteCount: 4,
            votePercentage: 40,
          },
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            text: 'Vier',
            isCorrect: true,
            voteCount: 6,
            votePercentage: 60,
          },
        ],
        totalVotes: 10,
      }),
    );
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('40');
    expect(text).toContain('60');
    expect(text).toContain('check_circle');
    expect(text).toContain('cancel');
    const answers = fixture.nativeElement.querySelectorAll(
      '.session-projection-quiz__answer',
    ) as NodeListOf<HTMLElement>;
    expect(answers[0].classList.contains('session-projection-quiz__answer--wrong')).toBe(true);
    expect(answers[1].classList.contains('session-projection-quiz__answer--correct')).toBe(true);
    expect(
      answers[0].querySelector('.session-projection-quiz__answer-wrong-icon mat-icon')?.textContent,
    ).toContain('cancel');
    expect(answers[1].querySelector('.session-projection-quiz__answer-correct-icon')).toBeTruthy();
    expect(
      answers[1].querySelector('.session-projection-quiz__answer-correct-icon mat-icon')
        ?.textContent,
    ).toContain('check_circle');
    const projectionStyles = readFileSync(
      resolve(__dirname, 'session-projection-quiz.component.scss'),
      'utf8',
    );
    expect(projectionStyles).toMatch(
      /\.session-projection-quiz__answer--correct\s*\{[^}]*background:\s*light-dark\(\s*color-mix\(in srgb, var\(--arsnova-bar-correct\) 22%,[^\n]*\n\s*color-mix\(in srgb, var\(--arsnova-bar-correct\) 46%,[^}]*color:\s*var\(--mat-sys-on-surface\)/s,
    );
    expect(projectionStyles).toMatch(
      /\.session-projection-quiz__answer-correct-icon\s*\{[^}]*background:\s*var\(--arsnova-bar-correct\)[^}]*color:\s*var\(--arsnova-bar-correct-on\)/s,
    );
    expect(projectionStyles).toMatch(
      /\.session-projection-quiz__answer-wrong-icon\s*\{[^}]*background:\s*var\(--arsnova-bar-wrong\)[^}]*color:\s*#fff/s,
    );
    expect(projectionStyles).not.toMatch(
      /\.session-projection-quiz__answer--(?:correct|wrong)\s*\{[^}]*box-shadow:/s,
    );
    const fills = fixture.nativeElement.querySelectorAll(
      '.session-projection-quiz__bar-fill',
    ) as NodeListOf<HTMLElement>;
    expect(fills[0].classList.contains('session-projection-quiz__bar-fill--correct')).toBe(false);
    expect(fills[1].classList.contains('session-projection-quiz__bar-fill--correct')).toBe(true);
    expect(
      fixture.nativeElement.querySelectorAll('.session-projection-quiz__bar-track').length,
    ).toBe(2);
    const barValues = fixture.nativeElement.querySelectorAll(
      '.session-projection-quiz__bar-track .session-projection-quiz__bar-value',
    ) as NodeListOf<HTMLElement>;
    expect(Array.from(barValues, (value) => value.textContent?.replace(/\s/g, ''))).toEqual([
      '40%',
      '60%',
    ]);
    expect(fixture.nativeElement.querySelector('.session-projection-quiz__answer-pct')).toBeNull();
  });

  it.each([
    { type: 'SINGLE_CHOICE', expectedCorrect: 1, expectedWrong: 1 },
    { type: 'SURVEY', expectedCorrect: 0, expectedWrong: 0 },
  ] as const)(
    'markiert bei $type ohne Stimmverteilung $expectedCorrect richtige und $expectedWrong falsche Optionen',
    ({ type, expectedCorrect, expectedWrong }) => {
      fixture.componentRef.setInput('question', choiceQuestion({ type }));
      fixture.componentRef.setInput('status', 'RESULTS');
      fixture.detectChanges();

      const answers = fixture.nativeElement.querySelector('.session-projection-quiz__answers');
      expect(answers?.children).toHaveLength(2);
      expect(answers?.querySelectorAll('.session-projection-quiz__answer--correct')).toHaveLength(
        expectedCorrect,
      );
      expect(
        answers?.querySelectorAll(
          '.session-projection-quiz__answer--correct .session-projection-quiz__answer-correct-icon',
        ),
      ).toHaveLength(expectedCorrect);
      expect(
        answers?.querySelectorAll(
          '.session-projection-quiz__answer--wrong .session-projection-quiz__answer-wrong-icon',
        ),
      ).toHaveLength(expectedWrong);
      expect(
        answers?.querySelectorAll('.session-projection-quiz__answer-result-icon'),
      ).toHaveLength(expectedCorrect + expectedWrong);
    },
  );

  it('ordnet das Leaderboard nach allen Ergebnis-Inhaltsseiten als letzte Seite ein', async () => {
    const emittedCounts: number[] = [];
    fixture.componentInstance.pageCount.subscribe((count) => emittedCounts.push(count));
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        voteDistribution: [
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            text: 'Vier',
            isCorrect: true,
            voteCount: 6,
            votePercentage: 100,
          },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.componentRef.setInput('pageContext', 'results-question-1');
    fixture.componentRef.setInput('leaderboard', [
      {
        rank: 1,
        nickname: 'Wal 1',
        kindergartenAnimalId: 34,
        totalScore: 120,
        correctCount: 1,
        totalQuestions: 1,
        totalResponseTimeMs: 900,
      },
    ]);
    fixture.componentRef.setInput('teamLeaderboard', [
      {
        rank: 1,
        teamName: 'Team Blau',
        teamColor: '#1565c0',
        totalScore: 100,
        memberCount: 3,
        averageScore: 100,
      },
    ]);
    fixture.componentRef.setInput('emojiReactions', {
      reactions: { '👏': 2 },
      total: 2,
    });
    fixture.componentRef.setInput('pageIndex', 3);
    fixture.detectChanges();

    expect(fixture.componentInstance.contentPageIndex()).toBe(3);
    expect(
      fixture.nativeElement.querySelector('[data-testid="presenter-results-leaderboard"]'),
    ).toBeNull();
    fixture.componentInstance.onContentPageCount(3);
    fixture.componentRef.setInput('pageIndex', 2);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="presenter-results-leaderboard"]'),
    ).toBeNull();
    expect(
      fixture.nativeElement
        .querySelector('app-projection-pages')
        ?.classList.contains('projection-pages--with-reactions'),
    ).toBe(true);

    fixture.componentRef.setInput('pageIndex', 3);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const leaderboard = fixture.nativeElement.querySelector(
      '[data-testid="presenter-results-leaderboard"]',
    ) as HTMLElement | null;
    expect(
      leaderboard?.querySelector('.session-projection-quiz__leaderboard-name')?.textContent?.trim(),
    ).toBe('Wal');
    expect(
      leaderboard
        ?.querySelector('img.session-projection-quiz__leaderboard-emoji')
        ?.getAttribute('src'),
    ).toMatch(/emoji_u1f433\.svg$/);
    expect(leaderboard?.textContent).toContain('120');
    expect(leaderboard?.textContent).toContain('Team Blau');
    expect(
      leaderboard?.querySelectorAll('.session-projection-quiz__leaderboard-medal--gold').length,
    ).toBe(2);
    expect(leaderboard?.querySelectorAll('.session-projection-quiz__leaderboard-fill').length).toBe(
      2,
    );
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="presenter-results-leaderboard"]'),
    ).toHaveLength(1);
    const reactions = fixture.nativeElement.querySelector(
      '[data-testid="presenter-emoji-reactions"]',
    ) as HTMLElement | null;
    expect(reactions?.textContent).toContain('👏');
    expect(reactions?.closest('app-projection-pages')).toBeNull();
    expect(
      leaderboard?.classList.contains('session-projection-quiz__leaderboard-page--with-reactions'),
    ).toBe(true);
    expect(fixture.componentInstance.contentPageIndex()).toBe(2);
    expect(emittedCounts).toContain(4);

    const pages = fixture.nativeElement.querySelector('app-projection-pages') as HTMLElement;
    expect(pages.hidden).toBe(true);
    expect(getComputedStyle(pages).display).toBe('none');
    expect(pages.textContent).toContain('Was ist 2 + 2?');
    expect(
      leaderboard?.querySelector('.session-projection-quiz__leaderboard-grid--teams'),
    ).not.toBeNull();

    fixture.componentRef.setInput('leaderboard', []);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__leaderboard-grid--teams'),
    ).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="presenter-results-leaderboard"]')
        ?.textContent,
    ).toContain('Team Blau');
    expect(fixture.nativeElement.querySelector('app-projection-pages')?.hidden).toBe(true);
  });

  it.each([
    { scores: [90, 80, 70, 60, 50], places: [1, 2, 3, 4, 5] },
    { scores: [90, 90, 70, 60, 50], places: [1, 1, 3, 4, 5] },
    { scores: [90, 80, 80, 60, 50], places: [1, 2, 2, 4, 5] },
    { scores: [90, 90, 90, 60, 50], places: [1, 1, 1, 4, 5] },
    { scores: [90, 80, 70, 70, 50], places: [1, 2, 3, 3, 5] },
    { scores: [90, 90, 70, 70, 70], places: [1, 1, 3, 3, 3] },
  ])(
    'vergibt die Medaillen bei der Punktefolge $scores nach geteilten Plätzen',
    ({ scores, places }) => {
      fixture.componentRef.setInput('question', choiceQuestion());
      fixture.componentRef.setInput('status', 'RESULTS');
      fixture.componentRef.setInput('pageIndex', 1);
      fixture.componentRef.setInput(
        'leaderboard',
        scores.map((totalScore, index) => ({
          rank: index + 1,
          nickname: `Person ${index + 1}`,
          totalScore,
          correctCount: 1,
          totalQuestions: 1,
          totalResponseTimeMs: 1000 + index,
        })),
      );
      fixture.componentInstance.onContentPageCount(1);
      fixture.detectChanges();

      const ranks = Array.from(
        fixture.nativeElement.querySelectorAll(
          '.session-projection-quiz__leaderboard-rank',
        ) as NodeListOf<HTMLElement>,
      );
      const medals = ['', '🥇', '🥈', '🥉'];
      expect(
        ranks.map((rank) => rank.querySelector('[aria-hidden="true"]')?.textContent?.trim() ?? ''),
      ).toEqual(places.map((place) => medals[place] ?? ''));
      expect(
        ranks.map((rank) => (rank.querySelector('.sr-only') ?? rank).textContent?.trim()),
      ).toEqual(places.map(String));
    },
  );

  it('zeigt die Teamplatzierung im Zwischenleaderboard erst bei positiven Punkten', () => {
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.componentRef.setInput('pageIndex', 1);
    const teams = ['Team Blau', 'Team Rot'].map((teamName, index) => ({
      rank: index + 1,
      teamName,
      teamColor: '#1565c0',
      memberCount: 2,
      totalScore: 0,
      averageScore: 0,
    }));
    fixture.componentRef.setInput('teamLeaderboard', teams);
    fixture.componentInstance.onContentPageCount(1);
    fixture.detectChanges();

    const leaderboard = fixture.nativeElement.querySelector(
      '[data-testid="presenter-results-leaderboard"]',
    ) as HTMLElement;
    const rankSelector = '.session-projection-quiz__leaderboard-rank';
    const scoreSelector = '.session-projection-quiz__leaderboard-score';
    const medalSelector = '.session-projection-quiz__leaderboard-medal';
    const leadSelector = '.session-projection-quiz__leaderboard-item--lead';
    const ranks = () => Array.from(leaderboard.querySelectorAll(rankSelector));
    expect(leaderboard.textContent).toContain('Team Blau');
    expect(leaderboard.textContent).toContain('Team Rot');
    expect(
      Array.from(leaderboard.querySelectorAll(scoreSelector), (score) => score.textContent?.trim()),
    ).toEqual(['0', '0']);
    expect(ranks().map((rank) => rank.textContent?.trim())).toEqual(['—', '—']);
    expect(ranks().map((rank) => rank.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
    expect(leaderboard.querySelector(medalSelector)).toBeNull();
    expect(leaderboard.querySelector(leadSelector)).toBeNull();

    fixture.componentRef.setInput('teamLeaderboard', [
      { ...teams[0], totalScore: 100, averageScore: 100 },
      teams[1],
    ]);
    fixture.detectChanges();

    expect(ranks().map((rank) => rank.querySelector('.sr-only')?.textContent)).toEqual(['1', '2']);
    expect(ranks().map((rank) => rank.getAttribute('aria-hidden'))).toEqual([null, null]);
    expect(
      Array.from(leaderboard.querySelectorAll(medalSelector), (medal) => medal.textContent?.trim()),
    ).toEqual(['🥇', '🥈']);
    expect(leaderboard.querySelectorAll(leadSelector)).toHaveLength(1);
  });

  it('zeigt im Zwischenleaderboard nur die Top 5 und nennt die Kappung', () => {
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.componentRef.setInput('pageContext', 'results-question-1');
    fixture.componentRef.setInput(
      'leaderboard',
      Array.from({ length: 7 }, (_, index) => ({
        rank: index + 1,
        nickname: `Person ${index + 1}`,
        totalScore: 70 - index,
        correctCount: 1,
        totalQuestions: 1,
        totalResponseTimeMs: 1000 + index,
      })),
    );
    fixture.componentRef.setInput(
      'teamLeaderboard',
      Array.from({ length: 6 }, (_, index) => ({
        rank: index + 1,
        teamName: `Team ${index + 1}`,
        teamColor: '#1565c0',
        totalScore: 60 - index,
        memberCount: 2,
        averageScore: 30,
      })),
    );
    fixture.componentInstance.onContentPageCount(1);
    fixture.componentRef.setInput('pageIndex', 1);
    fixture.detectChanges();

    const leaderboard = fixture.nativeElement.querySelector(
      '[data-testid="presenter-results-leaderboard"]',
    ) as HTMLElement | null;
    expect(leaderboard?.querySelectorAll('.session-projection-quiz__leaderboard-item').length).toBe(
      10,
    );
    expect(leaderboard?.textContent).toContain('Top 5 von 7');
    expect(leaderboard?.textContent).toContain('Top 5 von 6');
    expect(leaderboard?.textContent).toContain('Person 5');
    expect(leaderboard?.textContent).not.toContain('Person 6');
    expect(leaderboard?.textContent).toContain('Team 5');
    expect(leaderboard?.textContent).not.toContain('Team 6');
  });

  it.each(['SURVEY', 'RATING'] as const)(
    'hängt für den unbewerteten Fragetyp %s keine Leaderboard-Seite an',
    (type) => {
      const emittedCounts: number[] = [];
      fixture.componentInstance.pageCount.subscribe((count) => emittedCounts.push(count));
      fixture.componentRef.setInput(
        'question',
        choiceQuestion({
          type,
          answers: type === 'RATING' ? [] : choiceQuestion().answers,
          ...(type === 'RATING' ? { ratingMin: 1, ratingMax: 5 } : {}),
        }),
      );
      fixture.componentRef.setInput('status', 'RESULTS');
      fixture.componentRef.setInput('pageContext', `results-${type.toLowerCase()}`);
      fixture.componentRef.setInput('leaderboard', [
        {
          rank: 1,
          nickname: 'Ada',
          totalScore: 120,
          correctCount: 1,
          totalQuestions: 1,
          totalResponseTimeMs: 900,
        },
      ]);
      fixture.componentInstance.onContentPageCount(2);
      fixture.componentRef.setInput('pageIndex', 2);
      fixture.detectChanges();

      expect(fixture.componentInstance.hasLeaderboardPage()).toBe(false);
      expect(
        fixture.nativeElement.querySelector('[data-testid="presenter-results-leaderboard"]'),
      ).toBeNull();
      expect(emittedCounts).toContain(2);
      expect(emittedCounts).not.toContain(3);
    },
  );

  it('meldet vor der Messung keine vorläufige Seitenzahl, die den Reload-Index zurücksetzt', () => {
    const emittedCounts: number[] = [];
    fixture.componentInstance.pageCount.subscribe((count) => emittedCounts.push(count));
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.componentRef.setInput('pageContext', 'active-question-1');
    fixture.componentRef.setInput('pageIndex', 7);
    fixture.detectChanges();

    expect(fixture.componentInstance.contentPageIndex()).toBe(7);
    expect(emittedCounts).toEqual([]);

    fixture.componentInstance.onContentPageCount(8);
    fixture.detectChanges();
    expect(emittedCounts).toEqual([8]);
  });

  it('hängt außerhalb der Ergebnisphase keine Leaderboard-Seite an', () => {
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.componentRef.setInput('leaderboard', [
      {
        rank: 1,
        nickname: 'Ada',
        totalScore: 120,
        correctCount: 1,
        totalQuestions: 1,
        totalResponseTimeMs: 900,
      },
    ]);
    fixture.componentInstance.onContentPageCount(2);
    fixture.componentRef.setInput('pageIndex', 2);
    fixture.detectChanges();

    expect(fixture.componentInstance.hasLeaderboardPage()).toBe(false);
    expect(
      fixture.nativeElement.querySelector('[data-testid="presenter-results-leaderboard"]'),
    ).toBeNull();
  });

  it('markiert die Lesephase als volle Projektionsbühne', () => {
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'QUESTION_OPEN');
    fixture.detectChanges();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="presenter-quiz-stage"]',
    ) as HTMLElement;
    expect(stage.classList.contains('session-projection-quiz--reading')).toBe(true);
    expect(stage.classList.contains('session-projection-quiz--results')).toBe(false);
    expect(stage.classList.contains('session-projection-quiz--split')).toBe(false);
  });

  it('legt Abstimmung und Ergebnisse in ein Zweispalten-Raster', () => {
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="presenter-quiz-stage"]',
    ) as HTMLElement;
    expect(stage.classList.contains('session-projection-quiz--split')).toBe(true);
    expect(stage.querySelector('.session-projection-quiz__question')).toBeTruthy();
    expect(stage.querySelector('.session-projection-quiz__stage')).toBeTruthy();
  });

  it('spannt den Diskussionshinweis über beide Spalten', () => {
    fixture.componentRef.setInput('question', choiceQuestion({ type: 'NUMERIC_ESTIMATE' }));
    fixture.componentRef.setInput('status', 'DISCUSSION');
    fixture.detectChanges();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="presenter-quiz-stage"]',
    ) as HTMLElement;
    expect(stage.classList.contains('session-projection-quiz--split')).toBe(true);
    expect(stage.classList.contains('session-projection-quiz--discussion')).toBe(true);
    expect(stage.textContent).toContain('Tauscht euch kurz aus');
  });

  it('zeigt Zuordnungsoptionen während der Abstimmung ohne Lösungspaare', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'MATCHING',
        text: 'Ordne die Hauptstädte zu',
        answers: [],
        matchingPairs: [
          { leftId: 'l1', left: 'Berlin', rightId: 'r1', right: 'Deutschland' },
          { leftId: 'l2', left: 'Paris', rightId: 'r2', right: 'Frankreich' },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Berlin');
    expect(text).toContain('Deutschland');
    expect(text).toContain('Paris');
    expect(text).toContain('Frankreich');
    expect(text).toContain('Links');
    expect(text).toContain('Rechts');
    expect(
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.session-projection-quiz__option-chip',
        ),
      ).every((option) => option.hasAttribute('data-projection-unit')),
    ).toBe(true);
  });

  it('behält Datumsangaben in Matching-Chips und nummeriert sie nicht in 1. um', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'MATCHING',
        text: 'Ordne die Daten zu',
        answers: [],
        matchingPairs: [
          {
            leftId: 'l1',
            left: '9. November 1918',
            rightId: 'r1',
            right: 'Ausrufung der Republik',
          },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('9. November 1918');
    expect(text).not.toMatch(/^\s*1\.\s*November/m);
  });

  it('zeigt Reihenfolge- und Kategorie-Optionen während der Abstimmung', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'ORDERING',
        text: 'Bringe die Schritte in Reihenfolge',
        difficulty: 'HARD',
        answers: [],
        orderingItems: [
          { id: 'o1', text: 'Zuerst' },
          { id: 'o2', text: 'Danach' },
          { id: 'o3', text: 'Zuletzt' },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    let text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Zuerst');
    expect(text).toContain('Danach');
    expect(text).toContain('Zuletzt');
    expect(text).toContain('Schwer');
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__option-board--single h2')
        ?.textContent,
    ).toContain('Unsortierte Reihenfolge');
    expect(
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.session-projection-quiz__option-chip',
        ),
      ).every((option) => option.hasAttribute('data-projection-unit')),
    ).toBe(true);

    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'CATEGORIZATION',
        text: 'Ordne die Elemente zu',
        answers: [],
        categories: [
          { id: 'c1', name: 'Säugetiere' },
          { id: 'c2', name: 'Vögel' },
        ],
        categorizationItems: [
          { id: 'i1', text: 'Delfin', correctCategoryId: 'c1' },
          { id: 'i2', text: 'Adler', correctCategoryId: 'c2' },
        ],
      }),
    );
    fixture.detectChanges();
    text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Säugetiere');
    expect(text).toContain('Vögel');
    expect(text).toContain('Delfin');
    expect(text).toContain('Adler');
    const categorizationSections = fixture.nativeElement.querySelectorAll(
      '.session-projection-quiz__option-board > section',
    ) as NodeListOf<HTMLElement>;
    expect(categorizationSections).toHaveLength(2);
    expect(categorizationSections[0]?.querySelector('h2')?.textContent ?? '').toContain('Elemente');
    expect(categorizationSections[1]?.querySelector('h2')?.textContent ?? '').toContain(
      'Kategorien',
    );
    expect(
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
          '.session-projection-quiz__option-chip',
        ),
      ).every((option) => option.hasAttribute('data-projection-unit')),
    ).toBe(true);
    const boardStyles = readFileSync(
      resolve(__dirname, 'session-projection-quiz.component.scss'),
      'utf8',
    );
    expect(boardStyles).toMatch(
      /\.session-projection-quiz__option-board h2\s*\{[^}]*border-bottom:\s*1px solid var\(--mat-sys-outline-variant\)/s,
    );
    expect(boardStyles).toMatch(
      /\.session-projection-quiz__option-board h2\s*\{[^}]*margin:\s*0 0 clamp\(1rem, 2\.6vmin, 1\.55rem\)/s,
    );
    expect(boardStyles).toMatch(
      /\.session-projection-quiz__option-board:not\(\.session-projection-quiz__option-board--single\) ul\s*\{[^}]*align-content:\s*start/s,
    );
  });

  it('zeigt Schwierigkeit und Letzte-Frage-Hinweis wie in der Abstimmung', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        order: 4,
        totalQuestions: 5,
        difficulty: 'MEDIUM' as const,
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Mittel');
    expect(text).toContain('fitness_center');
    expect(text).toContain('Letzte Frage');
    expect(text).toContain('Drei');
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__pill--difficulty'),
    ).toBeTruthy();
  });

  it('blendet in der Lesephase auch strukturierte Optionen aus', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'MATCHING',
        text: 'Nur lesen',
        answers: [],
        matchingPairs: [{ leftId: 'l1', left: 'Berlin', rightId: 'r1', right: 'Deutschland' }],
      }),
    );
    fixture.componentRef.setInput('status', 'QUESTION_OPEN');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Nur lesen');
    expect(text).toContain('Lesephase');
    expect(text).not.toContain('Berlin');
    expect(text).not.toContain('Deutschland');
  });

  it('behält Bilder bei unveränderten Live-Daten und aktualisiert geändertes Markdown', () => {
    const question = choiceQuestion({
      text: '### AI image or real photo?\n\n![Roof](/assets/demo/Bettgestell%20auf%20der%20Dachspitze.png)',
    });
    question.answers[0]!.text = '![Option](https://example.com/option.png)';
    fixture.componentRef.setInput('question', question);
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();
    const images = () =>
      Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLImageElement>(
          '.projection-pages__source .markdown-body img',
        ),
      );
    const [roof, option] = images();
    expect(roof?.alt).toBe('Roof');
    expect(option?.alt).toBe('Option');

    fixture.componentRef.setInput('question', structuredClone(question));
    fixture.componentRef.setInput('countdownSeconds', 15);
    fixture.detectChanges();
    expect(images()[0]).toBe(roof);
    expect(images()[1]).toBe(option);

    fixture.componentRef.setInput('question', {
      ...question,
      text: '![Tree](https://example.com/tree.png)',
    });
    fixture.detectChanges();
    expect(images()[0]?.alt).toBe('Tree');
    expect(images()[1]).toBe(option);
  });

  it('zeigt die Würfelfrage mit lokalem Bild ohne externen Impuls oder Lösung', () => {
    const { quiz } = JSON.parse(
      readFileSync(resolve('src/assets/demo/quiz-demo-showcase.de.json'), 'utf8'),
    );
    const cube = quiz.questions[5];
    fixture.componentRef.setInput('question', choiceQuestion({ text: cube.text }));
    fixture.componentRef.setInput('status', 'QUESTION_OPEN');
    fixture.detectChanges();
    const stage = fixture.nativeElement.querySelector(
      '[data-testid="presenter-quiz-stage"]',
    ) as HTMLElement;
    const image = stage.querySelector('img');
    expect(image?.getAttribute('src')).toContain('/assets/demo/cube-3x3.webp');
    expect(image?.alt).toContain('Zauberwürfel');
    expect(stage.textContent).toContain('von allen Seiten');
    expect(stage.textContent).not.toContain('26');
    expect(stage.querySelector('a[href^="http"]')).toBeNull();
  });

  it('zeigt gebündelte Demo-Bilder im Fragetext', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        text: 'Siehe ![Dach](/assets/demo/Bettgestell%20auf%20der%20Dachspitze.png)',
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const image = fixture.nativeElement.querySelector(
      '.session-projection-quiz__title img, .session-projection-quiz__visual img',
    ) as HTMLImageElement | null;
    expect(image?.getAttribute('src')).toContain('/assets/demo/Bettgestell');
    expect(fixture.nativeElement.textContent).toContain('Siehe');
    const stage = fixture.nativeElement.querySelector(
      '[data-testid="presenter-quiz-stage"]',
    ) as HTMLElement;
    expect(stage.querySelector('img')).not.toBeNull();
  });

  it('erhält Bildnachweis und anschließende Hinweise im vollständigen Markdown', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        text: '### Titel\n\n![Dach](/assets/demo/bett.png)\n\n*[credit] Pass / Le Brun*\n\n*Hinweis*',
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const credit = fixture.nativeElement.querySelector(
      '.md-image-credit, .session-projection-quiz__visual-credit',
    ) as HTMLElement | null;
    expect(credit?.textContent?.trim()).toBe('Pass / Le Brun');
    expect(fixture.nativeElement.textContent).not.toContain('[credit]');
    expect(fixture.nativeElement.textContent).toContain('Hinweis');
  });

  it('zeigt Matching-Ergebnisse als Paarliste statt als Matrix', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'MATCHING',
        text: '### Ordne die Daten zu\n\n_Nur links das Ereignis wählen._',
        answers: [],
        matchingPairs: [
          {
            leftId: 'l1',
            left: '9. November 1918',
            rightId: 'r1',
            right: 'Ausrufung der Republik',
          },
        ],
        matchingStats: {
          totalVotes: 8,
          fullyCorrectCount: 6,
          pairHitRates: [],
          commonConfusions: [],
          selectionCounts: [
            {
              leftId: 'l1',
              left: '9. November 1918',
              rightId: 'r1',
              right: 'Ausrufung der Republik',
              count: 6,
            },
            {
              leftId: 'l1',
              left: '9. November 1918',
              rightId: 'r2',
              right: 'Anderes Ereignis',
              count: 2,
            },
          ],
        },
      }),
    );
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Ordne die Daten zu');
    expect(text).toContain('Nur links das Ereignis wählen');
    expect(text).toContain('9. November 1918');
    expect(text).toContain('Ausrufung der Republik');
    expect(text).toContain('75');
    expect(fixture.nativeElement.querySelector('app-presenter-distribution-matrix')).toBeNull();
    expect(fixture.nativeElement.querySelector('.session-projection-quiz__pair-list')).toBeTruthy();
    expect(
      fixture.nativeElement
        .querySelector('.session-projection-quiz__pair')
        ?.hasAttribute('data-projection-unit'),
    ).toBe(true);
  });

  it('verhindert CSS-seitig Umbrüche innerhalb strukturierter Projektionsoptionen', () => {
    const styles = readFileSync(
      resolve(__dirname, 'session-projection-quiz.component.scss'),
      'utf8',
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__option-chip\s*\{[^}]*break-inside:\s*avoid[^}]*page-break-inside:\s*avoid/s,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__pair\s*\{[^}]*break-inside:\s*avoid[^}]*page-break-inside:\s*avoid/s,
    );
  });

  it('zeigt das Fragenbild in der Abstimmung in der Visual-Spalte', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        text: '### Stimmung\n\n![Gesichter](https://example.com/faces.jpg)',
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector(
      '.session-projection-quiz__title img, .session-projection-quiz__visual img',
    ) as HTMLImageElement | null;
    expect(img?.getAttribute('src')).toBe('https://example.com/faces.jpg');
    expect(
      (fixture.nativeElement.querySelector('.session-projection-quiz__title') as HTMLElement | null)
        ?.innerHTML,
    ).toContain('faces.jpg');
  });

  it('bricht den Dezimalstellen-Hinweis unter „Komma oder Punkt möglich,“ um', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'NUMERIC_ESTIMATE',
        answers: [],
        numericInputType: 'DECIMAL',
        numericDecimalPlaces: 2,
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const stack = fixture.nativeElement.querySelector(
      '.session-projection-quiz__numeric-facts li:has(> span)',
    ) as HTMLElement | null;
    expect(stack).toBeTruthy();
    const lines = Array.from(stack?.querySelectorAll(':scope > span') ?? []).map((node) =>
      (node.textContent ?? '').trim(),
    );
    expect(lines).toEqual(['Komma oder Punkt möglich,', 'maximal 2 Nachkommastellen.']);
    expect(stack?.textContent).not.toContain('Komma oder Punkt möglich, maximal');
  });

  it('formatiert den Eingabebereich locale-spezifisch mit Dezimaltrennzeichen', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'NUMERIC_ESTIMATE',
        answers: [],
        numericInputType: 'DECIMAL',
        numericDecimalPlaces: 2,
        numericMin: 3,
        numericMax: 3.5,
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Erlaubte Eingabe: 3 bis 3,5');
    expect(text).not.toContain('3.5');
  });

  it('zeigt Eingabegrenzen mit konfigurierter Dezimalgenauigkeit statt Statistikrundung', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'NUMERIC_ESTIMATE',
        answers: [],
        numericInputType: 'DECIMAL',
        numericDecimalPlaces: 3,
        numericMin: 3.141,
        numericMax: 3.142,
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Erlaubte Eingabe: 3,141 bis 3,142');
    expect(text).not.toContain('3,14 bis 3,14');
  });

  it('zeigt Eingabegrenzen über 100 ohne Statistikrundung auf eine Nachkommastelle', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'NUMERIC_ESTIMATE',
        answers: [],
        numericInputType: 'DECIMAL',
        numericDecimalPlaces: 2,
        numericMin: 100.15,
        numericMax: 100.16,
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Erlaubte Eingabe: 100,15 bis 100,16');
    expect(text).not.toContain('100,2');
  });

  it('zeigt Display-KaTeX in Abstimmung und Ergebnis unter dem Bild', () => {
    const piQuestion = choiceQuestion({
      type: 'NUMERIC_ESTIMATE',
      text: '### Runde $\\pi$ auf zwei Dezimalstellen.\n\n![Pi](https://example.com/pi.gif)\n\nLeonhard Euler:\n\n$$e^{i \\pi} + 1 = 0$$\n\nKarl Weierstraß:\n\n$$\\pi = 1$$',
      answers: [],
    });
    fixture.componentRef.setInput('question', piQuestion);
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const math = fixture.nativeElement.querySelector(
      '.session-projection-quiz__title',
    ) as HTMLElement | null;
    expect(math?.innerHTML).toContain('katex');
    expect(math?.textContent).toContain('Leonhard Euler');
    expect(math?.textContent).toContain('Karl Weierstraß');
    expect(
      (fixture.nativeElement.querySelector('.session-projection-quiz__title') as HTMLElement | null)
        ?.innerHTML,
    ).toContain('Leonhard Euler');
    expect(
      fixture.nativeElement
        .querySelector('.session-projection-quiz__title img, .session-projection-quiz__visual img')
        ?.getAttribute('src'),
    ).toBe('https://example.com/pi.gif');

    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.session-projection-quiz__title')).toBeTruthy();

    fixture.componentRef.setInput('status', 'QUESTION_OPEN');
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__title .katex'),
    ).not.toBeNull();
    expect(
      (fixture.nativeElement.querySelector('.session-projection-quiz__title') as HTMLElement | null)
        ?.textContent,
    ).toContain('Leonhard Euler');
  });

  it('zeigt das Quiz-Motivbild nur bei der ersten Frage ohne eigenes Bild', () => {
    fixture.componentRef.setInput('question', choiceQuestion({ text: '### Ohne Bild' }));
    fixture.componentRef.setInput('motifImageUrl', 'https://example.com/motif.jpg');
    fixture.componentRef.setInput('motifImageCredit', 'Pass / Le Brun');
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector(
      '.session-projection-quiz__title img, .session-projection-quiz__visual img',
    ) as HTMLImageElement | null;
    expect(img?.getAttribute('src')).toBe('https://example.com/motif.jpg');
    const credit = fixture.nativeElement.querySelector(
      '.md-image-credit, .session-projection-quiz__visual-credit',
    ) as HTMLElement | null;
    expect(credit?.textContent?.trim()).toBe('Pass / Le Brun');
  });

  it('blendet das Quiz-Motivbild ab der zweiten Frage aus', () => {
    fixture.componentRef.setInput('question', choiceQuestion({ order: 1, text: '### Ohne Bild' }));
    fixture.componentRef.setInput('motifImageUrl', 'https://example.com/motif.jpg');
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector(
        '.session-projection-quiz__title img, .session-projection-quiz__visual img',
      ),
    ).toBeNull();
  });

  it('zeigt den Finger-Countdown groß, vollständig und oberhalb der Präsentation', () => {
    TestBed.inject(ThemePresetService).setPreset('spielerisch', { silent: true });
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.componentRef.setInput('countdownSeconds', 4);
    fixture.detectChanges();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="presenter-quiz-stage"]',
    ) as HTMLElement;
    expect(stage.classList.contains('session-projection-quiz--fingers')).toBe(false);
    const overlay = fixture.nativeElement.querySelector(
      '[data-testid="presenter-countdown-fingers"]',
    ) as HTMLElement | null;
    expect(overlay).toBeTruthy();
    expect(overlay?.querySelector('.countdown-fingers--present')).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__countdown')?.textContent,
    ).toContain('4');
    const fingerHost = overlay?.querySelector('app-countdown-fingers') as HTMLElement;
    const fingerImage = fingerHost.querySelector('img') as HTMLImageElement;
    expect(fingerHost.classList.contains('countdown-fingers-host--loaded')).toBe(false);
    fingerImage.dispatchEvent(new Event('load'));
    fixture.detectChanges();
    expect(fingerHost.classList.contains('countdown-fingers-host--loaded')).toBe(true);

    fixture.componentRef.setInput('countdownSeconds', 3);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__countdown')?.textContent,
    ).toContain('3');
    const nextFingerImage = fingerHost.querySelector('img:not([hidden])') as HTMLImageElement;
    nextFingerImage.dispatchEvent(new Event('load'));
    fixture.detectChanges();

    nextFingerImage.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fingerHost.classList.contains('countdown-fingers-host--loaded')).toBe(false);
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__countdown')?.textContent,
    ).toContain('3');
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__status-fingers'),
    ).toBeNull();
    const styles = readFileSync(
      resolve(
        process.cwd(),
        'src/app/features/session/session-present/session-projection-quiz.component.scss',
      ),
      'utf8',
    );
    expect(styles).toMatch(
      /app-session-projection-quiz:has\(\s*> \.session-projection-quiz__finger-overlay app-countdown-fingers\.countdown-fingers-host--loaded\s*\)\s*\.session-projection-quiz__countdown\s*\{\s*display: none;/,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__finger-overlay\s*\{[\s\S]*?position:\s*fixed/,
    );
    expect(styles).toMatch(/\.session-projection-quiz__finger-overlay\s*\{[\s\S]*?z-index:\s*1200/);
    expect(styles).toMatch(/\.session-projection-quiz__finger-overlay\s*\{[\s\S]*?inset:\s*0/);
    expect(styles).toMatch(
      /\.session-projection-quiz__finger-overlay\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3/,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__finger-overlay\s*\{[\s\S]*?app-countdown-fingers\s*\{[\s\S]*?grid-column:\s*3/,
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__finger-overlay\s*\{[\s\S]*?app-countdown-fingers\s*\{[\s\S]*?align-self:\s*end/,
    );
  });

  it('aktualisiert die sichtbare Countdown-Zahl vor der nächsten Seitenmessung', async () => {
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.componentRef.setInput('countdownSeconds', 3);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const visibleTimer = () => host.querySelector('.projection-pages__status [role="timer"]');
    expect(visibleTimer()?.textContent?.trim()).toBe('3');

    fixture.componentRef.setInput('countdownSeconds', 2);
    fixture.detectChanges();
    await Promise.resolve();
    expect(visibleTimer()?.textContent?.trim()).toBe('2');
  });

  it('hält die Frageschrift in Lese- und Antwortmodus gleich groß', () => {
    const styles = readFileSync(
      resolve(
        process.cwd(),
        'src/app/features/session/session-present/session-projection-quiz.component.scss',
      ),
      'utf8',
    );
    expect(styles).toMatch(
      /\.session-projection-quiz__title\s*\{[\s\S]*?font-size:\s*clamp\(1\.45rem,\s*3\.2vmin,\s*2\.25rem\)/,
    );
    expect(styles).not.toContain('clamp(1.85rem, 4.2vmin, 3rem)');
    const readingTitleBlock = styles.match(
      /\.session-projection-quiz--reading\s+\.session-projection-quiz__title\s*\{[^}]*\}/,
    )?.[0];
    expect(readingTitleBlock).toBeTruthy();
    expect(readingTitleBlock).not.toMatch(/font-size\s*:/);
  });

  it('erhält Frage, Code und Antworten vollständig für die Seitenteilung', () => {
    TestBed.inject(ThemePresetService).setPreset('spielerisch', { silent: true });
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        text: '### Für welche Creative-Coding-Umgebung wurde dieses Sketch geschrieben?\n\n```java\nvoid setup() {\n  size(130, 130, OPENGL);\n}\n```',
        answers: [
          { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', text: 'Groovy', isCorrect: false },
          { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', text: 'Processing', isCorrect: true },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.componentRef.setInput('countdownSeconds', 2);
    fixture.detectChanges();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="presenter-quiz-stage"]',
    ) as HTMLElement;
    expect(stage.classList.contains('session-projection-quiz--code')).toBe(true);
    expect(stage.classList.contains('session-projection-quiz--split')).toBe(true);
    expect(stage.classList.contains('session-projection-quiz--fingers')).toBe(false);
    expect(fixture.nativeElement.querySelector('app-countdown-fingers')).toBeNull();
    expect(stage.querySelector('.session-projection-quiz__countdown')?.textContent).toContain('2');
    const title = stage.querySelector('.session-projection-quiz__title') as HTMLElement;
    const code = stage.querySelector('pre') as HTMLElement;
    expect(title.textContent).toContain('Creative-Coding-Umgebung');
    expect(title.textContent).toContain('OPENGL');
    expect(code.textContent).toContain('size(130, 130, OPENGL)');
    expect(stage.querySelector('pre code')).toBeTruthy();
    expect(stage.textContent).toContain('Groovy');
    expect(stage.textContent).toContain('Processing');
  });

  it('zeigt in der Lesephase Code ohne Antwortoptionen', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        text: '### Für welche Creative-Coding-Umgebung wurde dieses Sketch geschrieben?\n\n```java\nvoid setup() {\n  size(130, 130, OPENGL);\n}\n```',
        answers: [
          { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', text: 'Groovy', isCorrect: false },
          { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', text: 'Processing', isCorrect: true },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'QUESTION_OPEN');
    fixture.detectChanges();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="presenter-quiz-stage"]',
    ) as HTMLElement;
    expect(stage.classList.contains('session-projection-quiz--reading')).toBe(true);
    expect(stage.classList.contains('session-projection-quiz--code')).toBe(true);
    expect(stage.classList.contains('session-projection-quiz--split')).toBe(true);
    expect(stage.querySelector('pre')?.textContent).toContain('size(130, 130, OPENGL)');
    expect(stage.textContent).toContain('Lesephase');
    expect(stage.textContent).toContain('menu_book');
    expect(stage.querySelector('.session-projection-quiz__reading-icon')).toBeTruthy();
    expect(stage.textContent).not.toContain('Groovy');
    expect(stage.textContent).not.toContain('Processing');
  });

  it('blendet den Finger-Countdown außerhalb der letzten Sekunden aus', () => {
    TestBed.inject(ThemePresetService).setPreset('spielerisch', { silent: true });
    fixture.componentRef.setInput('question', choiceQuestion());
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.componentRef.setInput('countdownSeconds', 12);
    fixture.detectChanges();

    const stage = fixture.nativeElement.querySelector(
      '[data-testid="presenter-quiz-stage"]',
    ) as HTMLElement;
    expect(stage.classList.contains('session-projection-quiz--fingers')).toBe(false);
    expect(fixture.nativeElement.querySelector('app-countdown-fingers')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__countdown')?.textContent,
    ).toContain('12');
  });

  it('zeigt in Runde 2 Vorher/Nachher und Wechselwähler statt nur 0 %', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        currentRound: 2,
        totalVotes: 0,
        voteDistribution: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            text: 'Drei',
            isCorrect: false,
            voteCount: 0,
            votePercentage: 0,
          },
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            text: 'Vier',
            isCorrect: true,
            voteCount: 0,
            votePercentage: 0,
          },
        ],
        roundComparison: {
          round1Total: 50,
          round2Total: 48,
          round1CorrectCount: 20,
          round2CorrectCount: 36,
          round1Distribution: [
            {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              text: 'KI-generiertes Bild',
              isCorrect: false,
              voteCount: 30,
              votePercentage: 60,
            },
            {
              id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
              text: 'Echtes Foto',
              isCorrect: true,
              voteCount: 20,
              votePercentage: 40,
            },
          ],
          round2Distribution: [
            {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              text: 'KI-generiertes Bild',
              isCorrect: false,
              voteCount: 12,
              votePercentage: 25,
            },
            {
              id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
              text: 'Echtes Foto',
              isCorrect: true,
              voteCount: 36,
              votePercentage: 75,
            },
          ],
          opinionShift: {
            bothRoundsCount: 48,
            changedCount: 18,
            changedPercentage: 38,
            wrongToCorrectCount: 16,
            correctToWrongCount: 2,
            migrations: [
              { from: 'KI-generiertes Bild', to: 'Echtes Foto', count: 16 },
              { from: 'Echtes Foto', to: 'KI-generiertes Bild', count: 2 },
            ],
          },
        },
      }),
    );
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Runde 1');
    expect(text).toContain('Runde 2');
    expect(text).toContain('60');
    expect(text).toContain('75');
    expect(text).toContain('KI-generiertes Bild');
    expect(text).toContain('änderten ihre Meinung');
    expect(text).toContain('falsch → richtig');
    expect(text).toContain('KI-generiertes Bild');
    expect(text).toContain('Echtes Foto');
    const roundComparison = fixture.nativeElement.querySelector(
      '.session-projection-quiz__round-comparison',
    ) as HTMLElement;
    const correctAnswer = roundComparison.querySelector(
      '.session-projection-quiz__answer--correct',
    );
    expect(correctAnswer?.textContent).toContain('Echtes Foto');
    expect(
      correctAnswer?.querySelector('.session-projection-quiz__answer-correct-icon'),
    ).toBeTruthy();
    const wrongAnswer = roundComparison.querySelector('.session-projection-quiz__answer--wrong');
    expect(wrongAnswer?.textContent).toContain('KI-generiertes Bild');
    expect(
      wrongAnswer?.querySelector('.session-projection-quiz__answer-wrong-icon mat-icon')
        ?.textContent,
    ).toContain('cancel');
    const legend = roundComparison.querySelector('[data-projection-answer-legend]');
    expect(legend?.textContent).toContain('Runde 1 (50 Stimmen)');
    expect(legend?.textContent).toContain('Runde 2 (48 Stimmen)');
    expect(legend?.nextElementSibling).toBe(
      roundComparison.querySelector('[data-projection-answer-list]'),
    );
    expect(
      fixture.nativeElement.querySelector('.session-projection-quiz__opinion-shift'),
    ).toBeTruthy();
  });

  it('zeigt bei Single-Choice-Fragen die Korrektheitsauswertung ohne „komplett“', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        totalVotes: 50,
        correctVoterCount: 36,
        voteDistribution: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            text: 'Drei',
            isCorrect: false,
            voteCount: 14,
            votePercentage: 28,
          },
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            text: 'Vier',
            isCorrect: true,
            voteCount: 36,
            votePercentage: 72,
          },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('36 von 50 richtig');
    expect(text).not.toContain('komplett richtig');
    const evaluation = fixture.nativeElement.querySelector(
      '.session-projection-quiz__evaluation',
    ) as HTMLElement | null;
    expect(evaluation).toBeTruthy();
    expect(evaluation?.textContent).not.toContain('analytics');
    expect(evaluation?.querySelector('mat-icon')).toBeNull();
  });

  it('zeigt bei Multiple-Choice-Fragen „komplett richtig“', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'MULTIPLE_CHOICE',
        totalVotes: 50,
        correctVoterCount: 36,
        voteDistribution: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
            text: 'Drei',
            isCorrect: false,
            voteCount: 14,
            votePercentage: 28,
          },
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
            text: 'Vier',
            isCorrect: true,
            voteCount: 36,
            votePercentage: 72,
          },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('36 von 50 komplett richtig');
  });

  it('zeigt bei Schätzfragen Toleranzband, Referenzlinie und Interpretation nach der Ergebnisfreigabe', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'NUMERIC_ESTIMATE',
        text: 'Runde π auf zwei Dezimalstellen.',
        answers: [],
        numericInputType: 'DECIMAL',
        numericDecimalPlaces: 2,
        numericToleranceMode: 'ABSOLUTE_INTERVAL',
        numericReferenceValue: 3.14,
        numericIntervalLeft: 3.1,
        numericIntervalRight: 3.2,
        numericStats: {
          n: 50,
          mean: 3.2,
          median: 3.14,
          stdDev: 0.4,
          q1: 3.1,
          q3: 3.2,
          iqr: 0.1,
          min: 3,
          max: 4,
          inBandCount: 45,
          inBandPercent: 90,
          meanAbsoluteError: 0.08,
          meanRelativeError: 0.03,
        },
        numericHistogram: [
          { from: 3.0, to: 3.1, count: 5, inBand: false },
          { from: 3.1, to: 3.2, count: 45, inBand: true },
          { from: 3.2, to: 3.4, count: 0, inBand: false },
        ],
      }),
    );
    const element = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('status', 'ACTIVE');
    fixture.detectChanges();
    expect(element.querySelector('app-numeric-estimate-histogram')).toBeNull();
    expect(element.textContent).not.toContain('Referenz 3,14');

    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();

    const chart = element.querySelector('app-numeric-estimate-histogram')!;
    const band = chart.querySelector<HTMLElement>('.numeric-histogram__band')!;
    const referenceLine = chart.querySelector<HTMLElement>('.numeric-histogram__reference-line')!;
    const acceptedBin = chart.querySelector<HTMLElement>('.numeric-histogram__bin--in-band')!;

    expect(Number.parseFloat(band.style.left)).toBeCloseTo(25);
    expect(Number.parseFloat(band.style.width)).toBeCloseTo(25);
    expect(Number.parseFloat(referenceLine.style.left)).toBeCloseTo(35);
    expect(acceptedBin.getAttribute('aria-label')).toBe('3,1 – 3,2: 45');
    expect(
      acceptedBin.querySelector<HTMLElement>('.numeric-histogram__bin-bar')?.style.height,
    ).toBe('60%');
    expect(chart.querySelectorAll('.numeric-histogram__bin')).toHaveLength(2);
    expect(chart.textContent).toContain('Toleranzband 3,1 bis 3,2');
    expect(chart.textContent).toContain('Referenz 3,14');

    const text = element.textContent;
    expect(text).toContain('Median');
    expect(text).toContain('Akzeptiert');
    expect(text).toContain('45 von 50 Schätzungen liegen im Toleranzband.');
    expect(fixture.nativeElement.querySelector('.session-projection-quiz__insights')).toBeTruthy();
  });

  it('zeigt bei Schätzfragen ohne Stimmen den Ergebnis-Leerstand statt des Abstimmungs-Prompts', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'NUMERIC_ESTIMATE',
        text: 'Runde π auf zwei Dezimalstellen.',
        answers: [],
        numericReferenceValue: 3.14,
        numericHistogram: [],
      }),
    );
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Keine Schätzungen eingegangen.');
    expect(text).toContain('Referenz');
    expect(text).not.toContain('Numerische Schätzung');
    expect(fixture.nativeElement.querySelector('.session-projection-quiz__histogram')).toBeNull();
  });

  it('richtet bei identischen Schätzungen die Säule am Referenzstrich aus', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'NUMERIC_ESTIMATE',
        text: 'Schätze pi.',
        answers: [],
        numericInputType: 'DECIMAL',
        numericDecimalPlaces: 2,
        numericToleranceMode: 'RELATIVE_PERCENT',
        numericReferenceValue: 3.14,
        numericTolerancePercent: 10,
        numericStats: {
          n: 1,
          mean: 3.14,
          median: 3.14,
          stdDev: 0,
          q1: 3.14,
          q3: 3.14,
          iqr: 0,
          min: 3.14,
          max: 3.14,
          inBandCount: 1,
          inBandPercent: 100,
          meanAbsoluteError: 0,
          meanRelativeError: 0,
        },
        numericHistogram: [
          { from: 2.2, to: 2.826, count: 0, inBand: false },
          { from: 2.826, to: 3.1, count: 0, inBand: true },
          { from: 3.1, to: 3.28, count: 1, inBand: true },
          { from: 3.28, to: 3.454, count: 0, inBand: true },
          { from: 3.454, to: 4, count: 0, inBand: false },
        ],
      }),
    );
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const band = element.querySelector<HTMLElement>('.numeric-histogram__band')!;
    const bar = element.querySelector<HTMLElement>('.numeric-histogram__bin')!;
    const reference = element.querySelector<HTMLElement>('.numeric-histogram__reference-line')!;
    expect(Number.parseFloat(band.style.width)).toBeCloseTo(((3.454 - 2.826) / 1.8) * 100);
    expect(Number.parseFloat(reference.style.left)).toBeCloseTo(((3.14 - 2.2) / 1.8) * 100);
    expect(bar.style.left).toBe(reference.style.left);
  });

  it('zeigt Jahres-Referenzen und akzeptierte Werte ohne Tausendertrenner', () => {
    fixture.componentRef.setInput(
      'question',
      choiceQuestion({
        type: 'NUMERIC_ESTIMATE',
        text: 'In welchem Jahr begann die Französische Revolution?',
        answers: [],
        numericInputType: 'INTEGER',
        numericReferenceValue: 1789,
        numericIntervalLeft: 1788.5,
        numericIntervalRight: 1789.5,
        numericMin: 1600,
        numericMax: 2000,
        numericHistogram: [{ from: 1740, to: 1830, count: 1, inBand: false }],
      }),
    );
    fixture.componentRef.setInput('status', 'RESULTS');
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Referenz 1789');
    expect(text).toContain('Akzeptierter Wert 1789');
    expect(text).toContain('1740');
    expect(text).not.toContain('1.789');
  });

  it('hält Markdown-/Token-Styles ohne ::ng-deep / font-weight 800', () => {
    const styles = readFileSync(
      resolve(
        process.cwd(),
        'src/app/features/session/session-present/session-projection-quiz.component.scss',
      ),
      'utf8',
    );

    expect(styles).not.toContain('::ng-deep');
    expect(styles).not.toContain('font-weight: 800');
    expect(styles).toMatch(/\.session-projection-quiz \.markdown-body img\s*\{/);
  });
});
