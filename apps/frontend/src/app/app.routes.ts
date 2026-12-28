import { EnvironmentInjector, inject, runInInjectionContext } from '@angular/core';
import {
  type CanActivateFn,
  type CanDeactivateFn,
  type ResolveFn,
  Router,
  type UrlSegment,
  Routes,
} from '@angular/router';
import {
  getLocaleFromBaseHref,
  getLocaleFromPath,
  getPreferredJoinLocale,
} from './core/locale-from-path';
import { getSessionEntryCommands } from './core/host-session-token';
import { localQuizAccess } from './core/local-quiz-access';
import { localizeCommands } from './core/locale-router';
import type { SessionHostComponent } from './features/session/session-host/session-host.component';
import type { QuizEditComponent } from './features/quiz/quiz-edit/quiz-edit.component';
import type { QuizNewComponent } from './features/quiz/quiz-new/quiz-new.component';
import type { QuizPreviewComponent } from './features/quiz/quiz-preview/quiz-preview.component';
import type { NewsArchiveInitialModel } from './features/news-archive/news-archive-initial';

const canDeactivateHost: CanDeactivateFn<SessionHostComponent> = (
  component,
  currentRoute,
  _currentState,
  nextState,
) => {
  let target = nextState.root;
  while (target.firstChild && target.routeConfig?.path !== 'present') {
    target = target.firstChild;
  }
  const presenterCode =
    target.routeConfig?.path === 'present' &&
    target.parent?.routeConfig === currentRoute.parent?.routeConfig
      ? target.parent?.paramMap.get('code')
      : null;
  return component.canDeactivate(presenterCode);
};

const canDeactivateQuizEdit: CanDeactivateFn<QuizEditComponent> = (component) =>
  component.canDeactivate();

const canDeactivateQuizNew: CanDeactivateFn<QuizNewComponent> = (component) =>
  component.canDeactivate();

const canDeactivateQuizPreview: CanDeactivateFn<QuizPreviewComponent> = (component) =>
  component.canDeactivate();

function getCodeParamFromRoute(route: Parameters<CanActivateFn>[0]): string | null {
  return (
    route.paramMap.get('code') ??
    route.parent?.paramMap.get('code') ??
    route.pathFromRoot
      .map((snapshot) => snapshot.paramMap.get('code'))
      .find((value): value is string => typeof value === 'string' && value.length > 0) ??
    null
  );
}

function getLocaleParamFromRoute(route: Parameters<CanActivateFn>[0]): string | null {
  const parentRoute = (() => {
    try {
      return route.parent ?? null;
    } catch {
      return null;
    }
  })();
  const pathFromRoot = (() => {
    try {
      return route.pathFromRoot ?? [route];
    } catch {
      return [route];
    }
  })();

  return (
    route.paramMap.get('locale') ??
    parentRoute?.paramMap.get('locale') ??
    pathFromRoot
      .map((snapshot) => snapshot.paramMap.get('locale'))
      .find((value): value is string => typeof value === 'string' && value.length > 0) ??
    pathFromRoot
      .map((snapshot) => snapshot.params['locale'])
      .find((value): value is string => typeof value === 'string' && value.length > 0) ??
    null
  );
}

const redirectSessionEntry: CanActivateFn = (route) => {
  const codeParam = getCodeParamFromRoute(route);
  if (!codeParam) {
    return inject(Router).createUrlTree(localizeCommands(['']));
  }

  return inject(Router).createUrlTree(localizeCommands(getSessionEntryCommands(codeParam)));
};

const requireHostTokenLazy: CanActivateFn = (route) => {
  const router = inject(Router);
  return import('./features/session/session-host.guard').then(({ resolveHostRouteAccess }) =>
    resolveHostRouteAccess(route, router),
  );
};

const newsArchivePageResolverLazy: ResolveFn<NewsArchiveInitialModel> = (route, state) => {
  const environmentInjector = inject(EnvironmentInjector);
  return import('./features/news-archive/news-archive-page.resolver').then(
    ({ newsArchivePageResolver }) =>
      runInInjectionContext(environmentInjector, () =>
        newsArchivePageResolver(route, state),
      ) as Promise<NewsArchiveInitialModel>,
  );
};

const redirectJoinToPreferredLocale: CanActivateFn = (route) => {
  const router = inject(Router);
  const codeParam = getCodeParamFromRoute(route);
  if (!codeParam) {
    return router.createUrlTree(localizeCommands(['']));
  }

  if (getLocaleParamFromRoute(route) || getLocaleFromPath() || getLocaleFromBaseHref()) {
    return true;
  }

  const code = codeParam.trim().toUpperCase();
  const preferredLocale = getPreferredJoinLocale();
  return router.createUrlTree([preferredLocale, 'join', code], {
    queryParams: route.queryParams,
    fragment: route.fragment ?? undefined,
  });
};

const redirectLegacyFeedbackToSessionVote: CanActivateFn = (route) => {
  const router = inject(Router);
  const codeParam = getCodeParamFromRoute(route);
  if (!codeParam || !/^[a-zA-Z0-9]{6}$/.test(codeParam.trim())) {
    return router.createUrlTree(localizeCommands(['']));
  }

  return router.createUrlTree(
    localizeCommands(['session', codeParam.trim().toUpperCase(), 'vote']),
    {
      queryParams: { tab: 'quickFeedback' },
    },
  );
};

const SUPPORTED_LOCALES = ['de', 'en', 'fr', 'it', 'es'];

