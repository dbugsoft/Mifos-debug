/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import moment from 'moment';
import { of } from 'rxjs';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { Dates } from 'app/core/utils/dates';
import { LoanEligibilityService } from 'app/loans/loan-eligibility/loan-eligibility.service';
import { SettingsService } from 'app/settings/settings.service';
import { LendingPolicyService } from '../../policy/lending-policy.service';
import { ApplyService } from '../apply.service';
import { ApplyPanelComponent } from './apply-panel.component';

/** The dates the panel puts on an application (fineract-dbug#481: production sent a stale 5 Sep 2026). */
describe('ApplyPanelComponent: the application date', () => {
  const product = {
    repaymentEvery: 1,
    repaymentFrequencyType: { id: 2 },
    interestRatePerPeriod: 1,
    productOptions: [] as { id: number; name: string }[]
  };

  function applicationWith(businessDateConfig: string | null, businessDate: Date): Record<string, unknown> {
    TestBed.configureTestingModule({
      imports: [
        ApplyPanelComponent,
        TranslateModule.forRoot()
      ],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { clientId: 7 } },
        { provide: MatDialogRef, useValue: { close: jest.fn() } },
        {
          provide: ApplyService,
          useValue: { template: jest.fn(() => of(product)), schedule: jest.fn(() => of(null)) }
        },
        { provide: LoanEligibilityService, useValue: { check: jest.fn(() => of(null)) } },
        { provide: LendingPolicyService, useValue: { get: jest.fn(() => of(null)) } },
        {
          provide: SettingsService,
          useValue: { businessDate, businessDateConfig, dateFormat: 'yyyy-MM-dd', language: { code: 'en' } }
        },
        { provide: Dates, useValue: { formatDate: (d: Date) => moment(d).format('YYYY-MM-DD') } },
        { provide: AuthenticationService, useValue: { getCredentials: () => ({ staffId: null as number | null }) } },
        { provide: Router, useValue: { navigate: jest.fn() } }
      ]
    });
    TestBed.overrideComponent(ApplyPanelComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(ApplyPanelComponent);
    fixture.detectChanges();
    const panel = fixture.componentInstance;
    panel.form.patchValue({ productId: 3 });
    panel.form.patchValue({ principal: 200000, term: 12 });
    return panel['application']();
  }

  const stale = new Date(2026, 8, 5);

  it('business date off with a stale date left in the browser: today, not 5 Sep 2026', () => {
    const body = applicationWith('false', stale);
    const today = moment().format('YYYY-MM-DD');
    expect(body['submittedOnDate']).toBe(today);
    expect(body['expectedDisbursementDate']).toBe(today);
  });

  it('business date on: the business date', () => {
    const body = applicationWith('true', stale);
    expect(body['submittedOnDate']).toBe('2026-09-05');
    expect(body['expectedDisbursementDate']).toBe('2026-09-05');
  });
});
