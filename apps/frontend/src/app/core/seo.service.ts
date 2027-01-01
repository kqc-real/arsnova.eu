import { PublisherAppearance } from './publisher-appearance';
import { DOCUMENT } from '@angular/common';
import { Injectable, inject, LOCALE_ID } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { type UrlTree, Router } from '@angular/router';
import type { SupportedLocale } from './locale-from-path';
import { localeIdToSupported, SUPPORTED_LOCALES } from './locale-from-path';
import { resolveSeoForPath, type SeoRoutePayload } from './seo-route-meta';
import { getInstanceName, getInstanceOrigin, isClickTestServer } from './instance-name';
import { instanceTitlePrefix, publisherHomeMetadata } from '@arsnova/shared-types';

import { podcasts, podcastFile } from './podcast';
import { productFilms } from './product-film';

const JSON_LD_SCRIPT_ID = 'arsnova-schema-org';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly instanceName = getInstanceName();
  private readonly appearance = inject(PublisherAppearance);
  private readonly doc = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly router = inject(Router);
  private readonly localeId = inject(LOCALE_ID);

  /** Nach Navigation und einmal beim Init (AppComponent / SSR) aufrufen. */
  applyFromRouter(options?: { profileResolved: boolean }): void {
    const treeUrl = normalizeRouterUrl(
      this.router.lastSuccessfulNavigation()?.finalUrl ?? this.router.parseUrl(this.router.url),
    );
    const { locale, pathRest } = parseLocalePath(treeUrl, this.localeId);
    // Initialisierung und erstes NavigationEnd können vor der Profilantwort eintreffen.
    // Bei Fehler oder Offline-Start den ausgelieferten Kopf auf dieser Route bewahren.
    const initial = this.doc.head.querySelector<HTMLMetaElement>(
      'meta[name="arsnova-publisher-home"]',
    );
    if (initial) {
      if (
        pathRest === '/' &&
        initial.content === locale &&
        !options?.profileResolved &&
        !this.appearance.profile()
      )
        return;
      initial.remove();
    }
    const origin = getInstanceOrigin();
    const video = pathRest === '/video';
    const podcast = pathRest === '/podcast';
    const media = podcast ? podcasts[locale] : productFilms[locale];
    const suffix = video || podcast ? pathRest.slice(1) + '/' : '';
    const canonicalPath = buildCanonicalPath(locale, suffix || pathRest);
    const absoluteUrl = `${origin}${canonicalPath}`;
    const payload: SeoRoutePayload =
      video || podcast
        ? { title: media.title, description: media.description }
        : resolveSeoForPath(pathRest, this.instanceName);

    const staging = this.instanceName === 'staging.arsnova.eu';
    const prefix = instanceTitlePrefix(this.instanceName);
    const home =
      pathRest === '/' ? publisherHomeMetadata(this.appearance.profile(), locale, origin) : null;
    if (this.appearance.whiteLabel()) {
      const texts = this.appearance.texts();
      const page =
        (isClickTestServer(this.instanceName) && clickPageTitle(pathRest)) || texts?.title;
      payload.title = (page ? page + ' · ' : '') + this.appearance.name();
      payload.description = texts?.subtitle ?? this.appearance.name();
    }
    if (home?.title) payload.title = home.title;
    if (home?.description) payload.description = home.description;
    this.title.setTitle(prefix + payload.title);
    if (staging) {
      for (const icon of this.doc.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')) {
        icon.type = 'image/svg+xml';
        icon.href = 'assets/icons/staging.svg';
      }
    }
    this.meta.updateTag({ name: 'description', content: payload.description });

    this.meta.updateTag({ property: 'og:type', content: video ? 'video.other' : 'website' });
    this.meta.updateTag({ property: 'og:title', content: payload.title });
    this.meta.updateTag({ property: 'og:description', content: payload.description });
    this.meta.updateTag({ property: 'og:url', content: absoluteUrl });
    this.meta.updateTag({ property: 'og:site_name', content: this.appearance.name() });
    this.meta.updateTag({ property: 'og:locale', content: ogLocaleFor(locale) });
    this.setOgLocaleAlternates(locale);
    const logo = this.appearance.whiteLabel() && this.appearance.profile()?.branding.logoPath;
    const image = home?.image ?? (logo && origin + logo);
    if (image) {
      this.meta.updateTag({ property: 'og:image', content: image });
      this.meta.updateTag({ property: 'og:image:alt', content: this.appearance.name() });
      this.meta.updateTag({ name: 'twitter:image', content: image });
      this.meta.removeTag('property="og:image:width"');
      this.meta.removeTag('property="og:image:height"');
    } else this.setOgImageTags(origin, locale, video);
    this.setLanguageLinks(origin, suffix);
    if (podcast) {
      this.meta.updateTag({
        property: 'og:audio',
        content: origin + '/' + locale + '/' + podcastFile(locale),
      });
      this.meta.updateTag({ property: 'og:audio:type', content: 'audio/mp4' });
    } else {
      this.meta.removeTag('property="og:audio"');
      this.meta.removeTag('property="og:audio:type"');
    }

    this.meta.updateTag({ name: 'twitter:card', content: 'summary_large_image' });
    this.meta.updateTag({ name: 'twitter:title', content: payload.title });
    this.meta.updateTag({ name: 'twitter:description', content: payload.description });

    this.setCanonicalHref(absoluteUrl);

    this.setJsonLdFromRoute(pathRest, payload, absoluteUrl, origin, locale);

    if (staging || payload.noindex) {
      this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    } else if (video) {
      this.meta.updateTag({
        name: 'robots',
        content: 'max-image-preview:large, max-video-preview:-1',
      });
    } else {
      this.meta.removeTag('name="robots"');
    }
  }

  /** Nur Startseite und Medienseiten erhalten strukturierte Daten. */
  private setJsonLdFromRoute(
    pathRest: string,
    payload: SeoRoutePayload,
    absoluteUrl: string,
    origin: string,
    locale: SupportedLocale,
  ): void {
    const head = this.doc.head;
    if (!head) return;
    head.querySelector(`#${JSON_LD_SCRIPT_ID}`)?.remove();
    if (
      this.appearance.whiteLabel() ||
      payload.noindex ||
      !['/', '/video', '/podcast'].includes(pathRest)
    ) {
      return;
    }
    const orgId = `${origin}/#organization`;
    const logoUrl = `${origin}/${locale}/assets/icons/icon-512x512.png`;
    const siteId = `${origin}/${locale}/#website`;
    const productFilm = productFilms[locale];
    const media = origin + '/' + locale + '/assets/videos/' + productFilm.file;
    const graph =
      pathRest === '/podcast'
        ? {
            '@context': 'https://schema.org',
            '@type': 'PodcastEpisode',
            name: payload.title,
            description: payload.description,
            url: absoluteUrl,
            mainEntityOfPage: absoluteUrl,
            image: logoUrl,
            inLanguage: locale,
            duration: 'PT' + podcasts[locale].seconds + 'S',
            associatedMedia: {
              '@type': 'AudioObject',
              name: payload.title,
              contentUrl: origin + '/' + locale + '/' + podcastFile(locale),
              encodingFormat: 'audio/mp4',
              duration: 'PT' + podcasts[locale].seconds + 'S',
              inLanguage: locale,
            },
          }
        : pathRest === '/video'
          ? {
              '@context': 'https://schema.org',
              '@type': 'VideoObject',
              name: payload.title,
              description: payload.description,
              url: absoluteUrl,
              mainEntityOfPage: absoluteUrl,
              contentUrl: media + '.mp4',
              thumbnailUrl: media + '.webp',
              uploadDate: productFilm.uploadDate,
              duration: 'PT' + productFilm.seconds + 'S',
              inLanguage: bcp47ForLocale(locale),
            }
          : {
              '@context': 'https://schema.org',
              '@graph': [
                {
                  '@type': 'Organization',
                  '@id': orgId,
                  name: this.instanceName,
                  url: `${origin}/${locale}/`,
                  logo: logoUrl,
                },
                {
                  '@type': 'WebSite',
                  '@id': siteId,
                  name: this.instanceName,
                  url: absoluteUrl,
                  description: payload.description,
                  inLanguage: bcp47ForLocale(locale),
                  publisher: { '@id': orgId },
                },
              ],
            };
    const script = this.doc.createElement('script');
    script.id = JSON_LD_SCRIPT_ID;
    script.type = 'application/ld+json';
    script.text = JSON.stringify(graph).replace(/</g, '\\u003c');
    head.appendChild(script);
  }

  private setCanonicalHref(href: string): void {
    const head = this.doc.head;
    if (!head) return;
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', href);
  }

  private setLanguageLinks(origin: string, suffix: string): void {
    const head = this.doc.head;
    head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());
    for (const language of [...SUPPORTED_LOCALES, 'x-default']) {
      const link = this.doc.createElement('link');
      link.rel = 'alternate';
      link.hreflang = language;
      link.href = origin + '/' + (language === 'x-default' ? 'de' : language) + '/' + suffix;
      head.appendChild(link);
    }
  }

  private setOgLocaleAlternates(current: SupportedLocale): void {
    const head = this.doc.head;
    if (!head) return;
    head.querySelectorAll('meta[property="og:locale:alternate"]').forEach((el) => el.remove());
    for (const loc of SUPPORTED_LOCALES) {
      if (loc === current) continue;
      const meta = this.doc.createElement('meta');
      meta.setAttribute('property', 'og:locale:alternate');
      meta.setAttribute('content', ogLocaleFor(loc));
      head.appendChild(meta);
    }
  }

  private setOgImageTags(origin: string, locale: SupportedLocale, video: boolean): void {
    const productFilm = productFilms[locale];
    const imageUrl = video
      ? origin + '/' + locale + '/assets/videos/' + productFilm.file + '.webp'
      : `${origin}/${locale}/assets/icons/icon-512x512.png`;
    this.meta.updateTag({ property: 'og:image', content: imageUrl });
    this.meta.updateTag({ property: 'og:image:width', content: video ? '1280' : '512' });
    this.meta.updateTag({ property: 'og:image:height', content: video ? '720' : '512' });
    this.meta.updateTag({
      property: 'og:image:alt',
      content: video ? productFilm.title : this.instanceName,
    });
    this.meta.updateTag({ name: 'twitter:image', content: imageUrl });
  }
}

