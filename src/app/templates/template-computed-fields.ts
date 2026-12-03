/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/**
 * Fields added to a template's data after its mappers ran, so template text can print them like any other value.
 * A field the mappers already returned is never overwritten.
 *
 * - `<name>Bs` beside every date field (name ending in `Date`, starting with `date` such as `dateOfBirth`, or
 *   `valuedOn`): the Bikram Sambat date, `{{client.dateOfBirthBs}}`,
 *   `{{#loan.repaymentSchedule.periods}}{{dueDateBs}}{{/…}}`. Missing when the date is empty or outside the BS
 *   calendar (never guessed), as with the `adToBs` pipe.
 * - `<name>Ad` beside the same fields when the API sends them as `[year, month, day]`: `2026-11-18`, instead of
 *   `{{client.dateOfBirth#0}}-{{client.dateOfBirth#1}}-{{client.dateOfBirth#2}}`.
 * - `<name>InWords` beside every number whose name ends in `amount`, `principal`, `value`, `cost` or `loan` (any
 *   case): the rupees in Nepali words (अक्षरेपी), `{{loan.approvedPrincipalInWords}}`.
 *
 * The rest read the data by what a mapper fetches (`sources`, by template-field-catalog's source ids), whatever key
 * the template gave it, so templates with their own mapper keys get them too:
 *
 * - `fiveCTotal`: the 5C score the server worked out (`result.score` of the appraisal); never scored here.
 * - `fatherName`, `motherName`, `grandfatherName` (paternal, else any), `spouseName`, `fatherInLawName`,
 *   `familyCount`, and `fullName` and `sn` (row number) on each family member. The relationship is the backend's
 *   code for the member's relationship value (`v1/nepal/relationships`); without that list, the value's own default
 *   name ("Father").
 * - `addressLine`, `temporaryAddressLine`: "पालिका वडा नं. X, टोल, जिल्ला".
 * - `fullName` and `sn` on each guarantor, `sn` on each property valuation.
 * - `headOfficeName`: the office without a parent. An office record, not the cooperative's registered name.
 * - `cooperativeName`, `cooperativeAddress`: the cooperative's registered name and address (template-field-catalog's
 *   COOPERATIVE_TABLE).
 * - `memberAge`: the member's age in whole years, from the date of birth.
 * - On the appraisal's 5C form: ticks for the answers and the server's score per area (see addFiveCForm).
 */
export function addComputedFields(
  values: Record<string, unknown>,
  toBs: (date: unknown) => string,
  sources: Record<string, any> = {}
): Record<string, unknown> {
  walk(values, toBs);
  const set = (name: string, value: unknown) => {
    if (value !== undefined && value !== null && value !== '' && !(name in values)) {
      values[name] = value;
    }
  };

  const score = (sources['appraisal'] ?? (values['appraisal'] as any))?.result?.score;
  set('fiveCTotal', typeof score === 'number' ? score : undefined);

  const family = sources['family'];
  if (Array.isArray(family)) {
    const codes = new Map<unknown, string>(
      (Array.isArray(sources['relationships']) ? sources['relationships'] : []).map((r: any) => [
        r.codeValueId,
        r.code
      ])
    );
    numberRows(family);
    const people = family.map((member: any) => {
      setOn(member, 'fullName', joinName(member?.firstName, member?.middleName, member?.lastName));
      const code =
        codes.get(member?.relationshipId) ??
        DEFAULT_RELATIONSHIPS[
          String(member?.relationship ?? '')
            .trim()
            .toLowerCase()
        ];
      return { code, name: member?.fullName };
    });
    for (const [
      name,
      wanted
    ] of FAMILY_FIELDS) {
      set(name, wanted.map((code) => people.find((p) => p.code === code && p.name)?.name).find(Boolean));
    }
    set('familyCount', family.length);
  }

  const addresses = sources['address'];
  if (Array.isArray(addresses)) {
    set('addressLine', addressLine(addresses.find((a: any) => a?.addressType === 'PERMANENT')));
    set('temporaryAddressLine', addressLine(addresses.find((a: any) => a?.addressType === 'TEMPORARY')));
  }

  const guarantors = sources['loan']?.guarantors;
  if (Array.isArray(guarantors)) {
    numberRows(guarantors);
    guarantors.forEach((g: any) => setOn(g, 'fullName', joinName(g?.firstname, g?.lastname)));
  }
  if (Array.isArray(sources['appraisal']?.valuations)) {
    numberRows(sources['appraisal'].valuations);
  }
  addFiveCForm(sources['appraisal'], set);

  const born = sources['client']?.dateOfBirth;
  if (Array.isArray(born) && born.length >= 3) {
    const today = new Date();
    const beforeBirthday =
      today.getMonth() + 1 < born[1] || (today.getMonth() + 1 === born[1] && today.getDate() < born[2]);
    set('memberAge', today.getFullYear() - born[0] - (beforeBirthday ? 1 : 0));
  }

  const cooperative = Array.isArray(sources['cooperative']) ? sources['cooperative'][0] : sources['cooperative'];
  set('cooperativeName', String(cooperative?.coop_name ?? '').trim());
  set('cooperativeAddress', String(cooperative?.coop_address ?? '').trim());

  const offices = sources['offices'];
  if (Array.isArray(offices)) {
    set('headOfficeName', offices.find((o: any) => o && o.parentId == null)?.name);
  }
  return values;
}

