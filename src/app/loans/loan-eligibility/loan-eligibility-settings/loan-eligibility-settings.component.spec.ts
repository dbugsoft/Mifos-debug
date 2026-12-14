/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TranslateModule } from '@ngx-translate/core';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { LoanEligibilitySettingsComponent } from './loan-eligibility-settings.component';

describe('LoanEligibilitySettingsComponent - who may save (fineract-dbug #524)', () => {
  /** A fresh component per permission set, since `canUpdate` is computed once, at construction. */
  function settingsWith(permissions: string[]): LoanEligibilitySettingsComponent {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        LoanEligibilitySettingsComponent,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthenticationService, useValue: { getCredentials: () => ({ permissions }) } }
      ]
    });
    return TestBed.inject(LoanEligibilitySettingsComponent);
  }

  it('is view only with READ_LOANELIGIBILITY alone', () => {
    expect(settingsWith(['READ_LOANELIGIBILITY']).canUpdate).toBe(false);
  });

  it('can save with UPDATE_LOANELIGIBILITY or ALL_FUNCTIONS', () => {
    expect(settingsWith(['UPDATE_LOANELIGIBILITY']).canUpdate).toBe(true);
    expect(settingsWith(['ALL_FUNCTIONS']).canUpdate).toBe(true);
  });
});
