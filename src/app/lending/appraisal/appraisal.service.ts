/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import moment from 'moment';
import { Observable, map } from 'rxjs';
import { SILENT_ERRORS } from 'app/core/http/error-handler.interceptor';
import { FileHistoryEntry } from '../files/loan-file.service';
import { PolicyView } from '../policy/lending-policy.service';
import { Valuer } from '../valuers/valuers.service';

export type Answer = 'GOOD' | 'OK' | 'WEAK';
export const ANSWERS: Answer[] = [
  'GOOD',
  'OK',
  'WEAK'
];

export interface AppraisalLine {
  code: string;
  label: string;
}

/** One of the 5Cs: the points a line earns for each answer, and its lines. */
export interface AppraisalArea {
  code: string;
  label: string;
  good: number;
  ok: number;
  weak: number;
  lines: AppraisalLine[];
}

export interface ScoreBand {
  from: number;
  /** Null: a band that lends nothing. */
  lendPercentOfCost: number | null;
  needsLand: boolean;
}

export interface AppraisalResult {
  score: number;
  areas: Record<string, number>;
  unanswered: string[];
  band: ScoreBand | null;
  maxLoan: number | null;
  problems: string[];
}

export interface Valuation {
  id: number;
  ownerName: string | null;
  district: string | null;
  municipality: string | null;
  ward: string | null;
  plotNo: string | null;
  area: string | null;
  description: string | null;
  landValue: number | null;
  houseValue: number | null;
  tenancyValue: number | null;
  netValue: number | null;
  recommended: number | null;
  valuer: Valuer | null;
  valuedOn: string | null;
  /** What the policy asks for at the loan's amount: hold (रोक्का) up to its limit, mortgage (धितो बन्धक) above. */
  holdExpected: HoldKind | null;
  /** The hold or mortgage as recorded after approval; null until then. */
  holdKind: HoldKind | null;
  holdReference: string | null;
  heldOn: string | null;
  /** The day the land office released it (फुकुवा); null while held. */
  releasedOn: string | null;
  /** The insurance in force; a renewal replaces all three. */
  insurer: string | null;
  insurancePolicyNo: string | null;
  insuranceExpiresOn: string | null;
}

export type HoldKind = 'HOLD' | 'MORTGAGE';

export interface HoldInput {
  kind: HoldKind;
  reference: string;
  /** AD, yyyy-MM-dd; not in the future, not before the approval. */
  heldOn: string;
}

export interface ReleaseInput {
  releasedOn: string;
  note: string | null;
}

export interface InsuranceInput {
  insurer: string;
  policyNo: string;
  /** AD, yyyy-MM-dd; after today. */
  expiresOn: string;
}

/** Fineract's loan statuses for each step (fineract-dbug docs/lending.md, "Hold, mortgage and insurance"). */
const MAY_HOLD = [
  200,
  300,
  303,
  304
];
const MAY_RELEASE = [
  100,
  400,
  500,
  600,
  700
];
const MAY_INSURE = [
  100,
  200,
  300,
  303,
  304
];

/** What can be done to one valuation's security now, by the loan's Fineract status (null when unknown). */
export function securityActions(
  v: Valuation,
  status: number | null
): { hold: boolean; release: boolean; insure: boolean } {
  const known = status != null;
  const held = !!v.holdKind && !v.releasedOn;
  return {
    hold: !v.holdKind && !v.releasedOn && (!known || MAY_HOLD.includes(status)),
    release: held && (!known || MAY_RELEASE.includes(status)),
    insure: !known || MAY_INSURE.includes(status)
  };
}

/**
 * The hold, mortgage and insurance card shows after approval, and also after an undone approval (status 100 again,
 * `editable` true) while any property was ever held or insured: a release is then allowed, and a released property or
 * its insurance stays in view instead of only in the history.
 */
export function securitiesShown(a: Appraisal): boolean {
  return a.valuations.length > 0 && (!a.editable || a.valuations.some((v) => !!v.holdKind || !!v.insurancePolicyNo));
}

/**
 * "Today" as the backend counts it: the business date (`SettingsService.businessDate`), or the computer's date when
 * none is stored (an invalid date then).
 */