/**
 * The cooperative's own 5C form as the appraisal API returns it, made printable: `sn` on each area and line, `✓` in
 * `markGood`/`markOk`/`markWeak` for the answer given, the area's `score` from the server's result, and its
 * `maxScore` (points for "good" on every line). `fiveCMax` is the form's full marks.
 */
function addFiveCForm(appraisal: any, set: (name: string, value: unknown) => void): void {
  if (!Array.isArray(appraisal?.form)) {
    return;
  }
  numberRows(appraisal.form);
  let fullMarks = 0;
  for (const area of appraisal.form) {
    const lines = Array.isArray(area?.lines) ? area.lines : [];
    numberRows(lines);
    const maxScore = (Number(area?.good) || 0) * lines.length;
    fullMarks += maxScore;
    setOn(area, 'maxScore', maxScore);
    const score = appraisal.result?.areas?.[area?.code];
    if (typeof score === 'number') {
      setOn(area, 'score', score);
    }
    for (const line of lines) {
      const answer = appraisal.answers?.[line?.code];
      setOn(line, 'markGood', answer === 'GOOD' ? '✓' : '');
      setOn(line, 'markOk', answer === 'OK' ? '✓' : '');
      setOn(line, 'markWeak', answer === 'WEAK' ? '✓' : '');
    }
  }
  set('fiveCMax', fullMarks);
}

/**
 * The annex number in a template's name, for its heading (`अनुसूची–{{annexNumber}}`): "अनुसूची–२ (क) ऋण माग पत्र"
 * and "अनुसूची २(क) – ऋण माग फाराम" both give "२ (क)" / "२(क)" as written; '' when the name has none.
 */
export function annexNumberOf(templateName: string | null | undefined): string {
  const match = /^\s*अनुसूची\s*[–—-]?\s*([०-९0-9]+(?:\s*\([^)]*\))?)/.exec(templateName ?? '');
  return match ? match[1].trim() : '';
}

/** The backend's relationship codes (fineract-dbug 040-relationship-list.xml) by their default names. */
const DEFAULT_RELATIONSHIPS: Record<string, string> = {
  father: 'FATHER',
  mother: 'MOTHER',
  spouse: 'SPOUSE',
  'paternal grandfather': 'PATERNAL_GRANDFATHER',
  grandfather: 'GRANDFATHER',
  'father-in-law': 'FATHER_IN_LAW'
};

const FAMILY_FIELDS: [
  string,
  string[]
][] = [
  [
    'fatherName',
    ['FATHER']
  ],
  [
    'motherName',
    ['MOTHER']
  ],
  [
    'spouseName',
    ['SPOUSE']
  ],
  [
    'grandfatherName',
    [
      'PATERNAL_GRANDFATHER',
      'GRANDFATHER'
    ]
  ],
  [
    'fatherInLawName',
    ['FATHER_IN_LAW']
  ]
];

