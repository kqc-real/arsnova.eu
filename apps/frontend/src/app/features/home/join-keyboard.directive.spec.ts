import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JoinKeyboardDirective } from './join-keyboard.directive';

@Component({
  imports: [JoinKeyboardDirective],
  template: `
    <main>
      <section class="home-main">
        <div class="home-join-row">
          <input appJoinKeyboard [joinError]="error()" #keyboard="joinKeyboard" />
          <button (mousedown)="keyboard.keepFocusUntilClick($event)">Join</button>
        </div>
        @if (error()) {
          <p class="home-error">{{ error() }}</p>
        }
      </section>
    </main>
  `,
})
class Host {
  readonly error = signal<string | null>(null);
}

function setup(coarse = true, height = 800) {
  const viewport = Object.assign(new EventTarget(), { height, scale: 1, offsetTop: 0 });
  vi.stubGlobal('visualViewport', viewport);
  vi.stubGlobal('innerHeight', height);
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

  it.each([
    [420, 294],
    [160, 488],
  ])(
    'berücksichtigt den nachträglichen Hinweis bei %i px Höhe ohne die Eingabe zu verdecken',
    (height, expectedScroll) => {
      const { fixture, input, main, resize } = setup();
      vi.mocked(main.querySelector('div')!.getBoundingClientRect).mockImplementation(
        () => new DOMRect(0, 500 - main.scrollTop, 310, 120),
      );
      resize(height);
      fixture.componentInstance.error.set('Session nicht gefunden.');
      fixture.detectChanges();
      const error = main.querySelector('.home-error')!;
      vi.spyOn(error, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, 630 - main.scrollTop, 310, 60),
      );
      vi.advanceTimersByTime(20);
      expect(main.scrollTop).toBe(expectedScroll);
      if (height === 420) expect(height - error.getBoundingClientRect().bottom).toBe(24);
      expect(document.activeElement).toBe(input);
    },
  );

  it('behält beim schnellen Refokus die Höhe vor dem Öffnen bis zum echten Schließen', () => {
    const { fixture, input, resize } = setup(true, 784);
    vi.stubGlobal('innerHeight', 428);
    resize(428);
    input.blur();
    fixture.detectChanges();
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
    vi.advanceTimersByTime(50);
    input.focus();
    fixture.detectChanges();
    expect(input.classList.contains('join-keyboard-open')).toBe(true);
    resize(428);
    expect(input.classList.contains('join-keyboard-open')).toBe(true);
    vi.stubGlobal('innerHeight', 784);
    resize(784);
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
  });

  it('verwirft eine alte Höhe nach längerer Fokusunterbrechung', () => {
    const { fixture, input, resize } = setup();
    vi.stubGlobal('innerHeight', 428);
    resize(428);
    input.blur();
    vi.advanceTimersByTime(2000);
    input.focus();
    fixture.detectChanges();
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
  });

  it('prüft nach einer Drehung die Sichtbarkeit ohne die alte Höhe zu übernehmen', () => {
    const { input, main, resize } = setup();
    resize(428);
    main.scrollTop = 0;
    vi.stubGlobal('innerWidth', window.innerWidth + 200);
    vi.stubGlobal('innerHeight', 300);
    resize(300);
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
    expect(main.scrollTop).toBe(332);
  });

  it.each(['Drehung mit Tastatur', 'Fokus im Querformat'])(
    'hält die Zeile bei zwei geschrumpften Viewports sichtbar (%s)',
    (scenario) => {
      const rotate = scenario === 'Drehung mit Tastatur';
      vi.stubGlobal('innerWidth', rotate ? 390 : 844);
      const { input, main, resize } = setup(true, rotate ? 784 : 390);
      const resizeBoth = (height: number) => {
        vi.stubGlobal('innerHeight', height);
        resize(height);
      };
      if (rotate) resizeBoth(428);
      vi.stubGlobal('innerWidth', 844);
      main.scrollTop = 0;
      const toolbar = document.createElement('header');
      toolbar.className = 'top-toolbar';
      main.before(toolbar);
      vi.spyOn(toolbar, 'getBoundingClientRect').mockImplementation(
        () => new DOMRect(0, 0, 844, input.classList.contains('join-keyboard-compact') ? 0 : 110),
      );
      vi.mocked(main.getBoundingClientRect).mockImplementation(
        () =>
          new DOMRect(
            0,
            0,
            844,
            window.innerHeight - (input.classList.contains('join-keyboard-open') ? 0 : 60),
          ),
      );
      const row = main.querySelector('div')!;
      vi.mocked(row.getBoundingClientRect).mockImplementation(
        () => new DOMRect(0, 176 - main.scrollTop, 480, 52),
      );
      for (let event = 0; event < 2; event++) {
        resizeBoth(180);
        expect(input.classList.contains('join-keyboard-open')).toBe(true);
        expect(input.classList.contains('join-keyboard-compact')).toBe(true);
        expect(row.getBoundingClientRect().bottom).toBe(168);
      }
      resizeBoth(390);
      expect(input.classList.contains('join-keyboard-open')).toBe(false);
      expect(input.classList.contains('join-keyboard-compact')).toBe(false);
      expect(row.getBoundingClientRect().top).toBe(122);
      expect(document.activeElement).toBe(input);
    },
  );

  it('übernimmt die knappe Höhe nach einer Drehung nicht über den Fokusverlust hinaus', () => {
    vi.stubGlobal('innerWidth', 390);
    const { input, resize } = setup(true, 784);
    vi.stubGlobal('innerHeight', 428);
    resize(428);
    vi.stubGlobal('innerWidth', 844);
    vi.stubGlobal('innerHeight', 180);
    resize(180);
    expect(input.classList.contains('join-keyboard-compact')).toBe(true);
    input.blur();
    input.focus();
    resize(180);
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
    expect(input.classList.contains('join-keyboard-compact')).toBe(false);
  });

  it('blendet nach der Drehung nur bei knapper sichtbarer Höhe die Toolbar aus', () => {
    const { input, main, resize } = setup();
    resize(428);
    vi.stubGlobal('innerWidth', 844);
    vi.stubGlobal('innerHeight', 390);
    vi.mocked(main.querySelector('div')!.getBoundingClientRect).mockReturnValue(
      new DOMRect(0, 176, 480, 52),
    );
    main.scrollTop = 0;
    resize(115);
    expect(input.classList.contains('join-keyboard-compact')).toBe(true);
    expect(main.scrollTop).toBe(125);
    resize(250);
    expect(input.classList.contains('join-keyboard-compact')).toBe(false);
    expect(input.classList.contains('join-keyboard-open')).toBe(true);
    resize(390);
    expect(input.classList.contains('join-keyboard-open')).toBe(false);
  });

  it('beendet die kompakte Ansicht bei Blur und ignoriert reinen Zoom', () => {
    const { fixture, input, viewport, resize } = setup(true, 400);
    viewport.scale = 2;
    resize(200);
    expect(input.classList.contains('join-keyboard-compact')).toBe(false);
    viewport.scale = 1;
    resize(140);
    expect(input.classList.contains('join-keyboard-compact')).toBe(true);
    input.blur();
    fixture.detectChanges();
    expect(input.classList.contains('join-keyboard-compact')).toBe(false);
  });

  it('holt das Feld beim Fehlerfokus nach bereits geschlossener Tastatur unter der Toolbar hervor', () => {
    const { fixture, input, main, viewport, resize } = setup(true, 340);
    resize(115);
    input.blur();
    fixture.detectChanges();
    viewport.height = 340;
    const toolbar = document.createElement('header');
    toolbar.className = 'top-toolbar';
    main.before(toolbar);
    vi.spyOn(toolbar, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 844, 110));
    vi.mocked(main.querySelector('div')!.getBoundingClientRect).mockReturnValue(
      new DOMRect(0, 51, 480, 74),
    );
    main.scrollTop = 300;
    input.focus();
    fixture.detectChanges();
    vi.advanceTimersByTime(20);
    expect(main.scrollTop).toBe(229);
    expect(input.classList.contains('join-keyboard-compact')).toBe(false);
  });

  it('scrollt nicht nach, wenn die Tastatur vor der nächsten Messung schließt', () => {
    const { viewport, main } = setup();
    vi.spyOn(main.querySelector('div')!, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, -20, 310, 120),
    );
    viewport.height = 428;
    viewport.dispatchEvent(new Event('resize'));
    viewport.height = 800;
    viewport.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(20);
    expect(main.scrollTop).toBe(0);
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
