import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { describe, expect, it, vi } from 'vitest';
import type { QuizTeamProfile } from './quiz-teams';
import { DEMO_QUIZ_ID } from '../quiz/data/quiz-store.service';
import { SessionQuizPickerDialogComponent } from './session-quiz-picker-dialog.component';

describe('SessionQuizPickerDialogComponent', () => {
  function setup(
    sessionProfile: QuizTeamProfile = { teamMode: false },
    change: QuizTeamProfile = {},
    participantCount = 5,
  ) {
    const close = vi.fn();
    TestBed.configureTestingModule({
      imports: [SessionQuizPickerDialogComponent],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            sessionProfile,
            participantCount,
            emptyRoom: participantCount === 0,
            teams: [
              { name: 'Nord', memberCount: 3 },
              { name: 'Süd', memberCount: 2 },
            ],
            quizzes: [
              {
                id: 'older',
                name: 'Altes Quiz',
                description: 'Kurzbeschreibung eins.',
                createdAt: '2026-04-01T10:00:00.000Z',
                updatedAt: '2026-04-02T10:00:00.000Z',
                questionCount: 3,
                teamMode: false,
                hasBonus: false,
                lastServerQuizId: null,
                lastServerQuizAccessProof: null,
              },
              {
                id: 'newer',
                name: 'Neues Quiz',
                description: 'Kurzbeschreibung zwei.',
                createdAt: '2026-04-01T10:00:00.000Z',
                updatedAt: '2026-04-03T10:00:00.000Z',
                questionCount: 5,
                teamMode: true,
                ...change,
                hasBonus: false,
                lastServerQuizId: null,
                lastServerQuizAccessProof: null,
              },
            ],
          },
        },
        {
          provide: MatDialogRef,
          useValue: { close },
        },
      ],
    });

    const fixture = TestBed.createComponent(SessionQuizPickerDialogComponent);
    fixture.detectChanges();

    return { fixture, close };
  }

  it('renders the shared dialog header and the onboarding profile summary', () => {
    const { fixture } = setup();
    const host = fixture.nativeElement as HTMLElement;
    const title = host.querySelector('.dialog-title-header');

    expect(title).toBeTruthy();
    expect(host.textContent).toContain('Quiz auswählen');
    expect(host.textContent).toContain('Wähle ein Quiz aus deiner Sammlung.');
    expect(host.textContent).toContain('Aktuelle Teamzuordnung');
    expect(host.textContent).toContain('Einzelmodus');
  });

  it('bietet inkompatible Quizze mit Neu-Zuordnung an', () => {
    const { fixture, close } = setup();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Die neue Zuordnung verteilt alle im Raum automatisch');
    expect(host.textContent).toContain('Teams neu zuordnen');

    const adopt = Array.from(host.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Teams neu zuordnen'),
    ) as HTMLButtonElement;
    expect(adopt.classList.contains('session-quiz-picker__adopt')).toBe(true);
    adopt.click();

    expect(close).toHaveBeenCalledWith({ quizId: 'newer', adoptQuizTeams: true });
  });

  it.each([
    { title: 'andere Namen', change: { teamNames: ['West', 'Ost'] } },
    { title: 'andere Reihenfolge', change: { teamNames: ['Süd', 'Nord'] } },
    { title: 'andere Teamzahl', change: { teamCount: 3 } },
    { title: 'andere Zuteilung', change: { teamAssignment: 'MANUAL' as const } },
    { title: 'Standardteams statt eigener Namen', change: { teamNames: [] } },
  ])('bietet bei $title beide Entscheidungen mit Quizbezug an', ({ change }) => {
    const { fixture, close } = setup(
      { teamMode: true, teamNames: ['Nord', 'Süd'] },
      { teamNames: ['Nord', 'Süd'], ...change },
    );
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#room-teams')?.textContent).toContain('Nord (3), Süd (2)');
    for (const [css, adoptQuizTeams] of [
      ['keep', false],
      ['adopt', true],
    ] as const) {
      const button = host.querySelector<HTMLButtonElement>('.session-quiz-picker__' + css)!;
      expect(button.getAttribute('aria-labelledby')).toContain('quiz-name-0');
      expect(button.getAttribute('aria-describedby')).toContain(
        adoptQuizTeams ? 'quiz-hint-0' : 'room-teams',
      );
      button.click();
      expect(close).toHaveBeenLastCalledWith({ quizId: 'newer', adoptQuizTeams });
    }
  });

  it('erklärt die Größenprognose für den ganzen Raum und den Zeitpunkt der manuellen Wahl', () => {
    const { fixture } = setup(
      { teamMode: true },
      { teamCount: 3, teamNames: ['Rot', 'Gelb', 'Blau'], teamAssignment: 'MANUAL' },
    );
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('3 Teams · Teamwahl beim Beitritt · Rot, Gelb, Blau');
    expect(host.textContent).toContain('Aktuell im Raum 5 · Erwartete Teamgröße 1–2');
    expect(host.textContent).toContain('nur Q&A');
    expect(host.textContent).toContain('Erst wer später beitritt');
  });

  it('ergänzt Teilnamen wie der Server und startet ein gleiches Profil direkt', () => {
    const { fixture, close } = setup(
      { teamMode: true, teamNames: ['Nord', 'Team B'] },
      { teamNames: [' Nord ', '  '] },
    );
    const host = fixture.nativeElement as HTMLElement;
    const direct = host.querySelector<HTMLButtonElement>('button.session-quiz-picker__item')!;
    expect(direct.textContent).toContain('Nord, Team B');
    expect(direct.textContent).toContain('bleibt erhalten');
    direct.click();
    expect(close).toHaveBeenCalledWith({ quizId: 'newer', adoptQuizTeams: false });
  });

  it('zeigt zwei Standardteams im leeren Einzelraum ohne unnötige Neuverteilung', () => {
    const { fixture, close } = setup({ teamMode: false }, {}, 0);
    const host = fixture.nativeElement as HTMLElement;
    const direct = host.querySelector<HTMLButtonElement>('button.session-quiz-picker__item')!;
    expect(direct.textContent).toContain('2 Teams · Automatische Zuteilung · Team A, Team B');
    expect(direct.textContent).not.toContain('verteilt');
    direct.click();
    expect(close).toHaveBeenCalledWith({ quizId: 'newer', adoptQuizTeams: false });
  });

  it('zeigt bei aktiver Teamzuordnung den Team-Hinweis', () => {
    const close = vi.fn();
    TestBed.configureTestingModule({
      imports: [SessionQuizPickerDialogComponent],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            sessionProfile: {
              teamMode: true,
            },
            quizzes: [
              {
                id: 'team-quiz',
                name: 'Team Quiz',
                description: 'Kurzbeschreibung.',
                createdAt: '2026-04-01T10:00:00.000Z',
                updatedAt: '2026-04-03T10:00:00.000Z',
                questionCount: 5,
                teamMode: true,
                hasBonus: false,
                lastServerQuizId: null,
                lastServerQuizAccessProof: null,
              },
              {
                id: 'solo-quiz',
                name: 'Solo Quiz',
                description: 'Kurzbeschreibung.',
                createdAt: '2026-04-01T10:00:00.000Z',
                updatedAt: '2026-04-04T10:00:00.000Z',
                questionCount: 2,
                teamMode: false,
                hasBonus: false,
                lastServerQuizId: null,
                lastServerQuizAccessProof: null,
              },
            ],
          },
        },
        {
          provide: MatDialogRef,
          useValue: { close },
        },
      ],
    });

    const fixture = TestBed.createComponent(SessionQuizPickerDialogComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Alle Teamzuordnungen im Raum werden aufgehoben.');
    expect(host.textContent).toContain('Ohne Teams starten');
  });

  it('startet kompatible Quizze ohne Neu-Zuordnung', () => {
    const { fixture, close } = setup();
    const host = fixture.nativeElement as HTMLElement;
    const items = Array.from(host.querySelectorAll('.session-quiz-picker__item-name')).map((node) =>
      node.textContent?.trim(),
    );

    expect(items).toEqual(['Neues Quiz', 'Altes Quiz']);

    (host.querySelectorAll('.session-quiz-picker__item')[1] as HTMLButtonElement).click();

    expect(close).toHaveBeenCalledWith({ quizId: 'older', adoptQuizTeams: false });
  });

  it('behandelt das Demo-Quiz in teamlosen Räumen als direkt startbar', () => {
    const close = vi.fn();
    TestBed.configureTestingModule({
      imports: [SessionQuizPickerDialogComponent],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            sessionProfile: { teamMode: false },
            quizzes: [
              {
                id: DEMO_QUIZ_ID,
                name: 'Demo Quiz',
                description: 'Showcase',
                createdAt: '2026-04-01T10:00:00.000Z',
                updatedAt: '2026-04-03T10:00:00.000Z',
                questionCount: 9,
                teamMode: true,
                hasBonus: true,
                lastServerQuizId: null,
                lastServerQuizAccessProof: null,
              },
            ],
          },
        },
        {
          provide: MatDialogRef,
          useValue: { close },
        },
      ],
    });

    const fixture = TestBed.createComponent(SessionQuizPickerDialogComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('.session-quiz-picker__item') as HTMLButtonElement).click();

    expect(close).toHaveBeenCalledWith({ quizId: DEMO_QUIZ_ID, adoptQuizTeams: false });
  });

  it('shows the blocker state when no quizzes are available', () => {
    const close = vi.fn();
    TestBed.configureTestingModule({
      imports: [SessionQuizPickerDialogComponent],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            sessionProfile: null,
            quizzes: [],
          },
        },
        {
          provide: MatDialogRef,
          useValue: { close },
        },
      ],
    });

    const fixture = TestBed.createComponent(SessionQuizPickerDialogComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('.session-quiz-picker__empty-state')).toBeTruthy();
    expect(host.textContent).toContain('In deiner Sammlung ist noch kein Quiz.');
  });
});
