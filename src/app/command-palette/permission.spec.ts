import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { HasPermissionDirective } from 'app/directives/has-permission/has-permission.directive';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { environment } from '../../environments/environment';
import { PalettePage, canOpen } from './palette-pages';

@Component({
  template: '<span *mifosxHasPermission="permission">shown</span>',
  imports: [HasPermissionDirective]
})
class HostComponent {
  @Input() permission: string | string[];
}

/** What Mifos's menu does for these permissions: shown or hidden. */
function directiveShows(userPermissions: string[], permission: string | string[]): boolean {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [HostComponent],
    providers: [
      { provide: AuthenticationService, useValue: { getCredentials: () => ({ permissions: userPermissions }) } }
    ]
  });
  const fixture = TestBed.createComponent(HostComponent);
  fixture.componentInstance.permission = permission;
  fixture.detectChanges();
  return fixture.nativeElement.textContent.includes('shown');
}

describe('palette permission rule', () => {
  // The directive reads this in its constructor; jest's environment has it off, which would show everything.
  const rbac = environment.productionModeEnableRBAC;
  beforeEach(() => (environment.productionModeEnableRBAC = true));
  afterEach(() => (environment.productionModeEnableRBAC = rbac));

  it('agrees with mifosxHasPermission, so a change there fails here', () => {
    const cases: [
      string[],
      string | string[]
    ][] = [
      [
        ['READ_LOAN'],
        'READ_LOAN'
      ],
      [
        ['READ_LOAN'],
        'CREATE_LOAN'
      ],
      [
        ['ALL_FUNCTIONS'],
        'CREATE_LOAN'
      ],
      [
        ['ALL_FUNCTIONS_READ'],
        'READ_LOAN'
      ],
      [
        ['ALL_FUNCTIONS_READ'],
        'CREATE_LOAN'
      ],
      [
        ['B'],
        [
          'A',
          'B'
        ]
      ],
      [
        [],
        [
          'A',
          'B'
        ]
      ]
    ];
    for (const [
      user,
      permission
    ] of cases) {
      const page: PalettePage = { path: '/x', label: 'X', trail: [], words: [], permission, icon: 'description' };
      expect([
        user,
        permission,
        canOpen(page, user, true)
      ]).toEqual([
        user,
        permission,
        directiveShows(user, permission)
      ]);
    }
  });
});
