/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CoopChartComponent } from './coop-chart.component';

describe('a dashboard chart redraws only when what it shows changes (#531)', () => {
  function chartShowing(data: number[]) {
    TestBed.configureTestingModule({
      providers: [{ provide: ElementRef, useValue: new ElementRef(document.createElement('div')) }]
    });
    const chart = TestBed.runInInjectionContext(() => new CoopChartComponent());
    const internals = chart as unknown as { canvas: unknown; render: () => void };
    internals.canvas = {};
    const render = jest.spyOn(internals, 'render').mockImplementation(function (this: { drawn: string }) {
      this.drawn = (chart as unknown as { state: () => string }).state();
    });
    chart.labels = [
      'Shrawan',
      'Bhadra'
    ];
    chart.series = [{ name: 'Shares bought', data, slot: 1 }];
    chart.ngOnChanges();
    return { chart, render };
  }

  it('does nothing when the page hands new arrays with the same numbers (a tooltip, a click)', () => {
    const { chart, render } = chartShowing([
      10,
      20
    ]);
    chart.labels = [
      'Shrawan',
      'Bhadra'
    ];
    chart.series = [{ name: 'Shares bought', data: [
          10,
          20
        ], slot: 1 }];
    chart.ngOnChanges();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('redraws when the numbers, labels or series names change', () => {
    const { chart, render } = chartShowing([
      10,
      20
    ]);
    chart.series = [{ name: 'Shares bought', data: [
          10,
          25
        ], slot: 1 }];
    chart.ngOnChanges();
    chart.labels = [
      'Shrawan',
      'Bhadra',
      'Ashwin'
    ];
    chart.ngOnChanges();
    chart.series = [{ name: 'सेयर खरिद', data: [
          10,
          25
        ], slot: 1 }];
    chart.ngOnChanges();
    expect(render).toHaveBeenCalledTimes(4);
  });
});
