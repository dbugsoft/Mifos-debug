/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { NavigationError, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { LocationStrategy } from '@angular/common';
import { ChunkReloadService } from './chunk-reload.service';

describe('ChunkReloadService', () => {
  let events: Subject<any>;
  let reload: jest.SpyInstance;

  beforeEach(() => {
    // the jest setup replaces sessionStorage with a stub, so give it a real memory
    const store = new Map<string, string>();
    Object.defineProperty(window, 'sessionStorage', {
      configurable: true,
      value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) }
    });
    events = new Subject();
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: { events } },
        { provide: LocationStrategy, useValue: { prepareExternalUrl: (u: string) => '#' + u } }
      ]
    });
    const svc = TestBed.inject(ChunkReloadService);
    reload = jest.spyOn(svc, 'reload').mockImplementation(() => {});
  });

  const fail = (msg: string) => events.next(new NavigationError(1, '/members', new Error(msg)));

  it('reloads once on a chunk error, at the target address', () => {
    fail('Failed to fetch dynamically imported module: x.js');
    fail('error loading dynamically imported module');
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith('#/members');
  });

  it('ignores other navigation errors', () => {
    fail('Http failure response for /clients: 500');
    expect(reload).not.toHaveBeenCalled();
  });
});
