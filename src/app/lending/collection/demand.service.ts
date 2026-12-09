/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpClient, HttpContext, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { SILENT_ERRORS } from 'app/core/http/error-handler.interceptor';

export type LetterColour = 'WHITE' | 'YELLOW' | 'RED';
export type PromiseState = 'OPEN' | 'KEPT' | 'MISSED';
export type EventKind = 'STEP' | 'PROMISE' | 'NOTE' | 'VOID';
export type Channel = 'CALL' | 'SMS' | 'BY_HAND' | 'POST' | 'OTHER';

/** How a step can be done, in the backend's order. */
export const CHANNELS: Channel[] = [
  'CALL',
  'SMS',
  'BY_HAND',
  'POST',
  'OTHER'
];

/** The backend's refusal of a new row on a loan that is closed, written off or not yet paid out. */
export const NOT_ACTIVE = 'error.msg.lending.demand.loan.not.active';

/** A step of the policy's demand section: its code, words, from which day overdue it is due, and its letter colour. */
export interface DemandStep {
  code: string;
  label: string;
  fromDays: number | null;
  colour: LetterColour | null;
  /** On one loan's demand only: the day it was done in this spell, or null. */
  doneOn: string | null;
}

export interface DemandPromise {
  date: string;
  amount: number;
  state: PromiseState;
}

/** One overdue loan (fineract-dbug docs/lending.md, "Collection"). */
export interface DemandRow {
  loanId: number;
  accountNo: string;
  clientId: number;
  clientName: string;
  mobileNo: string | null;
  officeName: string;
  officerName: string | null;
  outstanding: number;
  overdueAmount: number;
  overdueSince: string | null;
  nextDueDate: string | null;
  daysOverdue: number;
  /** The step due now; null when none has started yet. */
  stepDue: string | null;
  stepDueDone: boolean;
  lastStep: { code: string; doneOn: string } | null;
  promise: DemandPromise | null;
}

export interface DemandPage {
  /** Every step of the policy, in its order, with how many loans have it due now. */
  counts: Record<string, number>;
  total: number;
  rows: DemandRow[];
}

export interface DemandQuery {
  step?: string;
  officer?: string;
  officeId?: number | null;
  search?: string;
  offset: number;
  limit: number;
}

/** One row of a loan's demand history; voided ones are kept and marked. */
export interface DemandEvent {
  id: number;
  kind: EventKind;
  step: string | null;
  doneOn: string | null;
  channel: Channel | null;
  reference: string | null;
  note: string | null;
  promiseDate: string | null;
  promiseAmount: number | null;
  voided: boolean;
  userName: string | null;
  at: string | null;
}

/** One loan's demand: its row, the policy's steps as done or not in this spell, and the history, newest first. */
export interface Demand extends DemandRow {
  steps: DemandStep[];
  events: DemandEvent[];
}

export interface StepInput {
  step: string;
  /** AD, yyyy-MM-dd; not in the future. */
  doneOn: string;
  channel: Channel;
  reference: string | null;
  note: string | null;
}

export interface PromiseInput {
  /** AD, yyyy-MM-dd; today or later. */
  date: string;
  amount: number;
}

/** The backend's message code of a refusal, if it gave one. */
export function errorCode(e: unknown): string | undefined {
  return e instanceof HttpErrorResponse ? e.error?.errors?.[0]?.userMessageGlobalisationCode : undefined;
}

/** The Collection list and one loan's demand (fineract-dbug #328, ADR-0068). Every write answers the loan's demand. */
@Injectable({ providedIn: 'root' })
export class DemandService {
  private http = inject(HttpClient);

  list(query: DemandQuery): Observable<DemandPage> {
    let params = new HttpParams().set('offset', query.offset).set('limit', query.limit);
    if (query.step) {
      params = params.set('step', query.step);
    }
    if (query.officer) {
      params = params.set('officer', query.officer);
    }
    if (query.officeId != null) {
      params = params.set('officeId', query.officeId);
    }
    if (query.search?.trim()) {
      params = params.set('search', query.search.trim());
    }
    return this.http.get<Partial<DemandPage>>('/nepal/lending/demand', { params }).pipe(
      map((page) => ({
        counts: page.counts ?? {},
        total: page.total ?? 0,
        rows: (page.rows ?? []).map(rowWithNulls)
      }))
    );
  }

