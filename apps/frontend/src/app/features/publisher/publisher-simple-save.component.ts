import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  viewChild,
  inject,
  signal,
} from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import {
  PublisherSecretSchema,
  type PublisherProtection,
  type PublisherProtectionStatus,
  type PublisherSimpleRelease,
} from '@arsnova/shared-types';
import { protectionLabel } from './publisher-policy';

export interface SimpleSaveData {
  status: PublisherProtectionStatus;
  active: boolean;
  publishable: boolean;
  linkOnly?: boolean;
}
export type SimpleChoice = PublisherSimpleRelease['protection'] | null;

@Component({
  selector: 'app-publisher-simple-save',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatDialogModule, MatIconModule, MatFormFieldModule, MatInputModule],
  styleUrls: ['../../shared/styles/dialog-title-header.scss'],
  styles: [
    `
      mat-form-field {
        width: 100%;
        margin-block-start: 1rem;
      }
      p {
        line-height: 1.5;
        overflow-wrap: anywhere;
      }
      mat-dialog-actions {
        gap: 0.75rem;
      }
    `,
  ],
  template: `
    <h2 mat-dialog-title class="dialog-title-header">
      <span class="dialog-title-header__icon" aria-hidden="true"><mat-icon>link</mat-icon></span>
      <span class="dialog-title-header__copy">
        @if (data.linkOnly) {
          <span class="dialog-title-header__heading" i18n="@@book.title"
            >Veröffentlichung und Quizlink</span
          >
        } @else {
          <span class="dialog-title-header__heading" i18n="@@simple.save">Quiz speichern</span>
        }
      </span>
    </h2>
    <mat-dialog-content>
      @if (data.publishable) {
        <p i18n="@@simple.explain">
          Mit dem Quizlink starten Lehrkräfte die gespeicherte Fassung. Laufende Klassen bleiben
          unverändert.
        </p>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label i18n="@@simple.access">Zugriff für Lehrkräfte</mat-label>
          <select matNativeControl [value]="mode()" (change)="choose($any($event.target).value)">
            @if (data.active) {
              <option value="KEEP">{{ keep }} · {{ label(current) }}</option>
            }
            @for (choice of data.status.rule.allowed; track choice) {
              <option [selected]="mode() === choice" [value]="choice">{{ label(choice) }}</option>
            }
          </select>
        </mat-form-field>
        @if (mode() === 'PASSWORD' || mode() === 'TOKEN') {
          <mat-form-field appearance="outline" subscriptSizing="dynamic">
            <mat-label>{{ label(mode() === 'PASSWORD' ? 'PASSWORD' : 'TOKEN') }}</mat-label>
            <input
              matInput
              #field
              type="password"
              autocomplete="new-password"
              [value]="secret()"
              (input)="secret.set(field.value); invalid.set(false)"
              [attr.aria-invalid]="invalid()"
              aria-describedby="secret-help"
              [attr.aria-errormessage]="invalid() ? 'secret-error' : null"
            />
          </mat-form-field>
          @if (mode() === 'TOKEN') {
            <p id="secret-help" i18n="@@book.tokenHelp">
              32 bis 128 Zeichen aus A–Z, a–z, 0–9, Bindestrich und Unterstrich.
            </p>
          } @else {
            <p id="secret-help" i18n="@@book.passwordHelp">Mindestens 12 Zeichen.</p>
          }
          @if (invalid()) {
            <p role="alert" id="secret-error" i18n="@@book.invalid">
              Prüfe Länge und Zeichen des Startschutzes.
            </p>
          }
        }
      } @else {
        <p i18n="@@simple.incomplete">
          Für einen Quizlink brauchst du mindestens eine aktive Frage.
        </p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button
        matButton="text"
        type="button"
        [mat-dialog-close]="undefined"
        i18n="@@publisher.cancel"
      >
        Abbrechen
      </button>
      @if (!data.linkOnly) {
        <button matButton="outlined" type="button" [mat-dialog-close]="null" i18n="@@simple.draft">
          Nur Entwurf speichern
        </button>
      }
      @if (data.publishable) {
        <button matButton="filled" type="button" (click)="save()" i18n="@@simple.release">
          Speichern und Quizlink erhalten
        </button>
      }
    </mat-dialog-actions>
  `,
})
export class PublisherSimpleSaveComponent {
  readonly data = inject<SimpleSaveData>(MAT_DIALOG_DATA);
  private readonly ref =
    inject<MatDialogRef<PublisherSimpleSaveComponent, SimpleChoice>>(MatDialogRef);
  readonly label = protectionLabel;
  readonly keep = $localize`:@@simple.keep:Bisherigen Schutz beibehalten`;
  readonly current = this.data.status.choice ?? this.data.status.rule.default;
  readonly mode = signal<PublisherProtection | 'KEEP'>(
    this.data.active
      ? 'KEEP'
      : this.data.status.blocked
        ? this.data.status.rule.default
        : this.current,
  );
  readonly secret = signal('');
  readonly invalid = signal(false);
  readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  choose(value: PublisherProtection | 'KEEP') {
    this.mode.set(value);
    this.invalid.set(false);
    this.secret.set('');
  }
  save() {
    const mode = this.mode();
    if (mode === 'KEEP') {
      this.ref.close({ mode });
      return;
    }
    const choice = PublisherSecretSchema.safeParse(
      mode === 'OPEN' ? { mode: 'NONE' } : { mode, secret: this.secret() },
    );
    if (!choice.success) {
      this.invalid.set(true);
      this.field()?.nativeElement.focus();
      return;
    }
    this.secret.set('');
    this.ref.close(choice.data);
  }
}
