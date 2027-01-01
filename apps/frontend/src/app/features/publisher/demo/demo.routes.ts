import { Component, ChangeDetectionStrategy, inject, LOCALE_ID } from '@angular/core';
import { RouterOutlet, Router, type Routes } from '@angular/router';
import { getEffectiveLocale, localeIdToSupported } from '../../../core/locale-from-path';
import { localizePath } from '../../../core/locale-router';
import { PublisherAppearance } from '../../../core/publisher-appearance';
import { QUIZ_WORKSPACE, type QuizWorkspaceAdapter } from '../../quiz/data/quiz-workspace';
import { DEMO_QUIZ_ID, MemoryQuizDraft } from '../../quiz/data/quiz-store.service';
import { demoDocument } from './demo-document';

@Component({
  selector: 'app-demo-frame',
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<div class="l-page l-section"><router-outlet /></div>',
})
class DemoFrameComponent {}

function demoWorkspace(): QuizWorkspaceAdapter {
  const locale = getEffectiveLocale(localeIdToSupported(inject(LOCALE_ID)));
  return {
    editorial: true,
    load: (id) => ({
      editor: new MemoryQuizDraft(id, demoDocument(locale)),
      readOnly: true,
      editorial: true,
      revision: 1,
      save: async () => ({ status: 'denied' }),
    }),
  };
}

export const DEMO_ROUTES: Routes = [
  {
    path: '',
    component: DemoFrameComponent,
    canActivate: [
      async () => {
        const appearance = inject(PublisherAppearance);
        const router = inject(Router);
        await appearance.ready();
        return !!appearance.profile()?.demoMode || router.parseUrl(localizePath('/'));
      },
    ],
    children: [
      {
        path: '',
        pathMatch: 'full',
        data: { managesNavigationFocus: true },
        loadComponent: () => import('./demo.component').then((m) => m.DemoComponent),
      },
      {
        path: 'editor',
        providers: [{ provide: QUIZ_WORKSPACE, useFactory: demoWorkspace }],
        data: { demoId: DEMO_QUIZ_ID },
        loadComponent: () =>
          import('../../quiz/quiz-edit/quiz-edit.component').then((m) => m.QuizEditComponent),
        children: [
          {
            path: 'preview',
            loadComponent: () =>
              import('../../quiz/quiz-preview/quiz-preview.component').then(
                (m) => m.QuizPreviewComponent,
              ),
          },
        ],
      },
    ],
  },
];
