/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { DatePipe, DecimalPipe } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TranslateModule } from '@ngx-translate/core';
import { TtrDetailDialogComponent } from './ttr-detail-dialog.component';

describe('TtrDetailDialogComponent', () => {
  const close = jest.fn();
  const detail: any = {
    item: {
      id: 1,
      name: 'Roshan Gurung',
      transactionDate: '2023-10-09',
      totalAmount: 1240000,
      thresholdUsed: 1000000,
      status: 'HISTORICAL'
    },
    movements: []
  };

  beforeEach(() => {
    close.mockClear();
    TestBed.configureTestingModule({
      imports: [
        TtrDetailDialogComponent,
        TranslateModule.forRoot()
      ],
      providers: [
        DatePipe,
        DecimalPipe,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: { detail, canFile: true } },
        { provide: MatDialogRef, useValue: { close } }
      ]
    });
  });

  it('offers Exempt and Report it late for an item found after its deadline, and hands the choice back (#520)', () => {
    const fixture = TestBed.createComponent(TtrDetailDialogComponent);
    fixture.detectChanges();
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('mat-dialog-actions button'));
    expect(buttons).toHaveLength(3);
    (buttons[1] as HTMLButtonElement).click();
    expect(close).toHaveBeenCalledWith('report');
  });

  it('offers Reopen, and nothing to file, for an exempt item (#520)', () => {
    TestBed.overrideProvider(MAT_DIALOG_DATA, {
      useValue: { detail: { ...detail, item: { ...detail.item, status: 'EXEMPT' } }, canFile: true }
    });
    const fixture = TestBed.createComponent(TtrDetailDialogComponent);
    fixture.detectChanges();
    const buttons = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('mat-dialog-actions button'));
    expect(buttons).toHaveLength(2);
    (buttons[0] as HTMLButtonElement).click();
    expect(close).toHaveBeenCalledWith('reopen');
  });

  it('offers no filing buttons to someone who may not file (#520)', () => {
    TestBed.overrideProvider(MAT_DIALOG_DATA, { useValue: { detail, canFile: false } });
    const fixture = TestBed.createComponent(TtrDetailDialogComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('mat-dialog-actions button')).toHaveLength(1);
  });
});
