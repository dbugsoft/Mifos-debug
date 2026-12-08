/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  OnInit,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { TranslateService } from '@ngx-translate/core';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { DocumentDialogComponent, DocumentDialogData } from '../document-dialog/document-dialog.component';
import { LoanFile, LoanFileService } from '../loan-file.service';
import { AutoDebitService, AutoDebitView } from './auto-debit.service';

const REQUEST = 'AUTO_DEBIT_REQUEST';

/**
 * Auto-debit on the loan file (fineract-dbug #440). Before payout it is a tick box that the payout card reads
 * (`wanted`); on a running loan it is switched on here. Either way the member's signed request comes first.
 * Nothing shows when the policy does not offer it and it is not on.
 */
@Component({
  selector: 'mifosx-loan-auto-debit',
  imports: [...STANDALONE_SHARED_IMPORTS],
  template: `
    @if (shown()) {
      <div class="auto-debit">
        <h4>{{ 'lending.autoDebit.Title' | translate }}</h4>
        @if (view()!.on) {
          @if (!view()!.consent) {
            <p class="warning" role="alert">{{ 'lending.autoDebit.No request' | translate }}</p>
          }
          @for (i of view()!.instructions; track $index) {
            <p>{{ 'lending.autoDebit.On from' | translate }} {{ i.savingsAccountNo }} — {{ i.product }}</p>
          }
        } @else if (!view()!.loanActive) {
          <mat-checkbox [checked]="wanted()" (change)="ticked.set($event.checked)">
            {{ 'lending.autoDebit.Collect' | translate }}
          </mat-checkbox>
        }

        @if (view()!.on || wanted() || view()!.loanActive) {
          @if (view()!.consent; as c) {
            <p class="hint">
              {{ 'lending.autoDebit.Request recorded' | translate }}
              @if (c.recordedByName) {
                · {{ c.recordedByName }}
              }
              @if (c.recordedAt) {
                · {{ date(c.recordedAt) }}
              }
            </p>
          } @else {
            <p class="hint">{{ 'lending.autoDebit.Request needed' | translate }}</p>
            <button mat-stroked-button type="button" *mifosxHasPermission="'UPDATE_LOANFILE'" (click)="record()">
              {{ 'lending.autoDebit.Record request' | translate }}
            </button>
          }
        }

        @if (!view()!.on && view()!.loanActive) {
          <div class="actions" *mifosxHasPermission="'CREATE_STANDINGINSTRUCTION'">
            @for (a of view()!.accounts; track a.savingsAccountId) {
              <button
                mat-raised-button
                color="primary"
                type="button"
                [disabled]="busy() || !view()!.consent"
                (click)="switchOn(a.savingsAccountId)"
              >
                {{ 'lending.autoDebit.Switch on' | translate }} {{ a.savingsAccountNo }}
              </button>
            } @empty {
              <p class="hint">{{ 'lending.payout.No account' | translate }}</p>
            }
          </div>
        }
      </div>
    }
  `,
  styles: [
    `
      .auto-debit {
        margin-top: 16px;
      }
      .hint {
        color: var(--mat-sys-on-surface-variant);
      }
      /* the same pair as the loan file's "Missing" chip */
      .warning {
        color: var(--dk-danger, #b3261e);
        background: var(--dk-danger-soft, #fbe9e7);
        padding: 8px 16px;
        border-radius: 4px;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 8px;
      }
    `
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoanAutoDebitComponent implements OnInit {
  private autoDebit = inject(AutoDebitService);
  private files = inject(LoanFileService);
  private dialog = inject(MatDialog);
  private translate = inject(TranslateService);
  private destroyRef = inject(DestroyRef);

  readonly loanId = input.required<number>();
  readonly clientId = input.required<number>();
  /** The signed request changed the loan file. */
  readonly fileChanged = output<LoanFile>();

  readonly view = signal<AutoDebitView | null>(null);
  readonly busy = signal(false);
  /** The clerk's own tick; null until they touch it, so the policy's default stands. */
  readonly ticked = signal<boolean | null>(null);
  readonly shown = computed(() => !!this.view() && (this.view()!.offerAtPayout || this.view()!.on));
  /** Switch it on right after the payout. */
  readonly wanted = computed(() => {
    const v = this.view();
    return !!v && v.offerAtPayout && !v.on && !v.loanActive && (this.ticked() ?? v.onByDefault);
  });
  /** Asked for, but the server would refuse it: the signed request is not recorded. */
  readonly waitsForRequest = computed(() => this.wanted() && !this.view()!.consent);

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.autoDebit
      .get(this.loanId())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (v) => this.view.set(v), error: () => this.view.set(null) });
  }

  date(value: string): string {
    return this.files.bsDate(value);
  }

  record(): void {
    const data: DocumentDialogData = {
      loanId: this.loanId(),
      clientId: this.clientId(),
      code: REQUEST,
      label: this.translate.instant(`lending.documents.${REQUEST}`),
      mode: 'DONE'
    };
    this.dialog
      .open<DocumentDialogComponent, DocumentDialogData, LoanFile>(DocumentDialogComponent, {
        data,
        width: '560px',
        maxWidth: '96vw',
        autoFocus: 'first-tabbable'
      })
      .afterClosed()
      .subscribe((file) => {
        if (file) {
          this.fileChanged.emit(file);
          this.load();
        }
      });
  }

  switchOn(savingsAccountId: number): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    // A refusal shows the backend's message through the app's error alert.
    this.autoDebit.switchOn(this.loanId(), savingsAccountId).subscribe({
      next: (v) => {
        this.view.set(v);
        this.busy.set(false);
      },
      error: () => this.busy.set(false)
    });
  }
}
