import { podcasts, podcastFile } from './podcast';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { readFileSync } from 'node:fs';
import { SUPPORTED_LOCALES } from './locale-from-path';
import { productFilms } from './product-film';
import { Router, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeoService } from './seo.service';
import { PublisherAppearance } from './publisher-appearance';

describe('SeoService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.querySelector('meta[name="arsnova-publisher-home"]')?.remove();
    document.querySelector('meta[name="arsnova-instance-url"]')?.remove();
  });

  it.each(SUPPORTED_LOCALES)(
    'verknüpft die Podcastseite für %s mit Audiodatei und Sitemap',
    (locale) => {
      TestBed.configureTestingModule({
        providers: [provideRouter([]), { provide: LOCALE_ID, useValue: locale }],
      });
      const route = vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/podcast/');
      const service = TestBed.inject(SeoService);
      service.applyFromRouter();
      const url = 'https://arsnova.eu/' + locale + '/podcast/';
      const media = 'https://arsnova.eu/' + locale + '/' + podcastFile(locale);
      const graph = JSON.parse(document.getElementById('arsnova-schema-org')!.textContent!);
      expect(graph).toMatchObject({
        '@type': 'PodcastEpisode',
        url,
        name: podcasts[locale].title,
        inLanguage: locale,
        associatedMedia: {
          '@type': 'AudioObject',
          contentUrl: media,
          encodingFormat: 'audio/mp4',
          duration: 'PT' + podcasts[locale].seconds + 'S',
        },
      });
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(url);
      expect(document.querySelector('meta[property="og:audio"]')?.getAttribute('content')).toBe(
        media,
      );
      expect(document.querySelector('meta[name="robots"]')).toBeNull();
      const xml = new DOMParser().parseFromString(
        readFileSync('src/sitemap.xml', 'utf8'),
        'application/xml',
      );
      const entry = Array.from(xml.getElementsByTagNameNS('*', 'loc')).find(
        (el) => el.textContent === url,
      )?.parentElement;
      const links = Array.from(entry!.getElementsByTagNameNS('*', 'link'));
      expect(links).toHaveLength(6);
      for (const link of links) {
        expect(
          document
            .querySelector('link[hreflang="' + link.getAttribute('hreflang') + '"]')
            ?.getAttribute('href'),
        ).toBe(link.getAttribute('href'));
      }
      route.mockReturnValue('/video/');
      service.applyFromRouter();
      expect(document.querySelector('meta[property="og:audio"]')).toBeNull();
      expect(document.querySelector('meta[property="og:audio:type"]')).toBeNull();
      expect(document.getElementById('arsnova-schema-org')?.textContent).not.toContain(
        'PodcastEpisode',
      );
    },
  );

  it.each(SUPPORTED_LOCALES)(
    'verknüpft die Videoseite für %s mit MP4 und Vorschau der Sitemap',
    (locale) => {
      const productFilm = productFilms[locale];
      TestBed.configureTestingModule({
        providers: [provideRouter([]), { provide: LOCALE_ID, useValue: locale }],
      });
      const route = vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/video/');
      const service = TestBed.inject(SeoService);
      service.applyFromRouter();
      const schema = JSON.parse(document.getElementById('arsnova-schema-org')!.textContent!);
      expect(schema).toMatchObject({
        '@type': 'VideoObject',
        name: productFilm.title,
        description: productFilm.description,
        duration: 'PT' + productFilm.seconds + 'S',
        inLanguage: productFilm.language,
      });
      expect(schema.url).toBe('https://arsnova.eu/' + locale + '/video/');
      expect(schema.contentUrl).toContain(
        '/' + locale + '/assets/videos/' + productFilm.file + '.mp4',
      );
      expect(schema.thumbnailUrl).toBe(
        document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
      );
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toContain(
        'max-video-preview:-1',
      );
      const xml = new DOMParser().parseFromString(
        readFileSync('src/sitemap.xml', 'utf8'),
        'application/xml',
      );
      const entries = Array.from(xml.getElementsByTagNameNS('*', 'video'));
      expect(entries).toHaveLength(SUPPORTED_LOCALES.length);
      const entry = entries.find(
        (e) => e.parentElement?.getElementsByTagNameNS('*', 'loc')[0].textContent === schema.url,
      )!;
      const links = Array.from(entry.parentElement!.getElementsByTagNameNS('*', 'link'));
      expect(links).toHaveLength(6);
      for (const link of links) {
        const lang = link.getAttribute('hreflang');
        expect(
          document.head.querySelector('link[hreflang="' + lang + '"]')?.getAttribute('href'),
        ).toBe(link.getAttribute('href'));
      }

      for (const [key, val] of Object.entries({
        title: schema.name,
        description: schema.description,
        thumbnail_loc: schema.thumbnailUrl,
        content_loc: schema.contentUrl,
        duration: String(productFilm.seconds),
      })) {
        expect(entry.getElementsByTagNameNS('*', key)[0].textContent).toBe(val);
      }
      expect(entry.parentElement?.getElementsByTagNameNS('*', 'loc')[0].textContent).toBe(
        schema.url,
      );
      route.mockReturnValue('/');
      service.applyFromRouter();
      expect(document.getElementById('arsnova-schema-org')?.textContent).toContain('WebSite');
      expect(document.querySelector('meta[name="robots"]')).toBeNull();
    },
  );

  it('stellt beim Rückweg vom Film alle Sprachziele der Instanz ohne Duplikate wieder her', () => {
    const origin = 'https://training.example.org';
    const instance = document.createElement('meta');
    instance.name = 'arsnova-instance-url';
    instance.content = origin;
    document.head.append(instance);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: LOCALE_ID, useValue: 'de' }],
    });
    const route = vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/video/');
    const service = TestBed.inject(SeoService);
    const links = () =>
      Array.from(
        document.head.querySelectorAll<HTMLLinkElement>('link[rel="alternate"][hreflang]'),
      );
    service.applyFromRouter();
    expect(links()).toHaveLength(6);
    expect(links().every((link) => link.href.endsWith('/video/'))).toBe(true);
    route.mockReturnValue('/');
    service.applyFromRouter();
    service.applyFromRouter();
    expect(links()).toHaveLength(6);
    expect(Object.fromEntries(links().map((link) => [link.hreflang, link.href]))).toEqual({
      de: origin + '/de/',
      en: origin + '/en/',
      fr: origin + '/fr/',
      es: origin + '/es/',
      it: origin + '/it/',
      'x-default': origin + '/de/',
    });
    route.mockReturnValue('/video/');
    service.applyFromRouter();
    expect(links()).toHaveLength(6);
    expect(links().every((link) => link.href.endsWith('/video/'))).toBe(true);
  });

  it.each(['navigation', 'null', 'success'])(
    'erhält den serverseitigen Einstieg bei Verzögerung und Fehler bis %s',
    (outcome) => {
      TestBed.configureTestingModule({
        providers: [provideRouter([]), { provide: LOCALE_ID, useValue: 'de' }],
      });
      const service = TestBed.inject(SeoService);
      const appearance = TestBed.inject(PublisherAppearance);
      const route = vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/');
      document.getElementById('arsnova-schema-org')?.remove();
      document.title = 'Meine Schule';
      const marker = document.createElement('meta');
      marker.name = 'arsnova-publisher-home';
      marker.content = 'de';
      document.head.appendChild(marker);
      service.applyFromRouter();
      appearance.begin();
      route.mockReturnValue('/de/?homescreen=1');
      service.applyFromRouter();
      appearance.end();
      service.applyFromRouter();
      expect(document.title).toBe('Meine Schule');
      expect(document.getElementById('arsnova-schema-org')).toBeNull();
      if (outcome === 'navigation') {
        route.mockReturnValue('/help');
        service.applyFromRouter();
        expect(document.title).toContain('Hilfe');
      } else {
        if (outcome === 'success') {
          appearance.apply({
            version: 10,
            locales: ['de'],
            editorialAccess: true,
            creation: 'EDITORIAL',
            branding: {
              name: 'Neue Marke',
              logoKey: 'quiz',
              primaryColor: '#006a65',
              design: { whiteLabel: true },
            },
          });
        }
        service.applyFromRouter({ profileResolved: true });
        if (outcome === 'success') expect(document.title).toBe('Neue Marke');
        else expect(document.getElementById('arsnova-schema-org')).not.toBeNull();
      }
      expect(marker.isConnected).toBe(false);
      expect(document.title).not.toBe('Meine Schule');
    },
  );

  it.each(SUPPORTED_LOCALES)(
    'übernimmt die Startseiten-Metadaten im Browser für %s und setzt sie wieder zurück',
    (locale) => {
      TestBed.configureTestingModule({
        providers: [provideRouter([]), { provide: LOCALE_ID, useValue: locale }],
      });
      const route = vi
        .spyOn(TestBed.inject(Router), 'url', 'get')
        .mockReturnValue('/?homescreen=1');
      const service = TestBed.inject(SeoService);
      const appearance = TestBed.inject(PublisherAppearance);
      const get = (key: string) =>
        document.querySelector<HTMLMetaElement>(`meta[property="${key}"],meta[name="${key}"]`)
          ?.content;
      service.applyFromRouter();
      const initial = document.title;
      const copy = (lang: string) => ({
        title: 'Quiz & Schule ' + lang,
        description: 'Los geht’s ' + lang,
      });
      const seo = {
        de: copy('de'),
        en: copy('en'),
        fr: copy('fr'),
        it: copy('it'),
        es: copy('es'),
      };
      const profile = {
        version: 3,
        locales: [locale],
        editorialAccess: true,
        creation: 'EDITORIAL' as const,
        branding: {
          name: 'Schule',
          logoKey: 'schule',
          primaryColor: '#006a65',
          design: { seo, shareImagePath: '/publisher-assets/karte.png' },
        },
      };
      appearance.apply(profile);
      service.applyFromRouter();
      expect(document.title).toBe(copy(locale).title);
      expect(get('og:site_name')).toBe('Schule');
      for (const tag of ['og:title', 'twitter:title']) expect(get(tag)).toBe(document.title);
      for (const tag of ['description', 'og:description', 'twitter:description'])
        expect(get(tag)).toBe(copy(locale).description);
      for (const tag of ['og:image', 'twitter:image'])
        expect(get(tag)).toBe('https://arsnova.eu/publisher-assets/karte.png');
      expect(get('og:image:width')).toBeUndefined();
      route.mockReturnValue('/help');
      service.applyFromRouter();
      expect(document.title).not.toBe(copy(locale).title);
      expect(get('og:image:width')).toBe('512');
      route.mockReturnValue('/');
      appearance.apply({
        ...profile,
        branding: { ...profile.branding, design: { whiteLabel: true, seo } },
      });
      service.applyFromRouter();
      expect(document.title).toBe(copy(locale).title);
      expect(document.getElementById('arsnova-schema-org')).toBeNull();
      appearance.apply(null);
      service.applyFromRouter();
      expect(document.title).toBe(initial);
      expect(get('twitter:image')).not.toContain('karte.png');
    },
  );

  it('kennzeichnet Staging auch auf indexierbaren Seiten', () => {
    const instance = document.createElement('meta');
    instance.name = 'arsnova-instance-url';
    instance.content = 'https://staging.arsnova.eu';
    const icon = document.createElement('link');
    icon.rel = 'icon';
    document.head.append(instance, icon);
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    try {
      TestBed.inject(SeoService).applyFromRouter();
      expect(document.title).toMatch(/^\[STAGING\]/);
      expect(icon.href).toContain('assets/icons/staging.svg');
      expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
        'noindex, nofollow',
      );
    } finally {
      icon.remove();
    }
  });

  it.each(['https://arsnova.eu', 'https://arsnova.click', 'https://training.example.org'])(
    'erzeugt die Canonical- und Open-Graph-URL für %s auch beim Prerendering',
    (origin) => {
      vi.spyOn(document, 'baseURI', 'get').mockReturnValue('http://ng-localhost/en/');
      const instance = document.createElement('meta');
      instance.name = 'arsnova-instance-url';
      instance.content = origin;
      document.head.append(instance);
      TestBed.configureTestingModule({
        providers: [provideRouter([]), { provide: LOCALE_ID, useValue: 'en-GB' }],
      });

      TestBed.inject(SeoService).applyFromRouter();

      expect(document.title.startsWith('[TEST] ')).toBe(origin === 'https://arsnova.click');
      expect(document.querySelector('meta[property="og:locale"]')?.getAttribute('content')).toBe(
        'en_GB',
      );
      expect(document.getElementById('arsnova-schema-org')?.textContent).toContain(
        '"inLanguage":"en-GB"',
      );
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
        origin + '/en/',
      );
      expect(document.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(
        origin + '/en/',
      );
    },
  );
  it.each(['arsnova.click', 'arsnova.eu'])(
    'grenzt Seitentitel für die Redaktion auf %s ab',
    (host) => {
      const meta = document.createElement('meta');
      meta.name = 'arsnova-instance-url';
      meta.content = 'https://' + host;
      document.head.append(meta);
      TestBed.configureTestingModule({
        providers: [provideRouter([]), { provide: LOCALE_ID, useValue: 'de' }],
      });
      const route = vi
        .spyOn(TestBed.inject(Router), 'url', 'get')
        .mockReturnValue('/publisher/login');
      TestBed.inject(PublisherAppearance).apply({
        version: 14,
        locales: ['de'],
        editorialAccess: true,
        creation: 'EDITORIAL',
        branding: {
          name: 'Beispiel',
          logoKey: 'quiz',
          primaryColor: '#006a65',
          design: { whiteLabel: true },
        },
      });
      const service = TestBed.inject(SeoService);
      service.applyFromRouter();
      expect(document.title).toBe(
        host === 'arsnova.click' ? '[TEST] Verlagsredaktion · Beispiel' : 'Beispiel',
      );
      route.mockReturnValue('/publisher/book/abc');
      service.applyFromRouter();
      expect(document.title).toBe(
        host === 'arsnova.click' ? '[TEST] Quizvorschau · Beispiel' : 'Beispiel',
      );
    },
  );
});
