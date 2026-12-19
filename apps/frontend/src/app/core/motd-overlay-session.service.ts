import { Injectable, signal } from '@angular/core';
import { Subject } from 'rxjs';
import {
  hasMotdOverlayBeenOfferedThisSession,
  markMotdOverlayOfferedThisSession,
} from './motd-storage';

/** Gemeinsame Sperre für Startseite, Archivseite und Megafon. */
@Injectable({ providedIn: 'root' })
export class MotdOverlaySessionService {
  private readonly offered = signal(false);
  private readonly suppressed = new Subject<void>();
  readonly onSuppressed = this.suppressed.asObservable();

  isSuppressed(): boolean {
    return this.offered() || hasMotdOverlayBeenOfferedThisSession();
  }

  suppress(): void {
    // Auch bei voller Storage-Quota gilt die Sperre in der laufenden App.
    this.offered.set(true);
    markMotdOverlayOfferedThisSession();
    this.suppressed.next();
  }
}