  /** Silent: the tab says "not found" itself for a loan outside the user's offices. */
  get(loanId: number | string): Observable<Demand> {
    const context = new HttpContext().set(SILENT_ERRORS, true);
    return this.http.get<Partial<Demand>>(`/nepal/lending/demand/${loanId}`, { context }).pipe(map(demandWithNulls));
  }

  recordStep(loanId: number, body: StepInput): Observable<Demand> {
    return this.http.post<Partial<Demand>>(`/nepal/lending/demand/${loanId}/steps`, body).pipe(map(demandWithNulls));
  }

  recordPromise(loanId: number, body: PromiseInput): Observable<Demand> {
    return this.http.post<Partial<Demand>>(`/nepal/lending/demand/${loanId}/promises`, body).pipe(map(demandWithNulls));
  }

  /**
   * The steps of the policy in force, for the list's words and letter colours (its rows carry only codes). Silent and
   * empty when it cannot be read: the list then shows the codes' own words and no colours.
   */
  steps(): Observable<DemandStep[]> {
    const context = new HttpContext().set(SILENT_ERRORS, true);
    return this.http
      .get<{ policy?: { demand?: { steps?: Partial<DemandStep>[] } } }>('/nepal/lending/policy', { context })
      .pipe(map((v) => (v.policy?.demand?.steps ?? []).map(stepWithNulls)));
  }
}

function stepWithNulls(s: Partial<DemandStep>): DemandStep {
  return {
    code: s.code,
    label: s.label ?? s.code,
    fromDays: s.fromDays ?? null,
    colour: s.colour ?? null,
    doneOn: s.doneOn ?? null
  };
}

/** The backend leaves empty values out of its answer: read a missing field as null. */
export function rowWithNulls(r: Partial<DemandRow>): DemandRow {
  return {
    loanId: r.loanId,
    accountNo: r.accountNo ?? '',
    clientId: r.clientId,
    clientName: r.clientName ?? '',
    mobileNo: r.mobileNo ?? null,
    officeName: r.officeName ?? '',
    officerName: r.officerName ?? null,
    outstanding: r.outstanding ?? 0,
    overdueAmount: r.overdueAmount ?? 0,
    overdueSince: r.overdueSince ?? null,
    nextDueDate: r.nextDueDate ?? null,
    daysOverdue: r.daysOverdue ?? 0,
    stepDue: r.stepDue ?? null,
    stepDueDone: r.stepDueDone ?? false,
    lastStep: r.lastStep ?? null,
    promise: r.promise ?? null
  };
}

export function demandWithNulls(d: Partial<Demand>): Demand {
  return {
    ...rowWithNulls(d),
    steps: (d.steps ?? []).map(stepWithNulls),
    events: (d.events ?? []).map((e) => ({
      id: e.id,
      kind: e.kind,
      step: e.step ?? null,
      doneOn: e.doneOn ?? null,
      channel: e.channel ?? null,
      reference: e.reference ?? null,
      note: e.note ?? null,
      promiseDate: e.promiseDate ?? null,
      promiseAmount: e.promiseAmount ?? null,
      voided: e.voided ?? false,
      userName: e.userName ?? null,
      at: e.at ?? null
    }))
  };
}

/**
 * A step's words: the language file's, by its code, for the sample's steps; else the policy's own label (a step the
 * cooperative added); else the code.
 */
export function stepLabel(
  translate: { instant(key: string): string },
  code: string | null,
  steps: DemandStep[]
): string {
  if (!code) {
    return '';
  }
  const key = `lending.demand.step.${code}`;
  const words = translate.instant(key);
  return words !== key ? words : (steps.find((s) => s.code === code)?.label ?? code);
}

/** Fineract's status of an active (paid out, not closed) loan: the only one the backend takes new demand rows on. */
const ACTIVE = 300;

/** Whether a loan takes new steps and promises; an unknown status leaves the decision to the backend. */
export function takesNewRows(status: number | null | undefined): boolean {
  return status == null || status === ACTIVE;
}

/**
 * The "All" count after a list answer: its total while every step is shown, else the count kept from before. Not the
 * step counts added up: a loan with no step due yet is in the total but in no count.
 */
export function allCountAfter(step: string, page: DemandPage, before: number): number {
  return step ? before : page.total;
}

/** A row whose step due now has not been done yet: the list makes it stand out. */
export function needsAction(row: DemandRow): boolean {
  return !!row.stepDue && !row.stepDueDone;
}
