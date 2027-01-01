import { PublisherWordmarkComponent } from '../publisher-wordmark.component';
import { PublisherAppearance } from '../../core/publisher-appearance';
import { DeviceCheckService } from '../../core/device-check.service';
import {
  Component,
  afterRenderEffect,
  input,
  effect,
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
import { isClickTestServer } from '../../core/instance-name';
import { formatLocaleCount } from '../../core/locale-number.util';
import { MotdHeaderStateService } from '../../core/motd-header-state.service';
import { MotdArchiveDialogComponent } from '../motd-archive-dialog/motd-archive-dialog.component';
import { ThemePresetService, type ThemeValue } from '../../core/theme-preset.service';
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
    PublisherWordmarkComponent,
    RouterLink,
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
  readonly appearance = inject(PublisherAppearance);
  readonly brandHomeAria = computed(() => {
    if (
      !this.appearance.brandResolved() ||
      (this.classroom() && !this.appearance.classroomName())
    ) {
      return $localize`:@@common.toHome:Zur Startseite`;
    }
    return $localize`:@@topToolbar.brandHomeAria:${this.appearance.name()}:INTERPOLATION: Startseite`;
  });
  /** Ab diesem Breakpoint: volle Desktop-Steuerung; darunter nur Hamburger-Menü. */
  static readonly DESKTOP_CONTROLS_MEDIA_QUERY = '(min-width: 840px)';

  @ViewChild('mobileControls') private mobileControls?: ElementRef<HTMLElement>;
  private controlsMenuTrigger: HTMLButtonElement | null = null;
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
  private readonly localeGuard = inject(LocaleSwitchGuardService);
  private readonly dialog = inject(MatDialog);

  readonly themeTitle = $localize`:@@topToolbar.themeGroupAria:Erscheinungsbild`;
  readonly themeOptions = [
    { value: 'system', icon: 'contrast', label: $localize`:@@topToolbar.themeSystemAria:System` },
    { value: 'light', icon: 'light_mode', label: $localize`:@@topToolbar.themeLightAria:Hell` },
    { value: 'dark', icon: 'dark_mode', label: $localize`:@@topToolbar.themeDarkAria:Dunkel` },
  ] as const;
  readonly currentTheme = computed(() =>
    this.themeOptions.find((option) => option.value === this.themePreset.theme())!,
  );
  readonly themeButtonLabel = computed(() => `${this.themeTitle} · ${this.currentTheme().label}`);

  readonly supportedLanguages = [
    { code: 'de' as const, label: 'Deutsch' },
    { code: 'en' as const, label: 'English' },
    { code: 'es' as const, label: 'Español' },
    { code: 'fr' as const, label: 'Français' },
    { code: 'it' as const, label: 'Italiano' },
  ];
  language = signal<'de' | 'en' | 'fr' | 'it' | 'es'>('de');
  controlsMenuOpen = signal(false);

  /** Tooltip und zugänglicher Name verwenden denselben ungekürzten Lesestand. */
  readonly motdArchiveLabel = computed(() => {
    const parts = [$localize`:@@motd.toolbarArchiveAria:News und Archiv`];
    const total = this.motdHeaderState.archiveTotalCount();
    const unread = Math.min(total, Math.max(0, this.motdHeaderState.archiveUnreadCount()));
    if (unread > 0) {
      const unreadText = formatLocaleCount(unread, this.localeId);
      parts.push($localize`:@@motd.toolbarArchiveUnread:${unreadText}:UNREAD: ungelesen`);
    }
    if (total > unread) {
      const readText = formatLocaleCount(total - unread, this.localeId);
      parts.push($localize`:@@motd.toolbarArchiveRead:${readText}:READ: gelesen`);
    }
    return parts.join(' · ');
  });

  /** true wenn URL-Locale ≠ de, aber nur ein Build (z. B. Dev) → Hinweis anzeigen. */
  showSingleLocaleHint = signal(false);

  /** true wenn der App-Shell-Container gescrollt wurde (stärkerer Schatten). */
  @Input() scrolled = false;

  readonly home = input(false);
  protected readonly clickInstance = isClickTestServer();
  readonly compactControls = computed(
    () =>
      this.home() ||
      (!this.appearance.showPresetSwitcher() && !this.appearance.showThemeSwitcher()),
  );
  readonly homeBrand = input<string>();
  readonly classroom = input(false);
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
      effect((onCleanup) => {
        if (this.compactControls()) {
          this.closeControlsMenu();
          return;
        }
        if (typeof globalThis.matchMedia !== 'function') return;
        const query = globalThis.matchMedia(TopToolbarComponent.DESKTOP_CONTROLS_MEDIA_QUERY);
        if (query.matches) this.closeControlsMenu();
        const listener = this.onDesktopControlsMediaChange;
        if (typeof query.addEventListener === 'function') {
          query.addEventListener('change', listener);
          onCleanup(() => query.removeEventListener('change', listener));
        } else {
          query.addListener(listener);
          onCleanup(() => query.removeListener(listener));
        }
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
      this.localeGuard.reloadInLocale(code);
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
        if (confirmed === true) doRedirect();
      });
    } else {
      doRedirect();
    }
  }

  onThemeChange(value: ThemeValue): void {
    this.themePreset.setTheme(value);
    // Material restores desktop focus. The mobile trigger disappears with its parent.
    if (this.controlsMenuOpen()) this.closeControlsMenu(true);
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
