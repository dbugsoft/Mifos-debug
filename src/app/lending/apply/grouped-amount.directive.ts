/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Directive, ElementRef, HostListener, forwardRef, inject } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { grouped } from 'app/coop-dashboard/coop-format';

/**
 * A whole-number input that shows lakh/crore grouping as it is typed (2,00,000) while the form control keeps the
 * plain number (200000). Digits only; an empty box is null.
 */
@Directive({
  selector: 'input[mifosxGroupedAmount]',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => GroupedAmountDirective),
      multi: true
    }
  ]
})
export class GroupedAmountDirective implements ControlValueAccessor {
  private el = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  private onChange: (value: number | null) => void = () => {};
  private onTouched: () => void = () => {};

  @HostListener('input')
  typed(): void {
    const box = this.el;
    // Keep the caret after the same number of digits once the commas move.
    const digitsBeforeCaret = box.value.slice(0, box.selectionStart ?? 0).replace(/\D/g, '').length;
    const digits = box.value.replace(/\D/g, '');
    const value = digits ? Number(digits) : null;
    box.value = value == null ? '' : grouped(value);
    let caret = 0;
    for (let seen = 0; caret < box.value.length && seen < digitsBeforeCaret; caret++) {
      if (/\d/.test(box.value[caret])) {
        seen++;
      }
    }
    box.setSelectionRange(caret, caret);
    this.onChange(value);
  }

  @HostListener('blur')
  blurred(): void {
    this.onTouched();
  }

  writeValue(value: number | null): void {
    this.el.value = value == null ? '' : grouped(value);
  }

  registerOnChange(fn: (value: number | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.el.disabled = disabled;
  }
}
