import { version as appVersion } from '../../../../package.json';
import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, Injector, LOCALE_ID, inject } from '@angular/core';
import { Router } from '@angular/router';
import type {
  ProductFeedbackActiveChannel,
  ProductFeedbackInAppArea,
  ProductFeedbackInAppContext,
  ProductFeedbackInAppSubmitInput,
  ProductFeedbackInAppSubmitV2Input,
  ProductFeedbackRole,
  ProductFeedbackRouteGroup,
  ProductFeedbackSessionPhase,
} from '@arsnova/shared-types';
import { DeviceCheckService } from '../../core/device-check.service';
import { trpc } from '../../core/trpc.client';
import {
  detectProductFeedbackDeviceClass,
  flushProductFeedbackOutbox,
  nextProductFeedbackOutboxRetryAt,
  observeProductFeedbackOutbox,
  productFeedbackErrorCode,
  resumePausedProductFeedbackOutboxItems,
  PRODUCT_FEEDBACK_SEND_TIMEOUT_MS,
} from './product-feedback-storage';

export type ProductFeedbackLaunchContext = {
  role?: ProductFeedbackRole;
  suggestedArea?: ProductFeedbackInAppArea;
  routeGroup?: ProductFeedbackRouteGroup;
  sessionPhase?: ProductFeedbackSessionPhase;
  activeChannel?: ProductFeedbackActiveChannel;
  errorRequestId?: string;
  sessionRunning?: boolean;
};

export type ProductFeedbackInAppDraft = Omit<ProductFeedbackInAppSubmitV2Input, 'challengeToken'>;

