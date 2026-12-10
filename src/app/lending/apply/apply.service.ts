/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { SILENT_ERRORS } from 'app/core/http/error-handler.interceptor';
import { buildSchedulePayload } from 'app/loans/loan-calculator/loan-calculator.component';
import { CollateralKind } from 'app/loans/loan-eligibility/loan-eligibility.models';
import { PolicyDocument, Security } from '../policy/lending-policy.service';

/** What the member list shows beside a member (fineract-dbug docs/lending.md, "New loan: the member list"). */
export type ApplicantHint = 'LATE_LOAN' | 'KYM_NOT_VERIFIED' | 'PENDING_LOAN';

export interface Applicant {
  clientId: number;
  accountNo: string;
  name: string;
  mobileNo: string | null;
  officeId: number;
  officeName: string;
  staffId: number | null;
  staffName: string | null;
  joinedOn: string | null;
  savings: number;
  owes: number;
  hints: ApplicantHint[];
  /** The oldest loan submitted and not yet approved. */
  pendingLoanId: number | null;
}

export interface ApplicantPage {
  /** False when the user has no staff record: "my members" is then empty. */
  staffLinked: boolean;
  total: number;
  rows: Applicant[];
}

export type ApplicantScope = 'mine' | 'office';

export interface ApplicantQuery {
  scope: ApplicantScope;
  search?: string;
  offset: number;
  limit: number;
}

/** Fineract's "Specified due date" charge: needs a due date the panel does not ask for. */
const SPECIFIED_DUE_DATE = 2;

/**
 * Why a product's template needs Fineract's full form, or null when the panel can apply with it: a loan datatable
 * to fill in, or a charge the panel cannot give an amount or a date (ADR-0067). A fund is not one: Fineract's fund is
 * optional and `fundOptions` lists every fund of the cooperative whatever the product, so the product's own default
 * fund (`fundId`) is sent and nothing is asked.
 */
export function fullFormReason(template: any): 'DATATABLE' | 'CHARGE' | null {
  if (template?.datatables?.length) {
    return 'DATATABLE';
  }
  const charges: any[] = template?.charges ?? [];
  if (charges.some((c) => c.amount == null || c.chargeTimeType?.id === SPECIFIED_DUE_DATE)) {
    return 'CHARGE';
  }
  return null;
}

/** The policy's securities a collateral kind of the eligibility check counts as (papers are listed by these). */
export function securitiesOf(collateral: CollateralKind, guarantors: number): Security[] {
  switch (collateral) {
    case 'DEPOSIT':
      return ['DEPOSIT'];
    case 'LAND_CITY':
    case 'LAND_ELSEWHERE':
      return ['LAND'];
    case 'GOLD_SILVER':
    case 'OTHER':
      return ['OTHER_COLLATERAL'];
    default:
      return guarantors > 0 ? ['GUARANTORS'] : [];
  }
}

/** The policy's documents for a loan on these securities, in the policy's order. */
export function papersFor(documents: PolicyDocument[], securities: Security[]): PolicyDocument[] {
  return documents.filter((d) => d.appliesTo.some((s) => s === 'ANY' || securities.includes(s)));
}

/** The panel's values. `term` is in the product's repayment unit (months for a monthly product). */
export interface ApplyValues {
  clientId: number;
  productId: number;
  principal: number;
  term: number;
  purposeId: number | null;
}

/**
 * The repayments for a term, or null when the term does not divide into the product's repayment interval
 * (a 2-monthly product needs an even number of months).
 */
export function repaymentsFor(term: number, repaymentEvery: number): number | null {
  const every = repaymentEvery || 1;
  return term > 0 && term % every === 0 ? term / every : null;
}

/**
 * The `POST /loans` body (and, without the officer and purpose, the `calculateLoanSchedule` one): the panel's values
 * on top of the product's defaults; the dates are the business date. `loanOfficerId` is the user's staff record when
 * it is one of the template's loan officers.
 */
export function buildApplication(
  template: any,
  values: ApplyValues,
  staffId: number | null | undefined,
  date: string,
  locale: string,
  dateFormat: string
): Record<string, unknown> {
  const every = template.repaymentEvery || 1;
  const body: Record<string, unknown> = buildSchedulePayload(
    template,
    {
      clientId: values.clientId,
      productId: values.productId,
      principal: values.principal,
      numberOfRepayments: repaymentsFor(values.term, every) ?? 0,
      repaymentEvery: every,
      repaymentFrequencyType: template.repaymentFrequencyType?.id,
      interestRatePerPeriod: template.interestRatePerPeriod,
      disbursementDate: date
    },
    locale,
    dateFormat
  );
  if (values.purposeId != null) {
    body['loanPurposeId'] = values.purposeId;
  }
  if (staffId != null && (template.loanOfficerOptions ?? []).some((o: any) => o.id === staffId)) {
    body['loanOfficerId'] = staffId;
  }
  if (template.fundId != null) {
    body['fundId'] = template.fundId;
  }
  return body;
}

/** The reason Fineract gave for a refusal (its first error, else the summary), or null when it gave none. */
export function apiReason(error: any): string | null {
  const body = error?.error;
  return body?.errors?.[0]?.defaultUserMessage ?? body?.defaultUserMessage ?? null;
}

/** The New loan page's member list (fineract-dbug #350) and the calls the apply panel makes beside Fineract's. */
@Injectable({ providedIn: 'root' })
export class ApplyService {
  private http = inject(HttpClient);

  applicants(query: ApplicantQuery): Observable<ApplicantPage> {
    let params = new HttpParams().set('scope', query.scope).set('offset', query.offset).set('limit', query.limit);
    if (query.search?.trim()) {
      params = params.set('search', query.search.trim());
    }
    return this.http.get<Partial<ApplicantPage>>('/nepal/lending/applicants', { params }).pipe(
      map((page) => ({
        staffLinked: page.staffLinked ?? false,
        total: page.total ?? 0,
        rows: (page.rows ?? []).map((r) => ({
          ...r,
          savings: r.savings ?? 0,
          owes: r.owes ?? 0,
          hints: r.hints ?? [],
          pendingLoanId: r.pendingLoanId ?? null
        }))
      }))
    );
  }

  /** Fineract's loan template for the member; with a product, that product's defaults. */
  template(clientId: number, productId?: number): Observable<any> {
    let params = new HttpParams()
      .set('templateType', 'individual')
      .set('clientId', clientId)
      .set('activeOnly', true)
      .set('staffInSelectedOfficeOnly', true);
    if (productId != null) {
      params = params.set('productId', productId);
    }
    return this.http.get('/loans/template', { params });
  }

  /** Fineract's schedule for the panel's values, run as the officer types: a refusal raises no alert. */
  schedule(body: Record<string, unknown>): Observable<any> {
    return this.http.post('/loans', body, {
      params: new HttpParams().set('command', 'calculateLoanSchedule'),
      context: new HttpContext().set(SILENT_ERRORS, true)
    });
  }

  /** Fineract's own `POST /loans`; answers the new loan's id. */
  create(body: Record<string, unknown>): Observable<number> {
    return this.http
      .post<{ loanId?: number; resourceId?: number }>('/loans', body, {
        context: new HttpContext().set(SILENT_ERRORS, true)
      })
      .pipe(map((r) => r.loanId ?? r.resourceId));
  }
}
