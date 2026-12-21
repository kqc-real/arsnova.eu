import { DeviceCheckService } from '../../core/device-check.service';
import { isClickTestServer, getInstanceName } from '../../core/instance-name';
import {
  Component,
  afterRenderEffect,
  input,
  DestroyRef,
  ElementRef,
  HostListener,
  Input,
  PLATFORM_ID,
  LOCALE_ID,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { tryExitDocumentFullscreen } from '../../core/document-fullscreen.util';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MatBadge } from '@angular/material/badge';
import { MatIconButton } from '@angular/material/button';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import type { AppLocale } from '@arsnova/shared-types';
import {
  getEffectiveLocale,
  getLocaleFromPath,
  HOME_LANGUAGE_LOCAL_STORAGE_KEY,
  localeIdToSupported,
  SUPPORTED_LOCALES,
} from '../../core/locale-from-path';
import { formatLocaleBadgeCount, formatLocaleCount } from '../../core/locale-number.util';
import { MotdHeaderStateService } from '../../core/motd-header-state.service';
import { MotdArchiveDialogComponent } from '../motd-archive-dialog/motd-archive-dialog.component';
import { ThemePresetService } from '../../core/theme-preset.service';
import { PresetSnackbarFocusService } from '../../core/preset-snackbar-focus.service';
import { LocaleSwitchGuardService } from '../../core/locale-switch-guard.service';
import { localizePath } from '../../core/locale-router';
import { markHomeLocaleReloadSideEffects } from '../../core/locale-reload-focus';
import {
  ConfirmLeaveDialogComponent,
  type ConfirmLeaveDialogData,
} from '../confirm-leave-dialog/confirm-leave-dialog.component';
@Component({
  selector: 'app-top-toolbar',
  standalone: true,
  imports: [
    RouterLink,
    MatBadge,
    MatIconButton,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatIcon,
    MatTooltip,
  ],
  templateUrl: './top-toolbar.component.html',
  styleUrls: ['./top-toolbar.component.scss'],
})
export class TopToolbarComponent {
  readonly instanceName = getInstanceName();
  readonly clickTestServer = isClickTestServer(this.instanceName);
  readonly brandHomeAria = $localize`:@@topToolbar.brandHomeAria:${this.instanceName}:INTERPOLATION: Startseite`;
  /** Ab diesem Breakpoint: volle Desktop-Steuerung; darunter nur Hamburger-Menü. */
  static readonly DESKTOP_CONTROLS_MEDIA_QUERY = '(min-width: 840px)';

  @ViewChild('mobileControls') private mobileControls?: ElementRef<HTMLElement>;
  private controlsMenuTrigger: HTMLButtonElement | null = null;
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  private desktopControlsMediaQuery: MediaQueryList | null = null;
  private readonly onDesktopControlsMediaChange = (event: MediaQueryListEvent): void => {
    if (event.matches) {
      this.closeControlsMenu();
    }
  };

