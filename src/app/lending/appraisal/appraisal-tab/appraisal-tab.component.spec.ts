/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { Observable, of, throwError } from 'rxjs';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { SettingsService } from 'app/settings/settings.service';
import { LoanFileService } from '../../files/loan-file.service';
import { LendingPolicyService } from '../../policy/lending-policy.service';
import { Appraisal, AppraisalService, Valuation, withNulls } from '../appraisal.service';
import { AppraisalTabComponent } from './appraisal-tab.component';

describe('AppraisalTabComponent: a refused save or removal (fineract-dbug#436 QA)', () => {
  const reason = 'A property on hold cannot be removed; release it first.';
  const refusal = () =>
    throwError(() => new HttpErrorResponse({ status: 403, error: { errors: [{ defaultUserMessage: reason }] } }));

  function create(appraisals: Partial<Record<keyof AppraisalService, jest.Mock>>) {
    const appraisal = withNulls({ loanId: 81, editable: true, valuations: [{ id: 5 } as Valuation] });
    TestBed.configureTestingModule({
      imports: [
        AppraisalTabComponent,
        TranslateModule.forRoot()
      ],
      providers: [
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ loanId: '81' }) } } },
        { provide: AppraisalService, useValue: { get: jest.fn(() => of(appraisal)), ...appraisals } },
        { provide: LoanFileService, useValue: { get: jest.fn(() => of(null)), bsDate: (d: string) => d } },
        { provide: LendingPolicyService, useValue: { get: jest.fn(() => of({ policy: {} })) } },
        {
          provide: MatDialog,
          useValue: { open: () => ({ afterClosed: () => of({ data: { value: { reason: 'Wrong plot' } } }) }) }
        },
        { provide: SettingsService, useValue: { businessDate: new Date(2026, 11, 5), businessDateConfig: 'true' } },
        { provide: AuthenticationService, useValue: { getCredentials: () => ({ permissions: ['ALL_FUNCTIONS'] }) } }
      ]
    });
    TestBed.overrideComponent(AppraisalTabComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(AppraisalTabComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('shows the reason a removal was refused in the Valuations card, not in the page alert', () => {
    const tab = create({ removeValuation: jest.fn(refusal) });
    tab.removeValuation(tab.appraisal().valuations[0]);
    expect(tab.refused()).toEqual({ at: 'valuations', text: reason });
    expect(tab.busy()).toBe(false);
  });

  it('shows the reason a save was refused under Save, and clears it on the next try', () => {
    const save = jest.fn((): Observable<Appraisal> => refusal());
    const tab = create({ save });
    tab.save();
    expect(tab.refused()).toEqual({ at: 'answers', text: reason });

    save.mockReturnValue(of(tab.appraisal()));
    tab.save();
    expect(tab.refused()).toBeNull();
  });
});
