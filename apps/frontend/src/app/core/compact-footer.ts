import { InjectionToken, signal, type WritableSignal } from '@angular/core';

export const compactFooter = new InjectionToken<WritableSignal<boolean>>('compactFooter', {
  providedIn: 'root',
  factory: () => signal(false),
});
