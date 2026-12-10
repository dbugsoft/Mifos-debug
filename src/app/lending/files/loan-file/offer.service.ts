/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { MemberAddressService } from 'app/clients/member-address/member-address.service';
import { LoansService } from 'app/loans/loans.service';
import { COOPERATIVE_TABLE } from 'app/templates/template-field-catalog';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { Appraisal, AppraisalService } from '../../appraisal/appraisal.service';
import { Approval, ApprovalService } from '../../approval/approval.service';

export type OfferState = 'NONE' | 'ISSUED' | 'ACCEPTED' | 'DECLINED' | 'VOID';

/** One issue of the offer (fineract-dbug docs/lending.md, "Offer letter (#148)"). Dates are AD, yyyy-MM-dd. */
export interface Offer {
  id: number;
  issuedOn: string;
  issuedBy: number;
  issuedByName: string;
  approvedAmount: number;
  approvedOn: string;
  annualInterestRate: number;
  numberOfRepayments: number;
  conditions: string[];
  acceptedOn: string | null;
  documentId: number | null;
  acceptedBy: number | null;
  acceptedByName: string | null;
  declinedOn: string | null;
  declineReason: string | null;
  voidReason: string | null;
}

/** What every offer call answers. `offer` is left out for NONE. */
export interface OfferView {
  loanId: number;
  status: number;
  state: OfferState;
  canIssue: boolean;
  editable: boolean;
  offer?: Offer;
  previous: { id: number; state: OfferState; issuedOn: string; approvedAmount: number; voidReason: string | null }[];
}

/** Everything the letter reads beyond our offer row; each part is null when it could not be read. */
export interface LetterSources {
  loan: any;
  appraisal: Appraisal | null;
  approval: Approval | null;
  address: any;
  cooperative: any;
  /** Fineract's own list of the loan's guarantors: the loan's read can show them as empty objects. */
  guarantors: any[] | null;
}

@Injectable({ providedIn: 'root' })
export class OfferService {
  private http = inject(HttpClient);
  private loans = inject(LoansService);
  private appraisals = inject(AppraisalService);
  private approvals = inject(ApprovalService);
  private addresses = inject(MemberAddressService);

  private url(loanId: number): string {
    return `/nepal/lending/files/${loanId}/offer`;
  }

  get(loanId: number): Observable<OfferView> {
    return this.http.get<OfferView>(this.url(loanId));
  }

  issue(loanId: number, conditions: string[]): Observable<OfferView> {
    return this.http.post<OfferView>(`${this.url(loanId)}/issue`, { conditions });
  }

  accept(loanId: number, acceptedOn: string, documentId: number | null): Observable<OfferView> {
    return this.http.post<OfferView>(`${this.url(loanId)}/accept`, {
      acceptedOn,
      ...(documentId ? { documentId } : {})
    });
  }

  decline(loanId: number, reason: string): Observable<OfferView> {
    return this.http.post<OfferView>(`${this.url(loanId)}/decline`, { reason });
  }

  /** The signed copy goes to the loan's documents first; accept then carries its id. */
  uploadSigned(loanId: number, file: File): Observable<{ resourceId?: number }> {
    const body = new FormData();
    body.append('name', file.name.replace(/\.[^.]+$/, '').slice(0, 100) || file.name);
    body.append('description', 'Signed offer letter');
    body.append('file', file);
    return this.loans.loadLoanDocument(String(loanId), body);
  }

  /** What the letter is built from. A part that fails to read leaves a gap in the letter, not an error. */
  letter(loanId: number, clientId: number): Observable<LetterSources> {
    const soft = <T>(o: Observable<T>) => o.pipe(catchError(() => of(null)));
    return forkJoin({
      loan: this.loans.getLoanAccountResource(String(loanId), 'repaymentSchedule,charges,collateral,guarantors').pipe(
        // The loan's collateral rows carry only the quantity and total: the item's name is on the client's collateral.
        switchMap((loan: any) => {
          const rows: any[] = loan?.collateral ?? [];
          return rows.length
            ? forkJoin(
                rows.map((r) =>
                  soft(this.http.get<any>(`/clients/${clientId}/collaterals/${r.clientCollateralId}`)).pipe(
                    map((c) => ({ ...r, name: c?.name }))
                  )
                )
              ).pipe(map((collateral) => ({ ...loan, collateral })))
            : of(loan);
        })
      ),
      appraisal: soft(this.appraisals.get(loanId)),
      approval: soft(this.approvals.get(loanId)),
      address: soft(this.addresses.getAddresses(clientId)),
      cooperative: soft(this.http.get<any>(`/datatables/${COOPERATIVE_TABLE}/1`)),
      guarantors: soft(this.loans.getGuarantors(String(loanId)))
    });
  }
}
