import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { expectVideoAsset } from '../../testing/video-asset';
import { SUPPORTED_LOCALES } from '../../core/locale-from-path';
import { teachingVideos, type VideoTopic } from './teaching-videos';
import { compassVideos } from './compass-videos';
import { openVideoDialog } from './video-dialog.component';
import { CompassVideoComponent } from './compass-video.component';

describe('CompassVideoComponent', () => {
  const saved = { ...compassVideos };
  const confidence = { ...teachingVideos.confidence };
  afterEach(async () => {
    const dialog = TestBed.inject(MatDialog);
    const closed = firstValueFrom(dialog.afterAllClosed);
    dialog.closeAll();
    await closed;
    delete compassVideos.fr;
    Object.assign(compassVideos, saved);
    Object.assign(teachingVideos.confidence, confidence);
  });

  it.each(SUPPORTED_LOCALES)(
    'liefert für %s Video und Untertitel passend zum Transkript',
    (locale) => {
      const clip = compassVideos[locale]!;
      expect(clip.file).toMatch(new RegExp('^' + locale + '-v[0-9]+$'));
      const base = 'src/assets/videos/moderation-compass/' + clip.file;
      expect(statSync(base + '.webp').size).toBeGreaterThan(0);
      expectVideoAsset(base);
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

  function render(locale = 'fr-FR') {
    TestBed.configureTestingModule({
      imports: [CompassVideoComponent],
      providers: [{ provide: LOCALE_ID, useValue: locale }],
    });
    const fixture = TestBed.createComponent(CompassVideoComponent);
    fixture.detectChanges();
    return fixture;
  }

  it.each(
    (Object.keys(teachingVideos) as VideoTopic[]).flatMap((topic) =>
      SUPPORTED_LOCALES.map((locale) => ({
        topic,
        locale,
      })),
    ),
  )('prüft Medien und Transkript für $topic ($locale)', ({ topic, locale }) => {
    const fixture = render(locale);
    fixture.componentRef.setInput('topic', topic);
    fixture.detectChanges();
    const clip = teachingVideos[topic][locale]!;
    expect(clip).toBeDefined();
    expect(clip.file).toMatch(new RegExp('^teaching/[a-z-]+-' + locale + '-v[0-9]+$'));
    expect(fixture.nativeElement.textContent).toContain(clip.question);
    const base = 'src/assets/videos/' + clip.file;
    expect(statSync(base + '.webp').size).toBeGreaterThan(0);
    expectVideoAsset(base);
    const [, ...cues] = readFileSync(base + '.vtt', 'utf8')
      .trim()
      .split(/\n\n/);
    let last = '';
    const text = cues
      .map((cue) => {
        const [time, ...lines] = cue.split('\n');
        const [start, end] = time.split(' --> ');
        expect(start >= last && start < end).toBe(true);
        expect(lines.length).toBeLessThanOrEqual(2);
        last = end;
        return lines.join(' ');
      })
      .join(' ');
    expect(text.replace(/\s+/g, ' ')).toBe(clip.transcript.replace(/\s+/g, ' '));
  });

  it.each([
    ['es', 'pace', 'Puedo seguir el ritmo', 'No puedo seguir el ritmo'],
    ['es', 'cloud', '«Temas» si está disponible', 'recogida de datos y la otra, al análisis'],
    ['es', 'controversy', '+16', 'de 0'],
    ['fr', 'controversy', '+16', 'de 0'],
    ['it', 'controversy', '+16', 'e 0'],
    ['fr', 'confidence', 'réponse est correcte', 'réponse est incorrecte'],
    ['fr', 'pace', 'Je suis le rythme', 'Je ne peux plus suivre'],
    [
      'en',
      'pace',
      'In the app, the four options are “Faster”, “I can follow”',
      '“Slower” and “Lost”',
    ],
  ] as const)(
    'trennt Bildinformation und Wortlaut auch bei Ladefehlern (%s, %s)',
    async (locale, topic, first, last) => {
      const fixture = render(locale);
      fixture.componentRef.setInput('topic', topic);
      fixture.detectChanges();
      fixture.nativeElement.querySelector('button').click();
      await fixture.whenStable();
      document.querySelector('video')!.dispatchEvent(new Event('error'));
      await fixture.whenStable();
      document.querySelector('summary')!.click();
      const note = document.querySelector('details .visual-note')!;
      expect(note.textContent).toContain(first);
      expect(note.textContent).toContain(last);
      expect(note.nextElementSibling?.textContent).toBe(teachingVideos[topic][locale]!.transcript);
    },
  );

  it('öffnet die ausgewählte Lektion mit eigener Beschriftung und Quelle', async () => {
    const fixture = render('de');
    fixture.componentRef.setInput('topic', 'peer');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button').click();
    await fixture.whenStable();
    const video = document.querySelector('video')!;
    expect(video.getAttribute('aria-label')).toBe('Peer Instruction');
    expect(video.getAttribute('src')).toBe('assets/videos/teaching/peer-instruction-de-v1.mp4');
    expect(document.querySelector('details')?.textContent).toContain(
      teachingVideos.peer.de!.transcript,
    );
  });

  it('blendet fehlende Übersetzungen aus und behält im Editor die lokale Kompassfassung', () => {
    delete teachingVideos.confidence.fr;
    const fixture = render();
    fixture.componentRef.setInput('topic', 'confidence');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    fixture.componentRef.setInput('context', 'editor');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('0:55');
  });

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
    expect(text).toContain('0:55');
  });

  it.each([false, true])(
    'trennt das Kurzvideo-Layout vom Produktfilm (Querformat: %s)',
    async (wide) => {
      const fixture = render('de');
      const trigger = fixture.nativeElement.querySelector('button')!;
      openVideoDialog(TestBed.inject(MatDialog), trigger, {
        ...compassVideos.de!,
        title: 'Video',
        locale: 'de',
        wide,
      });
      fixture.detectChanges();
      await fixture.whenStable();
      const dialog = document.querySelector('app-compass-video-dialog')!;
      expect(dialog.classList.contains('short-clip')).toBe(!wide);
      expect(
        dialog.closest('.compass-video-panel')?.classList.contains('product-video-panel'),
      ).toBe(wide);
      expect(dialog.querySelector('.clip-header') !== null).toBe(!wide);
      expect(dialog.querySelector('.stage video[playsinline]')).not.toBeNull();
      expect(dialog.querySelector('.stage + .notes details summary')).not.toBeNull();
    },
  );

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
    video.currentTime = 55;
    video.dispatchEvent(new Event('ended'));
    expect(video.currentTime).toBe(0);
    expect(play).toHaveBeenCalledOnce();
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
    expect(paragraphs[0].textContent?.trim()).toBe(
      'Die geschilderte Lehrsituation und die Abstimmungsergebnisse sind fiktiv.',
    );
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