/** Matcher: nur Pfade wie /de, /en usw. (für Dev mit base href /). */
function localeMatcher(segments: UrlSegment[]) {
  if (segments.length > 0 && SUPPORTED_LOCALES.includes(segments[0].path)) {
    return { consumed: [segments[0]], posParams: { locale: segments[0] } };
  }
  return null;
}

const mainRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'join',
    data: { focusSessionCode: true },
    loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'host-recovery',
    loadComponent: () =>
      import('./features/session/host-recovery/host-recovery.component').then(
        (m) => m.HostRecoveryComponent,
      ),
  },
  {
    path: 'quiz',
    canActivateChild: [localQuizAccess],
    loadComponent: () => import('./features/quiz/quiz.component').then((m) => m.QuizComponent),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/quiz/quiz-list/quiz-list.component').then((m) => m.QuizListComponent),
      },
      {
        path: 'new',
        canDeactivate: [canDeactivateQuizNew],
        loadComponent: () =>
          import('./features/quiz/quiz-new/quiz-new.component').then((m) => m.QuizNewComponent),
      },
      {
        path: ':id',
        canDeactivate: [canDeactivateQuizEdit],
        loadComponent: () =>
          import('./features/quiz/quiz-edit/quiz-edit.component').then((m) => m.QuizEditComponent),
        children: [
          {
            path: 'preview',
            canDeactivate: [canDeactivateQuizPreview],
            loadComponent: () =>
              import('./features/quiz/quiz-preview/quiz-preview.component').then(
                (m) => m.QuizPreviewComponent,
              ),
          },
        ],
      },
      {
        path: 'sync/:docId',
        loadComponent: () =>
          import('./features/quiz/quiz-sync/quiz-sync.component').then((m) => m.QuizSyncComponent),
      },
    ],
  },
  {
    path: 'session/:code',
    pathMatch: 'full',
    canActivate: [redirectSessionEntry],
    loadComponent: () =>
      import('./features/session/session.component').then((m) => m.SessionComponent),
  },
  {
    path: 'session/:code',
    loadComponent: () =>
      import('./features/session/session.component').then((m) => m.SessionComponent),
    children: [
      { path: '', redirectTo: 'host', pathMatch: 'full' },
      {
        path: 'host',
        loadComponent: () =>
          import('./features/session/session-host/session-host.component').then(
            (m) => m.SessionHostComponent,
          ),
        canActivate: [requireHostTokenLazy],
        canDeactivate: [canDeactivateHost],
      },
      {
        path: 'present',
        loadChildren: () =>
          import('./features/session/session-present/present.routes').then((m) => m.PRESENT_ROUTES),
      },
      {
        path: 'vote',
        loadComponent: () =>
          import('./features/session/session-vote/session-vote.component').then(
            (m) => m.SessionVoteComponent,
          ),
      },
      {
        path: 'pair',
        loadComponent: () =>
          import('./features/session/host-pairing/session-host-pairing-request.component').then(
            (m) => m.SessionHostPairingRequestComponent,
          ),
      },
    ],
  },
  {
    path: 'feedback/:code/vote',
    canActivate: [redirectLegacyFeedbackToSessionVote],
    loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'feedback/:code',
    canActivate: [redirectLegacyFeedbackToSessionVote],
    loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'join/:code',
    canActivate: [redirectJoinToPreferredLocale],
    loadComponent: () => import('./features/join/join.component').then((m) => m.JoinComponent),
  },
  {
    path: 'publisher',
    loadChildren: () =>
      import('./features/publisher/publisher.routes').then((m) => m.PUBLISHER_ROUTES),
  },
  {
    path: 'admin',
    loadComponent: () => import('./features/admin/admin.component').then((m) => m.AdminComponent),
  },
  {
    path: 'podcast',
    loadComponent: () =>
      import('./features/home/podcast-page.component').then((m) => m.PodcastPageComponent),
  },
  {
    path: 'video',
    loadComponent: () =>
      import('./features/home/product-video-page.component').then(
        (m) => m.ProductVideoPageComponent,
      ),
  },
  {
    path: 'help',
    loadComponent: () => import('./features/help/help.component').then((m) => m.HelpComponent),
  },
  {
    path: 'news-archive',
    loadComponent: () =>
      import('./features/news-archive/news-archive-page.component').then(
        (m) => m.NewsArchivePageComponent,
      ),
    resolve: { newsArchive: newsArchivePageResolverLazy },
  },
  {
    path: 'legal',
    children: [
      {
        path: 'imprint',
        loadComponent: () =>
          import('./features/legal/legal-page.component').then((m) => m.LegalPageComponent),
        data: { slug: 'imprint' },
      },
      {
        path: 'contact',
        loadComponent: () =>
          import('./features/contact/contact-page.component').then((m) => m.ContactPageComponent),
      },
      {
        path: 'privacy',
        loadComponent: () =>
          import('./features/legal/legal-page.component').then((m) => m.LegalPageComponent),
        data: { slug: 'privacy' },
      },
      {
        path: 'accessibility',
        loadComponent: () =>
          import('./features/legal/legal-page.component').then((m) => m.LegalPageComponent),
        data: { slug: 'accessibility' },
      },
      { path: '', redirectTo: 'imprint', pathMatch: 'full' },
    ],
  },
];

/** Dev (base /): /de, /en usw. nutzen dieselben Routen. Production (base /de/): nur '' bis **. */
export const routes: Routes = [
  ...mainRoutes,
  { matcher: localeMatcher, children: mainRoutes },
  { path: '**', redirectTo: '', pathMatch: 'full' },
];
