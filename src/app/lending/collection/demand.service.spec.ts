/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SILENT_ERRORS } from 'app/core/http/error-handler.interceptor';
import {
  DemandPage,
  DemandService,
  NOT_ACTIVE,
  allCountAfter,
  demandWithNulls,
  errorCode,
  needsAction,
  rowWithNulls,
  takesNewRows
} from './demand.service';

describe('DemandService', () => {
  let service: DemandService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ] });
    service = TestBed.inject(DemandService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks for one step, an officer and a search only when chosen', () => {
    service.list({ offset: 0, limit: 25 }).subscribe();
    const all = http.expectOne((r) => r.url === '/nepal/lending/demand');
    expect(all.request.params.keys().sort()).toEqual([
      'limit',
      'offset'
    ]);
    all.flush({});

    service.list({ step: 'FINAL', officer: 'me', officeId: 2, search: ' Sita ', offset: 25, limit: 25 }).subscribe();
    const one = http.expectOne((r) => r.url === '/nepal/lending/demand');
    expect(one.request.params.get('step')).toBe('FINAL');
    expect(one.request.params.get('officer')).toBe('me');
    expect(one.request.params.get('officeId')).toBe('2');
    expect(one.request.params.get('search')).toBe('Sita');
    one.flush({});
  });

  it('keeps the counts in the policy order and reads an empty answer as an empty list', () => {
    let page: unknown;
    service.list({ offset: 0, limit: 25 }).subscribe((p) => (page = p));
    http.expectOne((r) => r.url === '/nepal/lending/demand').flush({ counts: { BEFORE_DUE: 2, FINAL: 1 }, total: 3 });
    expect(page).toEqual({ counts: { BEFORE_DUE: 2, FINAL: 1 }, total: 3, rows: [] });
    expect(Object.keys((page as { counts: object }).counts)).toEqual([
      'BEFORE_DUE',
      'FINAL'
    ]);
  });

  it('reads one loan silently, so the tab can say "not found" itself', () => {
    service.get(81).subscribe({ error: () => undefined });
    const req = http.expectOne('/nepal/lending/demand/81');
    expect(req.request.context.get(SILENT_ERRORS)).toBe(true);
    req.flush({}, { status: 404, statusText: 'Not Found' });
  });

  it('records a step and a promise with the bodies the backend expects', () => {
    service
      .recordStep(81, { step: 'DEMAND', doneOn: '2026-12-07', channel: 'BY_HAND', reference: null, note: null })
      .subscribe();
    const step = http.expectOne('/nepal/lending/demand/81/steps');
    expect(step.request.method).toBe('POST');
    expect(step.request.body).toEqual({
      step: 'DEMAND',
      doneOn: '2026-12-07',
      channel: 'BY_HAND',
      reference: null,
      note: null
    });
    step.flush({ loanId: 81 });

    service.recordPromise(81, { date: '2026-12-14', amount: 14120 }).subscribe();
    const promise = http.expectOne('/nepal/lending/demand/81/promises');
    expect(promise.request.body).toEqual({ date: '2026-12-14', amount: 14120 });
    promise.flush({ loanId: 81 });
  });

  it("takes the steps' words and colours from the policy, and none when it cannot be read", () => {
    let steps: unknown;
    service.steps().subscribe((s) => (steps = s));
    http.expectOne('/nepal/lending/policy').flush({
      policy: { demand: { steps: [{ code: 'FINAL', label: 'Final notice', fromDays: 30, colour: 'YELLOW' }] } }
    });
    expect(steps).toEqual([{ code: 'FINAL', label: 'Final notice', fromDays: 30, colour: 'YELLOW', doneOn: null }]);

    service.steps().subscribe((s) => (steps = s));
    http.expectOne('/nepal/lending/policy').flush({ policy: {} });
    expect(steps).toEqual([]);
  });
});

describe('demand answers', () => {
  it('reads left-out fields as null, so a loan before its due date has no step, promise or overdue date', () => {
    const row = rowWithNulls({ loanId: 7, clientName: 'Ram', nextDueDate: '2026-12-10' });
    expect(row.stepDue).toBeNull();
    expect(row.overdueSince).toBeNull();
    expect(row.promise).toBeNull();
    expect(row.daysOverdue).toBe(0);
    expect(row.stepDueDone).toBe(false);
    const d = demandWithNulls({ loanId: 7, events: [{ id: 1, kind: 'NOTE' } as never] });
    expect(d.steps).toEqual([]);
    expect(d.events[0].voided).toBe(false);
    expect(d.events[0].step).toBeNull();
  });

  it('makes a row stand out only while its step due now is not done', () => {
    expect(needsAction(rowWithNulls({ stepDue: 'FINAL', stepDueDone: false }))).toBe(true);
    expect(needsAction(rowWithNulls({ stepDue: 'FINAL', stepDueDone: true }))).toBe(false);
    expect(needsAction(rowWithNulls({}))).toBe(false);
  });

  it("finds the backend's code in a refusal", () => {
    const refused = new HttpErrorResponse({
      status: 403,
      error: { errors: [{ userMessageGlobalisationCode: NOT_ACTIVE }] }
    });
    expect(errorCode(refused)).toBe(NOT_ACTIVE);
    expect(errorCode(new Error('x'))).toBeUndefined();
  });
});

describe('the demand rules', () => {
  it('takes new steps and promises only on an active loan, and leaves an unknown status to the backend', () => {
    expect(takesNewRows(300)).toBe(true);
    expect(takesNewRows(null)).toBe(true);
    expect(takesNewRows(undefined)).toBe(true);
    [
      200,
      303,
      304,
      600,
      601,
      602,
      700
    ].forEach((status) => expect(takesNewRows(status)).toBe(false));
  });

  it('counts "All" by the list total, which holds loans with no step due yet, and keeps it while a step is chosen', () => {
    const page: DemandPage = { counts: { MISSED: 2, FINAL: 1 }, total: 5, rows: [] };
    expect(allCountAfter('', page, 0)).toBe(5);
    expect(allCountAfter('FINAL', { ...page, total: 1 }, 5)).toBe(5);
  });
});