function normalizeRouterUrl(url: UrlTree): string {
  const serialized = url.toString();
  return serialized ? serialized.split('?')[0].split('#')[0] || '/' : '/';
}

function parseLocalePath(
  treeUrl: string,
  buildLocaleId: string,
): { locale: SupportedLocale; pathRest: string } {
  const normalized = treeUrl.startsWith('/') ? treeUrl : `/${treeUrl}`;
  const match = normalized.match(/^\/(de|en|fr|it|es)(\/.*)?$/);
  if (match) {
    const loc = match[1] as SupportedLocale;
    const tail = match[2] ?? '';
    const pathRest = tail === '' ? '/' : tail.replace(/\/+$/, '') || '/';
    return { locale: loc, pathRest };
  }
  const fallbackLocale = localeIdToSupported(buildLocaleId);
  const trimmed = normalized.replace(/\/+$/, '') || '/';
  const pathRest = trimmed === '/' ? '/' : trimmed;
  return { locale: fallbackLocale, pathRest };
}

function buildCanonicalPath(locale: SupportedLocale, pathRest: string): string {
  if (pathRest === '/' || pathRest === '') {
    return `/${locale}/`;
  }
  const withSlash = pathRest.startsWith('/') ? pathRest : `/${pathRest}`;
  return `/${locale}${withSlash}`;
}

