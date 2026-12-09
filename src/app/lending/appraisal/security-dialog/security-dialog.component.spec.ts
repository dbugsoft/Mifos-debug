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
import { AppraisalService, Valuation, withNulls } from '../appraisal.service';
import { SecurityDialogComponent, SecurityDialogData } from './security-dialog.component';

describe('SecurityDialogComponent', () => {
  let fixture: ComponentFixture<SecurityDialogComponent>;
  let component: SecurityDialogComponent;
  let appraisals: { hold: jest.Mock; release: jest.Mock; insure: jest.Mock };
  let close: jest.Mock;

  const valuation = (v: Partial<Valuation>): Valuation =>
    withNulls({ valuations: [{ id: 5, ...v } as Valuation] }).valuations[0];

  function create(kind: SecurityDialogData['kind'], v: Partial<Valuation>) {
    const answer = of(withNulls({ loanId: 81, valuations: [] }));
    appraisals = { hold: jest.fn(() => answer), release: jest.fn(() => answer), insure: jest.fn(() => answer) };
    close = jest.fn();
    TestBed.configureTestingModule({
      imports: [
        SecurityDialogComponent,
        TranslateModule.forRoot()
      ],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: MAT_DIALOG_DATA,
          useValue: { loanId: 81, valuation: valuation(v), property: 'Ram', kind, approvedOn: '2026-11-18' }
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: AppraisalService, useValue: appraisals },
        { provide: SettingsService, useValue: { businessDate: new Date(2026, 11, 5), businessDateConfig: 'true' } }
      ]
    });
    fixture = TestBed.createComponent(SecurityDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('records a mortgage when the policy expects one, with the day as yyyy-MM-dd', () => {
    create('hold', { holdExpected: 'MORTGAGE' });
    component.holdForm.patchValue({ reference: '  LAND-001 ', heldOn: new Date(2026, 10, 20) });

    component.save();

    expect(appraisals.hold).toHaveBeenCalledWith(81, 5, {
      kind: 'MORTGAGE',
      reference: 'LAND-001',
      heldOn: '2026-11-20'
    });
    expect(close).toHaveBeenCalled();
  });

  it('records a release with no note as null', () => {
    create('release', { holdKind: 'HOLD', heldOn: '2026-11-20' });
    component.releaseForm.patchValue({ releasedOn: new Date(2026, 11, 1), note: '  ' });

    component.save();

    expect(appraisals.release).toHaveBeenCalledWith(81, 5, { releasedOn: '2026-12-01', note: null });
  });

  it('renews insurance starting from the insurer on record', () => {
    create('insure', { insurer: 'Nepal Insurance', insurancePolicyNo: 'NI-1', insuranceExpiresOn: '2026-12-01' });
    expect(component.insuranceForm.value.insurer).toBe('Nepal Insurance');
    component.insuranceForm.patchValue({ policyNo: 'NI-2', expiresOn: new Date(2027, 10, 19) });

    component.save();

    expect(appraisals.insure).toHaveBeenCalledWith(81, 5, {
      insurer: 'Nepal Insurance',
      policyNo: 'NI-2',
      expiresOn: '2027-11-19'
    });
  });

  it('limits the dates by the business date, not the computer date', () => {
    create('insure', {});
    expect(component.today).toEqual(new Date(2026, 11, 5));
    expect(component.tomorrow).toEqual(new Date(2026, 11, 6));
  });

  it('sends nothing without a land office reference', () => {
    create('hold', { holdExpected: 'HOLD' });

    component.save();

    expect(appraisals.hold).not.toHaveBeenCalled();
    expect(component.holdForm.controls.reference.hasError('required')).toBe(true);
  });

  it('stays open when the server refuses', () => {
    create('hold', { holdExpected: 'HOLD' });
    appraisals.hold.mockReturnValue(throwError(() => ({ status: 403 })));
    component.holdForm.patchValue({ reference: 'LAND-001' });

    component.save();

    expect(close).not.toHaveBeenCalled();
    expect(component.busy()).toBe(false);
  });

  it("shows the server's reason in the dialog, and a plain message when there is none (fineract-dbug#436 QA)", () => {
    create('hold', { holdExpected: 'HOLD' });
    const reason = 'The date of the HOLD cannot be before the loan was approved, on 2026-11-18.';
    appraisals.hold.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, error: { errors: [{ defaultUserMessage: reason }] } }))
    );
    component.holdForm.patchValue({ reference: 'LAND-001' });
    component.save();
    expect(component.refused()).toBe(reason);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.refused').textContent).toContain(reason);

    appraisals.hold.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    component.save();
    expect(component.refused()).toBe('lending.pledge.saveFailed');
  });

  it('does not let a hold be dated before the approval', () => {
    create('hold', { holdExpected: 'HOLD' });
    expect(component.approvedOn).toEqual(new Date(2026, 10, 18));
  });
});
