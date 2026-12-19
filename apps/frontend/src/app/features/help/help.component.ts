import { checkDevice, type DeviceReport } from './device-check';
import { getInstanceName } from '../../core/instance-name';
import { PrivateInferenceService } from '../../core/private-inference.service';
import { isPlatformBrowser, Location } from '@angular/common';
import {
  afterNextRender,
  AfterViewInit,
  Component,
  computed,
  HostListener,
  inject,
  PLATFORM_ID,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import {
  MatAccordion,
  MatExpansionPanel,
  MatExpansionPanelHeader,
  MatExpansionPanelTitle,
} from '@angular/material/expansion';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { MatIcon } from '@angular/material/icon';
import { localizePath, resolveLocalizedAppUrl } from '../../core/locale-router';
import { INFO_LANDING_ANCHORS } from '../../core/info-landing-url';
import { dismissContentPage, shouldDeferContentPageEscape } from '../../shared/content-page-nav';
import { InfoLandingLinkComponent } from '../../shared/info-landing-link/info-landing-link.component';
import { scrollIntoAppMain } from '../session/session-auto-scroll.util';
import { ProductFeedbackLauncherService } from '../product-feedback/product-feedback-launcher.service';

type HelpRoleSectionId = 'help-host' | 'help-participant';

/**
 * Hilfe & Einstieg: rollen- und erfahrungsbasierte Akkordeons (Issue #190).
 */
@Component({
  selector: 'app-help',
  imports: [
    MatButton,
    MatRadioGroup,
    MatRadioButton,
    MatIcon,
    CdkTrapFocus,
    MatAccordion,
    MatExpansionPanel,
    MatExpansionPanelHeader,
    MatExpansionPanelTitle,
    RouterLink,
    InfoLandingLinkComponent,
  ],
  templateUrl: './help.component.html',
  styleUrls: [
    '../../shared/styles/dialog-title-header.scss',
    '../../shared/styles/content-page-backdrop.scss',
    '../../shared/styles/content-page-article.scss',
    'help.component.scss',
  ],
  encapsulation: ViewEncapsulation.None,
})
export class HelpComponent implements AfterViewInit {
  protected readonly showDeviceGuide = signal(false);
  protected readonly deviceAge = signal<
    'recent' | 'older' | 'legacy' | 'oldest' | 'unknown' | null
  >(null);
  protected readonly deviceChecks = [
    'basics',
    'live',
    'storage',
    'database',
    'copy',
    'fullscreen',
    'download',
  ] as const;
  protected readonly report = signal<DeviceReport | null>(null);
  protected readonly checking = signal(false);
  protected readonly outcome = computed(() => {
    const report = this.report();
    if (!report) return 'unknown';
    if (!report.basics || !report.live) return 'participation';
    if (!report.storage || report.database === false) return 'storage';
    if (report.database === null) return 'unknown';
    return Object.values(report).includes(false) ? 'limited' : 'ready';
  });

  private checkId = 0;
  protected closeDeviceGuide(): void {
    this.checkId++;
    this.deviceAge.set(null);
    this.report.set(null);
    this.checking.set(false);
  }

  protected async revealDeviceGuide(body: HTMLElement): Promise<void> {
    const panel = body.closest<HTMLElement>('.help-device');
    if (panel?.closest('.app-main')) scrollIntoAppMain(panel, { gapPx: 24 });
    const id = ++this.checkId;
    this.checking.set(true);
    try {
      const report = await checkDevice();
      if (id === this.checkId) this.report.set(report);
    } catch {
      if (id === this.checkId) this.report.set(null);
    } finally {
      if (id === this.checkId) this.checking.set(false);
    }
  }

  readonly instanceName = getInstanceName();
  protected readonly privateInference = inject(PrivateInferenceService);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly productFeedbackLauncher = inject(ProductFeedbackLauncherService);

  /** Erlaubter Deep-Link beim ersten Render (z. B. neuer Tab mit `#help-participant`). */
  private readonly hashSectionOnInit = this.readAllowedHelpSectionHash();
  private initialHashApplied = false;

  /**
   * Bei Deep-Link zum Rollenabschnitt kein Auto-Capture auf den Zurück-Button —
   * sonst gewinnt der Focus-Trap gegen den Abschnittstitel.
   */
  readonly trapAutoCapture = this.hashSectionOnInit === null;

  /**
   * Einstiegs-Akkordeons: auf der Übersicht zu, bei aktiver Rolle nur das der gewählten Rolle.
   * Manuelles Auf/Zu bleibt über expandedChange synchron.
   */
  readonly hostEntryExpanded = signal(this.hashSectionOnInit === 'help-host');
  readonly participantEntryExpanded = signal(this.hashSectionOnInit === 'help-participant');

  readonly localizedPath = localizePath;
  readonly infoLandingPairingAnchor = INFO_LANDING_ANCHORS.hostPairing;
  readonly infoLandingPairingLabel = $localize`:@@help.infoLandingPairingLink:Frei im Raum präsentieren`;
  readonly infoLandingFeaturesAnchor = INFO_LANDING_ANCHORS.features;
  readonly infoLandingFeaturesLabel = $localize`:@@help.infoLandingLink:Hintergründe und Einsatzmöglichkeiten`;

  openProductFeedback(event: Event): void {
    const target = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    void this.productFeedbackLauncher.open(
      { role: 'GENERAL', routeGroup: 'HELP', suggestedArea: 'HELP' },
      target,
    );
  }

  constructor() {
    // Hydration / Browser: nach dem ersten Render denselben Scroll-/Fokuspfad wie beim Klick.
    afterNextRender(() => {
      // A Mac-like desktop identification alone cannot confirm an iPad.
      const { userAgent, maxTouchPoints } = navigator;
      const appleMobile = /\((?:iPhone|iPad|iPod(?: touch)?);/i.test(userAgent);
      const android = /\((?:Linux;\s*(?:U;\s*)?)?Android\s+\d+(?:\.\d+)*(?:[;)]|\s)/i.test(
        userAgent,
      );
      this.showDeviceGuide.set(
        maxTouchPoints > 0 &&
          !/Windows|Macintosh|CrOS/i.test(userAgent) &&
          ((appleMobile && !/Android/i.test(userAgent)) ||
            (android && !/iPhone|iPad|iPod/i.test(userAgent))),
      );
      this.applyInitialHelpSectionHash();
    });
  }

  ngAfterViewInit(): void {
    // Zusätzlich nach View-Init (Tests / Umgebungen ohne zuverlässigen afterNextRender-Flush).
    this.applyInitialHelpSectionHash();
  }

  private applyInitialHelpSectionHash(): void {
    if (this.initialHashApplied) {
      return;
    }
    const sectionId = this.hashSectionOnInit ?? this.readAllowedHelpSectionHash();
    if (!sectionId) {
      return;
    }
    this.initialHashApplied = true;
    // Nach scrollPositionRestoration: 'top' und Focus-Trap-Init den Abschnitt ansteuern.
    setTimeout(() => this.focusHelpSection(sectionId), 0);
  }

  /**
   * Browser-`href` für Rollenkarten: locale-sicher auch bei Production-`<base href="/de/">`
   * (Ctrl/Cmd-Klick, Mittelklick, „In neuem Tab öffnen“).
   */
  helpSectionHref(sectionId: HelpRoleSectionId): string {
    const absolute = resolveLocalizedAppUrl('/help');
    try {
      const url = new URL(
        absolute,
        typeof window !== 'undefined' ? window.location.origin : undefined,
      );
      return `${url.pathname}${url.search}#${sectionId}`;
    } catch {
      return `${localizePath('/help')}#${sectionId}`;
    }
  }

  /**
   * Primärklick/Enter: im Scroll-Container springen, Fragment per replaceState setzen und
   * Fokus auf die Abschnittsüberschrift legen, damit Tab danach in diesem Abschnitt weiterläuft.
   * Kein Router-Navigate / History-Push — sonst Scroll-Reset (`scrollPositionRestoration: 'top'`)
   * bzw. Zurück nur auf den Anker.
   * Modifizierte Klicks (neuer Tab etc.) nutzen den echten `href`.
   */
  onHelpSectionLinkClick(event: MouseEvent, sectionId: HelpRoleSectionId): void {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    if (typeof window === 'undefined') {
      return;
    }
    this.focusHelpSection(sectionId);
    const nextUrl = `${window.location.pathname}${window.location.search}#${sectionId}`;
    window.history.replaceState(window.history.state, '', nextUrl);
  }

  /** Scrollt und fokussiert einen erlaubten Rollenabschnitt (Klick und initialer Hash). */
  private focusHelpSection(sectionId: HelpRoleSectionId): void {
    this.applyRoleEntryExpanded(sectionId);
    const section = document.getElementById(sectionId);
    if (!section) {
      return;
    }
    const heading =
      section.querySelector<HTMLElement>('h2.help-section__title') ?? (section as HTMLElement);
    section.scrollIntoView({ behavior: this.scrollBehavior(), block: 'start' });
    // Nach In-Page-Sprung Fokus verschieben; sonst bleibt er auf der Rollenkarte und Tab
    // läuft wieder durch die Karten oberhalb des Ziels.
    heading.focus({ preventScroll: true });
  }

  /** Nur das Einstiegspanel der aktiven Rolle öffnen — nie beide Rollen parallel. */
  private applyRoleEntryExpanded(sectionId: HelpRoleSectionId): void {
    this.hostEntryExpanded.set(sectionId === 'help-host');
    this.participantEntryExpanded.set(sectionId === 'help-participant');
  }

  private readAllowedHelpSectionHash(): HelpRoleSectionId | null {
    if (!isPlatformBrowser(this.platformId) || typeof window === 'undefined') {
      return null;
    }
    const hash = window.location.hash.replace(/^#/, '');
    return hash === 'help-host' || hash === 'help-participant' ? hash : null;
  }

  private scrollBehavior(): ScrollBehavior {
    return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    if (shouldDeferContentPageEscape(this.dialog, event)) {
      return;
    }
    event.preventDefault();
    this.back();
  }

  back(): void {
    dismissContentPage(this.location, this.router);
  }
}