function ogLocaleFor(locale: SupportedLocale): string {
  const map: Record<SupportedLocale, string> = {
    de: 'de_DE',
    en: 'en_GB',
    fr: 'fr_FR',
    it: 'it_IT',
    es: 'es_ES',
  };
  return map[locale];
}

/** BCP 47 für schema.org `inLanguage`. */
function bcp47ForLocale(locale: SupportedLocale): string {
  const map: Record<SupportedLocale, string> = {
    de: 'de-DE',
    en: 'en-GB',
    fr: 'fr-FR',
    it: 'it-IT',
    es: 'es-ES',
  };
  return map[locale];
}

function clickPageTitle(path: string): string | undefined {
  const page = path.replace(/\/+$/, '');
  if (page === '/publisher/login') return $localize`:@@publisher.title:Verlagsredaktion`;
  if (page.startsWith('/publisher/book/')) return $localize`:@@lesson.quizPreview:Quizvorschau`;
  if (page === '/demo') return $localize`:@@demo.title:Unterrichtsquiz kennenlernen`;
  if (page === '/help') return $localize`:@@help.pageTitle:Hilfe & Einstieg`;
  if (page === '/legal/contact') return $localize`:@@contact.title:Kontakt`;
  if (page === '/legal/imprint') return $localize`:@@app.footer.imprint:Impressum`;
  if (page === '/legal/privacy') return $localize`:@@legal.pageTitlePrivacy:Datenschutzerklärung`;
  if (page === '/legal/accessibility')
    return $localize`:@@legal.pageTitleAccessibility:Barrierefreiheit`;
  if (page.startsWith('/publisher/quiz/') || page.startsWith('/demo/editor')) {
    if (page.endsWith('/preview')) return $localize`:@@lesson.quizPreview:Quizvorschau`;
    if (/^\/publisher\/quiz\/[^/]+$/.test(page)) return $localize`:@@simple.mine:Meine Quizze`;
    if (page.endsWith('/release')) return $localize`:@@click.link:Quizlink`;
    return $localize`:@@click.edit:Quiz bearbeiten`;
  }
  return undefined;
}