export function businessToday(businessDate: Date | null | undefined): moment.Moment {
  const day = moment(businessDate);
  return (businessDate && day.isValid() ? day : moment()).startOf('day');
}

/** Insurance that expires today or before has expired, as the payout check counts it. */
export function insuranceExpired(v: Valuation, today: string): boolean {
  return !!v.insuranceExpiresOn && v.insuranceExpiresOn <= today;
}

/** What is sent to add or correct a valuation. */
export interface ValuationInput {
  ownerName: string;
  district: string | null;
  municipality: string | null;
  ward: string | null;
  plotNo: string | null;
  area: string | null;
  description: string | null;
  landValue: number;
  houseValue: number | null;
  tenancyValue: number | null;
  valuerId: number;
  /** AD, yyyy-MM-dd. */
  valuedOn: string;
}

/** A loan's appraisal and valuations (fineract-dbug docs/lending.md, "Appraisal and valuation"). */
export interface Appraisal {
  loanId: number;
  amount: number;
  required: boolean;
  editable: boolean;
  form: AppraisalArea[];
  answers: Record<string, Answer>;
  projectCost: number | null;
  purpose: string | null;
  opinion: string | null;
  result: AppraisalResult | null;
  updatedBy: string | null;
  updatedAt: string | null;
  valuations: Valuation[];
  recommended: number | null;
  registeredValuerNeeded: boolean;
  hold: boolean;
}

/** What is saved: a null answer clears the line. */
export interface AppraisalInput {
  answers: Record<string, Answer | null>;
  projectCost: number | null;
  purpose: string | null;
  opinion: string | null;
}

/** Every call answers the whole appraisal again, so the screen just shows what came last. */
@Injectable({ providedIn: 'root' })
export class AppraisalService {
  private http = inject(HttpClient);

  get(loanId: number | string): Observable<Appraisal> {
    return this.http.get<Partial<Appraisal>>(`/nepal/lending/appraisals/${loanId}`).pipe(map(withNulls));
  }

  save(loanId: number, body: AppraisalInput): Observable<Appraisal> {
    return this.http
      .put<Partial<Appraisal>>(`/nepal/lending/appraisals/${loanId}`, body, { context: silent() })
      .pipe(map(withNulls));
  }

  addValuation(loanId: number, body: ValuationInput): Observable<Appraisal> {
    return this.http
      .post<Partial<Appraisal>>(`/nepal/lending/appraisals/${loanId}/valuations`, body)
      .pipe(map(withNulls));
  }

  updateValuation(loanId: number, id: number, body: ValuationInput): Observable<Appraisal> {
    return this.http
      .put<Partial<Appraisal>>(`/nepal/lending/appraisals/${loanId}/valuations/${id}`, body)
      .pipe(map(withNulls));
  }

  removeValuation(loanId: number, id: number, reason: string): Observable<Appraisal> {
    return this.http
      .post<Partial<Appraisal>>(
        `/nepal/lending/appraisals/${loanId}/valuations/${id}/remove`,
        { reason },
        {
          context: silent()
        }
      )
      .pipe(map(withNulls));
  }

  hold(loanId: number, id: number, body: HoldInput): Observable<Appraisal> {
    return this.http
      .post<Partial<Appraisal>>(`/nepal/lending/appraisals/${loanId}/valuations/${id}/hold`, body, {
        context: silent()
      })
      .pipe(map(withNulls));
  }

  release(loanId: number, id: number, body: ReleaseInput): Observable<Appraisal> {
    return this.http
      .post<Partial<Appraisal>>(`/nepal/lending/appraisals/${loanId}/valuations/${id}/release`, body, {
        context: silent()
      })
      .pipe(map(withNulls));
  }

  insure(loanId: number, id: number, body: InsuranceInput): Observable<Appraisal> {
    return this.http
      .put<Partial<Appraisal>>(`/nepal/lending/appraisals/${loanId}/valuations/${id}/insurance`, body, {
        context: silent()
      })
      .pipe(map(withNulls));
  }
}

