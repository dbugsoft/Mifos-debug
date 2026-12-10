/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TranslateModule } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { SettingsService } from 'app/settings/settings.service';
import { DemandService, NOT_ACTIVE, demandWithNulls } from '../demand.service';
import { DemandDialogComponent, DemandDialogData } from './demand-dialog.component';

describe('DemandDialogComponent', () => {
  let fixture: ComponentFixture<DemandDialogComponent>;
  let component: DemandDialogComponent;
  let demand: { recordStep: jest.Mock; recordPromise: jest.Mock };
  let close: jest.Mock;

  function create(kind: DemandDialogData['kind']) {
    const answer = of(demandWithNulls({ loanId: 81 }));
    demand = { recordStep: jest.fn(() => answer), recordPromise: jest.fn(() => answer) };
    close = jest.fn();
    const data: DemandDialogData = {
      loanId: 81,
      kind,
      steps: [],
      stepDue: 'FINAL',
      overdueAmount: 14120
    };
    TestBed.configureTestingModule({
      imports: [
        DemandDialogComponent,
        TranslateModule.forRoot()
      ],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
        { provide: DemandService, useValue: demand },
        { provide: SettingsService, useValue: { businessDate: new Date(2026, 11, 5), businessDateConfig: 'true' } }
      ]
    });
    fixture = TestBed.createComponent(DemandDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('counts today and the promise week from the business date, not the computer date', () => {
    create('promise');
    expect(component.today).toEqual(new Date(2026, 11, 5));
    expect(component.promiseForm.value.date).toEqual(new Date(2026, 11, 12));
  });

  it('records the step due, with the day as yyyy-MM-dd and an empty reference as null', () => {
    create('step');
    component.stepForm.patchValue({ doneOn: new Date(2026, 10, 27), channel: 'CALL', reference: '  ', note: ' Rang ' });

    component.save();

    expect(demand.recordStep).toHaveBeenCalledWith(81, {
      step: 'FINAL',
      doneOn: '2026-11-27',
      channel: 'CALL',
      reference: null,
      note: 'Rang'
    });
    expect(close).toHaveBeenCalled();
  });

  it('offers the overdue amount as the promise and sends it with its day', () => {
    create('promise');
    expect(component.promiseForm.value.amount).toBe(14120);
    component.promiseForm.patchValue({ date: new Date(2026, 11, 15) });

    component.save();

    expect(demand.recordPromise).toHaveBeenCalledWith(81, { date: '2026-12-15', amount: 14120 });
  });

  it('sends nothing for a promise of no amount', () => {
    create('promise');
    component.promiseForm.patchValue({ amount: 0 });

    component.save();

    expect(demand.recordPromise).not.toHaveBeenCalled();
  });

  it('closes with NOT_ACTIVE when the backend says the loan takes no new rows', () => {
    create('step');
    demand.recordStep.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 403, error: { errors: [{ userMessageGlobalisationCode: NOT_ACTIVE }] } })
      )
    );

    component.save();

    expect(close).toHaveBeenCalledWith(NOT_ACTIVE);
  });

  it('stays open on any other refusal', () => {
    create('step');
    demand.recordStep.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400 })));

    component.save();

    expect(close).not.toHaveBeenCalled();
    expect(component.busy()).toBe(false);
  });
});
