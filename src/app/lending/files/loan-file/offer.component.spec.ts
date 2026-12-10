/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { SettingsService } from 'app/settings/settings.service';
import { Subject, of, throwError } from 'rxjs';
import { LoanOfferComponent } from './offer.component';
import { OfferService } from './offer.service';

describe('LoanOfferComponent letter figures', () => {
  const langChange = new Subject<{ lang: string }>();

  function create(offers: object = {}): LoanOfferComponent {
    TestBed.configureTestingModule({
      providers: [
        { provide: OfferService, useValue: offers },
        { provide: ElementRef, useValue: new ElementRef(document.createElement('div')) },
        { provide: TranslateService, useValue: { currentLang: 'en-US', onLangChange: langChange } },
        {
          provide: SettingsService,
          useValue: { businessDate: new Date(2026, 11, 5, 15, 30), businessDateConfig: 'true' }
        }
      ]
    });
    return TestBed.runInInjectionContext(() => new LoanOfferComponent());
  }

  const loan = (dues: number[]) => ({
    repaymentSchedule: { periods: [
        {},
        ...dues.map((totalDueForPeriod, i) => ({ period: i + 1, totalDueForPeriod }))
      ] }
  });

  it('gives one instalment only when all but the last are the same', () => {
    const c = create();
    c.src.set({
      loan: loan([
        100,
        100,
        90
      ])
    } as any);
    expect(c.instalment()).toBe(100);
    c.src.set({
      loan: loan([
        120,
        110,
        100
      ])
    } as any);
    expect(c.instalment()).toBeNull();
  });

  it('reads the offer again after a refusal', () => {
    const get = jest.fn(() => of({ state: 'ACCEPTED' }));
    const c = create({ get, decline: () => throwError(() => new Error('offer.state')) });
    Object.defineProperty(c, 'loanId', { value: () => 1 });
    c.view.set({ state: 'ISSUED' } as any);
    c.mode.set('decline');
    c.declineForm.setValue({ reason: 'x' });
    c.decline();
    expect(c.view()?.state).toBe('ACCEPTED');
    expect(c.mode()).toBeNull();
    expect(c.busy()).toBe(false);
  });

  it('offers the business date as the signed date, as the server checks it', () => {
    const c = create();
    expect(c.today).toEqual(new Date(2026, 11, 5));
    expect(c.acceptForm.value.date).toEqual(new Date(2026, 11, 5));
  });

  it('writes the address in Nepali as soon as the language is switched on the page', () => {
    const c = create();
    c.src.set({
      address: [
        {
          addressType: 'PERMANENT',
          tole: 'Ward 5',
          wardNo: 5,
          localLevelNameEn: 'Badhaiyatal Rural Municipality',
          localLevelNameNp: 'बढैयाताल गाउँपालिका',
          districtNameEn: 'Bardiya',
          districtNameNp: 'बर्दिया'
        }
      ]
    } as any);
    expect(c.address()).toBe('Ward 5, Badhaiyatal Rural Municipality-5, Bardiya');
    TestBed.runInInjectionContext(() => langChange.next({ lang: 'ne-NE' }));
    expect(c.address()).toBe('Ward 5, बढैयाताल गाउँपालिका-5, बर्दिया');
  });

  it('names the level that approved, not one that refused or was voided', () => {
    const c = create();
    const d = (levelLabel: string, outcome: string, voidedAt: string | null = null) => ({
      level: levelLabel,
      levelLabel,
      outcome,
      voidedAt
    });
    c.src.set({
      approval: { decisions: [
          d('Manager', 'REFUSE'),
          d('Committee', 'APPROVE', 'x'),
          d('Board', 'APPROVE')
        ] }
    } as any);
    expect(c.approvedBy()).toBe('Board');
  });
});
