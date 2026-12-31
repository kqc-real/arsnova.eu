import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { MatCard, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';
import { filter } from 'rxjs';
import { trpc } from '../../core/trpc.client';
import { getAnonymousClientId } from '../../core/anonymous-client-id';
import type { SessionInfoDTO } from '@arsnova/shared-types';
import { recordServerTimeSample } from './session-server-clock';
import { SessionMusicService } from './session-music.service';
import { ClosingReportStore } from './closing-report';
import { SessionUnloadWarningService } from './session-unload-warning.service';

/**
 * Session-Shell (Epic 2 + 3). Child-Routes: host, present, vote, pair. Redirect '' → host.
 * Host- und Present-Route ohne l-page/l-section: Host braucht die volle Steuerbreite,
 * Present die volle HDMI-/Beamer-Bühne. Pair zentriert die Smartphone-Karte im Viewport.
 */
@Component({
  selector: 'app-session',
  imports: [MatCard, MatCardContent, MatCardHeader, MatCardTitle, MatIcon, RouterOutlet],
  templateUrl: './session.component.html',
  styleUrl: './session.component.scss',
  providers: [SessionMusicService, SessionUnloadWarningService, ClosingReportStore],
})
export class SessionComponent implements OnInit, OnDestroy {
  session = signal<SessionInfoDTO | null>(null);
  loading = signal(true);
  error = signal<string | null>(null);
  /** true wenn Host-Route aktiv (dann keine l-section-Begrenzung). */
  isHostRoute = signal(false);
  /** true wenn Present-Route aktiv (volle Projektionsfläche). */
  isPresentRoute = signal(false);
  /** true wenn Pair-Route aktiv (Smartphone-Karte in der Viewport-Mitte). */
  isPairRoute = signal(false);

  private readonly route = inject(ActivatedRoute);
  private readonly sessionMusic = inject(SessionMusicService);
  private readonly reports = inject(ClosingReportStore);
  private readonly unloadWarning = inject(SessionUnloadWarningService);
  private readonly router = inject(Router);
  private sub: ReturnType<typeof Router.prototype.events.subscribe> | null = null;

  async ngOnInit(): Promise<void> {
    this.updateHostRoute();
    this.sub = this.router.events
      .pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(() => this.updateHostRoute());

    const code = this.route.snapshot.paramMap.get('code') ?? '';
    if (code.length !== 6) {
      this.error.set($localize`Ungültiger Code.`);
      this.loading.set(false);
      return;
    }
    try {
      const healthRequestedAt = Date.now();
      const info = await trpc.health.check.query();
      if (info.status !== 'ok') throw new Error('Backend nicht erreichbar');
      recordServerTimeSample(info.timestamp, healthRequestedAt);
      const sessionRequestedAt = Date.now();
      const session = await trpc.session.getInfo.query({
        code: code.toUpperCase(),
        anonymousClientId: getAnonymousClientId(),
      });
      recordServerTimeSample(session.serverTime, sessionRequestedAt);
      this.session.set(session);
    } catch (e: unknown) {
      const msg =
        e instanceof Error ? e.message : $localize`Nicht gefunden. Code prüfen oder neu eingeben.`;
      this.error.set(msg);
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.sub = null;
  }

  private updateHostRoute(): void {
    const childPath =
      this.route.firstChild?.routeConfig?.path ?? this.route.snapshot.firstChild?.routeConfig?.path;
    this.isHostRoute.set(childPath === 'host');
    this.isPresentRoute.set(childPath === 'present');
    this.isPairRoute.set(childPath === 'pair');
    const liveCode =
      childPath === 'host' || childPath === 'present'
        ? this.route.snapshot.paramMap.get('code')
        : null;
    this.sessionMusic.keepOnly(liveCode);
    this.unloadWarning.keepOnly(liveCode);
    this.reports.keepOnly(liveCode);
  }
}
