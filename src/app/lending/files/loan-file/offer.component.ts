/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  ViewEncapsulation,
  computed,
  inject,
  input,
  signal
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { grouped } from 'app/coop-dashboard/coop-format';
import { SettingsService } from 'app/settings/settings.service';
import { DualDateComponent } from 'app/shared/dual-date/dual-date.component';
import { NepaliDateInputComponent } from 'app/shared/nepali-date-input/nepali-date-input.component';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { amountInWords } from 'app/templates/template-computed-fields';
import { forkJoin, map } from 'rxjs';
import { businessToday } from '../../appraisal/appraisal.service';
import { LetterSources, OfferService, OfferView } from './offer.service';

const CONDITIONS_MAX = 10;
const CONDITION_MAX = 500;

/**
 * The Offer section of an approved loan's file (fineract-dbug #435, contract in docs/lending.md "Offer letter"):
 * the letter built from Fineract's loan, issue it, then record it accepted (date, signed copy if any) or declined
 * (reason). Printing is the browser's own until the template (#430).
 */
@Component({
  selector: 'mifosx-loan-offer',
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    NepaliDateInputComponent,
    DualDateComponent
  ],
  encapsulation: ViewEncapsulation.None,
  templateUrl: './offer.component.html',
  styleUrl: './offer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoanOfferComponent implements OnInit {
  private offers = inject(OfferService);
  private fb = inject(FormBuilder);
  private translate = inject(TranslateService);
  private destroyRef = inject(DestroyRef);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly loanId = input.required<number>();
  readonly clientId = input.required<number>();
  readonly registerNumber = input<string | null>(null);

  readonly view = signal<OfferView | null>(null);
  readonly src = signal<LetterSources | null>(null);
  readonly failed = signal(false);
  readonly busy = signal(false);
  readonly mode = signal<'accept' | 'decline' | null>(null);
  readonly fileName = signal('');
  /** "Today" as the server checks the signed date: the business date. */
  readonly today = businessToday(inject(SettingsService).businessDate).toDate();
  readonly grouped = grouped;
  readonly words = amountInWords;

  readonly conditions = this.fb.control('', [Validators.maxLength(CONDITIONS_MAX * (CONDITION_MAX + 1))]);
  readonly acceptForm = this.fb.group({
    date: [
      this.today,
      Validators.required
    ],
    documentId: [null as number | null]
  });
  readonly declineForm = this.fb.group({
    reason: [
      '',
      [
        Validators.required,
        Validators.maxLength(2000)
      ]
    ]
  });

  readonly loan = computed(() => this.src()?.loan);
  readonly offer = computed(() => this.view()?.offer);
  /** The clerk's lines, one condition per line; the issued letter shows the saved ones. */
  readonly shownConditions = computed(() => (this.typed().length ? this.typed() : (this.offer()?.conditions ?? [])));
  private typed = signal<string[]>([]);
  readonly periods = computed<any[]>(() =>
    (this.loan()?.repaymentSchedule?.periods ?? []).filter((p: any) => p.period != null)
  );
  /** One amount when every instalment but the last is the same; else the letter says "see the schedule". */
  readonly instalment = computed<number | null>(() => {
    const ps = this.periods();
    const first = ps[0]?.totalDueForPeriod;
    return first != null && ps.slice(0, -1).every((p) => p.totalDueForPeriod === first) ? first : null;
  });
  readonly guarantors = computed<any[]>(() => this.src()?.guarantors ?? this.loan()?.guarantors ?? []);
  /** The language now, as a signal, so the address below follows a switch made on the page. */
  private lang = toSignal(this.translate.onLangChange.pipe(map((e) => e.lang)), {
    initialValue: this.translate.currentLang
  });
  readonly address = computed(() => {
    const a = this.src()?.address?.find((x: any) => x.addressType === 'PERMANENT');
    if (!a) {
      return '';
    }
    const np = this.lang()?.startsWith('ne');
    return [
      a.tole,
      `${np ? a.localLevelNameNp : a.localLevelNameEn}-${a.wardNo}`,
      np ? a.districtNameNp : a.districtNameEn
    ]
      .filter(Boolean)
      .join(', ');
  });
  readonly cooperative = computed(() => {
    const c = this.src()?.cooperative;
    return Array.isArray(c) ? c[0] : c;
  });
  readonly approvedBy = computed(() => {
    const d = this.src()?.approval?.decisions?.find((x) => x.level && x.outcome === 'APPROVE' && !x.voidedAt);
    return d
      ? [
          d.levelLabel,
          d.meetingDecision
        ]
          .filter(Boolean)
          .join(', ')
      : '';
  });
  readonly lands = computed(() => this.src()?.appraisal?.valuations ?? []);
  readonly issuedOn = computed(() => this.offer()?.issuedOn);
  readonly acceptMin = computed(() => this.toDate(this.offer()?.issuedOn));

  ngOnInit(): void {
    forkJoin({
      view: this.offers.get(this.loanId()),
      src: this.offers.letter(this.loanId(), this.clientId())
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ view, src }) => {
          this.view.set(view);
          this.src.set(src);
        },
        error: () => this.failed.set(true)
      });
  }

  close(): void {
    this.acceptForm.reset({ date: this.today, documentId: null });
    this.declineForm.reset({ reason: '' });
    this.fileName.set('');
    this.conditions.reset('');
    this.typed.set([]);
    this.mode.set(null);
  }

  /**
   * Prints a copy of the letter placed straight on the body: inside the app's scrolling panels it is cut off after
   * the first screen.
   */
  print(): void {
    const letter = this.host.nativeElement.querySelector('.letter');
    if (!letter) {
      return;
    }
    const sheet = document.createElement('div');
    sheet.className = 'offer-print offer-sheet';
    sheet.append(letter.cloneNode(true));
    document.body.append(sheet);
    document.body.classList.add('printing-offer');
    window.print();
    document.body.classList.remove('printing-offer');
    sheet.remove();
  }

  /** One condition per line; blank lines are dropped here, the rest of the rules are the server's. */
  readLines(): string[] {
    return (this.conditions.value ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
  }

  onTyping(): void {
    this.typed.set(this.readLines());
  }

  get tooMany(): boolean {
    return this.readLines().length > CONDITIONS_MAX || this.readLines().some((l) => l.length > CONDITION_MAX);
  }

  issue(): void {
    if (!this.tooMany) {
      this.run(this.offers.issue(this.loanId(), this.readLines()));
    }
  }

  upload(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    this.busy.set(true);
    this.offers.uploadSigned(this.loanId(), file).subscribe({
      next: (res) => {
        this.acceptForm.controls.documentId.setValue(res?.resourceId ?? null);
        this.fileName.set(file.name);
        this.busy.set(false);
      },
      error: () => this.busy.set(false)
    });
  }

  accept(): void {
    if (this.acceptForm.invalid) {
      this.acceptForm.markAllAsTouched();
      return;
    }
    const { date, documentId } = this.acceptForm.getRawValue();
    this.run(this.offers.accept(this.loanId(), this.iso(date as Date), documentId));
  }

  decline(): void {
    const reason = this.declineForm.value.reason?.trim();
    if (this.declineForm.invalid || !reason) {
      this.declineForm.markAllAsTouched();
      return;
    }
    this.run(this.offers.decline(this.loanId(), reason));
  }

  /** Fineract sends dates as [y, m, d]; ours as yyyy-MM-dd. */
  private toDate(d: string | undefined): Date | null {
    return d ? new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) : null;
  }

  private iso(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  private run(call: ReturnType<OfferService['decline']>): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    call.subscribe({
      next: (v) => {
        this.view.set(v);
        this.close();
        this.busy.set(false);
      },
      error: () => this.refresh()
    });
  }

  /** After a refusal the offer may have moved on (another clerk, a changed loan): read it again. */
  private refresh(): void {
    const before = this.view()?.state;
    this.offers.get(this.loanId()).subscribe({
      next: (v) => {
        this.view.set(v);
        // keep what was typed when the refusal was only about a field
        if (v.state !== before) {
          this.close();
        }
        this.busy.set(false);
      },
      error: () => this.busy.set(false)
    });
  }
}
