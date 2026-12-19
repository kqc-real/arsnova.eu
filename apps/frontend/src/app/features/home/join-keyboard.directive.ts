import { Directive, ElementRef, inject, OnDestroy, signal } from '@angular/core';

/** Browserleisten können beim Scrollen ebenfalls die sichtbare Höhe ändern. */
const MIN_KEYBOARD_HEIGHT = 100;
const GAP = 12;

@Directive({
  selector: 'input[appJoinKeyboard]',
  exportAs: 'joinKeyboard',
  host: {
    '(focus)': 'start()',
    '(blur)': 'stop()',
    '[class.join-keyboard-open]': 'open()',
  },
})
export class JoinKeyboardDirective implements OnDestroy {
  private readonly input: HTMLInputElement = inject(ElementRef).nativeElement;
  readonly open = signal(false);
  private initialHeight = 0;
  private initialWidth = 0;
  private frame: number | undefined;

  // WebKit verschiebt sonst beim Blur den Button zwischen mousedown und click.
  keepFocusUntilClick(event: MouseEvent): void {
    if (this.open()) event.preventDefault();
  }

  start(): void {
    if (!window.matchMedia?.('(pointer: coarse)').matches) return;
    this.initialHeight = window.innerHeight;
    this.initialWidth = window.innerWidth;
    window.addEventListener('resize', this.update);
    window.visualViewport?.addEventListener('resize', this.update);
    window.visualViewport?.addEventListener('scroll', this.update);
    this.update();
  }

  stop(): void {
    window.removeEventListener('resize', this.update);
    window.visualViewport?.removeEventListener('resize', this.update);
    window.visualViewport?.removeEventListener('scroll', this.update);
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.open.set(false);
    this.setInset(0);
    this.initialHeight = 0;
  }

  ngOnDestroy(): void {
    if (this.initialHeight) this.stop();
  }

  private readonly update = (): void => {
    const viewport = window.visualViewport;
    // Bei Drehung ist der vorherige Hochformatwert kein Tastaturmaß mehr.
    if (window.innerWidth !== this.initialWidth) {
      this.initialWidth = window.innerWidth;
      this.initialHeight = window.innerHeight;
    }
    this.initialHeight = Math.max(this.initialHeight, window.innerHeight);
    // Pinch-Zoom verkleinert ebenfalls den Visual Viewport.
    const height = viewport ? viewport.height * viewport.scale : window.innerHeight;
    this.open.set(this.initialHeight - height >= MIN_KEYBOARD_HEIGHT);
    // WebKit kann den sichtbaren Ausschnitt verkleinern, ohne das Layout
    // zu kürzen. Dann fehlt am Seitenende sonst der nötige Scrollweg.
    this.setInset(this.open() ? Math.max(0, window.innerHeight - height) : 0);
    if (this.frame !== undefined) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = undefined;
      if (this.open()) this.reveal();
    });
  };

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
    const bottom = Math.min(bounds.bottom, offset + (viewport?.height ?? window.innerHeight)) - GAP;
    if (bottom <= top) return;

    const form = row.getBoundingClientRect();
    const target = form.height <= bottom - top ? form : this.input.getBoundingClientRect();
    if (target.top < top) main.scrollTop += target.top - top;
    else if (target.bottom > bottom)
      main.scrollTop += Math.min(target.bottom - bottom, target.top - top);
  }
}
