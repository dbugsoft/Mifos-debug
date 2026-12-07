/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { catchError, forkJoin, map, of } from 'rxjs';
import {
  MatAccordion,
  MatExpansionPanel,
  MatExpansionPanelHeader,
  MatExpansionPanelTitle
} from '@angular/material/expansion';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { Datatables } from 'app/core/utils/datatables';
import { LoansService } from 'app/loans/loans.service';
import { ClientsService } from 'app/clients/clients.service';
import {
  FIELDS,
  FIELD_GROUPS,
  FieldGroup,
  TemplateField,
  dataTableFields,
  fieldAvailable
} from '../template-field-catalog';

/** The fields a template can use, by group, with a search; picking one emits it for the editor to insert. */
@Component({
  selector: 'mifosx-template-field-picker',
  templateUrl: './template-field-picker.component.html',
  styleUrls: ['./template-field-picker.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatAccordion,
    MatExpansionPanel,
    MatExpansionPanelHeader,
    MatExpansionPanelTitle
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TemplateFieldPickerComponent {
  private translate = inject(TranslateService);
  private datatables = inject(Datatables);

  /** 0 client, 1 loan: the template's entity. */
  readonly entity = input.required<number>();
  readonly picked = output<TemplateField>();

  readonly search = signal('');

  /** The tenant's own data tables on members and loans; one that cannot be read adds no fields. */
  private readonly dataTables = toSignal(
    forkJoin([
      inject(LoansService)
        .getLoanDataTables()
        .pipe(catchError(() => of([]))),
      inject(ClientsService)
        .getClientDatatables()
        .pipe(catchError(() => of([])))
    ]).pipe(
      map((lists: any[]) =>
        lists.flat().flatMap((table: any) =>
          dataTableFields(
            table,
            (column) => this.datatables.isSystemColumn(column),
            (name) => this.datatables.toDisplayLabel(name)
          )
        )
      )
    ),
    { initialValue: [] as TemplateField[] }
  );

  readonly groups = computed(() => {
    const words = this.search().trim().toLowerCase();
    const fields = [
      ...FIELDS,
      ...this.dataTables()
    ].filter(
      (field) => fieldAvailable(field, this.entity()) && (!words || this.labelOf(field).toLowerCase().includes(words))
    );
    return FIELD_GROUPS.map((group: FieldGroup) => ({
      group,
      fields: fields.filter((field) => field.group === group)
    })).filter((entry) => entry.fields.length > 0);
  });

  labelOf(field: TemplateField): string {
    return field.group === 'dataTables' ? field.label : this.translate.instant(field.label);
  }
}
