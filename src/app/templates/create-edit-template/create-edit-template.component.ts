/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** Angular Imports */
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  ViewChild,
  inject,
  DestroyRef
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { concatMap, map } from 'rxjs';
import { FormGroup, FormBuilder, FormControl, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';

/** Custom Imports */
import { TranslateService } from '@ngx-translate/core';
import { TemplateField, ensureSources } from '../template-field-catalog';
import { DEVANAGARI_FONT } from '../template-merge';
import { TemplateFieldPickerComponent } from '../template-field-picker/template-field-picker.component';

/** Custom Services */
import { SettingsService } from 'app/settings/settings.service';
import { environment } from 'environments/environment';
import { TemplatesService } from '../templates.service';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ThemingService } from 'app/shared/theme-toggle/theming.service';
import { EditorComponent, EditorModule, TINYMCE_SCRIPT_SRC } from '@tinymce/tinymce-angular';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';

/**
 * Create Template Component.
 */
@Component({
  selector: 'mifosx-create-edit-template',
  templateUrl: './create-edit-template.component.html',
  styleUrls: ['./create-edit-template.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    FaIconComponent,
    EditorModule,
    TemplateFieldPickerComponent
  ],
  providers: [
    {
      provide: TINYMCE_SCRIPT_SRC,
      useValue: 'assets/tinymce/tinymce.min.js'
    }
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CreateEditComponent implements OnInit {
  private formBuilder = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private templateService = inject(TemplatesService);
  private themingService = inject(ThemingService);
  private destroyRef = inject(DestroyRef);
  private settingsService = inject(SettingsService);
  private cdr = inject(ChangeDetectorRef);
  private translate = inject(TranslateService);

  /** Each cooperative is its own tenant; mappers must read the one the user is signed in to. */
  private tenantIdentifier = this.settingsService.tenantIdentifier || environment.fineractPlatformTenantId;

  themeKey = this.themingService.theme.value;

  editorVisible = true;

  get tinymceConfig() {
    const isDark = this.themeKey === 'dark-theme';
    return {
      base_url: 'assets/tinymce',
      suffix: '.min',
      menubar: false,
      branding: false,
      height: 320,
      forced_root_block: false,
      statusbar: false,
      elementpath: false,
      resize: false,
      skin: isDark ? 'oxide-dark' : 'oxide',
      content_css: isDark ? 'dark' : 'default',
      // The editor's text lives in an iframe the app's theme cannot reach: give it both colours, never one alone.
      content_style:
        `body { font-family: ${DEVANAGARI_FONT}; } table { border-collapse: collapse; } ` +
        (isDark
          ? 'body { background-color: #1e293b !important; color: #f1f5f9 !important; }'
          : 'body { background-color: #ffffff !important; color: #111827 !important; }'),
      body_class: isDark ? 'dark-theme' : '',
      // `code` opens the HTML source, where a template's markup must be pasted.
      plugins: 'lists link table media codesample code',
      toolbar:
        'undo redo | blocks | bold italic underline | link | numlist bullist outdent indent | alignleft aligncenter alignright alignjustify | table media | removeformat | code'
    };
  }
  /** TinyMCE component reference */
  @ViewChild('tinymceEditor', { static: false }) tinymceEditor: EditorComponent;

  /** Template form. */
  templateForm: FormGroup;
  /** Create or Edit Template Data. */
  templateData: any;
  /** Template Mappers */
  mappers: any[] = [];
  /** Toggles Visibility of Advanced Options */
  showAdvanceOptions = false;
  /** mode */
  mode: 'create' | 'edit';

  /**
   * Retrieves the template data from `resolve`.
   * @param {FormBuilder} formBuilder Form Builder.
   * @param {ActivatedRoute} route Activated Route.
   * @param {Router} router Router for navigation.
   * @param {TemplateService} templateService Templates Service
   */
  constructor() {
    this.route.data
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data: { templateData: any; mode: 'create' | 'edit' }) => {
        this.templateData = data.templateData;
        this.mode = data.mode;
        if (this.mode === 'edit') {
          this.mappers = this.templateData.template.mappers.map((mapper: any) => ({
            mappersorder: mapper.mapperorder,
            mapperskey: new FormControl(mapper.mapperkey),
            mappersvalue: new FormControl(mapper.mappervalue)
          }));
          // A template saved without mappers still needs a row, which carries the Add button.
          if (this.mappers.length === 0) {
            this.mappers.push({ mappersorder: 0, mapperskey: new FormControl(''), mappersvalue: new FormControl('') });
          }
        }
      });

    // TinyMCE reads its skin once: a theme change rebuilds the editor. Both steps must redraw (OnPush), or the editor
    // is never removed and keeps the old theme: white text on the light page. The text survives in the form control.
    this.themingService.theme.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((theme) => {
      if (theme === this.themeKey) {
        return;
      }
      this.themeKey = theme;
      if (this.tinymceEditor?.editor) {
        this.templateForm?.get('text').setValue(this.getEditorContent(), { emitEvent: false });
      }
      this.editorVisible = false;
      this.cdr.markForCheck();
      setTimeout(() => {
        this.editorVisible = true;
        this.cdr.markForCheck();
      });
    });
  }

  ngOnInit() {
    this.createTemplateForm();
    this.buildDependencies();
  }

  /**
   * Creates the template form.
   */
  createTemplateForm() {
    if (this.mode === 'create') {
      this.templateForm = this.formBuilder.group({
        entity: [
          '',
          Validators.required
        ],
        type: [
          '',
          Validators.required
        ],
        name: [
          '',
          Validators.required
        ],
        text: [
          '',
          Validators.required
        ]
      });
    } else {
      this.templateForm = this.formBuilder.group({
        entity: [
          this.templateData.entities.find((entity: any) => entity.name === this.templateData.template.entity).id,
          Validators.required
        ],
        type: [
          this.templateData.types.find((type: any) => type.name === this.templateData.template.type).id,
          Validators.required
        ],
        name: [
          this.templateData.template.name,
          Validators.required
        ],
        text: [
          this.templateData.template.text,
          Validators.required
        ]
      });
    }
  }

  /**
   * Subscribe to value changes of entity to set default mapper.
   */
  buildDependencies() {
    this.templateForm
      .get('entity')
      .valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value: any) => {
        if (value === 0) {
          // client
          this.mappers.splice(0, 1, {
            mappersorder: 0,
            mapperskey: new FormControl('client'),
            mappersvalue: new FormControl('v1/clients/{{clientId}}?tenantIdentifier=' + this.tenantIdentifier)
          });
        } else {
          // loan
          this.mappers.splice(0, 1, {
            mappersorder: 0,
            mapperskey: new FormControl('loan'),
            mappersvalue: new FormControl(
              'v1/loans/{{loanId}}?associations=all&tenantIdentifier=' + this.tenantIdentifier
            )
          });
        }
        this.setEditorContent('');
        this.templateForm.get('text').setValue('');
      });
    if (this.mode === 'create') {
      this.templateForm.get('entity').patchValue(0);
    }
  }

  /**
   * Adds a mapper.
   */
  addMapper() {
    this.mappers.push({
      mappersorder: this.mappers.length,
      mapperskey: new FormControl(''),
      mappersvalue: new FormControl('')
    });
  }

  /**
   * Removes a mapper
   * @param {any} index Mapper Index
   */
  removeMapper(index: any) {
    this.mappers.splice(index, 1);
  }

  /**
   * Inserts a picked field, first adding the mappers it needs. A mapper the template already has for the same data is
   * reused under its own key; none is changed or removed.
   */
  insertField(field: TemplateField) {
    const current = this.mappers.map((m: any) => ({ key: m.mapperskey.value, value: m.mappersvalue.value }));
    const { keys, added } = ensureSources(
      current,
      field.sources,
      this.templateForm.get('entity').value,
      this.tenantIdentifier,
      field.extraSources
    );
    if (field.sources.some((id) => !keys[id])) {
      return;
    }
    for (const mapper of added) {
      const row = { mapperskey: new FormControl(mapper.key), mappersvalue: new FormControl(mapper.value) };
      const blank = this.mappers.findIndex((m: any) => !m.mapperskey.value && !m.mappersvalue.value);
      if (blank >= 0) {
        this.mappers[blank] = { mappersorder: blank, ...row };
      } else {
        this.mappers.push({ mappersorder: this.mappers.length, ...row });
      }
    }
    this.addText(field.text(keys, (key) => this.translate.instant(key)));
  }

  /**
   * Adds text to the editor at cursor position.
   * @param {string} label Template parameter label.
   */
  addText(label: string) {
    this.tinymceEditor?.editor?.insertContent(label);
  }

  /**
   * Gets the contents of the editor.
   */
  getEditorContent() {
    return this.tinymceEditor?.editor?.getContent({ format: 'html' }) || '';
  }

  /**
   * Sets the contents of the editor.
   * @param {string} content Editor Content
   */
  setEditorContent(content: string) {
    if (this.tinymceEditor?.editor) {
      this.tinymceEditor.editor.setContent(content || '');
    }
    return '';
  }

  /**
   * Submits a template.
   */
  submit() {
    const template: any = {
      ...this.templateForm.value,
      // Fineract reads `mapperorder`, `mapperkey` and `mappervalue`; any other name is dropped silently.
      mappers: this.mappers
        .filter((mapper: any) => mapper.mapperskey.value && mapper.mappersvalue.value)
        .map((mapper: any, index: number) => ({
          mapperorder: index,
          mapperkey: mapper.mapperskey.value,
          mappervalue: mapper.mappersvalue.value
        })),
      text: this.getEditorContent()
    };
    if (this.mode === 'create') {
      // Creating a template does not save its mappers (only an update does), so save them right after.
      this.templateService
        .createTemplate(template)
        .pipe(
          concatMap((response: any) =>
            this.templateService.updateTemplate(template, response.resourceId).pipe(map(() => response))
          )
        )
        .subscribe((response: any) => {
          this.router.navigate(
            [
              '../',
              response.resourceId
            ],
            { relativeTo: this.route }
          );
        });
    } else {
      this.templateService.updateTemplate(template, this.templateData.template.id).subscribe(() => {
        this.router.navigate(['../'], { relativeTo: this.route });
      });
    }
  }

  /**
   * TrackBy function for mappers array to improve ngFor performance.
   * @param {number} index Index of the item
   * @returns {number} Index as unique identifier
   */
  trackByMapperIndex(index: number): number {
    return index;
  }

  /**
   * TrackBy function for entities dropdown to improve ngFor performance.
   * @param {number} index Index of the item
   * @param {any} entity Entity object
   * @returns {number} Entity ID as unique identifier
   */
  trackByEntityId(index: number, entity: any): number {
    return entity.id;
  }

  /**
   * TrackBy function for types dropdown to improve ngFor performance.
   * @param {number} index Index of the item
   * @param {any} type Type object
   * @returns {number} Type ID as unique identifier
   */
  trackByTypeId(index: number, type: any): number {
    return type.id;
  }
}
