import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JoinKeyboardDirective } from './join-keyboard.directive';

@Component({
  imports: [JoinKeyboardDirective],
  template:
    '<main><section class="home-main"><div class="home-join-row"><input appJoinKeyboard #keyboard="joinKeyboard" /><button (mousedown)="keyboard.keepFocusUntilClick($event)">Join</button></div></section></main>',
})
class Host {}

function setup(coarse = true) {
  const viewport = Object.assign(new EventTarget(), { height: 800, scale: 1, offsetTop: 0 });
  vi.stubGlobal('visualViewport', viewport);
  vi.stubGlobal('innerHeight', 800);
  vi.stubGlobal('matchMedia', () => ({ matches: coarse }));
  vi.useFakeTimers();
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  const input = root.querySelector('input')!;
  const main = root.querySelector('main')!;
  vi.spyOn(main, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 390, 800));
  vi.spyOn(root.querySelector('div')!, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 500, 310, 120),
  );
  vi.spyOn(input, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 500, 310, 50));
  input.focus();
  const resize = (height: number) => {
    viewport.height = height;
    viewport.dispatchEvent(new Event('resize'));
    fixture.detectChanges();
    vi.advanceTimersByTime(20);
  };
  return { fixture, viewport, input, main, resize };
}

describe('JoinKeyboardDirective', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('verschiebt die gesamte Zeile nur um den fehlenden Platz und erkennt Schließen ohne Blur', () => {
    const { input, main, viewport, resize } = setup();
    viewport.offsetTop = 20;
    resize(400);
    expect(input.classList.contains('join-keyboard-open')).toBe(true);
    expect(main.scrollTop).toBe(212);
    expect(main.querySelector('section')?.style.paddingBottom).toBe('400px');
    resize(800);
    expect(main.querySelector('section')?.style.paddingBottom).toBe('');
    expect(document.activeElement).toBe(input);
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
  });

  it('priorisiert bei Platzmangel das Feld und beendet die Beobachtung bei Blur', () => {
    const { fixture, input, main, resize } = setup();
    resize(120);
    expect(main.scrollTop).toBe(442);
    input.blur();
    resize(400);
    expect(main.scrollTop).toBe(442);
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
    fixture.destroy();
  });

  it('lässt sichtbare Felder, Browserleisten und Zoom ohne Scrollsprung', () => {
    const { input, main, viewport, resize } = setup();
    resize(740);
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
    viewport.scale = 2;
    resize(400);
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
    viewport.scale = 1;
    resize(660);
    expect(main.scrollTop).toBe(0);
  });

  it('hält das Ziel bis zum Klick stabil, solange die Tastatur sichtbar ist', () => {
    const { main, resize } = setup();
    const down = () =>
      main
        .querySelector('button')!
        .dispatchEvent(new MouseEvent('mousedown', { cancelable: true }));
    expect(down()).toBe(true);
    resize(400);
    expect(down()).toBe(false);
    resize(800);
    expect(down()).toBe(true);
  });

  it('reagiert bei Mausbedienung nicht auf ein kleineres Fenster', () => {
    const { main, input, resize } = setup(false);
    resize(400);
    expect(main.scrollTop).toBe(0);
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
  });
});
