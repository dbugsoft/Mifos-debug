/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTab, MatTabGroup } from '@angular/material/tabs';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { EMPTY } from 'rxjs';
import { catchError, debounceTime, startWith, switchMap, tap } from 'rxjs/operators';
import moment from 'moment';
import { saveBlob } from 'app/compliance/governance/elections/elections.utils';
import { OrganizationService } from 'app/organization/organization.service';
import { NepaliDateInputComponent } from 'app/shared/nepali-date-input/nepali-date-input.component';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { SystemService } from '../../system.service';
import { SurveyResults, SurveyResultsQuery, SurveyResultsSummary } from '../survey.model';

/** One row of the branch or period comparison: a group and its summary. */
interface Group {
  name: string;
  summary: SurveyResultsSummary;
}

/**
 * System › Manage Surveys › a survey › Results (fineract-dbug #166/#167): each question's answers for the whole
 * office, per branch and per day, week or BS month, from GET /v1/nepal/surveys/{id}/results, with its CSV download.
 */
@Component({
  selector: 'mifosx-survey-results',
  templateUrl: './survey-results.component.html',
  styleUrls: ['./survey-results.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatProgressBar,
    MatTabGroup,
    MatTab,
    FaIconComponent,
    NepaliDateInputComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SurveyResultsComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private systemService = inject(SystemService);
  private organization = inject(OrganizationService);
  private destroyRef = inject(DestroyRef);

  private readonly surveyId: string = this.route.parent.snapshot.params['id'];

  readonly filters = new FormGroup({
    // '' is the user's own office: mat-select shows no label for a null value.
    officeId: new FormControl<number | ''>(''),
    from: new FormControl<Date | null>(null),
    to: new FormControl<Date | null>(null),
    period: new FormControl<string>('month')
  });
  readonly periods = [
    'day',
    'week',
    'month'
  ];
  readonly offices = signal<{ id: number; name: string }[]>([]);
  readonly results = signal<SurveyResults | null>(null);
  readonly loading = signal(false);
  /** The branch or period opened under its comparison table. */
  readonly selectedBranch = signal<Group | null>(null);
  readonly selectedPeriod = signal<Group | null>(null);

  readonly branches = computed<Group[]>(() =>
    (this.results()?.branches ?? []).map((b) => ({ name: b.office, summary: b.summary }))
  );
  readonly periodGroups = computed<Group[]>(() =>
    (this.results()?.periods ?? []).map((p) => ({ name: p.label, summary: p.summary }))
  );

  ngOnInit(): void {
    this.organization
      .getOffices()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (offices: any[]) => this.offices.set(offices ?? []), error: () => this.offices.set([]) });
    this.filters.valueChanges
      .pipe(
        startWith(this.filters.value),
        debounceTime(200),
        tap(() => this.loading.set(true)),
        // A refused call (bad dates, no permission) shows the app's error alert and leaves the filters working.
        switchMap(() =>
          this.systemService.getSurveyResults(this.surveyId, this.query()).pipe(
            catchError(() => {
              this.loading.set(false);
              return EMPTY;
            })
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((r) => {
        this.results.set(r);
        this.selectedBranch.set(null);
        this.selectedPeriod.set(null);
        this.loading.set(false);
      });
  }

  download(): void {
    this.systemService
      .getSurveyResultsCsv(this.surveyId, this.query())
      .subscribe((blob) => saveBlob(blob, `survey-${this.surveyId}-results.csv`));
  }

  /** The average of a question in a group, or a dash when nobody answered it. */
  average(summary: SurveyResultsSummary, questionId: number): number | null {
    return summary.questions.find((q) => q.questionId === questionId)?.averageValue ?? null;
  }

  private query(): SurveyResultsQuery {
    const f = this.filters.value;
    const day = (d: Date | null) => (d ? moment(d).format('YYYY-MM-DD') : null);
    return { officeId: f.officeId || null, from: day(f.from), to: day(f.to), period: f.period };
  }
}