function joinName(...parts: unknown[]): string {
  return parts
    .map((part) => String(part ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

function addressLine(a: any): string {
  if (!a) {
    return '';
  }
  const place = joinName(a.localLevelNameNp, a.wardNo != null && a.wardNo !== '' ? `वडा नं. ${a.wardNo}` : '');
  return [
    place,
    String(a.tole ?? '').trim(),
    String(a.districtNameNp ?? '').trim()
  ]
    .filter(Boolean)
    .join(', ');
}

function numberRows(rows: any[]): void {
  rows.forEach((row, i) => setOn(row, 'sn', i + 1));
}

function setOn(record: any, name: string, value: unknown): void {
  if (record && typeof record === 'object' && value !== '' && !(name in record)) {
    record[name] = value;
  }
}

function walk(node: unknown, toBs: (date: unknown) => string): void {
  if (Array.isArray(node)) {
    node.forEach((item) => walk(item, toBs));
    return;
  }
  if (!node || typeof node !== 'object') {
    return;
  }
  const record = node as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const value = record[key];
    if (DATE_KEY.test(key)) {
      const bs = toBs(value);
      if (bs && !(`${key}Bs` in record)) {
        record[`${key}Bs`] = bs;
      }
      if (isDateTuple(value) && !(`${key}Ad` in record)) {
        record[`${key}Ad`] = value
          .slice(0, 3)
          .map((part, i) => String(part).padStart(i ? 2 : 4, '0'))
          .join('-');
      }
    } else if (typeof value === 'number' && AMOUNT_KEY.test(key) && !(`${key}InWords` in record)) {
      const words = amountInWords(value);
      if (words) {
        record[`${key}InWords`] = words;
      }
    }
    walk(value, toBs);
  }
}

const DATE_KEY = /Date$|^date[A-Z]|^valuedOn$/;
const AMOUNT_KEY = /(amount|principal|value|cost|loan)$/i;

function isDateTuple(value: unknown): value is number[] {
  return Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every(Number.isInteger);
}

/** 0–99 in Nepali: they are separate words, not built from tens and units. */
const NUMBERS = (
  ' एक दुई तीन चार पाँच छ सात आठ नौ दश एघार बाह्र तेह्र चौध पन्ध्र सोह्र सत्र अठार उन्नाइस बीस' +
  ' एक्काइस बाइस तेइस चौबीस पच्चीस छब्बीस सत्ताइस अठ्ठाइस उनन्तीस तीस एकतीस बत्तीस तेत्तीस चौँतीस पैँतीस छत्तीस सैँतीस' +
  ' अठतीस उनन्चालीस चालीस एकचालीस बयालीस त्रिचालीस चवालीस पैँतालीस छयालीस सतचालीस अठचालीस उनन्पचास पचास एकाउन्न' +
  ' बाउन्न त्रिपन्न चवन्न पचपन्न छपन्न सन्ताउन्न अन्ठाउन्न उनन्साठी साठी एकसट्ठी बयसट्ठी त्रिसट्ठी चौंसट्ठी पैंसट्ठी' +
  ' छयसट्ठी सतसट्ठी अठसट्ठी उनन्सत्तरी सत्तरी एकहत्तर बहत्तर त्रिहत्तर चौहत्तर पचहत्तर छयहत्तर सतहत्तर अठहत्तर उनासी' +
  ' असी एकासी बयासी त्रियासी चौरासी पचासी छयासी सतासी अठासी उनान्नब्बे नब्बे एकानब्बे बयानब्बे त्रियानब्बे चौरानब्बे' +
  ' पन्चानब्बे छयानब्बे सन्तानब्बे अन्ठानब्बे उनान्सय'
).split(' ');

/** Nepali groups as 1,00,00,000: करोड, लाख, हजार, सय; above 99 करोड the करोड count is spelled the same way. */
function inWords(n: number): string {
  if (n === 0) {
    return 'शून्य';
  }
  const crore = Math.floor(n / 10000000);
  return [
    crore ? `${inWords(crore)} करोड` : '',
    named(Math.floor(n / 100000) % 100, 'लाख'),
    named(Math.floor(n / 1000) % 100, 'हजार'),
    named(Math.floor(n / 100) % 10, 'सय'),
    NUMBERS[n % 100]
  ]
    .filter(Boolean)
    .join(' ');
}

function named(count: number, unit: string): string {
  return count ? `${NUMBERS[count]} ${unit}` : '';
}

/** "एक लाख पचास हजार रुपैयाँ मात्र"; paisa when there are any; '' for no amount or a negative one. */
export function amountInWords(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount) || amount < 0) {
    return '';
  }
  const totalPaisa = Math.round(amount * 100);
  const rupees = Math.floor(totalPaisa / 100);
  const paisa = totalPaisa % 100;
  return paisa ? `${inWords(rupees)} रुपैयाँ ${NUMBERS[paisa]} पैसा मात्र` : `${inWords(rupees)} रुपैयाँ मात्र`;
}
