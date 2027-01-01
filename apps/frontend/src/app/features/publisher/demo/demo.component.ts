import { isClickTestServer } from '../../../core/instance-name';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  LOCALE_ID,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { PublisherDemoStartSchema, type PublisherDemoStart } from '@arsnova/shared-types';
import qrcode from 'qrcode-generator';
import { getEffectiveLocale, localeIdToSupported } from '../../../core/locale-from-path';
import { resolveLocalizedAppUrl } from '../../../core/locale-router';
import { PublisherAppearance } from '../../../core/publisher-appearance';
import { persistInitialHostRecovery } from '../../../core/host-recovery-access';
import { navigateToHostSession } from '../../../core/session-host-navigation';
import {
  trpc,
  setHostToken,
  setPendingHostSessionCode,
  clearPendingHostSessionCode,
} from '../../../core/trpc.client';
import { focusVisible } from '../publisher-workspace.component';

@Component({
  selector: 'app-classroom-demo',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './demo.component.html',
  styleUrls: ['../publisher-workspace.component.scss', './demo.component.scss'],
})
export class DemoComponent {
  readonly clickInstance = isClickTestServer();
  readonly profile = inject(PublisherAppearance).profile;
  readonly locale = getEffectiveLocale(localeIdToSupported(inject(LOCALE_ID)));
  readonly url = resolveLocalizedAppUrl('/demo');
  readonly pdf = '/instance-assets/demo/demo-session-results-30.' + this.locale;
  readonly qr = this.makeQr();
  private readonly router = inject(Router);
  private readonly lifetime = new AbortController();
  private readonly key = 'arsnova-classroom-demo-' + this.locale;
  private readonly startButton = viewChild.required('startButton', {
    read: ElementRef<HTMLButtonElement>,
  });
  readonly busy = signal(false);
  readonly retry = signal<PublisherDemoStart | null>(null);
  readonly error = signal('');
  readonly copyMessage = signal('');
  readonly copying = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lifetime.abort());
    try {
      const previous = PublisherDemoStartSchema.safeParse(
        JSON.parse(sessionStorage.getItem(this.key) ?? 'null'),
      );
      if (previous.success && previous.data.locale === this.locale) this.retry.set(previous.data);
    } catch {
      /* Reading the example never requires storage. */
    }
    const params = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
    const host: ElementRef<HTMLElement> = inject(ElementRef);
    afterRenderEffect(() => {
      const section = params().get('section');
      const id =
        section === 'cube' || section === 'report'
          ? section
          : untracked(this.retry)
            ? 'trial'
            : 'intro';
      focusVisible(host.nativeElement.querySelector<HTMLElement>('#' + id) ?? undefined);
    });
  }

  private makeQr() {
    const qr = qrcode(0, 'Q');
    qr.addData(this.url);
    qr.make();
    return qr.createDataURL(10, 40);
  }

  async copy() {
    if (this.copying()) return;
    this.copying.set(true);
    this.copyMessage.set('');
    try {
      await navigator.clipboard.writeText(this.url);
      this.copyMessage.set($localize`:@@book.copied:Adresse kopiert.`);
    } catch {
      this.copyMessage.set($localize`:@@demo.copyFailed:Markiere und kopiere den Link direkt.`);
    } finally {
      this.copying.set(false);
    }
  }

  dismiss() {
    if (this.busy()) return;
    focusVisible(this.startButton().nativeElement);
    this.clearAttempt();
    this.error.set('');
  }

  private clearAttempt() {
    this.retry.set(null);
    try {
      sessionStorage.removeItem(this.key);
    } catch {
      /* A missing tab store cannot grant access. */
    }
  }

  async start() {
    const profile = this.profile();
    if (this.busy() || profile?.demoMode !== 'LIVE') return;
    this.error.set('');
    const request = this.retry() ?? {
      operationId: crypto.randomUUID(),
      retryProof: crypto.randomUUID(),
      profileVersion: profile.version,
      locale: this.locale,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    };
    try {
      sessionStorage.setItem(this.key, JSON.stringify(request));
    } catch {
      this.error.set(
        $localize`:@@lesson.storage:Der Tab konnte den Versuch nicht speichern. Gib Speicherplatz frei oder erlaube die Speicherung und starte erneut.`,
      );
      return;
    }
    this.busy.set(true);
    const signal = AbortSignal.any([this.lifetime.signal, AbortSignal.timeout(20000)]);
    try {
      const room = await trpc.publisher.startDemo.mutate(request, { signal });
      signal.throwIfAborted();
      await persistInitialHostRecovery({
        code: room.code,
        browserCapability: room.hostBrowserCapability,
        recoveryCard: room.hostRecoveryCard,
        resumeAfterClose: room.resumeAfterClose,
      });
      this.lifetime.signal.throwIfAborted();
      setHostToken(room.code, room.hostToken);
      setPendingHostSessionCode(room.code);
      try {
        await navigateToHostSession(this.router, room.code, 'quiz');
        this.clearAttempt();
      } finally {
        clearPendingHostSessionCode();
      }
    } catch (error) {
      if (this.lifetime.signal.aborted) return;
      const code = (error as { data?: { code?: string } })?.data?.code;
      if (
        ['BAD_REQUEST', 'CONFLICT', 'UNAUTHORIZED', 'FORBIDDEN', 'UNPROCESSABLE_CONTENT'].includes(
          code ?? '',
        )
      ) {
        this.clearAttempt();
        this.error.set(
          $localize`:@@demo.denied:Dieser Probelauf ist nicht verfügbar. Lade die Demo neu.`,
        );
      } else {
        this.retry.set(request);
        this.error.set(
          code === 'TOO_MANY_REQUESTS'
            ? $localize`:@@lesson.limit:Zu viele Versuche. Bitte warte und versuche es später erneut.`
            : $localize`:@@demo.uncertain:Der Probelauf konnte nicht geöffnet werden. Wiederhole denselben Versuch.`,
        );
      }
    } finally {
      this.busy.set(false);
    }
  }
}
