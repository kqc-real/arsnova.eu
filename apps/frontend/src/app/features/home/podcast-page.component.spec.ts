import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALES } from '../../core/locale-from-path';
import { podcastFile, podcasts } from '../../core/podcast';
import { PodcastPageComponent } from './podcast-page.component';

describe('PodcastPageComponent', () => {
  it.each(SUPPORTED_LOCALES)(
    'bietet in %s einen nativen Player und ein Transkript an',
    (locale) => {
      TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: locale }] });
      const fixture = TestBed.createComponent(PodcastPageComponent);
      fixture.detectChanges();
      const page: HTMLElement = fixture.nativeElement;
      const audio = page.querySelector('audio')!;
      expect(audio.getAttribute('src')).toBe(podcastFile(locale));
      expect(audio.controls).toBe(true);
      expect(audio.autoplay).toBe(false);
      expect(audio.preload).toBe('none');
      expect(statSync('src/' + podcastFile(locale)).size).toBeGreaterThan(1000000);
      expect(page.querySelector('h1')?.textContent).toBe(podcasts[locale].title);
      expect(page.querySelectorAll('article > p')).toHaveLength(1);
      expect(page.querySelector('article > p')?.textContent).toBe(podcasts[locale].description);
      expect(
        page.querySelector('details[data-media-transcript]')!.textContent!.length,
      ).toBeGreaterThan(5000);
      expect(page.querySelector('a')?.getAttribute('href')).toBe('./');
    },
  );
});
