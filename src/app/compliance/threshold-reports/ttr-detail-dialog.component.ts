/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatTableModule } from '@angular/material/table';
import { AdToBsPipe } from 'app/pipes/ad-to-bs.pipe';
import { ComplianceAmountPipe } from 'app/compliance/amount/compliance-amount.pipe';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { TtrItemDetail } from '../compliance.models';

export interface TtrDetailDialogData {
  detail: TtrItemDetail;
  canFile: boolean;
}

/** What the officer chose in the dialog; the page does the work and refreshes the list (fineract-dbug#520). */
export type TtrDetailAction = 'exempt' | 'report' | 'reopen';

/** One threshold transaction's details, opened over the list so the officer sees them where they clicked. */
@Component({
  selector: 'mifosx-ttr-detail-dialog',
  templateUrl: './ttr-detail-dialog.component.html',
  styleUrls: ['./ttr-detail-dialog.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatDialogModule,
    MatTableModule,
    ComplianceAmountPipe,
    AdToBsPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TtrDetailDialogComponent {
  readonly data = inject<TtrDetailDialogData>(MAT_DIALOG_DATA);
  private ref = inject<MatDialogRef<TtrDetailDialogComponent, TtrDetailAction>>(MatDialogRef);

  readonly item = this.data.detail.item;
  readonly columns = [
    'kind',
    'paymentType',
    'amount'
  ];

  act(action: TtrDetailAction): void {
    this.ref.close(action);
  }
}
