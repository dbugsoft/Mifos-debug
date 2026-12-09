/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { ClientsService } from 'app/clients/clients.service';
import { Dates } from 'app/core/utils/dates';
import { LoansService } from 'app/loans/loans.service';
import { SettingsService } from 'app/settings/settings.service';
import { of, throwError } from 'rxjs';
import { AutoDebitService } from './auto-debit.service';
import { LoanPayoutComponent } from './payout.component';

describe('LoanPayoutComponent', () => {
  const account = { id: 7, accountNo: '000000007', productName: 'Saving', status: { active: true } };
  let loans: any;
  let autoDebits: any;

  function create(accounts: object[], linkedId: number | null): LoanPayoutComponent {
    loans = {
      getLoanAccountAssociationDetails: jest.fn(() => of({ linkedAccount: linkedId ? { id: linkedId } : undefined })),
      getLoanActionTemplate: jest.fn(() => of({ amount: 25000 })),
      loanActionButtons: jest.fn(() => of({}))
    };
    autoDebits = { switchOn: jest.fn(() => of({})) };
    TestBed.configureTestingModule({
      providers: [
        { provide: ClientsService, useValue: { getClientAccountData: () => of({ savingsAccounts: accounts }) } },
        { provide: LoansService, useValue: loans },
        { provide: AutoDebitService, useValue: autoDebits },
        { provide: SettingsService, useValue: { dateFormat: 'yyyy-MM-dd', language: { code: 'en' } } },
        { provide: Dates, useValue: { formatDate: () => '2026-12-07' } }
      ]
    });
    const component = TestBed.runInInjectionContext(() => new LoanPayoutComponent());
    Object.assign(component, { loanId: () => 5, clientId: () => 3, autoDebit: (): undefined => undefined });
    return component;
  }

  it('dates the payout the business date, not the computer date', () => {
    const component = create([], null);
    const settings: any = TestBed.inject(SettingsService);
    expect(component.form.value.date).toEqual(component.today);
    settings.businessDate = new Date(2026, 11, 6);
    const later = TestBed.runInInjectionContext(() => new LoanPayoutComponent());
    expect(later.form.value.date).toEqual(new Date(2026, 11, 6));
  });

  it('says why a loan cannot be paid out', () => {
    for (const [
      accounts,
      linkedId,
      reason
    ] of [
      [
        [],
        null,
        'No account'
      ],
      [
        [account],
        null,
        'No link'
      ],
      [
        [account],
        99,
        'Link not active'
      ],
      [
        [account],
        7,
        ''
      ]
    ] as const) {
      TestBed.resetTestingModule();
      const c = create([...accounts], linkedId);
      c.ngOnInit();
      expect(c.blocked()).toBe(reason);
    }
  });

  it('does not blame the link when a read fails', () => {
    const c = create([account], 7);
    loans.getLoanActionTemplate.mockReturnValue(throwError(() => new Error('500')));
    c.ngOnInit();
    expect(c.blocked()).toBe('Could not load');
  });

  it('pays the approved amount to savings and tells the file', () => {
    const c = create([account], 7);
    const paid = jest.fn();
    c.paidOut.subscribe(paid);
    c.ngOnInit();
    c.submit();
    expect(loans.loanActionButtons).toHaveBeenCalledWith(5, 'disbursetosavings', {
      actualDisbursementDate: '2026-12-07',
      transactionAmount: 25000,
      dateFormat: 'yyyy-MM-dd',
      locale: 'en'
    });
    expect(paid).toHaveBeenCalled();
  });

  it('stays usable after the server refuses', () => {
    const c = create([account], 7);
    loans.loanActionButtons.mockReturnValue(throwError(() => new Error('403')));
    const paid = jest.fn();
    c.paidOut.subscribe(paid);
    c.ngOnInit();
    c.submit();
    expect(c.busy()).toBe(false);
    expect(paid).not.toHaveBeenCalled();
  });

  it('switches auto-debit on after the payout, and keeps the payout if that is refused', () => {
    const c = create([account], 7);
    Object.assign(c, { autoDebit: () => ({ wanted: () => true, waitsForRequest: () => false }) });
    autoDebits.switchOn.mockReturnValue(throwError(() => new Error('403')));
    const paid = jest.fn();
    c.paidOut.subscribe(paid);
    c.ngOnInit();
    c.submit();
    expect(autoDebits.switchOn).toHaveBeenCalledWith(5, 7);
    expect(paid).toHaveBeenCalled();
  });

  it('does not pay out while a wanted auto-debit lacks the signed request', () => {
    const c = create([account], 7);
    Object.assign(c, { autoDebit: () => ({ wanted: () => true, waitsForRequest: () => true }) });
    c.ngOnInit();
    c.submit();
    expect(loans.loanActionButtons).not.toHaveBeenCalled();
  });
});
