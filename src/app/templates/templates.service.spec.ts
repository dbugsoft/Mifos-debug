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
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { BsCalendarService } from 'app/core/bs-calendar/bs-calendar.service';
import { TemplatesService } from './templates.service';

describe('TemplatesService.fillTemplate', () => {
  let service: TemplatesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: BsCalendarService,
          useValue: {
            toBs: (v: number[]) => (v?.join('-') === '2026-11-18' ? { year: 2083, month: 8, day: 3 } : null),
            formatLong: (bs: { day: number; year: number } | null) => (bs ? `${bs.day} Mangsir ${bs.year}` : ''),
            todayBs: () => ({ year: 2083, month: 8, day: 13 })
          }
        }
      ]
    });
    service = TestBed.inject(TemplatesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function fill(text: string, mappers: any[], responses: Record<string, unknown>): string {
    let html = '';
    service.fillTemplate(1, { loanId: 7 }).subscribe((out) => (html = out));
    http.expectOne('/templates/1').flush({ id: 1, text, mappers });
    for (const [
      url,
      body
    ] of Object.entries(responses)) {
      http.expectOne(url).flush(body);
    }
    return html;
  }

  const loanMapper = { mapperorder: 0, mapperkey: 'loan', mappervalue: 'v1/loans/{{loanId}}?associations=all' };
  const loan = {
    clientName: 'Sita <B>',
    principal: 150000,
    timeline: { submittedOnDate: [
        2026,
        11,
        18
      ] },
    guarantors: [
      { firstname: 'Ram' },
      { firstname: 'Hari' }
    ]
  };

  it('renders an existing template exactly as before', () => {
    const text =
      '{{loan.clientName}} {{loan.principal}} {{loan.timeline.submittedOnDate#0}} ' +
      '{{#loan.guarantors}}[{{firstname}}]{{/loan.guarantors}}{{^loan.group}}individual{{/loan.group}}';
    expect(fill(text, [loanMapper], { '/v1/loans/7?associations=all': loan })).toBe(
      'Sita &lt;B&gt; 150000 2026 [Ram][Hari]individual'
    );
  });

  it('prints the BS date, amount in words and 5C total next to the mapper values', () => {
    const appraisalMapper = {
      mapperorder: 1,
      mapperkey: 'appraisal',
      mappervalue: 'v1/nepal/lending/appraisals/{{loanId}}'
    };
    const text =
      '{{loan.timeline.submittedOnDateBs}} | {{loan.principalInWords}} | {{fiveCTotal}} = {{appraisal.result.score}}';
    expect(
      fill(
        text,
        [
          appraisalMapper,
          loanMapper
        ],
        {
          '/v1/loans/7?associations=all': loan,
          '/v1/nepal/lending/appraisals/7': { result: { score: 82 } }
        }
      )
    ).toBe('3 Mangsir 2083 | एक लाख पचास हजार रुपैयाँ मात्र | 82 = 82');
  });

  it('prints computed fields empty when their data is missing', () => {
    const text = '[{{loan.timeline.submittedOnDateBs}}][{{loan.principalInWords}}][{{fiveCTotal}}]';
    expect(fill(text, [loanMapper], { '/v1/loans/7?associations=all': { timeline: {} } })).toBe('[][][]');
  });

  it('renders the annex 2(क) template as it is saved today, custom keys and row pickers included', () => {
    const mappers = [
      { mapperorder: 0, mapperkey: 'loan', mappervalue: 'v1/loans/{{loanId}}?associations=all&tenantIdentifier=t1' },
      { mapperorder: 1, mapperkey: 'client', mappervalue: 'v1/clients/{{loan.clientId}}?tenantIdentifier=t1' },
      { mapperorder: 2, mapperkey: 'family', mappervalue: 'v1/clients/{{loan.clientId}}/familymembers' },
      { mapperorder: 3, mapperkey: 'address', mappervalue: 'v1/clients/{{loan.clientId}}/nepal-addresses' },
      { mapperorder: 4, mapperkey: 'form', mappervalue: 'v1/datatables/loan_details/{{loanId}}' }
    ];
    const text =
      'श्री {{#family[relationship=Grandfather]}}{{firstName}} {{lastName}}{{/family[relationship=Grandfather]}} ' +
      '{{address#0.districtNameNp}} {{loan.clientName}} {{client.dateOfBirth#0}}-{{client.dateOfBirth#1}}-' +
      '{{client.dateOfBirth#2}} {{form#0.education}} | {{grandfatherName}} {{client.dateOfBirthAd}}';
    expect(
      fill(text, mappers, {
        '/v1/loans/7?associations=all&tenantIdentifier=t1': { ...loan, clientId: 9 },
        '/v1/clients/9?tenantIdentifier=t1': { dateOfBirth: [
            1990,
            4,
            5
          ] },
        '/v1/clients/9/familymembers': [{ firstName: 'Ram', lastName: 'Basnet', relationship: 'Grandfather' }],
        '/v1/clients/9/nepal-addresses': [{ addressType: 'PERMANENT', districtNameNp: 'काठमाडौं' }],
        '/v1/datatables/loan_details/7': [{ education: 'SLC' }]
      })
    ).toBe('श्री Ram Basnet काठमाडौं Sita &lt;B&gt; 1990-4-5 SLC | Ram Basnet 1990-04-05');
  });

  it('gives computed fields to templates whose mappers use their own keys', () => {
    const mappers = [
      { mapperorder: 0, mapperkey: 'l', mappervalue: 'v1/loans/{{loanId}}' },
      { mapperorder: 1, mapperkey: 'fam', mappervalue: 'v1/clients/{{l.clientId}}/familymembers' },
      { mapperorder: 2, mapperkey: 'rel', mappervalue: 'v1/nepal/relationships' }
    ];
    expect(
      fill('{{fatherName}} ({{familyCount}}) {{#fam}}{{sn}}.{{fullName}} {{/fam}}', mappers, {
        '/v1/loans/7': { clientId: 9 },
        '/v1/clients/9/familymembers': [
          { firstName: 'Hari', lastName: 'B', relationshipId: 11, relationship: 'बुबा' },
          { firstName: 'Gita', lastName: 'B', relationshipId: 13 }
        ],
        '/v1/nepal/relationships': [{ code: 'FATHER', codeValueId: 11 }]
      })
    ).toBe('Hari B (2) 1.Hari B 2.Gita B ');
  });

  it('fetches an address once when two mappers point at it, and prints a failed source empty', () => {
    const mappers = [
      loanMapper,
      { mapperorder: 1, mapperkey: 'again', mappervalue: 'v1/loans/{{loanId}}?associations=all' },
      { mapperorder: 2, mapperkey: 'kym', mappervalue: 'v1/nepal/kym/{{loan.clientId}}' }
    ];
    let html = '';
    service.fillTemplate(1, { loanId: 7 }).subscribe((out) => (html = out));
    http
      .expectOne('/templates/1')
      .flush({ id: 1, text: '{{again.clientName}}|{{kym.values.occupationDetail}}|', mappers });
    http.expectOne('/v1/loans/7?associations=all').flush({ ...loan, clientId: 9 });
    http.expectOne('/v1/nepal/kym/9').flush({}, { status: 403, statusText: 'Forbidden' });
    expect(html).toBe('Sita &lt;B&gt;||');
  });

  it("prints the annex number from the template's own name", () => {
    let html = '';
    service.fillTemplate(1, { loanId: 7 }).subscribe((out) => (html = out));
    http
      .expectOne('/templates/1')
      .flush({ id: 1, name: 'अनुसूची २(क) – ऋण माग फाराम', text: 'अनुसूची–{{annexNumber}}', mappers: [] });
    expect(html).toBe('अनुसूची–२(क)');
  });

  it('prints today in BS for letters', () => {
    expect(fill('मिति : {{todayBs}}', [], {})).toBe('मिति : 13 Mangsir 2083');
  });
});