export function resolveProductFeedbackRouteGroup(url: string): ProductFeedbackRouteGroup {
  const path = url.split(/[?#]/)[0].replace(/^\/(?:de|en|fr|it|es)(?=\/|$)/, '') || '/';
  if (path === '/') return 'HOME';
  if (path.startsWith('/help')) return 'HELP';
  if (/^\/quiz\/[^/]+\/edit/.test(path) || path.startsWith('/quiz/new')) return 'QUIZ_EDITOR';
  if (path.startsWith('/quiz')) return 'QUIZ_LIBRARY';
  if (/^\/session\/[^/]+\/host/.test(path)) return 'SESSION_HOST';
  if (/^\/session\/[^/]+\/vote/.test(path)) return 'SESSION_VOTE';
  if (/^\/session\/[^/]+\/results/.test(path)) return 'SESSION_RESULTS';
  if (path.startsWith('/join')) return 'SESSION_JOIN';
  if (path.startsWith('/feedback')) return 'QUICK_FEEDBACK';
  return 'OTHER';
}

export function resolveProductFeedbackRole(
  routeGroup: ProductFeedbackRouteGroup,
): ProductFeedbackRole {
  if (routeGroup === 'SESSION_HOST' || routeGroup === 'QUIZ_EDITOR') return 'HOST';
  if (
    routeGroup === 'SESSION_JOIN' ||
    routeGroup === 'SESSION_VOTE' ||
    routeGroup === 'SESSION_RESULTS'
  ) {
    return 'PARTICIPANT';
  }
  return 'GENERAL';
}

@Injectable({ providedIn: 'root' })
export class ProductFeedbackLauncherService {
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly localeId = inject(LOCALE_ID);
  private readonly document = inject(DOCUMENT);
  private retryTimer?: number;
  private flush?: Promise<void>;

  constructor() {
    const win = this.document.defaultView;
    if (!win?.navigator) return;
    const reschedule = () => this.scheduleOutboxRetry();
    const stopObserving = observeProductFeedbackOutbox(win, reschedule);
    win.addEventListener('offline', reschedule);
    inject(DestroyRef).onDestroy(() => {
      stopObserving();
      win.removeEventListener('offline', reschedule);
      win.clearTimeout(this.retryTimer);
    });
  }

  async open(
    launchContext: ProductFeedbackLaunchContext = {},
    focusReturn?: HTMLElement | null,
  ): Promise<void> {
    const path = this.router.url.split(/[?#]/)[0];
    if (/^\/(?:de\/|en\/|fr\/|es\/|it\/)?session\/[^/]+\/present(?:\/|$)/.test(path)) return;
    const [{ MatDialog }, { ProductFeedbackInAppDialogComponent }] = await Promise.all([
      import('@angular/material/dialog'),
      import('./product-feedback-in-app-dialog.component'),
    ]);
    const data = this.resolveLaunchContext(launchContext);
    const ref = this.injector.get(MatDialog).open(ProductFeedbackInAppDialogComponent, {
      data,
      autoFocus: 'dialog',
      restoreFocus: false,
      hasBackdrop: true,
      width: 'min(28rem, calc(100vw - 2rem))',
    });
    ref.afterClosed().subscribe(() => this.restoreFocus(focusReturn));
  }

  resolveLaunchContext(
    provided: ProductFeedbackLaunchContext = {},
  ): Required<Omit<ProductFeedbackLaunchContext, 'errorRequestId' | 'suggestedArea'>> &
    Pick<ProductFeedbackLaunchContext, 'errorRequestId' | 'suggestedArea'> {
    const routeGroup = provided.routeGroup ?? resolveProductFeedbackRouteGroup(this.router.url);
    const role = provided.role ?? resolveProductFeedbackRole(routeGroup);
    return {
      role,
      routeGroup,
      sessionPhase: provided.sessionPhase ?? 'NONE',
      activeChannel: provided.activeChannel ?? 'NONE',
      sessionRunning: provided.sessionRunning ?? this.isLiveRouteGroup(routeGroup),
      suggestedArea: provided.suggestedArea,
      errorRequestId: provided.errorRequestId,
    };
  }

  buildContext(
    launch: ReturnType<ProductFeedbackLauncherService['resolveLaunchContext']>,
  ): ProductFeedbackInAppContext {
    const { browserFamily, browserMajorVersion } = this.detectBrowser();
    return {
      locale: this.resolveLocale(),
      appVersion,
      deviceCheck: this.injector.get(DeviceCheckService).report() ?? undefined,
      routeGroup: launch.routeGroup,
      sessionPhase: launch.sessionPhase,
      activeChannel: launch.activeChannel,
      deviceClass: detectProductFeedbackDeviceClass(),
      browserFamily,
      ...(browserMajorVersion ? { browserMajorVersion } : {}),
      osFamily: this.detectOsFamily(),
      onlineState: typeof navigator !== 'undefined' && navigator.onLine ? 'ONLINE' : 'OFFLINE',
      ...(launch.errorRequestId ? { errorRequestId: launch.errorRequestId } : {}),
    };
  }

  async submitDraft(
    draft: ProductFeedbackInAppDraft,
    signal = AbortSignal.timeout(PRODUCT_FEEDBACK_SEND_TIMEOUT_MS),
  ): Promise<{ ok: true }> {
    const challenge = await trpc.productFeedback.getInAppChallenge.mutate(
      { idempotencyKey: draft.idempotencyKey },
      { signal },
    );
    const { deviceCheck, ...legacyContext } = draft.context;
    const submit = (context: ProductFeedbackInAppContext) =>
      trpc.productFeedback.submitInAppV2.mutate(
        { ...draft, context, challengeToken: challenge.challengeToken },
        { signal },
      );
    if (!deviceCheck || !challenge.supportsDeviceCheck) return submit(legacyContext);
    try {
      return await submit(draft.context);
    } catch (error) {
      // A different, older replica can reject the field before reserving the challenge.
      if (productFeedbackErrorCode(error) !== 'BAD_REQUEST') throw error;
      return submit(legacyContext);
    }
  }

  resumeOutbox(retryNow = false): Promise<void> {
    if (!this.document.defaultView?.navigator.onLine) return Promise.resolve();
    resumePausedProductFeedbackOutboxItems();
    return this.flushOutbox(retryNow);
  }

  resumeOutboxItem(id: string): void {
    resumePausedProductFeedbackOutboxItems(id);
  }

  private flushOutbox(retryNow = false, v2Only = false): Promise<void> {
    if (this.flush) return this.flush;
    if (!this.document.defaultView?.navigator.onLine) return Promise.resolve();
    this.flush = this.sendOutbox(retryNow, v2Only).finally(() => {
      this.flush = undefined;
      this.scheduleOutboxRetry();
    });
    return this.flush;
  }

  private scheduleOutboxRetry(): void {
    const win = this.document.defaultView;
    if (!win) return;
    win.clearTimeout(this.retryTimer);
    if (!win.navigator.onLine || this.flush) return;
    const at = nextProductFeedbackOutboxRetryAt();
    if (at === undefined) return;
    this.retryTimer = win.setTimeout(
      () => void this.flushOutbox(false, true),
      Math.max(0, at - Date.now()),
    );
  }

  private async sendOutbox(retryNow: boolean, v2Only: boolean): Promise<void> {
    await flushProductFeedbackOutbox(
      {
        submit: (payload) => trpc.productFeedback.submit.mutate(payload as never),
        followUp: (payload) => trpc.productFeedback.followUp.mutate(payload as never),
        inAppSubmit: async (payload) => {
          const draft = payload as Omit<ProductFeedbackInAppSubmitInput, 'challengeToken'>;
          const { challengeToken } = await trpc.productFeedback.getInAppChallenge.mutate({
            idempotencyKey: draft.idempotencyKey,
          });
          return trpc.productFeedback.submitInApp.mutate({ ...draft, challengeToken });
        },
        inAppFollowUp: (payload) => trpc.productFeedback.followUpInApp.mutate(payload as never),
        submitV2: (payload) =>
          trpc.productFeedback.submitV2.mutate(payload as never, {
            signal: AbortSignal.timeout(PRODUCT_FEEDBACK_SEND_TIMEOUT_MS),
          }),
        inAppSubmitV2: (payload) => this.submitDraft(payload as ProductFeedbackInAppDraft),
      },
      { retryNow, v2Only },
    );
  }

  private isLiveRouteGroup(routeGroup: ProductFeedbackRouteGroup): boolean {
    return (
      routeGroup === 'SESSION_HOST' ||
      routeGroup === 'SESSION_VOTE' ||
      routeGroup === 'SESSION_RESULTS' ||
      routeGroup === 'QA' ||
      routeGroup === 'QUICK_FEEDBACK'
    );
  }

  private resolveLocale(): 'de' | 'en' | 'fr' | 'es' | 'it' {
    const locale = String(this.localeId).toLowerCase().slice(0, 2);
    return locale === 'en' || locale === 'fr' || locale === 'es' || locale === 'it' ? locale : 'de';
  }

  private detectBrowser(): {
    browserFamily: ProductFeedbackInAppContext['browserFamily'];
    browserMajorVersion?: number;
  } {
    const ua = this.document.defaultView?.navigator.userAgent ?? '';
    const candidates: Array<[ProductFeedbackInAppContext['browserFamily'], RegExp]> = [
      ['EDGE', /Edg(?:A|iOS)?\/(\d+)/],
      ['CHROME', /(?:Chrome|CriOS)\/(\d+)/],
      ['FIREFOX', /(?:Firefox|FxiOS)\/(\d+)/],
      ['SAFARI', /Version\/(\d+).+Safari/],
    ];
    for (const [browserFamily, pattern] of candidates) {
      const match = ua.match(pattern);
      if (match?.[1]) {
        const major = Number(match[1]);
        return major > 0 && major <= 999
          ? { browserFamily, browserMajorVersion: major }
          : { browserFamily };
      }
    }
    return { browserFamily: ua ? 'OTHER' : 'UNKNOWN' };
  }

  private detectOsFamily(): ProductFeedbackInAppContext['osFamily'] {
    const ua = this.document.defaultView?.navigator.userAgent ?? '';
    if (/Android/i.test(ua)) return 'ANDROID';
    if (/CrOS/i.test(ua)) return 'CHROMEOS';
    if (
      /(iPhone|iPad|iPod)/i.test(ua) ||
      (/Macintosh/i.test(ua) && (this.document.defaultView?.navigator.maxTouchPoints ?? 0) > 1)
    )
      return 'IOS';
    if (/Windows/i.test(ua)) return 'WINDOWS';
    if (/Mac OS X|Macintosh/i.test(ua)) return 'MACOS';
    if (/Linux/i.test(ua)) return 'LINUX';
    return ua ? 'OTHER' : 'UNKNOWN';
  }

  private restoreFocus(target?: HTMLElement | null): void {
    if (!target?.isConnected || target.closest('[inert]')) return;
    const style = getComputedStyle(target);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    target.focus({ preventScroll: true });
  }
}
