/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { Observable, Subject, of } from 'rxjs';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { ComplianceService } from '../compliance.service';
import { ComplianceAccess, ComplianceToday, TodayItem } from '../compliance.models';
import { COMPLIANCE_PLACES } from '../compliance-places';
import { CompliancePlaceComponent } from './compliance-place.component';

describe('a compliance place the role may not open (fineract-dbug#477)', () => {
  function placeFor(permissions: string[], answer: Observable<ComplianceAccess>): CompliancePlaceComponent {
    const access = signal<ComplianceAccess>({ permissions: [], showMenu: false, holders: null });
    answer.subscribe((a) => access.set(a));
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { data: of({ place: 'REPORTS' }) } },
        { provide: AuthenticationService, useValue: { getCredentials: () => ({ permissions }) } },
        {
          provide: ComplianceService,
          useValue: {
            access,
            loadAccess: () => answer,
            can: (...anyOf: string[]) => anyOf.some((p) => access().permissions.includes(p))
          }
        }
      ]
    });
    return TestBed.runInInjectionContext(() => new CompliancePlaceComponent());
  }

  const ceo: ComplianceAccess = { permissions: ['READ_AMLSUMMARY'], showMenu: true, holders: null };
  const officer: ComplianceAccess = { permissions: ['READ_AMLCOMPLIANCE'], showMenu: true, holders: null };

  it('says it is not open when the role has none of its pages', () => {
    expect(placeFor([], of(ceo)).closed()).toBe(true);
  });

  it('opens as before for a role with its pages', () => {
    const place = placeFor([], of(officer));
    expect(place.closed()).toBe(false);
    expect(place.tabs().length).toBeGreaterThan(0);
  });

  it('does not say "not open" while the access answer is still on its way', () => {
    expect(placeFor([], new Subject<ComplianceAccess>()).closed()).toBe(false);
  });
});

describe("the counts on a place's tabs (#529)", () => {
  const line = (kind: TodayItem['kind'], daysLeft: number | null = null, count: number | null = null): TodayItem => ({
    kind,
    action: 'DO',
    id: null,
    caseId: null,
    reference: null,
    clientId: null,
    name: null,
    accountNo: null,
    office: null,
    amount: null,
    detail: null,
    count,
    dueOn: null,
    daysLeft
  });

  function placeWith(today: Partial<ComplianceToday> | null): CompliancePlaceComponent {
    const answer = today ? ({ items: [], more: 0, ...today } as ComplianceToday) : null;
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivatedRoute, useValue: { data: of({ place: 'SUSPICIONS' }) } },
        { provide: AuthenticationService, useValue: { getCredentials: () => ({ permissions: [] as string[] }) } },
        {
          provide: ComplianceService,
          useValue: {
            access: signal({ permissions: ['READ_AMLCOMPLIANCE'], showMenu: true, holders: null }),
            loadAccess: () => of(null),
            can: () => true,
            todayAnswer: signal(answer),
            reportSteps: signal(null)
          }
        }
      ]
    });
    return TestBed.runInInjectionContext(() => new CompliancePlaceComponent());
  }

  const [
    alerts,
    cases
  ] = COMPLIANCE_PLACES.SUSPICIONS.tabs;
  const [
    riskGrades,
    screening
  ] = COMPLIANCE_PLACES.MEMBERS.tabs;

  it("counts each tab's own lines, so the tabs add up to the menu's count", () => {
    const place = placeWith({ items: [
        line('ALERT'),
        line('CONCERN'),
        line('ALERT'),
        line('CASE')
      ] });
    expect(place.badge(alerts)?.value).toBe(3);
    expect(place.badge(cases)?.value).toBe(1);
  });

  it('counts every member a review line stands for', () => {
    const place = placeWith({ items: [
        line('REVIEWS', null, 4),
        line('EDD_REVIEWS', null, 2),
        line('MATCH')
      ] });
    expect(place.badge(riskGrades)?.value).toBe(6);
    expect(place.badge(screening)?.value).toBe(1);
  });

  it('is red when one is late, amber when one is due within 3 days', () => {
    expect(
      placeWith({ items: [
          line('ALERT', 5),
          line('ALERT', -1)
        ] }).badge(alerts)?.tone
    ).toBe('count bad');
    expect(
      placeWith({ items: [
          line('ALERT', 5),
          line('ALERT', 2)
        ] }).badge(alerts)?.tone
    ).toBe('count warn');
    expect(placeWith({ items: [line('ALERT', 5)] }).badge(alerts)?.tone).toBe('count');
  });

  it('shows no count for an empty tab, without an answer, or while the answer holds part of the list', () => {
    expect(placeWith({ items: [line('ALERT')] }).badge(cases)).toBeNull();
    expect(placeWith(null).badge(alerts)).toBeNull();
    expect(placeWith({ items: [line('ALERT')], more: 12 }).badge(alerts)).toBeNull();
  });
});
