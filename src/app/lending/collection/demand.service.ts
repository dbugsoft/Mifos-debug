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
  /** On a VOID row: the row it voids. */
  voidsId: number | null;
  voided: boolean;
  userName: string | null;
  at: string | null;
}

/** What is on record to recover from, read from Fineract; given only while the Recovery step is due. */
export interface Recovery {
  /** The member's active savings and deposit accounts. */
  savings: number | null;
  shares: number | null;
  /** Guarantee money Fineract still holds for the loan, the member's own pledge included. */
  guarantorHeld: number | null;
  /** `kind` is an eligibility collateral code: DEPOSIT, LAND_CITY, LAND_ELSEWHERE, GOLD_SILVER, OTHER. */
  collateral: { kind: string; value: number | null }[];
}

/** One loan's demand: its row, the policy's steps as done or not in this spell, and the history, newest first. */
export interface Demand extends DemandRow {
  steps: DemandStep[];
  events: DemandEvent[];
  recovery: Recovery | null;
}

/** A history row as the tab shows it: a VOID row is folded into the row it voids. */
export interface HistoryRow {
  event: DemandEvent;
  /** The VOID row that voided this one: who, when and why. */
  voidedBy: DemandEvent | null;
}

/** One loan of the demand record: the steps done on it in the period, by step code. */
export interface RegisterRow {
  loanId: number;
  accountNo: string;
  clientId: number;
  memberNo: string;
  borrower: string;
  address: string | null;
  addressNp: string | null;
  takenOn: string | null;
  purpose: string | null;
  outstanding: number;
  overdueSince: string | null;
  done: Record<string, string>;
}

/** The demand record of a period (fineract-dbug docs/lending.md, "The demand record"). */
export interface DemandRegister {
  from: string;
  to: string;
  steps: { code: string; label: string }[];
  rows: RegisterRow[];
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

  addNote(loanId: number, note: string): Observable<Demand> {
    return this.http
      .post<Partial<Demand>>(`/nepal/lending/demand/${loanId}/notes`, { note })
      .pipe(map(demandWithNulls));
  }

  /** The row stays, marked as voided; a void cannot be voided. */
  voidEvent(loanId: number, eventId: number, reason: string): Observable<Demand> {
    return this.http
      .post<Partial<Demand>>(`/nepal/lending/demand/${loanId}/events/${eventId}/void`, { reason })
      .pipe(map(demandWithNulls));
  }

  /** The demand record of a period (AD, yyyy-MM-dd), for one office and its children or all the user's offices. */
  register(from: string, to: string, officeId: number | null): Observable<DemandRegister> {
    let params = new HttpParams().set('from', from).set('to', to);
    if (officeId != null) {
      params = params.set('officeId', officeId);
    }
    return this.http.get<Partial<DemandRegister>>('/nepal/lending/demand/register', { params }).pipe(
      map((r) => ({
        from: r.from ?? from,
        to: r.to ?? to,
        steps: r.steps ?? [],
        rows: (r.rows ?? []).map((row) => ({
          loanId: row.loanId,
          accountNo: row.accountNo ?? '',
          clientId: row.clientId,
          memberNo: row.memberNo ?? '',
          borrower: row.borrower ?? '',
          address: row.address ?? null,
          addressNp: row.addressNp ?? null,
          takenOn: row.takenOn ?? null,
          purpose: row.purpose ?? null,
          outstanding: row.outstanding ?? 0,
          overdueSince: row.overdueSince ?? null,
          done: row.done ?? {}
        }))
      }))
    );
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
      voidsId: e.voidsId ?? null,
      voided: e.voided ?? false,
      userName: e.userName ?? null,
      at: e.at ?? null
    })),
    recovery: d.recovery
      ? {
          savings: d.recovery.savings ?? null,
          shares: d.recovery.shares ?? null,
          guarantorHeld: d.recovery.guarantorHeld ?? null,
          collateral: d.recovery.collateral ?? []
        }
      : null
  };
}

/** The history as the tab shows it, newest first: each VOID row folded into the row it voids, which keeps its place. */
export function historyRows(events: DemandEvent[]): HistoryRow[] {
  const voids = new Map(
    events
      .filter((e) => e.kind === 'VOID' && e.voidsId != null)
      .map((e) => [
        e.voidsId,
        e
      ])
  );
  return events
    .filter((e) => e.kind !== 'VOID' || e.voidsId == null)
    .map((event) => ({ event, voidedBy: voids.get(event.id) ?? null }));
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
