import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-quiz-link',
  imports: [MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      :host {
        display: block;
        max-width: 100%;
        overflow-wrap: anywhere;
        line-height: 1.5;
      }
      p {
        margin-block: 0.5rem;
      }
      .address {
        user-select: all;
        font: var(--mat-sys-body-medium);
      }
    `,
  ],
  template: `
    @if (showAddress() || failed()) {
      <p class="address" dir="ltr">{{ address() }}</p>
    }
    <button
      type="button"
      matButton="outlined"
      [attr.aria-describedby]="describedBy()"
      [attr.aria-disabled]="busy()"
      (click)="copy()"
      i18n="@@simple.copy"
    >
      Quizlink kopieren
    </button>
    <div role="status">{{ message() }}</div>
  `,
})
export class QuizLinkComponent {
  readonly address = input.required<string>();
  readonly showAddress = input(false);
  readonly describedBy = input<string | null>(null);
  readonly busy = signal(false);
  readonly failed = signal(false);
  readonly message = signal('');
  async copy() {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    const address = this.address();
    try {
      await navigator.clipboard.writeText(address);
      if (address === this.address()) this.message.set($localize`:@@book.copied:Adresse kopiert.`);
    } catch {
      this.failed.set(true);
      this.message.set($localize`:@@book.manual:Markiere und kopiere die angezeigte Adresse.`);
    } finally {
      this.busy.set(false);
    }
  }
}
