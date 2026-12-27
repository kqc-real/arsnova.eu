import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { layoutProjection, prepareProjectionSource } from './projection-pages.util';

@Component({
  selector: 'app-projection-pages',
  standalone: true,
  encapsulation: ViewEncapsulation.None,
  template: `
    <div #source class="projection-pages__source" aria-hidden="true" inert><ng-content /></div>
    <div #viewport class="projection-pages__viewport">
      <div #page class="projection-pages__page"></div>
    </div>
    <div #status class="projection-pages__status"></div>
  `,
  styleUrl: './projection-pages.component.scss',
})
export class ProjectionPagesComponent implements AfterViewInit {
  readonly pageIndex = input(0);
  readonly pageContext = input('');
  readonly pageCount = output<number>();
  private readonly source = viewChild.required<ElementRef<HTMLElement>>('source');
  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private readonly page = viewChild.required<ElementRef<HTMLElement>>('page');
  private readonly status = viewChild.required<ElementRef<HTMLElement>>('status');
  private readonly destroyRef = inject(DestroyRef);
  private pages: HTMLElement[] = [];
  private frame = 0;
  private signature = '';
  private emittedCount = '';
  private destroyed = false;

  constructor() {
    effect(() => {
      this.pageIndex();
      this.showPage();
    });
    effect(() => {
      this.pageContext();
      this.signature = '';
      this.schedule();
    });
  }

  ngAfterViewInit(): void {
    const source = this.source().nativeElement;
    const schedule = (): void => this.schedule();
    const mutations = new MutationObserver(() => {
      this.syncStatus();
      schedule();
    });
    mutations.observe(source, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    });
    const resize =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            const viewport = this.viewport().nativeElement;
            const page = this.page().nativeElement;
            // Late fonts and fractional layout changes can alter a previously measured page.
            if (
              page.scrollHeight > viewport.clientHeight ||
              page.scrollWidth > viewport.clientWidth
            )
              this.signature = '';
            schedule();
          });
    resize?.observe(this.viewport().nativeElement);
    resize?.observe(this.page().nativeElement);
    const remeasure = (): void => {
      this.signature = '';
      schedule();
    };
    const loadedVisibleImages = new Set<string>();
    const visibleImageLoaded = (event: Event): void => {
      if (!(event.target instanceof HTMLImageElement)) return;
      const image = event.target;
      // Replacing an already measured photo on its own load event makes WebKit
      // decode a fresh clone and briefly clears the visible image.
      if (
        image.getAttribute('width') === String(image.naturalWidth) &&
        image.getAttribute('height') === String(image.naturalHeight)
      )
        return;
      const key = `${image.currentSrc}:${image.naturalWidth}:${image.naturalHeight}`;
      // Cached images also fire load when cloned; each intrinsic size needs only one extra pass.
      if (loadedVisibleImages.has(key)) return;
      loadedVisibleImages.add(key);
      remeasure();
    };
    source.addEventListener('load', remeasure, true);
    source.addEventListener('error', remeasure, true);
    this.page().nativeElement.addEventListener('load', visibleImageLoaded, true);
    const fonts = source.ownerDocument.fonts;
    fonts?.addEventListener('loadingdone', remeasure);
    void fonts?.ready.then(remeasure);
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      mutations.disconnect();
      resize?.disconnect();
      cancelAnimationFrame(this.frame);
      source.removeEventListener('load', remeasure, true);
      source.removeEventListener('error', remeasure, true);
      this.page().nativeElement.removeEventListener('load', visibleImageLoaded, true);
      fonts?.removeEventListener('loadingdone', remeasure);
    });
    this.syncStatus();
    schedule();
  }

  private syncStatus(): void {
    const status = this.source().nativeElement.querySelector('[data-projection-status]');
    const output = this.status().nativeElement;
    if (status && !status.isEqualNode(output.firstChild)) {
      output.replaceChildren(status.cloneNode(true));
    } else if (!status && output.hasChildNodes()) {
      output.replaceChildren();
    }
  }

  private schedule(): void {
    if (this.destroyed) return;
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.rebuild());
  }

  private rebuild(): void {
    const root = this.source().nativeElement.firstElementChild as HTMLElement | null;
    if (!root) return;
    const viewport = this.viewport().nativeElement;
    if (!viewport.clientHeight || !viewport.clientWidth) return;
    const snapshot = prepareProjectionSource(root);
    snapshot.querySelectorAll('[data-projection-status]').forEach((node) => node.remove());
    const signature = `${viewport.clientWidth}:${viewport.clientHeight}:${snapshot.innerHTML}`;
    if (signature === this.signature) return;
    this.signature = signature;
    const target = this.page().nativeElement;
    this.pages = layoutProjection(snapshot, (candidate) => {
      target.replaceChildren(candidate);
      const content = target.firstElementChild as HTMLElement | null;
      if (!content) return true;
      // Leave room for fractional font/layout rounding when the fragment is cloned again.
      return (
        content.scrollHeight <= viewport.clientHeight - 8 &&
        content.scrollWidth <= viewport.clientWidth &&
        // A wide formula can spill into a neighboring card or its result bar.
        Array.from(
          content.querySelectorAll<HTMLElement>(
            '.projection-source--compact-answers [data-projection-answer-list] :is(.session-projection-quiz__answer, .session-projection-quiz__answer-head)',
          ),
        ).every((element) => element.scrollWidth <= element.clientWidth)
      );
    });
    this.showPage();
    // A provisional short layout must not clamp the saved page while media/fonts reload.
    const resourcesPending =
      Array.from(root.querySelectorAll('img')).some((image) => !image.complete) ||
      root.ownerDocument.fonts?.status === 'loading';
    if (resourcesPending && this.pageIndex() >= this.pages.length) return;
    if (this.emittedCount !== `${this.pageContext()}:${this.pages.length}`) {
      this.emittedCount = `${this.pageContext()}:${this.pages.length}`;
      this.pageCount.emit(this.pages.length);
    }
  }

  private showPage(): void {
    if (!this.pages.length) return;
    const index = Math.max(0, Math.min(this.pages.length - 1, this.pageIndex()));
    const page = this.page().nativeElement;
    page.replaceChildren(this.pages[index]!.cloneNode(true));
    const { overflowX, overflowY } = getComputedStyle(page);
    const scrollable =
      (overflowY === 'auto' && page.scrollHeight > page.clientHeight) ||
      (overflowX === 'auto' && page.scrollWidth > page.clientWidth);
    page.toggleAttribute('data-projection-scroll', scrollable);
    if (scrollable) page.tabIndex = 0;
    else page.removeAttribute('tabindex');
  }
}
