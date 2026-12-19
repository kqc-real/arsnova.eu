import { localeIdToSupported } from '../../core/locale-from-path';
import { Location } from '@angular/common';
import {
  afterNextRender,
  Component,
  HostListener,
  inject,
  Injector,
  LOCALE_ID,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltip } from '@angular/material/tooltip';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { MatDialog } from '@angular/material/dialog';
import type { AppLocale, MotdArchiveItemDTO, MotdArchiveReadCursor } from '@arsnova/shared-types';
import { trpc } from '../../core/trpc.client';
import { MotdOverlaySessionService } from '../../core/motd-overlay-session.service';
import { MotdHeaderRefreshService } from '../../core/motd-header-refresh.service';
import { MotdHeaderStateService } from '../../core/motd-header-state.service';
import {
  getMotdArchiveReadItems,
  getMotdArchiveSeenUpToCursor,
  getMotdArchiveUnreadItems,
  markMotdArchiveItemRead,
  markMotdArchiveItemUnread,
  setMotdArchiveSeenUpToCursor,
} from '../../core/motd-storage';
import { resolveMotdAssetOrigin } from '../../core/motd-asset-origin';
import { formatMotdArchiveStartsAtForDisplay } from '../../core/motd-ends-display';
import { localizeMotdArchiveError } from '../../core/motd-archive-error';
import { buildMotdArchiveItemDisplay } from '../../shared/motd-archive-render.util';
import {
  splitMotdDecorativeEmoji,
  type MotdTitleDisplay,
} from '../../shared/motd-decorative-emoji.util';
import { MarkdownImageLightboxDirective } from '../../shared/markdown-image-lightbox/markdown-image-lightbox.directive';
import {
  compareMotdArchiveReadCursors,
  isMotdArchiveItemUnread,
  newestMotdArchiveReadCursor,
  sortMotdArchiveItemsNewFirst,
} from '../../shared/motd-archive-sort.util';
import { dismissContentPage, shouldDeferContentPageEscape } from '../../shared/content-page-nav';
import { loadNewsArchivePageModel, type NewsArchiveInitialModel } from './news-archive-initial';

const ARCHIVE_DATE_LOCALE: Record<AppLocale, string> = {
  de: 'de-DE',
  en: 'en-GB',
  fr: 'fr-FR',
  es: 'es-ES',
  it: 'it-IT',
};

/**
 * Öffentliche News-Archiv-Seite (prerenderbar, semantisches HTML für Crawler).
 * Daten kommen aus {@link newsArchivePageResolver}, damit SSR/Prerender nicht im Ladezustand endet.
 *
 * Nach Hydration wird die erste Seite live nachgeladen: Deploy baut das Image vor
 * `prisma migrate deploy`, und Prerender trifft dabei die noch alte Prod-API
 * (`ARSNOVA_PRERENDER_TRPC_URL` / `https://arsnova.eu/trpc`). Ohne Browser-Refresh
 * blieben neue MOTD-Data-Migrationen unsichtbar, bis ein späteres Redeploy die SSG neu backt.
 */
@Component({
  selector: 'app-news-archive-page',
  standalone: true,
  // Archiv-Markdown erzeugt beliebige verschachtelte DOM-Strukturen in `[innerHTML]`.
  // Der Prerender bleibt für Crawler erhalten; der Browser baut nur diese Komponente
  // aus dem TransferState neu auf, bevor der aktuelle API-Stand geladen wird.
  host: { ngSkipHydration: 'true' },
  imports: [
    MatButton,
    MatIcon,
    MatProgressSpinner,
    MatTooltip,
    MarkdownImageLightboxDirective,
    CdkTrapFocus,
  ],
  templateUrl: './news-archive-page.component.html',
  styleUrls: [
    '../../shared/styles/dialog-title-header.scss',
    '../../shared/styles/content-page-backdrop.scss',
    '../../shared/styles/content-page-article.scss',
    './news-archive-page.component.scss',
  ],
})
export class NewsArchivePageComponent {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly snackBar = inject(MatSnackBar);
  private readonly overlaySession = inject(MotdOverlaySessionService);
  private readonly motdHeaderRefresh = inject(MotdHeaderRefreshService);
  private readonly motdHeaderState = inject(MotdHeaderStateService);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly locale = localeIdToSupported(inject(LOCALE_ID));

