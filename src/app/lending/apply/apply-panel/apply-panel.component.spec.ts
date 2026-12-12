/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import moment from 'moment';
import { of, throwError } from 'rxjs';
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

/** What the panel says when Fineract refuses (QA of #352: a silent payment line, an alert over the title). */
describe('ApplyPanelComponent: refusals', () => {
  const product = {
    repaymentEvery: 1,
    repaymentFrequencyType: { id: 2 },
    interestRatePerPeriod: 1,
    productOptions: [] as { id: number; name: string }[]
  };
  const refusal = {
    error: { errors: [{ defaultUserMessage: 'Expected disbursement date cannot be on a non working day' }] }
  };

  function panelWith(apply: Record<string, unknown>) {
    TestBed.configureTestingModule({
      imports: [
        ApplyPanelComponent,
        TranslateModule.forRoot()
      ],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { clientId: 7 } },
        { provide: MatDialogRef, useValue: { close: jest.fn() } },
        { provide: ApplyService, useValue: { template: jest.fn(() => of(product)), ...apply } },
        { provide: LoanEligibilityService, useValue: { check: jest.fn(() => of(null)) } },
        { provide: LendingPolicyService, useValue: { get: jest.fn(() => of(null)) } },
        {
          provide: SettingsService,
          useValue: {
            businessDate: new Date(),
            businessDateConfig: 'false',
            dateFormat: 'yyyy-MM-dd',
            language: { code: 'en' }
          }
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
    return panel;
  }

  it('says why the payment cannot be worked out, and clears it on the next change', fakeAsync(() => {
    const panel = panelWith({ schedule: jest.fn(() => throwError(() => refusal)) });
    tick(400);
    expect(panel.payment()).toBeNull();
    expect(panel.paymentError()).toBe('Expected disbursement date cannot be on a non working day');
    panel.form.patchValue({ term: 6 });
    expect(panel.paymentError()).toBeNull();
    tick(400);
  }));

  it('shows a refused save in the panel and stays open', () => {
    const create = jest.fn(() => throwError(() => refusal));
    const panel = panelWith({ schedule: jest.fn(() => of(null)), create });
    panel.save();
    expect(create).toHaveBeenCalled();
    expect(panel.saveError()).toBe('Expected disbursement date cannot be on a non working day');
    expect(panel.saving()).toBe(false);
  });
});

/** fineract-dbug#506: 2,11,00,000 on a 50,000 to 30,00,000 product showed Fineract's "amount 2.11E+7 must be between". */
describe("ApplyPanelComponent: an amount outside the product's range", () => {
  const product = {
    repaymentEvery: 1,
    repaymentFrequencyType: { id: 2 },
    interestRatePerPeriod: 1,
    product: { minPrincipal: 50000, maxPrincipal: 3000000 },
    productOptions: [] as { id: number; name: string }[]
  };
  const fineractRefusal = {
    error: {
      errors: [
        {
          userMessageGlobalisationCode: 'validation.msg.loan.principal.amount.is.not.within.min.max.range',
          defaultUserMessage: 'The parameter `principal` amount 2.11E+7 must be between 50000.00 and 3000000.00 .',
          args: [
            { value: 2.11e7 },
            { value: 50000 },
            { value: 3000000 }
          ]
        }
      ]
    }
  };

  function panelWith(apply: Record<string, unknown>) {
    TestBed.configureTestingModule({
      imports: [
        ApplyPanelComponent,
        TranslateModule.forRoot()
      ],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { clientId: 7 } },
        { provide: MatDialogRef, useValue: { close: jest.fn() } },
        { provide: ApplyService, useValue: { template: jest.fn(() => of(product)), ...apply } },
        { provide: LoanEligibilityService, useValue: { check: jest.fn(() => of(null)) } },
        { provide: LendingPolicyService, useValue: { get: jest.fn(() => of(null)) } },
        {
          provide: SettingsService,
          useValue: {
            businessDate: new Date(),
            businessDateConfig: 'false',
            dateFormat: 'yyyy-MM-dd',
            language: { code: 'en' }
          }
        },
        { provide: Dates, useValue: { formatDate: (d: Date) => moment(d).format('YYYY-MM-DD') } },
        { provide: AuthenticationService, useValue: { getCredentials: () => ({ staffId: null as number | null }) } },
        { provide: Router, useValue: { navigate: jest.fn() } }
      ]
    });
    TestBed.overrideComponent(ApplyPanelComponent, { set: { template: '', imports: [] } });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { lending: { apply: { amountBetween: 'From Rs {{min}} to Rs {{max}}.' } } });
    translate.use('en');
    const fixture = TestBed.createComponent(ApplyPanelComponent);
    fixture.detectChanges();
    const panel = fixture.componentInstance;
    panel.form.patchValue({ productId: 3 });
    return panel;
  }

  it('says the range with grouped amounts and does not ask Fineract for the schedule', fakeAsync(() => {
    const schedule = jest.fn(() => of(null));
    const panel = panelWith({ schedule });
    panel.form.patchValue({ principal: 21100000, term: 24 });
    tick(400);
    expect(panel.amountOutside()).toBe('From Rs 50,000 to Rs 30,00,000.');
    expect(panel.form.controls.principal.hasError('range')).toBe(true);
    // Red while still typing (untouched), as the reason may sit below the fold on a phone.
    expect(panel.form.controls.principal.touched).toBe(false);
    expect(panel.rangeAtOnce.isErrorState(panel.form.controls.principal, null)).toBe(true);
    expect(schedule).not.toHaveBeenCalled();

    panel.form.patchValue({ principal: 3000000 });
    expect(panel.amountOutside()).toBeNull();
    tick(400);
    expect(schedule).toHaveBeenCalled();
  }));

  it("words Fineract's own out-of-range refusal from its numbers, never 2.11E+7", () => {
    const create = jest.fn(() => throwError(() => fineractRefusal));
    const panel = panelWith({ schedule: jest.fn(() => of(null)), create });
    panel.form.patchValue({ principal: 200000, term: 24 });
    panel.save();
    expect(panel.saveError()).toBe('From Rs 50,000 to Rs 30,00,000.');
  });
});
