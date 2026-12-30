import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  DestroyRef,
  Injectable,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import type { QuizPreset } from '@arsnova/shared-types';
import { Subject } from 'rxjs';

interface HostPresetControls {
  locked: () => boolean;
  change: (preset: QuizPreset) => void;
}

export type ThemeValue = 'system' | 'dark' | 'light';
export type PresetValue = 'serious' | 'spielerisch';

/** Muss mit dem Inline-Skript in `index.html` übereinstimmen (FOUC vermeiden). */
const STORAGE_THEME = 'home-theme';
const STORAGE_PRESET = 'home-preset';
const PRESET_UPDATED_EVENT = 'arsnova:preset-updated';
const DEFAULT_THEME: ThemeValue = 'dark';
const THEME_COLOR_LIGHT = '#f5f5f5';
const THEME_COLOR_DARK = '#1c1b1f';

@Injectable({ providedIn: 'root' })
export class ThemePresetService {
  /** Dark als Default; Option System folgt weiterhin der OS-Einstellung. */
  readonly theme = signal<ThemeValue>(DEFAULT_THEME);
  private readonly personalPreset = signal<PresetValue>('spielerisch');
  private readonly sessionSource = signal<(() => QuizPreset | undefined) | null>(null);
  private readonly sessionPreset = computed(() => this.sessionSource()?.());
  private readonly hostControls = signal<HostPresetControls | null>(null);
  readonly presetLocked = computed(() => this.hostControls()?.locked() ?? !!this.sessionPreset());
  readonly preset = computed<PresetValue>(() => {
    const preset = this.sessionPreset();
    if (!preset) return this.personalPreset();
    return preset === 'SERIOUS' ? 'serious' : 'spielerisch';
  });

  /** Wird bei echten Preset-Wechseln ausgelöst, damit die App z. B. die Preset-Snackbar anzeigen kann. */
  private readonly presetChangedSource = new Subject<void>();
  readonly presetChanged$ = this.presetChangedSource.asObservable();

  private readonly platformId = inject(PLATFORM_ID);
  private readonly doc = inject(DOCUMENT);

  constructor() {
    this.initFromStorage();
  }

  private initFromStorage(): void {
    if (isPlatformBrowser(this.platformId)) {
      const storedTheme = localStorage.getItem(STORAGE_THEME);
      if (storedTheme === 'system' || storedTheme === 'dark' || storedTheme === 'light') {
        this.theme.set(storedTheme);
      }

      const storedPreset = localStorage.getItem(STORAGE_PRESET);
      const preset = storedPreset === 'serioes' ? 'serious' : storedPreset; // Migration
      if (preset === 'serious' || preset === 'spielerisch') {
        this.personalPreset.set(preset);
        if (preset !== storedPreset) localStorage.setItem(STORAGE_PRESET, preset);
      }
    }
    // Auch SSR/Prerender: Klassen am <html>, sonst fehlt preset-playful im statischen HTML → kurz „seriös“.
    this.applyTheme();
    this.applyPreset();
  }

  setTheme(value: ThemeValue): void {
    const unchanged = this.theme() === value;
    if (unchanged) {
      return;
    }
    this.theme.set(value);
    if (isPlatformBrowser(this.platformId)) localStorage.setItem(STORAGE_THEME, value);
    this.applyTheme();
    if (isPlatformBrowser(this.platformId))
      globalThis.dispatchEvent(new Event(PRESET_UPDATED_EVENT));
  }

  /** Im Komponentenkonstruktor registrieren. Die Session schreibt nie ins persönliche Profil. */
  bindSessionPreset(source: () => QuizPreset | undefined, host?: HostPresetControls): void {
    const destroyRef = inject(DestroyRef);
    this.sessionSource.set(source);
    this.hostControls.set(host ?? null);
    effect(() => this.applyPreset());
    destroyRef.onDestroy(() => {
      if (this.sessionSource() !== source) return;
      this.sessionSource.set(null);
      this.hostControls.set(null);
      this.applyPreset();
    });
  }

  setPreset(value: PresetValue, options?: { silent?: boolean }): void {
    if (this.presetLocked()) return;
    const host = this.hostControls();
    if (host) {
      const requested = value === 'serious' ? 'SERIOUS' : 'PLAYFUL';
      if (this.sessionPreset() !== requested) host.change(requested);
      return;
    }
    const unchanged = this.preset() === value;
    if (!unchanged) {
      this.personalPreset.set(value);
      if (isPlatformBrowser(this.platformId)) localStorage.setItem(STORAGE_PRESET, value);
      this.applyPreset();
      if (isPlatformBrowser(this.platformId))
        globalThis.dispatchEvent(new Event(PRESET_UPDATED_EVENT));
    }
    // Kein presetChanged$ bei gleichem Wert — sonst Snackbar/Blur beim Start (z. B. saveAndClose, doppelte Aufrufe).
    if (!options?.silent && !unchanged) {
      this.presetChangedSource.next();
    }
  }

  private applyTheme(): void {
    const root = this.doc.documentElement;
    if (!root) return;
    root.classList.remove('dark', 'light');
    const selected = this.theme();
    if (selected === 'dark') {
      root.classList.add('dark');
    } else if (selected === 'light') {
      root.classList.add('light');
    }
    this.applyThemeColor(selected);
  }

  private publisherLight?: string;
  private publisherDark?: string;
  setPublisherThemeColors(light?: string, dark?: string) {
    this.publisherLight = light;
    this.publisherDark = dark;
    this.applyThemeColor(this.theme());
  }

  private applyThemeColor(selected: ThemeValue): void {
    const light = this.publisherLight ?? THEME_COLOR_LIGHT;
    const dark = this.publisherDark ?? THEME_COLOR_DARK;
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    const metas = Array.from(this.doc.querySelectorAll('meta[name="theme-color"]'));
    if (metas.length === 0) {
      return;
    }
    if (selected === 'system') {
      for (const meta of metas) {
        const media = meta.getAttribute('media') ?? '';
        meta.setAttribute('content', media.includes('dark') ? dark : light);
      }
      return;
    }
    const color = selected === 'light' ? light : dark;
    for (const meta of metas) {
      meta.setAttribute('content', color);
    }
  }

  private applyPreset(): void {
    const root = this.doc.documentElement;
    if (!root) return;
    root.classList.toggle('preset-playful', this.preset() === 'spielerisch');
  }
}
