/**
 * The eye button of each search result opens that record's page under /members (fineract-dbug: member pages moved
 * from /clients to /members, and these links were left pointing at a route that no longer exists).
 */
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { SearchPageComponent } from './search-page.component';
import { SearchData } from '../search.model';

const row = (entityType: string, subEntityType = 'depositAccountType.invalid'): SearchData =>
  ({ entityType, entityId: 7, parentId: 3, subEntityType }) as unknown as SearchData;

describe('SearchPageComponent', () => {
  let component: SearchPageComponent;
  let navigate: jest.Mock;

  beforeEach(() => {
    navigate = jest.fn();
    TestBed.configureTestingModule({
      imports: [
        SearchPageComponent,
        NoopAnimationsModule,
        TranslateModule.forRoot()
      ],
      providers: [
        { provide: ActivatedRoute, useValue: { data: of({ searchResults: [] }) } },
        { provide: Router, useValue: { navigate } }
      ]
    });
    component = TestBed.createComponent(SearchPageComponent).componentInstance;
  });

  it.each([
    [
      'CLIENT',
      undefined,
      [
        'members',
        7,
        'general'
      ]
    ],
    [
      'CLIENTIDENTIFIER',
      undefined,
      [
        'members',
        3,
        'general'
      ]
    ],
    [
      'LOAN',
      undefined,
      [
        'members',
        3,
        'loans-accounts',
        7,
        'general'
      ]
    ],
    [
      'SHARE',
      undefined,
      [
        'members',
        3,
        'shares-accounts',
        7
      ]
    ],
    [
      'SAVING',
      'depositAccountType.savingsDeposit',
      [
        'members',
        3,
        'savings-accounts',
        7,
        'transactions'
      ]
    ],
    [
      'SAVING',
      'depositAccountType.fixedDeposit',
      [
        'members',
        3,
        'fixed-deposits-accounts',
        7,
        'transactions'
      ]
    ],
    [
      'SAVING',
      'depositAccountType.recurringDeposit',
      [
        'members',
        3,
        'recurring-deposits-accounts',
        7,
        'transactions'
      ]
    ],
    [
      'GROUP',
      undefined,
      [
        'groups',
        7
      ]
    ],
    [
      'CENTER',
      undefined,
      [
        'centers',
        7
      ]
    ]
  ])('opens a %s %s result at its page', (type, sub, path) => {
    component.navigate(row(type as string, sub as string));
    expect(navigate).toHaveBeenCalledWith(path);
  });
});
