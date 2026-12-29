import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { LocaleSwitchGuardService } from './locale-switch-guard.service';

describe('LocaleSwitchGuardService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), LocaleSwitchGuardService],
    });
  });

  it.each([
    ['/de/session/ABC123/host', '/en/session/ABC123/host'],
    ['/session/ABC123/vote', '/en/session/ABC123/vote'],
    ['/fr', '/en/'],
    ['/', '/en/'],
    ['/itinerary', '/en/itinerary'],
  ])('lädt %s im selben Tab ohne zusätzlichen Verlaufseintrag neu', (pathname, target) => {
    const guard = TestBed.inject(LocaleSwitchGuardService);
    const history = { state: { navigationId: 7 }, replaceState: vi.fn() };
    const location = { pathname, search: '?a=%2F', hash: '#frage', reload: vi.fn() };
    vi.stubGlobal('window', { history, location });
    try {
      guard.reloadInLocale('en');
      expect(guard.isFullPageUnloadConfirmed()).toBe(true);
      expect(history.replaceState).toHaveBeenCalledExactlyOnceWith(
        history.state,
        '',
        target + '?a=%2F#frage',
      );
      expect(location.reload).toHaveBeenCalledExactlyOnceWith();
      expect(history.replaceState).toHaveBeenCalledBefore(location.reload);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('bestätigt bei abgelehntem Verlaufseintrag keinen Seitenwechsel', () => {
    const guard = TestBed.inject(LocaleSwitchGuardService);
    const replace = vi.spyOn(history, 'replaceState').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    try {
      expect(() => guard.reloadInLocale('fr')).toThrow('blocked');
      expect(guard.isFullPageUnloadConfirmed()).toBe(false);
    } finally {
      replace.mockRestore();
    }
  });

  it('kombiniert mehrere Dirty-Getter und schliesst Preview-Routen ein', () => {
    const router = TestBed.inject(Router);
    Object.defineProperty(router, 'url', {
      value: '/de/quiz/abc/preview',
      configurable: true,
    });
    const guard = TestBed.inject(LocaleSwitchGuardService);
    const editDirty = (): boolean => false;
    const previewDirty = (): boolean => true;

    guard.register(editDirty);
    guard.register(previewDirty);

    expect(guard.hasUnsavedChanges()).toBe(true);

    guard.unregister(previewDirty);
    expect(guard.hasUnsavedChanges()).toBe(false);

    guard.unregister(editDirty);
  });

  it('ignoriert Sync-Routen', () => {
    const router = TestBed.inject(Router);
    Object.defineProperty(router, 'url', {
      value: '/quiz/sync/doc-1',
      configurable: true,
    });
    const guard = TestBed.inject(LocaleSwitchGuardService);
    const dirty = (): boolean => true;
    guard.register(dirty);

    expect(guard.hasUnsavedChanges()).toBe(false);

    guard.unregister(dirty);
  });

  it('markiert einen bestaetigten Full-Page-Unload fuer beforeunload-Bypass', () => {
    const guard = TestBed.inject(LocaleSwitchGuardService);
    expect(guard.isFullPageUnloadConfirmed()).toBe(false);

    guard.confirmFullPageUnload();

    expect(guard.isFullPageUnloadConfirmed()).toBe(true);
  });
});
