/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { describe, it, expect } from '@jest/globals';
import {
  CLIENT_ENTITY,
  FIELDS,
  LOAN_ENTITY,
  dataTableFields,
  ensureSources,
  fieldAvailable,
  sourceOf,
  sourcePath
} from './template-field-catalog';
import { expandArrays, renderTemplate } from './template-merge';
import { addComputedFields } from './template-computed-fields';

const defaultLoanMapper = { key: 'loan', value: 'v1/loans/{{loanId}}?associations=all&tenantIdentifier=coop1' };
const field = (label: string) => FIELDS.find((f) => f.label === `labels.templateFields.${label}`)!;

describe('sourcePath and sourceOf', () => {
  it('compares what a mapper fetches, not how it is written', () => {
    expect(sourcePath('https://10.0.0.1/fineract-provider/api/v1/clients/{{ loan.clientId }}/familymembers?x=1')).toBe(
      'v1/clients/{clientid}/familymembers'
    );
    expect(sourcePath('/v1/clients/{{clientId}}/familymembers')).toBe('v1/clients/{clientid}/familymembers');
    expect(sourcePath('v1/clients/{{l.clientId}}/familymembers?tenantIdentifier=a')).toBe(
      'v1/clients/{clientid}/familymembers'
    );
  });

  it('names known sources and data tables, and nothing for others', () => {
    expect(sourceOf(defaultLoanMapper.value)).toBe('loan');
    expect(sourceOf('v1/clients/{{clientId}}?tenantIdentifier=x')).toBe('client');
    expect(sourceOf('v1/nepal/relationships')).toBe('relationships');
    expect(sourceOf('v1/datatables/loan_details/{{loanId}}')).toBe('datatable:loan_details');
    expect(sourceOf('v1/runreports/Something')).toBeUndefined();
  });
});

describe('ensureSources', () => {
  it('adds the loan first for member data in a loan template, then the member source through it', () => {
    const { keys, added } = ensureSources([], ['family'], LOAN_ENTITY, 'coop1');
    expect(keys).toEqual({ loan: 'loan', family: 'family' });
    expect(added).toEqual([
      defaultLoanMapper,
      { key: 'family', value: 'v1/clients/{{loan.clientId}}/familymembers?tenantIdentifier=coop1' }
    ]);
  });

  it("reuses the template's own mappers under their own keys and adds nothing twice", () => {
    const mine = [
      { key: 'l', value: 'v1/loans/{{loanId}}?associations=all' },
      { key: 'fam', value: 'v1/clients/{{l.clientId}}/familymembers' }
    ];
    const before = JSON.stringify(mine);
    const { keys, added } = ensureSources(
      mine,
      [
        'family',
        'loan'
      ],
      LOAN_ENTITY,
      'coop1'
    );
    expect(keys).toEqual({ loan: 'l', family: 'fam' });
    expect(added).toEqual([]);
    expect(JSON.stringify(mine)).toBe(before);

    const more = ensureSources(mine, ['address'], LOAN_ENTITY, '');
    expect(more.added).toEqual([{ key: 'address', value: 'v1/clients/{{l.clientId}}/nepal-addresses' }]);
  });

  it('picks a free key when the usual one fetches something else', () => {
    const { keys, added } = ensureSources(
      [
        defaultLoanMapper,
        { key: 'client', value: 'v1/runreports/Mine' }
      ],
      ['client'],
      LOAN_ENTITY,
      ''
    );
    expect(keys.client).toBe('client2');
    expect(added).toEqual([{ key: 'client2', value: 'v1/clients/{{loan.clientId}}' }]);
  });

  it('reads the member from the scope in a client template and offers no loan data there', () => {
    expect(ensureSources([], ['kym'], CLIENT_ENTITY, '').added).toEqual([
      { key: 'kym', value: 'v1/nepal/kym/{{clientId}}' }
    ]);
    expect(ensureSources([], ['appraisal'], CLIENT_ENTITY, '').keys).toEqual({});
    expect(fieldAvailable(field('fiveCTotal'), CLIENT_ENTITY)).toBe(false);
    expect(fieldAvailable(field('fatherName'), CLIENT_ENTITY)).toBe(true);
  });

  it('ignores the blank mapper row the editor keeps for its Add button', () => {
    const { added } = ensureSources([{ key: '', value: '' }], ['loan'], LOAN_ENTITY, '');
    expect(added).toEqual([{ key: 'loan', value: 'v1/loans/{{loanId}}?associations=all' }]);
  });
});

