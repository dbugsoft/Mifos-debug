/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SystemService } from '../../system.service';

describe('SystemService survey results (fineract-dbug #166)', () => {
  let service: SystemService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [
        provideHttpClient(),
        provideHttpClientTesting()
      ] });
    service = TestBed.inject(SystemService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only the filters that are set', () => {
    service.getSurveyResults('7', { officeId: null, from: '2026-11-17', to: '', period: 'week' }).subscribe();
    const req = http.expectOne((r) => r.url === '/nepal/surveys/7/results');
    expect(req.request.params.keys().sort()).toEqual([
      'from',
      'period'
    ]);
    expect(req.request.params.get('from')).toBe('2026-11-17');
    req.flush({});
  });

  it('asks for the same figures as CSV for the download', () => {
    service.getSurveyResultsCsv('7', { officeId: 3 }).subscribe();
    const req = http.expectOne((r) => r.url === '/nepal/surveys/7/results');
    expect(req.request.params.get('format')).toBe('csv');
    expect(req.request.params.get('officeId')).toBe('3');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x']));
  });
});
