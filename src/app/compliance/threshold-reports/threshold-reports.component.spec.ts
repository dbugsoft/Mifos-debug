/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslateModule } from '@ngx-translate/core';
import { Subject, of } from 'rxjs';
import { ComplianceService } from '../compliance.service';
import { ThresholdReportsComponent } from './threshold-reports.component';
import { TtrDetailAction, TtrDetailDialogComponent } from './ttr-detail-dialog.component';

describe('ThresholdReportsComponent: opening a transaction (#520)', () => {
  const item: any = { id: 7, name: 'Roshan Gurung', status: 'HISTORICAL' };
  let detailAnswer: TtrDetailAction | undefined;
  let compliance: any;
  let component: ThresholdReportsComponent;

  beforeEach(() => {
    detailAnswer = undefined;
    compliance = {
      ttrItem: jest.fn((): any => of({ item, movements: [] })),
      decideTtr: jest.fn(() => of({})),
      ttrItems: jest.fn(() => of([])),
      goamlReports: jest.fn(() => of([])),
      loadReportSteps: jest.fn(() => of(null)),
      loadToday: jest.fn(() => of(null)),
      can: () => true,
      reportSteps: (): any => null
    };
    const dialog = {
      // the details dialog answers what the test says; the reason box (Exempt) answers with a reason
      open: jest.fn((cmp: unknown): any => ({
        afterClosed: () => of(cmp === TtrDetailDialogComponent ? detailAnswer : { reason: 'not a cash business' })
      }))
    };
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: ComplianceService, useValue: compliance },
        { provide: MatDialog, useValue: dialog },
        { provide: MatSnackBar, useValue: { open: jest.fn() } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: (): any => null } } } }
      ]
    });
    // built without its template: only the click handling is under test
    component = TestBed.runInInjectionContext(() => new ThresholdReportsComponent());
  });

  it('files an item late when the dialog answers "report", and reloads the list', () => {
    detailAnswer = 'report';
    component.open(item);
    expect(compliance.decideTtr).toHaveBeenCalledWith(7, 'report');
    expect(compliance.ttrItems).toHaveBeenCalled();
  });

  it('exempts with the reason typed in the second box when the dialog answers "exempt"', () => {
    detailAnswer = 'exempt';
    component.open(item);
    expect(compliance.decideTtr).toHaveBeenCalledWith(7, 'exempt', 'not a cash business');
  });

  it('reopens when the dialog answers "reopen"', () => {
    detailAnswer = 'reopen';
    component.open(item);
    expect(compliance.decideTtr).toHaveBeenCalledWith(7, 'reopen');
  });

  it('changes nothing when the dialog is closed without a choice', () => {
    component.open(item);
    expect(compliance.decideTtr).not.toHaveBeenCalled();
    expect(compliance.ttrItems).not.toHaveBeenCalled();
  });

  it('loads and opens only once for a double-click, and again after the dialog is closed', () => {
    const loading = new Subject<any>();
    compliance.ttrItem.mockReturnValueOnce(loading);
    component.open(item);
    component.open(item);
    expect(compliance.ttrItem).toHaveBeenCalledTimes(1);
    loading.next({ item, movements: [] });
    loading.complete();
    component.open(item);
    expect(compliance.ttrItem).toHaveBeenCalledTimes(2);
  });
});

describe('ThresholdReportsComponent: each tab asks for its own status (#528)', () => {
  function screenOpenedWith(status: string | null) {
    const compliance: any = {
      ttrItems: jest.fn(() => of([])),
      goamlReports: jest.fn(() => of([])),
      loadAccess: jest.fn(() => of({})),
      can: () => true,
      reportSteps: (): any => null
    };
    TestBed.configureTestingModule({
      imports: [TranslateModule.forRoot()],
      providers: [
        { provide: ComplianceService, useValue: compliance },
        { provide: MatDialog, useValue: { open: jest.fn() } },
        { provide: MatSnackBar, useValue: { open: jest.fn() } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: (): any => status } } } }
      ]
    });
    const component = TestBed.runInInjectionContext(() => new ThresholdReportsComponent());
    component.ngOnInit();
    return compliance.ttrItems as jest.Mock;
  }

  it('To report asks for NEW only, not In a report as well', () => {
    expect(screenOpenedWith(null)).toHaveBeenCalledWith('NEW');
  });

  it('opens the In a report tab from ?status=IN_REPORT and asks for IN_REPORT', () => {
    expect(screenOpenedWith('IN_REPORT')).toHaveBeenCalledWith('IN_REPORT');
  });
});
