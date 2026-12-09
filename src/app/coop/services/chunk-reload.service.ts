/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Injectable, inject } from '@angular/core';
import { NavigationError, Router } from '@angular/router';
import { LocationStrategy } from '@angular/common';

const GUARD_KEY = 'coop.chunkReloadedAt';
// Chrome/Edge, Firefox, Safari wording for a section file that is gone after a deploy.
const CHUNK_ERROR = /dynamically imported module|Importing a module script failed|ChunkLoadError/i;

/**
 * After a deploy the open tab asks for section files that no longer exist.
 * Reload once at the address the clerk was going to. The sessionStorage guard
 * stops an endless loop if the server is really down.
 */
@Injectable({ providedIn: 'root' })
export class ChunkReloadService {
  private location = inject(LocationStrategy);

  constructor() {
    inject(Router).events.subscribe((e) => {
      if (e instanceof NavigationError && CHUNK_ERROR.test(String(e.error?.message ?? e.error))) {
        this.handle(e.url);
      }
    });
  }

  private handle(url: string): void {
    if (Date.now() - Number(sessionStorage.getItem(GUARD_KEY) ?? 0) < 60_000) {
      return; // just reloaded: show the normal error (a later deploy still gets its reload)
    }
    sessionStorage.setItem(GUARD_KEY, String(Date.now()));
    this.reload(this.location.prepareExternalUrl(url));
  }

  /** Separate so tests can replace it. */
  reload(target: string): void {
    window.location.href = target;
    window.location.reload();
  }
}
