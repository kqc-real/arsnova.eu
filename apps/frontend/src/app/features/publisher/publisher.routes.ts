import type { CanActivateFn, Routes } from '@angular/router';
import { Router } from '@angular/router';
import { inject } from '@angular/core';
import { localizeCommands } from '../../core/locale-router';
import { trpc } from '../../core/trpc.client';
import { publisherToken, forgetPublisherSession } from '../../core/publisher-session';
import type { QuizEditComponent } from '../quiz/quiz-edit/quiz-edit.component';
import type { QuizPreviewComponent } from '../quiz/quiz-preview/quiz-preview.component';

const requireProfile: CanActivateFn = async () => {
  const router = inject(Router);
  try {
    const profile = await trpc.publisher.presentation.query(undefined, {
      signal: AbortSignal.timeout(10000),
    });
    if (profile?.editorialAccess) return true;
    forgetPublisherSession();
  } catch {
    // Ohne bestätigtes Profil keine Redaktion öffnen.
  }
  return router.createUrlTree(localizeCommands(['']));
};

const editor = (path: string, create = false): Routes[number] => ({
  path,
  data: { create },
  canDeactivate: [(editor: QuizEditComponent) => editor.canDeactivate()],
  loadComponent: () =>
    import('../quiz/quiz-edit/quiz-edit.component').then((m) => m.QuizEditComponent),
  children: [
    {
      path: 'preview',
      canDeactivate: [(preview: QuizPreviewComponent) => preview.canDeactivate()],
      loadComponent: () =>
        import('../quiz/quiz-preview/quiz-preview.component').then((m) => m.QuizPreviewComponent),
    },
  ],
});

export const PUBLISHER_ROUTES: Routes = [
  {
    path: 'login',
    canActivate: [requireProfile],
    loadComponent: () => import('./publisher.component').then((m) => m.PublisherComponent),
  },
  {
    path: 'quiz',
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: () => inject(Router).createUrlTree(localizeCommands(['publisher', 'login'])),
      },
      {
        path: ':workspaceId',
        canActivate: [
          () =>
            publisherToken()
              ? true
              : inject(Router).createUrlTree(localizeCommands(['publisher', 'login'])),
        ],
        loadComponent: () =>
          import('./publisher-workspace.component').then((m) => m.PublisherWorkspaceComponent),
        children: [
          {
            path: '',
            pathMatch: 'full',
            loadComponent: () =>
              import('./publisher-library.component').then((m) => m.PublisherLibraryComponent),
          },
          { path: 'new', pathMatch: 'full', redirectTo: '' },
          editor('new/:id', true),
          editor(':id'),
        ],
      },
    ],
  },
];
