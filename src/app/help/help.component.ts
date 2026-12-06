/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { environment } from '../../environments/environment';

/** A link on the Help page: an outside site (`url`) or a page of this app (`path`). */
interface HelpLink {
  label: string;
  url?: string;
  path?: string;
}

interface HelpSection {
  title: string;
  icon: string;
  intro: string;
  steps?: string[];
  links?: HelpLink[];
}

/** Translation keys of a section's numbered how-to: `help.<section>.s1`, `s2`, ... */
const steps = (section: string, count: number) => Array.from({ length: count }, (_, i) => `help.${section}.s${i + 1}`);

/**
 * The Help page (fineract-dbug #446): typing Nepali, remote support, our support contact, the sites staff use and
 * short how-tos for the loan steps, in every language of the app.
 */
@Component({
  selector: 'mifosx-help',
  templateUrl: './help.component.html',
  styleUrls: ['./help.component.scss'],
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatIcon
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HelpComponent {
  /** Set per deployment in env.js (`supportContact`): phone and email of the cooperative's support. */
  readonly supportContact: string = environment.supportContact;

  readonly sections: HelpSection[] = [
    {
      title: 'help.nepali.title',
      icon: 'translate',
      intro: 'help.nepali.intro',
      steps: steps('nepali', 3),
      links: [
        { label: 'help.nepali.Preeti to Unicode', url: 'https://www.ashesh.com.np/preeti-unicode/' }
      ]
    },
    {
      title: 'help.remote.title',
      icon: 'support_agent',
      intro: 'help.remote.intro',
      steps: steps('remote', 3),
      links: [
        { label: 'AnyDesk', url: 'https://anydesk.com/en/downloads' },
        { label: 'TeamViewer QuickSupport', url: 'https://www.teamviewer.com/en/download/' }
      ]
    },
    {
      title: 'help.loans.title',
      icon: 'request_quote',
      intro: 'help.loans.intro',
      steps: steps('loans', 6),
      links: [
        { label: 'lending.apply.New loan', path: '/lending/new' },
        { label: 'lending.Work page', path: '/lending/files' },
        { label: 'lending.toConfirm.To confirm', path: '/lending/to-confirm' },
        { label: 'lending.policy.Lending policy', path: '/lending/policy' }
      ]
    },
    {
      title: 'help.sites.title',
      icon: 'public',
      intro: 'help.sites.intro',
      links: [
        { label: 'help.sites.Department of Cooperatives', url: 'https://ocor.gov.np' }
      ]
    }
  ];
}
