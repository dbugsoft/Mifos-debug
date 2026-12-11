import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TranslateModule } from '@ngx-translate/core';
import { FaIconLibrary } from '@fortawesome/angular-fontawesome';
import { faSearch } from '@fortawesome/free-solid-svg-icons';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { AuthenticationService } from 'app/core/authentication/authentication.service';
import { ComplianceService } from 'app/compliance/compliance.service';
import { environment } from '../../environments/environment';
import { CommandPaletteComponent } from './command-palette.component';

describe('CommandPaletteComponent', () => {
  const rbac = environment.productionModeEnableRBAC;
  afterEach(() => (environment.productionModeEnableRBAC = rbac));

  let fixture: ComponentFixture<CommandPaletteComponent>;
  let component: CommandPaletteComponent;
  let router: { navigateByUrl: jest.Mock; navigate: jest.Mock };

  const key = (k: string, init: KeyboardEventInit = {}) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: k, ...init }));

  beforeEach(async () => {
    // setup-jest.ts stubs localStorage; the recent list needs one that keeps what is written.
    const store = new Map<string, string>();
    (localStorage.getItem as jest.Mock).mockImplementation((k: string) => store.get(k) ?? null);
    (localStorage.setItem as jest.Mock).mockImplementation((k: string, v: string) => store.set(k, v));
    environment.productionModeEnableRBAC = true;
    router = { navigateByUrl: jest.fn(), navigate: jest.fn() };
    await TestBed.configureTestingModule({
      imports: [
        CommandPaletteComponent,
        TranslateModule.forRoot()
      ],
      providers: [
        provideNoopAnimations(),
        { provide: Router, useValue: router },
        { provide: ComplianceService, useValue: { access: signal({ showMenu: false, permissions: [] }) } },
        {
          provide: AuthenticationService,
          useValue: { getCredentials: () => ({ permissions: [
                'READ_PRODUCT',
                'READ_CLIENT'
              ] }) }
        }
      ]
    }).compileComponents();
    TestBed.inject(FaIconLibrary).addIcons(faSearch);
    fixture = TestBed.createComponent(CommandPaletteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('opens with Ctrl+K and closes with Escape', () => {
    key('k', { ctrlKey: true });
    expect(component.visible()).toBe(true);
    key('Escape');
    expect(component.visible()).toBe(false);
  });

  it('opens the best page with Enter and remembers it as recent', () => {
    component.toggle();
    component.onInput('loan prod');
    component.onKey(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(router.navigateByUrl).toHaveBeenCalledWith('/products/loan-products');
    expect(component.visible()).toBe(false);

    component.toggle();
    expect(component.shown().map((r) => r.page.path)).toEqual(['/products/loan-products']);
  });

  it('moves with the arrow keys, down to "find members" at the end', () => {
    component.toggle();
    component.onInput('loan prod');
    const rows = component.rowCount();
    component.onKey(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(component.active()).toBe(rows - 1);
    component.onKey(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(router.navigate).toHaveBeenCalledWith(['/search'], {
      queryParams: { query: 'loan prod', resource: 'clients,clientIdentifiers,groups,savings,shares,loans' }
    });
  });

  it('shows a page the user cannot open as locked, after the open ones, and does not open it', () => {
    component.toggle();
    component.onInput('quick deposit');
    const locked = component.shown().find((r) => r.page.path === '/quick-deposit');
    expect(locked.open).toBe(false);
    const index = component.shown().indexOf(locked);
    expect(
      component
        .shown()
        .slice(0, index)
        .every((r) => r.open)
    ).toBe(true);
    component.choose(index);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
