import { Component, InjectionToken, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withDisabledInitialNavigation } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { buildQuizExportJsonFilename } from './core/export-filename.util';
import { LOCAL_EXPORT_ONLY, QuizStoreService } from './features/quiz/data/quiz-store.service';

export const EXPORT_DEADLINE = new InjectionToken<string>('Quiz export deadline');

@Component({
  selector: 'app-root',
  imports: [MatButtonModule],
  template: `
    <main>
      <strong i18n="@@move.former">Bisherige Testumgebung</strong>
      <h1 i18n="@@move.heading">Deine Quizze auf arsnova.eu mitnehmen</h1>
      <p i18n="@@move.intro">
        Deine Quizze sind in diesem Browser gespeichert. Lade jedes Quiz als Datei herunter und
        importiere die Dateien auf arsnova.eu. Die Quizze werden nicht automatisch übertragen.
      </p>
      <p>
        <span i18n="@@move.until">Download möglich bis einschließlich</span>&ngsp;<b>{{
          deadline
        }}</b>
      </p>
      <section role="status">
        @if (store.localExportState() === 'loading') {
          <p i18n="@@move.loading">Deine Quizze werden geladen …</p>
        } @else if (store.localExportState() === 'fallback') {
          <p i18n="@@move.incomplete">
            Die Sammlung konnte nicht vollständig geladen werden. Die angezeigten Quizze sind
            möglicherweise nicht aktuell. Lade die Seite neu, um es noch einmal zu versuchen.
          </p>
        }
      </section>
      @if (store.localExportState() !== 'loading') {
        @for (quiz of store.quizzes(); track quiz.id) {
          <div>
            <span>{{ quiz.name }}</span>
            <button
              matButton="tonal"
              type="button"
              (click)="download(quiz.id)"
              [attr.aria-label]="label + ' – ' + quiz.name"
            >
              {{ label }}
            </button>
          </div>
        } @empty {
          <p i18n="@@move.empty">
            Kein Quiz gefunden? Öffne arsnova.click auf dem Gerät und im Browserprofil, mit denen du
            deine Quizze erstellt hast.
          </p>
        }
      }
      @if (failed()) {
        <p role="alert" i18n="@@move.failed">
          Der Download ist fehlgeschlagen. Bitte versuche es erneut.
        </p>
      }
      <a matButton="filled" [href]="destination" rel="noreferrer" i18n="@@move.open"
        >Zur Quizsammlung auf arsnova.eu</a
      >
      <nav>
        @for (lang of languages; track lang) {
          <a [href]="'/' + lang + '/'" [hreflang]="lang">{{ lang.toUpperCase() }}</a>
        }
      </nav>
    </main>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
      overflow: auto;
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-surface);
    }
    main {
      max-width: 40rem;
      margin: auto;
      padding: clamp(1rem, 5vw, 4rem);
      font: var(--mat-sys-body-large);
      overflow-wrap: anywhere;
    }
    strong {
      color: var(--mat-sys-error);
    }
    h1 {
      font: var(--mat-sys-headline-medium);
    }
    div,
    nav {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.75rem;
      padding-block: 0.75rem;
    }
    div {
      border-top: 1px solid var(--mat-sys-outline-variant);
      justify-content: space-between;
    }
    main > a {
      margin-top: 1rem;
      height: auto;
      min-height: 3rem;
      padding-block: 0.6rem;
      text-align: center;
    }
    nav a {
      color: var(--mat-sys-primary);
      padding: 0.5rem;
    }
  `,
})
export class ClickExportComponent {
  readonly store = inject(QuizStoreService);
  readonly failed = signal(false);
  readonly languages = ['de', 'en', 'fr', 'es', 'it'];
  readonly destination =
    'https://arsnova.eu/' + document.documentElement.lang.split('-')[0] + '/quiz';
  readonly deadline = new Intl.DateTimeFormat(document.documentElement.lang, {
    dateStyle: 'long',
    timeZone: 'Europe/Berlin',
  }).format(new Date(Date.parse(inject(EXPORT_DEADLINE)) - 1));
  readonly label = $localize`:@@move.download:Herunterladen`;

  download(id: string): void {
    this.failed.set(false);
    try {
      const data = this.store.exportQuiz(id);
      const a = document.createElement('a');
      a.download = buildQuizExportJsonFilename(data.quiz.name);
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      );
      a.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      a.click();
    } catch {
      this.failed.set(true);
    }
  }
}

export function bootstrapExport(deadline: string) {
  document.title = 'arsnova.click → arsnova.eu';
  return bootstrapApplication(ClickExportComponent, {
    providers: [
      provideRouter([], withDisabledInitialNavigation()),
      { provide: LOCAL_EXPORT_ONLY, useValue: true },
      { provide: EXPORT_DEADLINE, useValue: deadline },
    ],
  });
}
