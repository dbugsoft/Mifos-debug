/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

export type ExposureState = 'OK' | 'NEAR' | 'OVER' | 'NO_LIMIT';

/** One loan purpose's lending; `purposeId` and `name` are null on the "No purpose recorded" row. */
export interface PurposeExposure {
  purposeId: number | null;
  name: string | null;
  outstanding: number;
  loans: number;
  sharePercent: number;
  limitPercent: number | null;
  maxLoan: number | null;
  state: ExposureState;
}

export interface TermBand {
  code: string;
  label: string;
  upToMonths: number | null;
  maxLoan: number | null;
}

/** Lending by loan purpose against the policy's limits (fineract-dbug docs/lending.md, "The exposure screen"). */
export interface Exposure {
  asOf: string;
  enforced: boolean;
  maxSharePercent: number | null;
  total: number;
  loans: number;
  purposes: PurposeExposure[];
  noPurpose: PurposeExposure;
  terms: TermBand[];
}

@Injectable({ providedIn: 'root' })
export class ExposureService {
  private http = inject(HttpClient);

  /** The user's offices, or `officeId` and the offices below it. */
  get(officeId: number | null): Observable<Exposure> {
    const params = officeId == null ? undefined : new HttpParams().set('officeId', officeId);
    return this.http.get<Partial<Exposure>>('/nepal/lending/exposure', { params }).pipe(map(exposureWithNulls));
  }
}

/** The backend leaves null fields out; read them as null. */
export function exposureWithNulls(e: Partial<Exposure>): Exposure {
  return {
    asOf: e.asOf ?? null,
    enforced: e.enforced ?? false,
    maxSharePercent: e.maxSharePercent ?? null,
    total: e.total ?? 0,
    loans: e.loans ?? 0,
    purposes: (e.purposes ?? []).map(purposeWithNulls),
    noPurpose: purposeWithNulls(e.noPurpose ?? {}),
    terms: (e.terms ?? []).map((t) => ({
      code: t.code,
      label: t.label ?? t.code,
      upToMonths: t.upToMonths ?? null,
      maxLoan: t.maxLoan ?? null
    }))
  };
}

function purposeWithNulls(p: Partial<PurposeExposure>): PurposeExposure {
  return {
    purposeId: p.purposeId ?? null,
    name: p.name ?? null,
    outstanding: p.outstanding ?? 0,
    loans: p.loans ?? 0,
    sharePercent: p.sharePercent ?? 0,
    limitPercent: p.limitPercent ?? null,
    maxLoan: p.maxLoan ?? null,
    state: p.state ?? 'NO_LIMIT'
  };
}
