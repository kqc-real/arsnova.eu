import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { SUPPORTED_LOCALES } from '../../core/locale-from-path';
import { compassVideos } from './compass-videos';
import { CompassVideoComponent } from './compass-video.component';

describe('CompassVideoComponent', () => {
  const saved = { ...compassVideos };
  afterEach(async () => {
    const dialog = TestBed.inject(MatDialog);
    const closed = firstValueFrom(dialog.afterAllClosed);
    dialog.closeAll();
    await closed;
    delete compassVideos.fr;
    Object.assign(compassVideos, saved);
  });

  it.each(SUPPORTED_LOCALES)(
    'liefert für %s Video und Untertitel passend zum Transkript',
    (locale) => {
      const clip = compassVideos[locale]!;
      expect(clip.file).toMatch(new RegExp('^' + locale + '-v[0-9]+$'));
      const base = 'src/assets/videos/moderation-compass/' + clip.file;
      expect(statSync(base + '.webp').size).toBeGreaterThan(0);
      expect(statSync(base + '.mp4').size).toBeGreaterThan(0);
      const vtt = readFileSync(base + '.vtt', 'utf8');
      const [header, ...cues] = vtt.trim().split(/\n\n/);
      expect(header).toBe('WEBVTT');
      let previousEnd = '';
      const words = cues.map((cue) => {
        const [timing, ...lines] = cue.split('\n');
        const [start, end] = timing.split(' --> ');
        expect(start >= previousEnd && start < end).toBe(true);
        previousEnd = end;
        expect(lines.length).toBeLessThanOrEqual(2);
        return lines.join(' ');
      });
      expect(words.join(' ')).toBe(clip.transcript.replace(/\n+/g, ' '));
    },
  );

  function render() {
    TestBed.configureTestingModule({
      imports: [CompassVideoComponent],
      providers: [{ provide: LOCALE_ID, useValue: 'fr-FR' }],
    });
    const fixture = TestBed.createComponent(CompassVideoComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('blendet den Einstieg ohne freigegebene Sprachfassung aus', () => {
    delete compassVideos.fr;
    const fixture = render();
    expect(fixture.nativeElement.hidden).toBe(true);
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it.each([
    ['help', 'Fehlvorstellungen im Hörsaal erkennen'],
    ['editor', 'Warum die Selbsteinschätzung hilft'],
    ['demo', 'Den Moderationskompass kennenlernen'],
    ['compass', 'So hilft dir der Kompass'],
  ])('benennt den Einstieg für %s', (context, label) => {
    const fixture = render();
    fixture.componentRef.setInput('context', context);
    fixture.detectChanges();
    const text = fixture.nativeElement.querySelector('button').textContent;
    expect(text).toContain(label);
    expect(text).toContain('0:58');
  });

  it('startet per Play-Taste und gibt den Fokus an den Player weiter', async () => {
    const fixture = render();
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const video = document.querySelector('video')!;
    const play = vi.spyOn(video, 'play').mockResolvedValue();
    document.querySelector<HTMLButtonElement>('.cover button')!.click();
    expect(play).toHaveBeenCalledOnce();
    video.dispatchEvent(new Event('play'));
    fixture.detectChanges();
    expect(document.querySelector('.cover')).toBeNull();
    expect(video.controls).toBe(true);
    expect(document.activeElement).toBe(video);
  });

  it('lässt das Transkript bei abgewiesener Wiedergabe erreichbar', async () => {
    const fixture = render();
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const video = document.querySelector('video')!;
    vi.spyOn(video, 'play').mockRejectedValue(new DOMException('Unavailable', 'NotSupportedError'));
    document.querySelector<HTMLButtonElement>('.cover button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Transkript');
    expect(document.querySelector('details summary')).not.toBeNull();
    expect(document.activeElement).toBe(video);
  });

  it('öffnet nur auf Anfrage und hält das Transkript bei einem Fehler verfügbar', async () => {
    compassVideos.fr = { file: 'fr-test', seconds: 68, transcript: 'Exemple de transcription' };
    const fixture = render();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(document.querySelector('video')).toBeNull();
    expect(button.textContent).toContain('1:08');
    // Safari can activate a button without focusing it first.
    expect(document.activeElement).not.toBe(button);
    button.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const video = document.querySelector('video')!;
    expect(video.getAttribute('src')).toBe('assets/videos/moderation-compass/fr-test.mp4');
    expect(video.hasAttribute('autoplay')).toBe(false);
    expect(video.getAttribute('poster')).toContain('fr-test.webp');
    expect(video.preload).toBe('none');
    expect(video.controls).toBe(false);
    expect(video.querySelector('track')?.getAttribute('srclang')).toBe('fr');
    expect(video.querySelector('track')?.getAttribute('src')).toContain('fr-test.vtt');
    video.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Transkript');
    const paragraphs = document.querySelectorAll('details p');
    expect(paragraphs[0].textContent).toBe('Alle Zahlen in diesem Lehrbeispiel sind fiktiv.');
    expect(paragraphs[1].textContent).toBe('Exemple de transcription');
    video.dispatchEvent(new Event('playing'));
    fixture.detectChanges();
    expect(document.querySelector('[role="alert"]')).toBeNull();
    const closed = firstValueFrom(TestBed.inject(MatDialog).openDialogs[0].afterClosed());
    document.querySelector<HTMLButtonElement>('app-compass-video-dialog .back')!.click();
    await closed;
    expect(document.querySelector('video')).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});
