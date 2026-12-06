/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * The fields a template author picks from, the data each one needs, and the mappers that fetch that data. Picking a
 * field adds the mappers it needs, or reuses the template's own ones that fetch the same data under any key; existing
 * mappers are never changed or removed.
 */

export const CLIENT_ENTITY = 0;
export const LOAN_ENTITY = 1;

/** A place a template's data comes from. `path` uses `{clientId}` and `{loanId}`, filled per template entity. */
export interface TemplateSource {
  key: string;
  path: string;
  query?: string;
  loanOnly?: boolean;
}

export interface TemplateMapper {
  key: string;
  value: string;
}

export type FieldGroup =
  | 'member'
  | 'family'
  | 'address'
  | 'loan'
  | 'schedule'
  | 'appraisal'
  | 'office'
  | 'tables'
  | 'dataTables';

export const FIELD_GROUPS: FieldGroup[] = [
  'member',
  'family',
  'address',
  'loan',
  'schedule',
  'appraisal',
  'office',
  'tables',
  'dataTables'
];

/** The mapper keys in use, by source id. */
export type SourceKeys = Record<string, string>;

export interface TemplateField {
  group: FieldGroup;
  /** A translation key, or the label itself for a data-table column. */
  label: string;
  sources: string[];
  /** The text inserted, with the keys the template's mappers use; `t` translates table headings. */
  text: (keys: SourceKeys, t: (key: string) => string) => string;
  /** Sources not in SOURCES, such as a data table. */
  extraSources?: Record<string, TemplateSource>;
}

/**
 * The cooperative's registered name and address, as printed on its documents: a one-row data table on the head office
 * (columns `coop_name`, `coop_address`), kept apart from the office's own name. The templates page creates and fills
 * it; no tenant API gives these yet.
 */
export const COOPERATIVE_TABLE = 'cooperative_profile';

/** Checked against fineract-dbug: LoanAccountData, ClientData, ClientFamilyMembersData, MemberAddress, KymView, Appraisal. */
export const SOURCES: Record<string, TemplateSource> = {
  loan: { key: 'loan', path: 'v1/loans/{loanId}', query: 'associations=all', loanOnly: true },
  client: { key: 'client', path: 'v1/clients/{clientId}' },
  family: { key: 'family', path: 'v1/clients/{clientId}/familymembers' },
  relationships: { key: 'relationships', path: 'v1/nepal/relationships' },
  address: { key: 'address', path: 'v1/clients/{clientId}/nepal-addresses' },
  kym: { key: 'kym', path: 'v1/nepal/kym/{clientId}' },
  appraisal: { key: 'appraisal', path: 'v1/nepal/lending/appraisals/{loanId}', loanOnly: true },
  // The loan's own read lists its guarantors as empty objects; filling a template reads them from here instead.
  guarantors: { key: 'guarantors', path: 'v1/loans/{loanId}/guarantors', loanOnly: true },
  offices: { key: 'offices', path: 'v1/offices' },
  // ponytail: Fineract's head office is office 1 (its seed data creates it and it cannot be deleted); read the root
  // office's id instead if a tenant ever differs.
  cooperative: { key: 'cooperative', path: `v1/datatables/${COOPERATIVE_TABLE}/1` }
};

/**
 * What a mapper fetches, comparable across templates: no host, query or tenant, and `{clientId}` whether the template
 * reads it from the client (`{{clientId}}`) or the loan (`{{loan.clientId}}`, under any key).
 */
export function sourcePath(mapperValue: string): string {
  let url = (mapperValue ?? '').trim();
  const api = url.indexOf('/api/');
  if (/^https?:/i.test(url) && api >= 0) {
    url = url.slice(api + '/api/'.length);
  }
  return url
    .split('?')[0]
    .replace(/^\/+|\/+$/g, '')
    .replace(/\{\{\s*(?:\w+\.)?clientId\s*\}\}/gi, '{clientId}')
    .replace(/\{\{\s*loanId\s*\}\}/gi, '{loanId}')
    .toLowerCase();
}

/** The source a mapper fetches, if it is one the catalog knows: `loan`, `family`, `datatable:<name>` … */
export function sourceOf(mapperValue: string): string | undefined {
  const path = sourcePath(mapperValue);
  const known = Object.keys(SOURCES).find((id) => SOURCES[id].path.toLowerCase() === path);
  if (known) {
    return known;
  }
  const table = /^v1\/datatables\/([^/]+)\/\{(?:loanid|clientid)\}$/.exec(path);
  return table ? `datatable:${table[1]}` : undefined;
}

