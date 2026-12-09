/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { TranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { LoanFileService } from '../loan-file.service';
import { LoanAutoDebitComponent } from './auto-debit.component';
import { AutoDebitService, AutoDebitView } from './auto-debit.service';

describe('LoanAutoDebitComponent', () => {
  const view = (more: Partial<AutoDebitView> = {}): AutoDebitView => ({
    loanId: 5,
    offerAtPayout: true,
    onByDefault: false,
    loanActive: false,
    on: false,
    consent: null,
    instructions: [],
    accounts: [],
    ...more
  });

  function create(get: unknown): LoanAutoDebitComponent {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: AutoDebitService, useValue: { get: () => get } },
        { provide: LoanFileService, useValue: {} },
        { provide: MatDialog, useValue: {} },
        { provide: TranslateService, useValue: {} }
      ]
    });
    const c = TestBed.runInInjectionContext(() => new LoanAutoDebitComponent());
    Object.assign(c, { loanId: () => 5, clientId: () => 3 });
    c.ngOnInit();
    return c;
  }

  it('follows the policy default until the clerk ticks', () => {
    const c = create(of(view({ onByDefault: true })));
    expect(c.wanted()).toBe(true);
    c.ticked.set(false);
    expect(c.wanted()).toBe(false);
  });

  it('holds the payout while the signed request is missing', () => {
    expect(create(of(view({ onByDefault: true }))).waitsForRequest()).toBe(true);
    const signed = view({ onByDefault: true, consent: { recordedByName: 'A', recordedAt: null } });
    expect(create(of(signed)).waitsForRequest()).toBe(false);
  });

  it('is hidden when not offered, but shows when it is already on', () => {
    expect(create(of(view({ offerAtPayout: false }))).shown()).toBe(false);
    expect(create(of(view({ offerAtPayout: false, on: true }))).shown()).toBe(true);
    expect(create(throwError(() => new Error('404'))).shown()).toBe(false);
  });
});