/** The backend leaves null fields out of its answer: read a missing field as null. */
export function withNulls(a: Partial<Appraisal>): Appraisal {
  const r = a.result;
  return {
    loanId: a.loanId,
    amount: a.amount ?? 0,
    required: a.required ?? false,
    editable: a.editable ?? false,
    form: (a.form ?? []).map((area) => ({
      code: area.code,
      label: area.label ?? area.code,
      good: area.good ?? 0,
      ok: area.ok ?? 0,
      weak: area.weak ?? 0,
      lines: (area.lines ?? []).map((l) => ({ code: l.code, label: l.label ?? l.code }))
    })),
    answers: a.answers ?? {},
    projectCost: a.projectCost ?? null,
    purpose: a.purpose ?? null,
    opinion: a.opinion ?? null,
    result: r
      ? {
          score: r.score ?? 0,
          areas: r.areas ?? {},
          unanswered: r.unanswered ?? [],
          band: r.band
            ? {
                from: r.band.from ?? 0,
                lendPercentOfCost: r.band.lendPercentOfCost ?? null,
                needsLand: !!r.band.needsLand
              }
            : null,
          maxLoan: r.maxLoan ?? null,
          problems: r.problems ?? []
        }
      : null,
    updatedBy: a.updatedBy ?? null,
    updatedAt: a.updatedAt ?? null,
    valuations: (a.valuations ?? []).map((v) => ({
      id: v.id,
      ownerName: v.ownerName ?? null,
      district: v.district ?? null,
      municipality: v.municipality ?? null,
      ward: v.ward ?? null,
      plotNo: v.plotNo ?? null,
      area: v.area ?? null,
      description: v.description ?? null,
      landValue: v.landValue ?? null,
      houseValue: v.houseValue ?? null,
      tenancyValue: v.tenancyValue ?? null,
      netValue: v.netValue ?? null,
      recommended: v.recommended ?? null,
      valuer: v.valuer ?? null,
      valuedOn: v.valuedOn ?? null,
      holdExpected: v.holdExpected ?? null,
      holdKind: v.holdKind ?? null,
      holdReference: v.holdReference ?? null,
      heldOn: v.heldOn ?? null,
      releasedOn: v.releasedOn ?? null,
      insurer: v.insurer ?? null,
      insurancePolicyNo: v.insurancePolicyNo ?? null,
      insuranceExpiresOn: v.insuranceExpiresOn ?? null
    })),
    recommended: a.recommended ?? null,
    registeredValuerNeeded: a.registeredValuerNeeded ?? false,
    hold: a.hold ?? false
  };
}

/**
 * Calls whose refusal the screen shows itself, next to what was done (the hold, release and insurance dialog; the
 * Appraisal tab's save and removal), instead of the page's alert at the top.
 */
function silent(): HttpContext {
  return new HttpContext().set(SILENT_ERRORS, true);
}

/** The server's reason for a refusal, or null when it gave none (no connection, a proxy page). */
export function refusalText(e: unknown): string | null {
  if (!(e instanceof HttpErrorResponse)) {
    return null;
  }
  const body = e.error;
  return body?.errors?.[0]?.defaultUserMessage || body?.defaultUserMessage || null;
}

/**
 * The day of the loan's latest approval (AD, yyyy-MM-dd) from its file's history, or null when it was never approved;
 * the backend refuses a hold or mortgage dated before it. An undone and repeated approval counts from the newest.
 */
export function approvedOn(history: readonly FileHistoryEntry[]): string | null {
  const days = history
    .filter((h) => h.source === 'FINERACT' && h.action === 'APPROVED')
    .map((h) => (h.on ?? h.at ?? '').slice(0, 10))
    .filter(Boolean)
    .sort();
  return days.at(-1) ?? null;
}

/**
 * Whether the first payout waits until each property is held or mortgaged and each house insured: only while the
 * policy that applies today switches `payout.securityRequired` on (off in the sample, so payouts are not stopped).
 */
export function payoutWaitsForSecurity(view: Pick<PolicyView, 'policy'> | null | undefined): boolean {
  return view?.policy?.payout?.securityRequired === true;
}
