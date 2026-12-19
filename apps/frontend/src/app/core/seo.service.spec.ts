import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeoService } from './seo.service';

describe('SeoService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.querySelector('meta[name="arsnova-instance-url"]')?.remove();
  });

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
});
