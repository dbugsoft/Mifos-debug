/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { Routes } from '@angular/router';

/** The lending module's screens (fineract-dbug ADR-0061, docs/lending.md), lazy-loaded under /lending. */
export const LENDING_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'files' },
  {
    path: 'files',
    loadComponent: () => import('./files/work-page/work-page.component').then((m) => m.WorkPageComponent),
    data: { title: 'Loan management', breadcrumb: 'Loan management' }
  },
  {
    path: 'files/:loanId',
    loadComponent: () => import('./files/loan-file/loan-file.component').then((m) => m.LoanFileComponent),
    data: {
      title: 'Loan file',
      breadcrumb: 'Loan file',
      routeParamBreadcrumb: false,
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  },
  {
    path: 'files/:loanId/appraisal',
    loadComponent: () =>
      import('./appraisal/appraisal-tab/appraisal-tab.component').then((m) => m.AppraisalTabComponent),
    canDeactivate: [(tab: { canLeave(): boolean }) => tab.canLeave()],
    data: {
      title: 'Appraisal',
      breadcrumb: 'Appraisal',
      routeParamBreadcrumb: false,
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  },
  {
    path: 'files/:loanId/approval',
    loadComponent: () => import('./approval/approval-tab/approval-tab.component').then((m) => m.ApprovalTabComponent),
    data: {
      title: 'Approval',
      breadcrumb: 'Approval',
      routeParamBreadcrumb: false,
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  },
  {
    path: 'files/:loanId/demand',
    loadComponent: () => import('./collection/demand-tab/demand-tab.component').then((m) => m.DemandTabComponent),
    data: {
      title: 'Demand',
      breadcrumb: 'Demand',
      routeParamBreadcrumb: false,
      parentBreadcrumb: { label: 'Collection', url: '/lending/collection' }
    }
  },
  {
    path: 'collection/record',
    loadComponent: () =>
      import('./collection/demand-record/demand-record.component').then((m) => m.DemandRecordComponent),
    data: {
      title: 'Demand record',
      breadcrumb: 'Demand record',
      parentBreadcrumb: { label: 'Collection', url: '/lending/collection' }
    }
  },
  {
    path: 'collection',
    loadComponent: () =>
      import('./collection/collection-page/collection-page.component').then((m) => m.CollectionPageComponent),
    data: {
      title: 'Collection',
      breadcrumb: 'Collection',
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  },
  {
    path: 'to-confirm',
    loadComponent: () => import('./approval/to-confirm/to-confirm.component').then((m) => m.ToConfirmComponent),
    data: {
      title: 'To confirm',
      breadcrumb: 'To confirm',
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  },
  {
    // Loan Aging (#522): a loan screen, so under Loan management; the old /loan-aging redirects here.
    path: 'aging',
    loadComponent: () => import('../reports/loan-aging/loan-aging.component').then((m) => m.LoanAgingComponent),
    data: {
      title: 'Loan Aging',
      breadcrumb: 'Loan Aging',
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  },
  {
    path: 'new',
    loadComponent: () => import('./apply/new-loan-page/new-loan-page.component').then((m) => m.NewLoanPageComponent),
    data: {
      title: 'New loan',
      breadcrumb: 'New loan',
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  },
  {
    path: 'exposure',
    loadComponent: () =>
      import('./exposure/exposure-page/exposure-page.component').then((m) => m.ExposurePageComponent),
    data: {
      title: 'Exposure',
      breadcrumb: 'Exposure',
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  },
  {
    path: 'policy',
    loadComponent: () => import('./policy/policy-page/policy-page.component').then((m) => m.PolicyPageComponent),
    data: {
      title: 'Lending policy',
      breadcrumb: 'Lending policy',
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  },
  {
    path: 'valuers',
    loadComponent: () => import('./valuers/valuers-list/valuers-list.component').then((m) => m.ValuersListComponent),
    data: {
      title: 'Valuers',
      breadcrumb: 'Valuers',
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  },
  {
    // Loan settings (#524): the loan eligibility rules moved here from Admin > Configurations.
    path: 'settings/eligibility',
    loadComponent: () =>
      import('../loans/loan-eligibility/loan-eligibility-settings/loan-eligibility-settings.component').then(
        (m) => m.LoanEligibilitySettingsComponent
      ),
    data: {
      title: 'Loan eligibility',
      breadcrumb: 'Loan eligibility',
      parentBreadcrumb: { label: 'Loan management', url: '/lending/files' }
    }
  }
];
