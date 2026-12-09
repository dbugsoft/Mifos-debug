/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { GoamlReport } from '../compliance.models';
import { GoamlGapsComponent } from './goaml-gaps.component';

describe('GoamlGapsComponent', () => {
  it('writes the problems and warnings again when the language is switched, without a reload', () => {
    TestBed.configureTestingModule({
      imports: [
        GoamlGapsComponent,
        TranslateModule.forRoot()
      ],
      providers: [provideRouter([])]
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en-US', { compliance: { gap: { 'member.dob': 'No date of birth for {{a0}}.' } } });
    translate.setTranslation('ne-NE', { compliance: { gap: { 'member.dob': '{{a0}} को जन्म मिति छैन।' } } });
    translate.use('en-US');

    const gap = {
      code: 'member.dob',
      message: 'dob missing',
      arguments: ['Test Member'],
      fix: 'MEMBER' as const,
      clientId: 8
    };
    const fixture = TestBed.createComponent(GoamlGapsComponent);
    fixture.componentRef.setInput('report', { problemDetails: [gap], warningDetails: [gap] } as unknown as GoamlReport);
    fixture.detectChanges();
    const c = fixture.componentInstance;
    expect(c.problems()[0].text).toBe('No date of birth for Test Member.');

    translate.use('ne-NE');
    expect(c.problems()[0].text).toBe('Test Member को जन्म मिति छैन।');
    expect(c.warnings()[0].text).toBe('Test Member को जन्म मिति छैन।');
  });
});