  readonly localizedPath = localizePath;
  readonly themePreset = inject(ThemePresetService);
  readonly motdHeaderState = inject(MotdHeaderStateService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly localeId = inject(LOCALE_ID);
  private readonly document = inject(DOCUMENT);
  private readonly focusService = inject(PresetSnackbarFocusService);
  private readonly localeGuard = inject(LocaleSwitchGuardService);
  private readonly dialog = inject(MatDialog);

  readonly supportedLanguages = [
    { code: 'de' as const, label: 'Deutsch' },
    { code: 'en' as const, label: 'English' },
    { code: 'es' as const, label: 'Español' },
    { code: 'fr' as const, label: 'Français' },
    { code: 'it' as const, label: 'Italiano' },
  ];
  language = signal<'de' | 'en' | 'fr' | 'it' | 'es'>('de');
  controlsMenuOpen = signal(false);

  /** Badge-Text (max. „99+“). */
  readonly motdArchiveBadgeText = computed(() => {
    const n = this.motdHeaderState.archiveUnreadCount();
    // Kein „0“ im DOM: matBadgeHidden blendet den Inhalt für Lighthouse nicht zuverlässig aus.
    if (n <= 0) return '';
    return formatLocaleBadgeCount(n, this.localeId as string);
  });

  /** Barrierefrei: Zähler in der Beschriftung, wenn Archiv-Einträge existieren. */
  readonly motdArchiveAriaLabel = computed(() => {
    const n = this.motdHeaderState.archiveUnreadCount();
    if (n <= 0) {
      return $localize`:@@motd.toolbarArchiveAria:News und Archiv`;
    }
    if (n === 1) {
      // Ziffer „1“ wie im Badge — sonst label-content-name-mismatch (Lighthouse).
      return $localize`:@@motd.toolbarArchiveAriaOne:News und Archiv, 1 ungelesene Meldung`;
    }
    // Dieselbe Ziffernform wie im Badge (inkl. „99+“), sonst label-content-name-mismatch.
    return $localize`:@@motd.toolbarArchiveAriaCount:News und Archiv, ${formatLocaleBadgeCount(n, this.localeId as string)}:INTERPOLATION: ungelesene Meldungen`;
  });

  /** Kurzinfo beim Hover (unterscheidet ungelesene Meldungen). */
  readonly motdToolbarArchiveTooltip = computed(() => {
    const n = this.motdHeaderState.archiveUnreadCount();
    if (n <= 0) {
      return $localize`:@@motd.toolbarArchiveTooltip:News und Archiv`;
    }
    if (n === 1) {
      return $localize`:@@motd.toolbarArchiveTooltipUnreadOne:News und Archiv · 1 ungelesene Meldung`;
    }
    return $localize`:@@motd.toolbarArchiveTooltipUnreadCount:News und Archiv · ${formatLocaleCount(n, this.localeId as string)}:INTERPOLATION: ungelesene Meldungen`;
  });

  /** true wenn URL-Locale ≠ de, aber nur ein Build (z. B. Dev) → Hinweis anzeigen. */
  showSingleLocaleHint = signal(false);

  /** true wenn der App-Shell-Container gescrollt wurde (stärkerer Schatten). */
  @Input() scrolled = false;

  readonly home = input(false);
  protected readonly device = inject(DeviceCheckService);
  private readonly deviceCheckStarted = signal(false);
  protected readonly deviceStatus = computed<'limited' | 'participation' | 'unknown' | null>(() => {
    if (!this.home() || !this.deviceCheckStarted() || this.device.checking()) return null;
    const result = this.device.outcome();
    if (result === 'ready') return null;
    return result === 'storage' ? 'limited' : result;
  });
  protected readonly deviceLabels = {
    limited: $localize`:@@topToolbar.device.limited:Einige Funktionen sind möglicherweise eingeschränkt.`,
    participation: $localize`:@@topToolbar.device.participation:Schon die Teilnahme könnte eingeschränkt sein.`,
    unknown: $localize`:@@topToolbar.device.unknown:Die Geräteprüfung ist noch nicht abgeschlossen.`,
    open: $localize`:@@topToolbar.device.open:Geräteprüfung in der Hilfe öffnen`,
  };

  constructor() {
    afterRenderEffect(() => {
      this.deviceCheckStarted.set(this.home());
      if (this.home()) void this.device.run();
    });
    if (isPlatformBrowser(this.platformId)) {
      const fromPath = getLocaleFromPath();
      if (fromPath) {
        this.language.set(fromPath);
        this.showSingleLocaleHint.set(
          fromPath !== 'de' && document.documentElement.getAttribute('lang') === 'de',
        );
      } else {
        const stored = localStorage.getItem(HOME_LANGUAGE_LOCAL_STORAGE_KEY);
        if (stored && SUPPORTED_LOCALES.includes(stored as (typeof SUPPORTED_LOCALES)[number])) {
          this.language.set(stored as 'de' | 'en' | 'fr' | 'it' | 'es');
        }
      }
      this.setupDesktopControlsMediaQuery();
    }
  }

  private setupDesktopControlsMediaQuery(): void {
    if (typeof globalThis.matchMedia !== 'function') {
      return;
    }
    this.desktopControlsMediaQuery = globalThis.matchMedia(
      TopToolbarComponent.DESKTOP_CONTROLS_MEDIA_QUERY,
    );
    if (this.desktopControlsMediaQuery.matches) {
      this.closeControlsMenu();
    }
    if (typeof this.desktopControlsMediaQuery.addEventListener === 'function') {
      this.desktopControlsMediaQuery.addEventListener('change', this.onDesktopControlsMediaChange);
      this.destroyRef.onDestroy(() => {
        this.desktopControlsMediaQuery?.removeEventListener(
          'change',
          this.onDesktopControlsMediaChange,
        );
      });
    } else {
      this.desktopControlsMediaQuery.addListener(this.onDesktopControlsMediaChange);
      this.destroyRef.onDestroy(() => {
        this.desktopControlsMediaQuery?.removeListener(this.onDesktopControlsMediaChange);
      });
    }
  }

  setLanguage(code: 'de' | 'en' | 'fr' | 'it' | 'es'): void {
    this.language.set(code);
    if (!isPlatformBrowser(this.platformId)) {
      this.closeControlsMenu();
      return;
    }
    localStorage.setItem(HOME_LANGUAGE_LOCAL_STORAGE_KEY, code);
    this.closeControlsMenu();

    const doRedirect = (): void => {
      // Nur von der Startseite: MOTD-Overlay einmal unterdrücken + Fokus „Code eingeben“.
      markHomeLocaleReloadSideEffects(window.location.pathname);
      const pathname = window.location.pathname;
      const hasLocale = /^\/(de|en|fr|it|es)(?:\/|$)/.test(pathname);
      if (hasLocale) {
        const newPath = pathname.replace(/^\/(de|en|fr|it|es)(?=\/|$)/, `/${code}`);
        window.location.href = newPath + window.location.search + window.location.hash;
      } else {
        const rest = pathname === '/' ? '' : pathname;
        window.location.href =
          `/${code}${rest || '/'}` + window.location.search + window.location.hash;
      }
    };

    if (this.localeGuard.hasUnsavedChanges()) {
      const data: ConfirmLeaveDialogData = {
        title: $localize`Sprache wechseln?`,
        message: $localize`Ungespeicherte Änderungen gehen verloren.`,
        consequences: [
          $localize`Dein Quizentwurf oder deine Änderungen am Quiz werden nicht gespeichert.`,
        ],
        confirmLabel: $localize`Trotzdem wechseln`,
        cancelLabel: $localize`Abbrechen`,
      };
      const dialogRef = this.dialog.open(ConfirmLeaveDialogComponent, {
        data,
        width: 'min(26rem, calc(100vw - 1.5rem))',
        maxWidth: '100vw',
        autoFocus: 'dialog',
      });
      firstValueFrom(dialogRef.afterClosed()).then((confirmed) => {
        if (confirmed === true) {
          // App-Dialog bereits bestätigt: keinen zweiten nativen beforeunload-Dialog.
          this.localeGuard.confirmFullPageUnload();
          doRedirect();
        }
      });
    } else {
      doRedirect();
    }
  }

  onThemeChange(value: 'system' | 'dark' | 'light'): void {
    const mobileMenuWasOpen = this.controlsMenuOpen();
    this.themePreset.setTheme(value);
    this.closeControlsMenu(mobileMenuWasOpen);
    if (mobileMenuWasOpen || !isPlatformBrowser(this.platformId)) {
      return;
    }
    // Fokus in der Toolbar belassen (z. B. nach Tab/Enter auf Theme), sonst wird die
    // Sprachauswahl übersprungen und der Fokus springt zur Session-Code-Eingabe.
    const active = this.document.activeElement;
    if (active instanceof Node && this.host.nativeElement.contains(active)) {
      return;
    }
    setTimeout(() => this.focusService.refocusInput(), 0);
  }

  /** Native aria-pressed-Buttons: Tab, Enter/Leertaste und Maus setzen denselben Zustand. */
  onPresetChange(value: 'serious' | 'spielerisch'): void {
    if (this.themePreset.presetLocked()) return;
    const mobileMenuWasOpen = this.controlsMenuOpen();
    this.themePreset.setPreset(value);
    this.closeControlsMenu(mobileMenuWasOpen);
  }

  toggleControlsMenu(event?: Event): void {
    if (event?.currentTarget instanceof HTMLButtonElement) {
      this.controlsMenuTrigger = event.currentTarget;
    }
    if (this.controlsMenuOpen()) {
      this.closeControlsMenu();
      return;
    }
    this.controlsMenuOpen.set(true);
    setTimeout(() => {
      this.mobileControls?.nativeElement
        .querySelector<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        )
        ?.focus();
    }, 0);
  }

