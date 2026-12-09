/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { LoansService } from 'app/loans/loans.service';
import { environment } from 'environments/environment';
import { of } from 'rxjs';
import { LoanFileService } from '../loan-file.service';
import { LoanFileComponent } from './loan-file.component';

describe('LoanFileComponent papers', () => {
  const rbac = environment.productionModeEnableRBAC;
  let loans: { getLoanScreenReportsData: jest.Mock };

  afterEach(() => (environment.productionModeEnableRBAC = rbac));

  function open(permissions: string[]): LoanFileComponent {
    environment.productionModeEnableRBAC = true;
    loans = { getLoanScreenReportsData: jest.fn(() => of([{ id: 61, name: 'अनुसूची–८ (घ)' }])) };
    TestBed.configureTestingModule({
      providers: [
        FormBuilder,
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ loanId: '923' })) } },
        { provide: LoanFileService, useValue: { get: () => of({ loanId: 923, stage: 'DOCUMENTS' }) } },
        { provide: LoansService, useValue: loans },
        { provide: AuthenticationService, useValue: { getCredentials: () => ({ permissions }) } },
        { provide: MatDialog, useValue: {} },
        { provide: MatSnackBar, useValue: {} },
        { provide: TranslateService, useValue: { instant: (k: string) => k } }
      ]
    });
    const component = TestBed.runInInjectionContext(() => new LoanFileComponent());
    component.ngOnInit();
    return component;
  }

  it('reads the papers for a clerk who may read templates', () => {
    const component = open(['READ_TEMPLATE']);
    expect(loans.getLoanScreenReportsData).toHaveBeenCalledTimes(1);
    expect(component.papers()).toEqual([{ id: 61, name: 'अनुसूची–८ (घ)' }]);
  });

  it('neither asks for nor shows the papers without the permission', () => {
    const component = open(['READ_LOAN']);
    expect(loans.getLoanScreenReportsData).not.toHaveBeenCalled();
    expect(component.papers()).toBeNull();
  });
});