/**
 * The keys to use for `ids`, reusing a mapper that fetches the same data and otherwise adding one. A source a loan
 * template reads through the member adds the loan first, since its address uses the loan's client id. A source that
 * cannot be used in this template (loan data in a client template) has no key.
 */
export function ensureSources(
  mappers: TemplateMapper[],
  ids: string[],
  entity: number,
  tenantIdentifier: string,
  extraSources: Record<string, TemplateSource> = {}
): { keys: SourceKeys; added: TemplateMapper[] } {
  const sources = { ...SOURCES, ...extraSources };
  const all = mappers.filter((m) => m.key && m.value);
  const added: TemplateMapper[] = [];
  const keys: SourceKeys = {};

  const resolve = (id: string): string | undefined => {
    const source = sources[id];
    if (keys[id] || !source || (source.loanOnly && entity !== LOAN_ENTITY)) {
      return keys[id];
    }
    const throughLoan = entity === LOAN_ENTITY && source.path.includes('{clientId}');
    const loanKey = throughLoan ? resolve('loan') : undefined;
    if (throughLoan && !loanKey) {
      return undefined;
    }
    const existing = all.find((m) => sourcePath(m.value) === source.path.toLowerCase());
    if (existing) {
      return (keys[id] = existing.key);
    }
    let key = source.key;
    for (let n = 2; all.some((m) => m.key === key); n++) {
      key = `${source.key}${n}`;
    }
    const query = [
      source.query,
      tenantIdentifier ? `tenantIdentifier=${tenantIdentifier}` : ''
    ]
      .filter(Boolean)
      .join('&');
    const path = source.path
      .replace('{clientId}', throughLoan ? `{{${loanKey}.clientId}}` : '{{clientId}}')
      .replace('{loanId}', '{{loanId}}');
    const mapper = { key, value: query ? `${path}?${query}` : path };
    all.push(mapper);
    added.push(mapper);
    return (keys[id] = key);
  };

  ids.forEach(resolve);
  return { keys, added };
}

/** Whether a field can be used in a template for this entity. */
export function fieldAvailable(field: TemplateField, entity: number): boolean {
  const sources = { ...SOURCES, ...field.extraSources };
  return field.sources.every((id) => sources[id] && !(sources[id].loanOnly && entity !== LOAN_ENTITY));
}

const L = 'labels.templateFields.';

function value(group: FieldGroup, label: string, source: string, path: string): TemplateField {
  return { group, label: L + label, sources: [source], text: (k) => `{{${k[source]}.${path}}}` };
}

function computed(group: FieldGroup, label: string, sources: string[], name: string): TemplateField {
  return { group, label: L + label, sources, text: () => `{{${name}}}` };
}

/**
 * A table with a row per item of `list`. The loop tags sit in HTML comments, as the editor moves text between table
 * rows out of the table; `rowIf` names a field a row must have to be printed.
 */
