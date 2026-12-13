/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { NotificationsService } from 'app/notifications/notifications.service';
import { NotificationsTrayComponent } from './notifications-tray.component';

describe('NotificationsTrayComponent', () => {
  let component: NotificationsTrayComponent;
  const router = { navigate: jest.fn() };
  const service = {
    getNotifications: jest.fn(() => of({ pageItems: [] })),
    getLoanAccount: jest.fn(() => of({ clientId: 7, accountId: 42 })),
    updateNotifications: jest.fn(() => of({}))
  };

  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: NotificationsService, useValue: service },
        { provide: Router, useValue: router }
      ]
    });
    component = TestBed.runInInjectionContext(() => new NotificationsTrayComponent());
  });

  it('does not show an unread notification a second time in the read part', () => {
    component.unreadNotifications = [{ id: 3 }];
    // the server's "read" list holds every notification, unread ones too
    component.readNotifications = [
      { id: 3 },
      { id: 2 },
      { id: 1 }
    ];
    component.setNotifications();
    expect(component.displayedReadNotifications.map((n) => n.id)).toEqual([
      2,
      1
    ]);
  });

  it('shows each notification once after the menu closes', () => {
    component.unreadNotifications = [{ id: 3 }];
    component.readNotifications = [
      { id: 3 },
      { id: 2 }
    ];
    component.menuClosed();
    expect(component.displayedReadNotifications.map((n) => n.id)).toEqual([
      3,
      2
    ]);
  });

  it('asks the server for both lists once at start-up, and nothing when built', () => {
    expect(service.getNotifications).not.toHaveBeenCalled();
    component.ngOnInit();
    // read and unread, once each: no second start-up request
    expect(service.getNotifications).toHaveBeenCalledTimes(2);
    component.ngOnDestroy();
  });

  it('does not refetch when the mouse leaves the menu', () => {
    component.ngOnInit();
    service.getNotifications.mockClear();
    component.pauseTimer();
    component.resumeTimer();
    expect(service.getNotifications).not.toHaveBeenCalled();
    component.ngOnDestroy();
  });

  it('counts a notification as today by the Nepal date, not the browser time zone', () => {
    // 20:30 UTC on 12 December is 02:15 on 13 December in Nepal
    jest.useFakeTimers().setSystemTime(new Date('2026-12-12T20:30:00Z'));
    try {
      expect(component.isToday({ createdAt: '2026-12-13T01:00:00' })).toBe(true);
      expect(component.isToday({ createdAt: '2026-12-12T23:00:00' })).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('badge shows the exact count up to nine, then 9+', () => {
    component.unreadTotal = 9;
    expect(component.badgeText).toBe('9');
    component.unreadTotal = 10;
    expect(component.badgeText).toBe('9+');
  });

  it('asks the server to mark read only when something is unread', () => {
    service.updateNotifications.mockClear();
    component.unreadNotifications = [];
    component.menuClosed();
    expect(service.updateNotifications).not.toHaveBeenCalled();
    component.unreadNotifications = [{ id: 5 }];
    component.menuClosed();
    expect(service.updateNotifications).toHaveBeenCalledTimes(1);
  });

  it('opens a member loan under /members', () => {
    component.navigateToNotification({ objectType: 'loan', objectId: 42 }, new Event('click'));
    expect(router.navigate).toHaveBeenCalledWith(['/members/7/loans-accounts/42']);
  });

  it('opens a new member under /members', () => {
    component.navigateToNotification({ objectType: 'client', objectId: 7 }, new Event('click'));
    expect(router.navigate).toHaveBeenCalledWith([
      '/members/',
      7
    ]);
  });
});
