import { Directive, ElementRef, inject, input, OnChanges, OnDestroy, signal } from '@angular/core';

/** Browserleisten können beim Scrollen ebenfalls die sichtbare Höhe ändern. */
const MIN_KEYBOARD_HEIGHT = 100;
const GAP = 12;
const ERROR_GAP = 24;
// Reserve für die obere Leiste, die Eingabezeile und beide Abstände.
const COMPACT_HEIGHT = 240;
// Ein schneller Lookup-Fehler kann den Fokus noch während des Schließens zurückgeben.
const REFOCUS_WINDOW_MS = 1500;

@Directive({
  selector: 'input[appJoinKeyboard]',
  exportAs: 'joinKeyboard',
  host: {
    '(focus)': 'start()',
    '(blur)': 'stop()',
    '[class.join-keyboard-open]': 'open()',
    '[class.join-keyboard-compact]': 'compact()',
  },
})
export class JoinKeyboardDirective implements OnChanges, OnDestroy {
  private readonly input: HTMLInputElement = inject(ElementRef).nativeElement;
  readonly joinError = input<string | null>(null);
  readonly recentSessionCount = input(0);
  readonly open = signal(false);
  readonly compact = signal(false);
  private initialHeight = 0;
  private initialWidth = 0;
  private rotatedKeyboardHeight = 0;
  private restoreOnFocus = false;
  private reuseHeightUntil = 0;
  private frame: number | undefined;

  // WebKit verschiebt sonst beim Blur den Button zwischen mousedown und click.
  keepFocusUntilClick(event: MouseEvent): void {
    if (this.open()) event.preventDefault();
  }

  ngOnChanges(): void {
    // Frühere Sessions und Fehlermeldungen ändern das Layout auch ohne Resize.
    if (this.open()) this.scheduleReveal();
  }

  start(): void {
    if (!window.matchMedia?.('(pointer: coarse)').matches) return;
    if (window.innerWidth !== this.initialWidth || performance.now() >= this.reuseHeightUntil) {
      this.initialHeight = window.innerHeight;
    }
    this.initialWidth = window.innerWidth;
    window.addEventListener('resize', this.update);
    window.visualViewport?.addEventListener('resize', this.update);
    window.visualViewport?.addEventListener('scroll', this.update);
    this.update();
    // Safari kann die Tastatur vor der Antwort schließen. Beim erneuten Fokus
    // liegt die Zeile dann noch an der Position unter der zurückgekehrten Leiste.
    if (!this.open() && this.restoreOnFocus) {
      this.scheduleReveal(true);
    }
    this.restoreOnFocus = false;
  }

  stop(): void {
    window.removeEventListener('resize', this.update);
    window.visualViewport?.removeEventListener('resize', this.update);
    window.visualViewport?.removeEventListener('scroll', this.update);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.reuseHeightUntil = this.open() ? performance.now() + REFOCUS_WINDOW_MS : 0;
    this.restoreOnFocus = this.compact();
    this.rotatedKeyboardHeight = 0;
    this.open.set(false);
    this.compact.set(false);
    this.setInset(0);
  }

  ngOnDestroy(): void {
    if (this.initialHeight) this.stop();
  }

  private readonly update = (): void => {
    const viewport = window.visualViewport;
    // Bei Drehung ist der vorherige Hochformatwert kein Tastaturmaß mehr.
    const rotatedWithKeyboard = this.open() && window.innerWidth !== this.initialWidth;
    if (window.innerWidth !== this.initialWidth) {
      this.initialWidth = window.innerWidth;
      this.initialHeight = window.innerHeight;
    }
    this.initialHeight = Math.max(this.initialHeight, window.innerHeight);
    // Pinch-Zoom verkleinert ebenfalls den Visual Viewport.
    const height = viewport ? viewport.height * viewport.scale : window.innerHeight;
    const wasCompact = this.compact();
    // Bei resizes-content können beide Höhen schon beim ersten Resize nach der
    // Drehung verkleinert sein. Gleiche Messungen liefern dann keine Differenz.
    if (rotatedWithKeyboard && window.innerHeight <= COMPACT_HEIGHT) {
      this.rotatedKeyboardHeight = window.innerHeight;
    } else if (window.innerHeight > this.rotatedKeyboardHeight) {
      this.rotatedKeyboardHeight = 0;
    }
    this.open.set(
      this.initialHeight - height >= MIN_KEYBOARD_HEIGHT || this.rotatedKeyboardHeight > 0,
    );
    this.compact.set(this.open() && height <= COMPACT_HEIGHT);
    // WebKit kann den sichtbaren Ausschnitt verkleinern, ohne das Layout
    // zu kürzen. Dann fehlt am Seitenende sonst der nötige Scrollweg.
    this.setInset(this.open() ? Math.max(0, window.innerHeight - height) : 0);
    // Auch die zurückkehrende Toolbar kann das weiterhin fokussierte Feld verdecken.
    const layoutChanged = rotatedWithKeyboard || (wasCompact && !this.compact());
    if (this.open() || layoutChanged) this.scheduleReveal(layoutChanged);
  };

  private scheduleReveal(layoutChanged = false): void {
    if (this.frame !== undefined) {
      if (!layoutChanged) return;
      cancelAnimationFrame(this.frame);
    }
    this.frame = requestAnimationFrame(() => {
      this.frame = undefined;
      if (this.open() || layoutChanged) this.reveal();
    });
  }

  private setInset(height: number): void {
    const page = this.input.closest<HTMLElement>('.home-main');
    if (page) page.style.paddingBottom = height ? `${height}px` : '';
  }

  private reveal(): void {
    const main = this.input.closest('main');
    const row = this.input.closest('.home-join-row');
    if (!main || !row) return;

    const viewport = window.visualViewport;
    const offset = viewport?.offsetTop ?? 0;
    const toolbar = document.querySelector('.top-toolbar')?.getBoundingClientRect();
    const bounds = main.getBoundingClientRect();
    const top = Math.max(bounds.top, offset, toolbar?.bottom ?? 0) + GAP;
    const visibleBottom = Math.min(
      bounds.bottom,
      offset + (viewport?.height ?? window.innerHeight),
    );
    const bottom = visibleBottom - GAP;
    if (bottom <= top) return;

    const form = row.getBoundingClientRect();
    const target = form.height <= bottom - top ? form : this.input.getBoundingClientRect();
    const error =
      this.open() && this.joinError()
        ? row.parentElement?.querySelector('.home-error')?.getBoundingClientRect()
        : null;
    // Bei wenig Platz hat die Eingabe weiterhin Vorrang vor dem Hinweis.
    const overflow = error ? error.bottom + ERROR_GAP - visibleBottom : target.bottom - bottom;
    if (target.top < top) main.scrollTop += target.top - top;
    else if (overflow > 0) main.scrollTop += Math.min(overflow, target.top - top);
  }
}
