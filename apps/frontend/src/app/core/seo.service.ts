import { DOCUMENT } from '@angular/common';
import { Injectable, inject, LOCALE_ID } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { type UrlTree, Router } from '@angular/router';
import type { SupportedLocale } from './locale-from-path';
import { localeIdToSupported, SUPPORTED_LOCALES } from './locale-from-path';
import { resolveSeoForPath, type SeoRoutePayload } from './seo-route-meta';
import { isClickTestServer, getInstanceName, getInstanceOrigin } from './instance-name';

import { productFilm } from './product-film';

const JSON_LD_SCRIPT_ID = 'arsnova-schema-org';

@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly instanceName = getInstanceName();
  private readonly doc = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly router = inject(Router);
  private readonly localeId = inject(LOCALE_ID);

  /** Nach Navigation und einmal beim Init (AppComponent / SSR) aufrufen. */
  applyFromRouter(): void {
    const treeUrl = normalizeRouterUrl(
      this.router.lastSuccessfulNavigation()?.finalUrl ?? this.router.parseUrl(this.router.url),
    );
    this.applyForPath(treeUrl);
  }

  private applyForPath(treeUrl: string): void {
    const { locale, pathRest } = parseLocalePath(treeUrl, this.localeId);
    const origin = getInstanceOrigin();
    const videoPage = pathRest === '/video';
    const video = videoPage && locale === productFilm.locale;
    const canonicalPath = buildCanonicalPath(locale, videoPage ? '/video/' : pathRest);
    const absoluteUrl = `${origin}${canonicalPath}`;
    const payload: SeoRoutePayload = videoPage
      ? { title: productFilm.title, description: productFilm.description, noindex: !video }
      : resolveSeoForPath(pathRest, this.instanceName);

    const staging = this.instanceName === 'staging.arsnova.eu';
    const prefix = staging ? '[STAGING] ' : isClickTestServer(this.instanceName) ? '[TEST] ' : '';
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
    this.meta.updateTag({ property: 'og:site_name', content: this.instanceName });
    this.meta.updateTag({ property: 'og:locale', content: ogLocaleFor(locale) });
    this.setOgLocaleAlternates(locale);
    this.setOgImageTags(origin, locale, video);
    if (pathRest === '/') {
      this.setHomeLanguageLinks(origin);
    } else if (videoPage) {
      this.doc.head
        .querySelectorAll('link[hreflang],meta[property="og:locale:alternate"]')
        .forEach((el) => el.remove());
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

  /** Nur Startseite und deutscher Produktfilm erhalten strukturierte Daten. */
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
    if (payload.noindex || (pathRest !== '/' && pathRest !== '/video')) {
      return;
    }
    const orgId = `${origin}/#organization`;
    const logoUrl = `${origin}/${locale}/assets/icons/icon-512x512.png`;
    const siteId = `${origin}/${locale}/#website`;
    const media = origin + '/' + locale + '/assets/videos/' + productFilm.file;
    const graph =
      pathRest === '/video'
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

  private setHomeLanguageLinks(origin: string): void {
    const head = this.doc.head;
    head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());
    for (const language of [...SUPPORTED_LOCALES, 'x-default']) {
      const link = this.doc.createElement('link');
      link.rel = 'alternate';
      link.hreflang = language;
      link.href = origin + '/' + (language === 'x-default' ? 'de' : language) + '/';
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