describe('fields', () => {
  it('insert placeholders with the keys in use', () => {
    expect(field('dateOfBirthBs').text({ client: 'member' }, String)).toBe('{{member.dateOfBirthBs}}');
    expect(field('district').text({ address: 'addr' }, String)).toBe('{{addr[addressType=PERMANENT].districtNameNp}}');
    expect(field('loanTerm').text({ loan: 'l' }, String)).toBe(
      '{{l.termFrequency}} {{l.termPeriodFrequencyType.value}}'
    );
  });

  it('give the schedule table a row per instalment, leaving out the disbursement row', () => {
    const text = field('scheduleTable').text({ loan: 'loan' }, (key) => key.split('.').pop()!);
    expect(text).toContain('<!-- {{#loan.repaymentSchedule.periods}}{{#period}} --><tr>');
    const loan = {
      repaymentSchedule: {
        periods: [
          { period: undefined as number | undefined, dueDate: [
              2026,
              11,
              18
            ] },
          { period: 1, dueDate: [
              2026,
              11,
              18
            ], principalDue: 100, interestDue: 5, totalDueForPeriod: 105 }
        ]
      }
    };
    const values: any = { loan };
    addComputedFields(values, () => 'BS', { loan });
    const html = renderTemplate(text, expandArrays(values));
    expect(html.match(/<tr>/g)).toHaveLength(2);
    expect(html).toContain('<tr><td>1</td><td>BS</td><td>100</td><td>5</td><td>105</td><td></td></tr>');
  });

  it('give the family table a numbered row per member', () => {
    const family = [
      { firstName: 'Hari', lastName: 'Basnet', relationship: 'Father', age: 60 },
      { firstName: 'Sita', middleName: ' ', lastName: 'Basnet', relationship: 'Mother', age: 55 }
    ];
    const values: any = { fam: family };
    addComputedFields(values, () => '', { family });
    const html = renderTemplate(field('familyTable').text({ family: 'fam' }, String), expandArrays(values));
    expect(html).toContain('<tr><td>1</td><td>Hari Basnet</td><td>60</td>');
    expect(html).toContain('<tr><td>2</td><td>Sita Basnet</td><td>55</td>');
  });
});

describe('dataTableFields', () => {
  it("makes a field per column of the tenant's table, without system columns", () => {
    const fields = dataTableFields(
      {
        registeredTableName: 'loan_details',
        applicationTableName: 'm_loan',
        columnHeaderData: [
          { columnName: 'loan_id' },
          { columnName: 'education' },
          { columnName: 'created_at' }
        ]
      },
      (column) => [
          'loan_id',
          'created_at'
        ].includes(column),
      (name) => name.toUpperCase()
    );
    expect(fields.map((f) => f.label)).toEqual(['LOAN_DETAILS › EDUCATION']);
    const { keys, added } = ensureSources(
      [
        defaultLoanMapper,
        { key: 'form', value: 'v1/datatables/loan_details/{{loanId}}' }
      ],
      fields[0].sources,
      LOAN_ENTITY,
      '',
      fields[0].extraSources
    );
    expect(added).toEqual([]);
    expect(fields[0].text(keys, String)).toBe('{{form#0.education}}');
    expect(fieldAvailable(fields[0], CLIENT_ENTITY)).toBe(false);
  });
});
