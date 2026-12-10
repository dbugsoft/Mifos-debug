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
  historyRows,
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

  it('adds a note, voids a row with its reason, and reads the demand record of a period and office', () => {
    service.addNote(81, 'Visited the guarantor').subscribe();
    const note = http.expectOne('/nepal/lending/demand/81/notes');
    expect(note.request.method).toBe('POST');
    expect(note.request.body).toEqual({ note: 'Visited the guarantor' });
    note.flush({ loanId: 81 });

    service.voidEvent(81, 7, 'Wrong loan').subscribe();
    const voided = http.expectOne('/nepal/lending/demand/81/events/7/void');
    expect(voided.request.method).toBe('POST');
    expect(voided.request.body).toEqual({ reason: 'Wrong loan' });
    voided.flush({ loanId: 81 });

    let record: any;
    service.register('2026-11-16', '2026-12-15', 3).subscribe((r) => (record = r));
    const get = http.expectOne((r) => r.url === '/nepal/lending/demand/register');
    expect(get.request.params.get('from')).toBe('2026-11-16');
    expect(get.request.params.get('to')).toBe('2026-12-15');
    expect(get.request.params.get('officeId')).toBe('3');
    get.flush({ steps: [{ code: 'REMINDER', label: 'Reminder letter' }], rows: [{ loanId: 81, borrower: 'Sita' }] });
    expect(record.from).toBe('2026-11-16');
    expect(record.rows[0]).toEqual(expect.objectContaining({ borrower: 'Sita', address: null, done: {} }));

    service.register('2026-11-16', '2026-12-15', null).subscribe();
    const all = http.expectOne((r) => r.url === '/nepal/lending/demand/register');
    expect(all.request.params.has('officeId')).toBe(false);
    all.flush({});
  });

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

describe('the history and recovery', () => {
  const event = (e: object) => demandWithNulls({ events: [e as any] }).events[0];

  it('folds each void into the row it voids, which keeps its place, and keeps a void of nothing as it is', () => {
    const step = event({ id: 1, kind: 'STEP', step: 'DEMAND', voided: true });
    const note = event({ id: 2, kind: 'NOTE', note: 'Called' });
    const voidOfStep = event({ id: 3, kind: 'VOID', voidsId: 1, note: 'Wrong loan', userName: 'Hari' });
    const rows = historyRows([
      voidOfStep,
      note,
      step
    ]);
    expect(rows.map((r) => r.event.id)).toEqual([
      2,
      1
    ]);
    expect(rows[1].voidedBy).toBe(voidOfStep);
    expect(rows[0].voidedBy).toBeNull();
    expect(historyRows([event({ id: 9, kind: 'VOID' })]).map((r) => r.event.id)).toEqual([9]);
  });

  it('reads recovery only when the backend gives it, its empty values as null', () => {
    expect(demandWithNulls({}).recovery).toBeNull();
    expect(demandWithNulls({ recovery: { savings: 45000 } as any }).recovery).toEqual({
      savings: 45000,
      shares: null,
      guarantorHeld: null,
      collateral: []
    });
  });
});