function table(label: string, sources: string[], list: (k: SourceKeys) => string, columns: [
    string,
    string
  ][], rowIf?: string): TemplateField {
  return {
    group: 'tables',
    label: L + label,
    sources,
    text: (k, t) => {
      const loop = list(k);
      const open = `{{#${loop}}}${rowIf ? `{{#${rowIf}}}` : ''}`;
      const close = `${rowIf ? `{{/${rowIf}}}` : ''}{{/${loop}}}`;
      const head = columns.map(([heading]) => `<th>${t(L + heading)}</th>`).join('');
      const cells = columns
        .map(
          ([
            ,
            cell
          ]) => `<td>${cell}</td>`
        )
        .join('');
      return (
        `<table border="1" width="100%" cellpadding="4"><thead><tr>${head}</tr></thead>` +
        `<tbody><!-- ${open} --><tr>${cells}</tr><!-- ${close} --></tbody></table>`
      );
    }
  };
}

function permanentAddress(label: string, path: string): TemplateField {
  return {
    group: 'address',
    label: L + label,
    sources: ['address'],
    text: (k) => `{{${k.address}[addressType=PERMANENT].${path}}}`
  };
}

export const FIELDS: TemplateField[] = [
  value('member', 'memberName', 'client', 'displayName'),
  value('member', 'memberNo', 'client', 'accountNo'),
  value('member', 'memberStatus', 'client', 'status.value'),
  value('member', 'dateOfBirthBs', 'client', 'dateOfBirthBs'),
  value('member', 'dateOfBirthAd', 'client', 'dateOfBirthAd'),
  value('member', 'memberSinceBs', 'client', 'activationDateBs'),
  value('member', 'mobileNo', 'client', 'mobileNo'),
  value('member', 'gender', 'client', 'gender.name'),
  value('member', 'branch', 'client', 'officeName'),
  {
    group: 'member',
    label: L + 'groups',
    sources: ['client'],
    text: (k) => `{{#${k.client}.groups}}{{name}} {{/${k.client}.groups}}`
  },
  computed('member', 'memberAge', ['client'], 'memberAge'),
  value('member', 'occupation', 'kym', 'values.occupationDetail'),
  value('member', 'guardianName', 'kym', 'values.guardianName'),

  computed(
    'family',
    'fatherName',
    [
      'family',
      'relationships'
    ],
    'fatherName'
  ),
  computed(
    'family',
    'motherName',
    [
      'family',
      'relationships'
    ],
    'motherName'
  ),
  computed(
    'family',
    'grandfatherName',
    [
      'family',
      'relationships'
    ],
    'grandfatherName'
  ),
  computed(
    'family',
    'spouseName',
    [
      'family',
      'relationships'
    ],
    'spouseName'
  ),
  computed(
    'family',
    'fatherInLawName',
    [
      'family',
      'relationships'
    ],
    'fatherInLawName'
  ),
  computed('family', 'familyCount', ['family'], 'familyCount'),

  computed('address', 'addressLine', ['address'], 'addressLine'),
  computed('address', 'temporaryAddressLine', ['address'], 'temporaryAddressLine'),
  permanentAddress('province', 'provinceNameNp'),
  permanentAddress('district', 'districtNameNp'),
  permanentAddress('localLevel', 'localLevelNameNp'),
  permanentAddress('wardNo', 'wardNo'),
  permanentAddress('tole', 'tole'),

  value('loan', 'loanAccountNo', 'loan', 'accountNo'),
  value('loan', 'loanStatus', 'loan', 'status.value'),
  value('loan', 'loanProduct', 'loan', 'loanProductName'),
  value('loan', 'loanProductDescription', 'loan', 'loanProductDescription'),
  value('loan', 'loanPurpose', 'loan', 'loanPurposeName'),
  value('loan', 'proposedAmount', 'loan', 'proposedPrincipal'),
  value('loan', 'proposedAmountInWords', 'loan', 'proposedPrincipalInWords'),
  value('loan', 'approvedAmount', 'loan', 'approvedPrincipal'),
  value('loan', 'approvedAmountInWords', 'loan', 'approvedPrincipalInWords'),
  value('loan', 'loanAmount', 'loan', 'principal'),
  value('loan', 'loanAmountInWords', 'loan', 'principalInWords'),
  value('loan', 'annualInterestRate', 'loan', 'annualInterestRate'),
  value('loan', 'numberOfRepayments', 'loan', 'numberOfRepayments'),
  {
    group: 'loan',
    label: L + 'loanTerm',
    sources: ['loan'],
    text: (k) => `{{${k.loan}.termFrequency}} {{${k.loan}.termPeriodFrequencyType.value}}`
  },
  {
    group: 'loan',
    label: L + 'repaymentFrequency',
    sources: ['loan'],
    text: (k) => `{{${k.loan}.repaymentEvery}} {{${k.loan}.repaymentFrequencyType.value}}`
  },
  value('loan', 'loanOfficer', 'loan', 'loanOfficerName'),
  value('loan', 'submittedOnDateBs', 'loan', 'timeline.submittedOnDateBs'),
  value('loan', 'approvedOnDateBs', 'loan', 'timeline.approvedOnDateBs'),
  value('loan', 'expectedDisbursementDateBs', 'loan', 'timeline.expectedDisbursementDateBs'),
  value('loan', 'actualDisbursementDateBs', 'loan', 'timeline.actualDisbursementDateBs'),
  value('loan', 'expectedMaturityDateBs', 'loan', 'timeline.expectedMaturityDateBs'),

  ...[
    'loanTermInDays',
    'totalPrincipalDisbursed',
    'totalPrincipalExpected',
    'totalPrincipalPaid',
    'totalInterestCharged',
    'totalFeeChargesCharged',
    'totalPenaltyChargesCharged',
    'totalWaived',
    'totalWrittenOff',
    'totalRepaymentExpected',
    'totalRepayment',
    'totalPaidInAdvance',
    'totalPaidLate',
    'totalOutstanding'
  ].map((name) => value('schedule', name, 'loan', `repaymentSchedule.${name}`)),

  computed('appraisal', 'fiveCTotal', ['appraisal'], 'fiveCTotal'),
  value('appraisal', 'appraisalPurpose', 'appraisal', 'purpose'),
  value('appraisal', 'projectCost', 'appraisal', 'projectCost'),
  value('appraisal', 'projectCostInWords', 'appraisal', 'projectCostInWords'),
  value('appraisal', 'recommendedAmount', 'appraisal', 'recommended'),
  value('appraisal', 'recommendedAmountInWords', 'appraisal', 'recommendedInWords'),
  value('appraisal', 'appraisalOpinion', 'appraisal', 'opinion'),

  computed('office', 'cooperativeName', ['cooperative'], 'cooperativeName'),
  computed('office', 'cooperativeAddress', ['cooperative'], 'cooperativeAddress'),
  computed('office', 'headOfficeName', ['offices'], 'headOfficeName'),
  computed('office', 'todayBs', [], 'todayBs'),
  computed('office', 'annexNumber', [], 'annexNumber'),

  table('familyTable', ['family'], (k) => k.family, [
    [
      'colSn',
      '{{sn}}'
    ],
    [
      'colName',
      '{{fullName}}'
    ],
    [
      'colAge',
      '{{age}}'
    ],
    [
      'colOccupation',
      '{{profession}}'
    ],
    [
      'colRelationship',
      '{{relationship}}'
    ],
    [
      'colPhone',
      '{{mobileNumber}}'
    ]
  ]),
  table('guarantorTable', ['loan'], (k) => `${k.loan}.guarantors`, [
    [
      'colSn',
      '{{sn}}'
    ],
    [
      'colName',
      '{{fullName}}'
    ],
    [
      'colRelationship',
      '{{clientRelationshipType.name}}'
    ],
    [
      'colPhone',
      '{{mobileNumber}}'
    ],
    [
      'colGuaranteedAmount',
      '{{#guarantorFundingDetails}}{{amount}} {{/guarantorFundingDetails}}'
    ]
  ]),
  table('collateralTable', ['appraisal'], (k) => `${k.appraisal}.valuations`, [
    [
      'colSn',
      '{{sn}}'
    ],
    [
      'colOwner',
      '{{ownerName}}'
    ],
    [
      'colDistrict',
      '{{district}}'
    ],
    [
      'colMunicipality',
      '{{municipality}}'
    ],
    [
      'colWard',
      '{{ward}}'
    ],
    [
      'colPlotNo',
      '{{plotNo}}'
    ],
    [
      'colArea',
      '{{area}}'
    ],
    [
      'colNetValue',
      '{{netValue}}'
    ],
    [
      'colRecommended',
      '{{recommended}}'
    ],
    [
      'colValuedOn',
      '{{valuedOnBs}}'
    ]
  ]),
  table(
    'scheduleTable',
    ['loan'],
    (k) => `${k.loan}.repaymentSchedule.periods`,
    [
      [
        'colInstalmentNo',
        '{{period}}'
      ],
      [
        'colDueDate',
        '{{dueDateBs}}'
      ],
      [
        'colPrincipal',
        '{{principalDue}}'
      ],
      [
        'colInterest',
        '{{interestDue}}'
      ],
      [
        'colInstalment',
        '{{totalDueForPeriod}}'
      ],
      [
        'colPrincipalRemaining',
        '{{principalLoanBalanceOutstanding}}'
      ]
    ],
    // Period 0 is the disbursement row, not an instalment.
    'period'
  )
];

/** A data table's columns as fields, from `GET /datatables?apptable=m_loan|m_client`; system columns left out. */
export function dataTableFields(
  datatable: { registeredTableName: string; applicationTableName: string; columnHeaderData?: { columnName: string }[] },
  isSystemColumn: (column: string) => boolean,
  labelOf: (name: string) => string
): TemplateField[] {
  const name = datatable.registeredTableName;
  const id = `datatable:${name}`;
  const source: TemplateSource = {
    key: name,
    path: `v1/datatables/${name}/${datatable.applicationTableName === 'm_loan' ? '{loanId}' : '{clientId}'}`,
    loanOnly: datatable.applicationTableName === 'm_loan'
  };
  return (datatable.columnHeaderData ?? [])
    .filter((column) => !isSystemColumn(column.columnName))
    .map((column) => ({
      group: 'dataTables' as FieldGroup,
      label: `${labelOf(name)} › ${labelOf(column.columnName)}`,
      sources: [id],
      extraSources: { [id]: source },
      text: (k: SourceKeys) => `{{${k[id]}#0.${column.columnName}}}`
    }));
}