  closeControlsMenu(restoreTriggerFocus = false): void {
    this.controlsMenuOpen.set(false);
    if (restoreTriggerFocus) {
      const trigger = this.controlsMenuTrigger;
      setTimeout(() => {
        if (trigger?.isConnected) {
          trigger.focus({ preventScroll: true });
        }
      }, 0);
    }
  }

  @HostListener('document:keydown.escape', ['$event'])
  closeControlsMenuOnEscape(event: Event): void {
    if (!this.controlsMenuOpen()) {
      return;
    }
    const target = event.target;
    if (target instanceof Element && target.closest('.cdk-overlay-pane')) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.closeControlsMenu(true);
  }

  /** Logo/Brand: Vollbild verlassen (z. B. Host-Ansicht), Navigation bleibt über routerLink. */
  onBrandLinkClick(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    tryExitDocumentFullscreen(this.document);
  }

  openMotdArchive(): void {
    this.motdHeaderState.acknowledgeUnseenCurrentMotd();
    const locale = getEffectiveLocale(localeIdToSupported(this.localeId)) as AppLocale;
    this.dialog
      .open(MotdArchiveDialogComponent, {
        data: { locale },
        width: 'min(42rem, calc(100vw - 1.5rem))',
        maxWidth: '100vw',
        maxHeight: 'min(90dvh, calc(100vh - 2rem))',
        autoFocus: 'first-tabbable',
        panelClass: 'motd-archive-dialog-panel',
        backdropClass: 'motd-archive-dialog-backdrop',
      })
      .afterClosed()
      .subscribe(() => {
        if (isPlatformBrowser(this.platformId)) {
          void this.motdHeaderState.refresh();
        }
      });
  }
}