  readonly loadingMore = signal(false);
  /**
   * Bis der Live-Refresh der ersten Seite fertig ist, keine Pagination:
   * sonst können Load-More und Refresh unterschiedliche Cursor-Generationen mischen
   * und Einträge dauerhaft auslassen.
   */
  readonly liveRefreshPending = signal(true);
  readonly error = signal<string | null>(null);
  readonly items = signal<MotdArchiveItemDTO[]>([]);
  readonly nextCursor = signal<string | null>(null);
  readonly archiveMaxCursor = signal<MotdArchiveReadCursor | null>(null);
  readonly archiveUnreadCount = signal(0);
  readonly archiveReadItems = signal(getMotdArchiveReadItems());
  readonly archiveUnreadItems = signal(getMotdArchiveUnreadItems());
  readonly titleById = signal<Record<string, string>>({});
  readonly htmlById = signal<Record<string, SafeHtml>>({});

  private readonly archiveItemFallbackTitle = $localize`:@@motd.archiveItemFallbackTitle:Archivierte Meldung`;
  private readonly archiveLoadError = $localize`:@@motd.archiveLoadError:Das News-Archiv konnte nicht geladen werden. Bitte versuche es später erneut.`;
  /** Steigt bei lokalen Lese-Mutationen; schützt vor veraltetem Live-Refresh-Zähler. */
  private readStateEpoch = 0;

  constructor() {
    const data = inject(ActivatedRoute).snapshot.data['newsArchive'] as NewsArchiveInitialModel;
    this.applyModel(data);

    afterNextRender(
      () => {
        this.overlaySession.suppress();
        void this.refreshFirstPageFromLiveApi();
      },
      { injector: this.injector },
    );
  }

  private applyModel(data: NewsArchiveInitialModel, options?: { keepUnreadCount?: boolean }): void {
    this.items.set(sortMotdArchiveItemsNewFirst(data.items));
    this.nextCursor.set(data.nextCursor);
    this.archiveMaxCursor.set(data.archiveMaxCursor);
    if (!options?.keepUnreadCount) {
      this.archiveUnreadCount.set(data.archiveUnreadCount);
    }
    this.archiveReadItems.set(getMotdArchiveReadItems());
    this.archiveUnreadItems.set(getMotdArchiveUnreadItems());
    this.titleById.set(data.titleById);
    this.htmlById.set(data.htmlById);
    this.error.set(data.errorMessage);
  }

  /**
   * Ersetzt die prerenderte erste Seite durch den aktuellen API-Stand.
   * Fehler lassen die SSG-/Resolver-Daten stehen (kein leeres Archiv bei Kurzausfall).
   */
  private async refreshFirstPageFromLiveApi(): Promise<void> {
    const epochAtStart = this.readStateEpoch;
    try {
      const live = await loadNewsArchivePageModel(
        this.locale,
        this.sanitizer,
        this.archiveItemFallbackTitle,
        this.archiveLoadError,
      );
      if (live.errorMessage && live.items.length === 0 && this.items().length > 0) {
        return;
      }
      this.applyModel(live, {
        keepUnreadCount: epochAtStart !== this.readStateEpoch,
      });
    } catch {
      /* Prerender-/Resolver-Stand behalten */
    } finally {
      this.liveRefreshPending.set(false);
    }
  }

  formatArchiveDate(iso: string): string | null {
    return formatMotdArchiveStartsAtForDisplay(iso, ARCHIVE_DATE_LOCALE[this.locale]);
  }

  archiveItemTitle(id: string): string {
    return this.titleById()[id] ?? this.archiveItemFallbackTitle;
  }

  archiveItemTitleDisplay(id: string): MotdTitleDisplay {
    return splitMotdDecorativeEmoji(this.archiveItemTitle(id));
  }

