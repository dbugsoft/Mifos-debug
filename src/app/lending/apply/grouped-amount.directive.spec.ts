/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { GroupedAmountDirective } from './grouped-amount.directive';

@Component({
  template: '<input mifosxGroupedAmount [formControl]="amount" />',
  imports: [
    ReactiveFormsModule,
    GroupedAmountDirective
  ]
})
class HostComponent {
  amount = new FormControl<number | null>(null);
}

describe('GroupedAmountDirective', () => {
  function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const box: HTMLInputElement = fixture.nativeElement.querySelector('input');
    const type = (text: string) => {
      box.value = text;
      box.dispatchEvent(new Event('input'));
    };
    return { host: fixture.componentInstance, box, type };
  }

  it('shows a value given by the form in lakh/crore grouping', () => {
    const { host, box } = setup();
    host.amount.setValue(800000);
    expect(box.value).toBe('8,00,000');
  });

  it('groups what is typed and keeps the plain number in the form', () => {
    const { host, box, type } = setup();
    type('200000');
    expect(box.value).toBe('2,00,000');
    expect(host.amount.value).toBe(200000);
  });

  it('ignores anything but digits, and an empty box is null', () => {
    const { host, box, type } = setup();
    type('1,2a3');
    expect(box.value).toBe('123');
    expect(host.amount.value).toBe(123);
    type('');
    expect(host.amount.value).toBeNull();
  });
});
