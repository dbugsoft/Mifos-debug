/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

export class Survey {
  id: number;
  key: string;
  name: string;
  countryCode: string;
  description: string;
  questionDatas: Array<QuestionData>;
}

export class QuestionData {
  id: number;
  key: string;
  sequenceNo: number;
  text: string;
  description: string;
  responseDatas: Array<ResponseData>;
}

export class ResponseData {
  id: number;
  sequenceNo: number;
  text: string;
  value: number;
}

/** GET /v1/nepal/surveys/{id}/results (fineract-dbug #166, docs/survey-results.md). */
export interface SurveyResults {
  surveyId: number;
  surveyKey: string;
  surveyName: string;
  office: string;
  from?: string;
  to?: string;
  period: 'DAY' | 'WEEK' | 'MONTH';
  overall: SurveyResultsSummary;
  branches: { officeId: number; office: string; summary: SurveyResultsSummary }[];
  periods: { start: string; end: string; label: string; summary: SurveyResultsSummary }[];
}

export interface SurveyResultsSummary {
  respondents: number;
  questions: SurveyResultsQuestion[];
}

export interface SurveyResultsQuestion {
  questionId: number;
  key: string;
  text: string;
  answered: number;
  unanswered: number;
  averageValue?: number;
  options: { optionId: number; text: string; value: number; count: number; percent: number }[];
}

/** The filters the results call takes; empty ones are left out. */
export interface SurveyResultsQuery {
  officeId?: number | null;
  from?: string | null;
  to?: string | null;
  period?: string | null;
}