  /**
   * In-Page-Anker ohne History-Eintrag: nativer Fragment-Klick würde
   * `Location.back()` („Zurück“) nur zum vorherigen Hash führen.
   * Modifier-Klicks (neuer Tab usw.) behalten das native Verhalten.
   */
  onArchiveTitleLinkClick(event: MouseEvent, id: string): void {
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
    const hash = `#motd-archive-${id}`;
    const nextUrl = `${window.location.pathname}${window.location.search}${hash}`;
    window.history.replaceState(window.history.state, '', nextUrl);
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

  markArchiveAllRead(): void {
    if (this.liveRefreshPending()) {
      return;
    }
    const max = this.effectiveArchiveMaxCursor();
    if (!max) {
      return;
    }
    setMotdArchiveSeenUpToCursor(max);
    this.readStateEpoch += 1;
    this.archiveReadItems.set([]);
    this.archiveUnreadItems.set([]);
    this.archiveUnreadCount.set(0);
    this.motdHeaderState.setArchiveUnreadCount(0);
    this.snackBar.open(
      $localize`:@@motd.archiveMarkedAllReadSnack:Alle Meldungen wurden als gelesen markiert.`,
      undefined,
      { duration: 2800 },
    );
    this.motdHeaderRefresh.notifyMotdHeaderRefresh();
  }

  isArchiveItemUnread(item: MotdArchiveItemDTO): boolean {
    return isMotdArchiveItemUnread(
      item,
      getMotdArchiveSeenUpToCursor(),
      this.archiveReadItems(),
      this.archiveUnreadItems(),
    );
  }

  markArchiveItemRead(item: MotdArchiveItemDTO, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.liveRefreshPending() || !this.isArchiveItemUnread(item)) {
      return;
    }
    if (!markMotdArchiveItemRead(item.id, item.contentVersion)) {
      return;
    }
    this.readStateEpoch += 1;
    this.archiveReadItems.set(getMotdArchiveReadItems());
    this.archiveUnreadItems.set(getMotdArchiveUnreadItems());
    this.archiveUnreadCount.update((n) => Math.max(0, n - 1));
    this.motdHeaderState.decrementArchiveUnreadCount();
    this.focusArchiveEntryTitle(event);
    this.motdHeaderRefresh.notifyMotdHeaderRefresh();
  }

  markArchiveItemUnread(item: MotdArchiveItemDTO, event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.liveRefreshPending() || this.isArchiveItemUnread(item)) {
      return;
    }
    if (!markMotdArchiveItemUnread(item)) {
      return;
    }
    this.readStateEpoch += 1;
    this.archiveReadItems.set(getMotdArchiveReadItems());
    this.archiveUnreadItems.set(getMotdArchiveUnreadItems());
    this.archiveUnreadCount.update((n) => n + 1);
    this.motdHeaderState.incrementArchiveUnreadCount();
    this.focusArchiveEntryTitle(event);
    this.motdHeaderRefresh.notifyMotdHeaderRefresh();
  }

  private focusArchiveEntryTitle(event: Event): void {
    const current = event.currentTarget as HTMLElement | null;
    current
      ?.closest('.news-archive-page__entry')
      ?.querySelector<HTMLElement>('.news-archive-page__entry-title-link')
      ?.focus();
  }

  async loadMoreArchive(): Promise<void> {
    const cursor = this.nextCursor();
    if (!cursor || this.loadingMore() || this.liveRefreshPending()) {
      return;
    }
    this.loadingMore.set(true);
    try {
      const page = await trpc.motd.listArchive.query({
        locale: this.locale,
        pageSize: 30,
        cursor,
      });
      this.items.update((prev) => sortMotdArchiveItemsNewFirst([...prev, ...page.items]));
      this.nextCursor.set(page.nextCursor);
      const rendered = page.items.map((it) =>
        buildMotdArchiveItemDisplay(it, this.sanitizer, this.archiveItemFallbackTitle, {
          assetOrigin: resolveMotdAssetOrigin(),
        }),
      );
      this.titleById.update((prevTitles) => {
        const nextT = { ...prevTitles };
        for (let i = 0; i < page.items.length; i++) {
          nextT[page.items[i]!.id] = rendered[i]!.title;
        }
        return nextT;
      });
      this.htmlById.update((prev) => {
        const next = { ...prev };
        for (let i = 0; i < page.items.length; i++) {
          next[page.items[i]!.id] = rendered[i]!.html;
        }
        return next;
      });
    } catch (e) {
      const msg = localizeMotdArchiveError(
        e,
        $localize`:@@motd.archiveLoadMoreError:Weitere Meldungen konnten nicht geladen werden. Bitte versuche es erneut.`,
      );
      this.snackBar.open(msg, undefined, { duration: 4000 });
    } finally {
      this.loadingMore.set(false);
    }
  }

  private effectiveArchiveMaxCursor(): MotdArchiveReadCursor | null {
    const fromServer = this.archiveMaxCursor();
    const fromPage = newestMotdArchiveReadCursor(this.items());
    if (fromServer && fromPage) {
      return compareMotdArchiveReadCursors(fromServer, fromPage) >= 0 ? fromServer : fromPage;
    }
    return fromServer ?? fromPage;
  }
}
