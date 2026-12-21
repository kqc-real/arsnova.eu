import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { statSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { SUPPORTED_LOCALES } from '../../core/locale-from-path';
import { podcastFile, podcasts } from '../../core/podcast';
import { PodcastPageComponent } from './podcast-page.component';

describe('PodcastPageComponent', () => {
  it('pausiert beim Schließen und merkt sich die Position bis zum Folgenende', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'de' }] });
    const dialog = TestBed.inject(MatDialog);
    function open() {
      const ref = dialog.open(PodcastPageComponent, { data: 'Podcast' });
      ref.componentRef!.changeDetectorRef.detectChanges();
      const host: HTMLElement = ref.componentRef!.location.nativeElement;
      expect(host.querySelector('h2')?.textContent?.trim()).toBe('Podcast');
      expect(host.querySelector('a')).toBeNull();
      expect(host.querySelector('details')).toBeTruthy();
      const audio = host.querySelector('audio')!;
      Object.defineProperties(audio, {
        duration: { value: 889 },
        readyState: { value: 1 },
        paused: { value: false },
      });
      const pause = vi.spyOn(audio, 'pause').mockImplementation(() => {});
      audio.dispatchEvent(new Event('loadedmetadata'));
      return {
        audio,
        pause,
        close: async () => {
          const closed = firstValueFrom(ref.afterClosed());
          ref.close();
          await closed;
        },
      };
    }
    const first = open();
    first.audio.currentTime = 410;
    await first.close();
    expect(first.pause).toHaveBeenCalled();
    const second = open();
    expect(second.audio.currentTime).toBe(410);
    expect(second.audio.autoplay).toBe(false);
    Object.defineProperty(second.audio, 'ended', { value: true });
    second.audio.dispatchEvent(new Event('ended'));
    await second.close();
    const third = open();
    expect(third.audio.currentTime).toBe(0);
    await third.close();
  });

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
