import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef, MatDialogState } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { TRPCClientError } from '@trpc/client';
import { setInstanceCreateGrant } from '../core/instance-create-grant';
import { trpc } from '../core/trpc.client';

@Component({
  selector: 'app-instance-create-unlock-dialog',
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule],
  styleUrls: ['./styles/dialog-title-header.scss'],
  styles: `
    mat-form-field {
      width: 100%;
    }
    .status {
      line-height: 1.5;
      margin: 0;
    }
    .status--error {
      color: var(--mat-sys-error);
    }
  `,
  template: `
    <h2 mat-dialog-title class="dialog-title-header">
      <span class="dialog-title-header__icon"><mat-icon aria-hidden="true">lock</mat-icon></span>
      <span class="dialog-title-header__copy">
        <span class="dialog-title-header__heading" i18n="@@instanceCreate.title"
          >Freigabecode dieser Instanz</span
        >
      </span>
    </h2>
    <form (submit)="unlock($event)" novalidate>
      <mat-dialog-content>
        <p i18n="@@instanceCreate.hint">
          Gib den Freigabecode dieser Instanz ein, um eigene Inhalte live zu schalten.
        </p>
        <mat-form-field appearance="outline">
          <mat-label i18n="@@instanceCreate.label">Freigabecode</mat-label>
          <input
            #codeInput
            matInput
            type="password"
            required
            maxlength="256"
            autocomplete="off"
            [readOnly]="pending()"
            [value]="secret()"
            (input)="setSecret(codeInput.value)"
          />
        </mat-form-field>
        <p class="status" [class.status--error]="error()" role="status" aria-live="polite">
          @if (pending()) {
            <span i18n="@@instanceCreate.checking">Freigabecode wird geprüft …</span>
          } @else if (error(); as message) {
            {{ message }}
          }
        </p>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close i18n="@@instanceCreate.cancel">
          Abbrechen
        </button>
        <button
          matButton="filled"
          type="submit"
          [disabled]="pending() || !secret().trim()"
          [disabledInteractive]="true"
          [attr.aria-busy]="pending()"
          i18n="@@instanceCreate.unlock"
        >
          Freigeben
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class InstanceCreateUnlockDialogComponent {
  private readonly dialog =
    inject<MatDialogRef<InstanceCreateUnlockDialogComponent, boolean>>(MatDialogRef);
  private readonly view = inject(DestroyRef);
  private readonly input = viewChild.required<ElementRef<HTMLInputElement>>('codeInput');
  protected readonly pending = signal(false);
  protected readonly secret = signal('');
  protected readonly error = signal<string | null>(null);

  protected setSecret(value: string): void {
    this.secret.set(value);
    this.error.set(null);
  }

  protected async unlock(event: Event): Promise<void> {
    event.preventDefault();
    const secret = this.secret().trim();
    if (this.pending() || !secret) return;
    this.pending.set(true);
    this.error.set(null);

    try {
      const grant = await trpc.instance.unlockCreates.mutate({ secret });
      if (this.view.destroyed || this.dialog.getState() !== MatDialogState.OPEN) return;
      setInstanceCreateGrant(grant);
      this.dialog.close(true);
    } catch (error) {
      if (this.view.destroyed || this.dialog.getState() !== MatDialogState.OPEN) return;
      const data: unknown = error instanceof TRPCClientError ? error.data : undefined;
      const code = typeof data === 'object' && data !== null && 'code' in data ? data.code : null;
      if (code === 'PRECONDITION_FAILED') {
        setInstanceCreateGrant(null);
        this.dialog.close(true);
        return;
      }
      this.error.set(
        code === 'UNAUTHORIZED'
          ? $localize`:@@instanceCreate.invalid:Der Freigabecode ist ungültig.`
          : code === 'TOO_MANY_REQUESTS'
            ? $localize`:@@instanceCreate.rateLimited:Zu viele Versuche. Warte kurz und versuche es erneut.`
            : $localize`:@@instanceCreate.unavailable:Die Freigabe konnte nicht geprüft werden. Versuche es erneut.`,
      );
      this.input().nativeElement.focus();
    } finally {
      this.pending.set(false);
    }
  }
}
