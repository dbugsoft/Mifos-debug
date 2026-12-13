/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** Angular Imports */
import { ChangeDetectionStrategy, Component, OnInit, OnDestroy, ViewEncapsulation, inject } from '@angular/core';
import { Router } from '@angular/router';

/** RxJS Imports */
import { forkJoin } from 'rxjs';

/** Custom Services */
import { NotificationsService } from 'app/notifications/notifications.service';
import { environment } from '../../../environments/environment';
import { MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { MatMenuTrigger, MatMenu, MatMenuItem } from '@angular/material/menu';
import { MatBadge } from '@angular/material/badge';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { MatIcon } from '@angular/material/icon';
import { STANDALONE_SHARED_IMPORTS } from 'app/standalone-shared.module';
import { AdToBsPipe } from 'app/pipes/ad-to-bs.pipe';

/**
 * Notifications Tray Component
 */
@Component({
  selector: 'mifosx-notifications-tray',
  templateUrl: './notifications-tray.component.html',
  styleUrls: ['./notifications-tray.component.scss'],
  encapsulation: ViewEncapsulation.None,
  imports: [
    ...STANDALONE_SHARED_IMPORTS,
    MatIconButton,
    MatTooltip,
    MatMenuTrigger,
    MatBadge,
    FaIconComponent,
    MatMenu,
    MatIcon,
    MatMenuItem,
    AdToBsPipe
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NotificationsTrayComponent implements OnInit, OnDestroy {
  notificationsService = inject(NotificationsService);
  private router = inject(Router);

  /** Wait time between API status calls 60 seg */
  waitTime = environment.waitTimeForNotifications || 60;
  /** Read Notifications */
  readNotifications: any[] = [];
  /** Displayed Read Notifications */
  displayedReadNotifications: any[] = [];
  /** Unread Notifications */
  unreadNotifications: any[] = [];
  /** How many unread there are in all; the list only holds the newest 9. */
  unreadTotal = 0;
  /** Timer to refetch notifications every 60 seconds */
  timer: any;

  /** track if timer is paused */
  private timerPaused = false;

  routeMap: any = {
    // ours: member pages live at /members (and accounts under /members/{id}/...); /clients is a 404 here
    client: '/members/',
    group: '/groups/',
    loan: '/loans-accounts/',
    center: '/centers/',
    shareAccount: '/shares-accounts/',
    fixedDeposit: '/fixed-deposits-accounts/',
    recurringDepositAccount: '/recurring-deposits-accounts/',
    savingsAccount: '/savings-accounts/',
    shareProduct: '/products/share-products/',
    loanProduct: '/products/loan-products/'
  };

  /** Refresh unread at once when the tab comes back to the front, then carry on polling. */
  private onVisibilityChange = () => {
    if (!document.hidden) {
      this.refreshUnread();
    }
    this.scheduleNext();
  };

  ngOnInit() {
    // One request for both lists at start-up (the read list is only refreshed when the menu closes).
    forkJoin([
      this.notificationsService.getNotifications(true, 9),
      this.notificationsService.getNotifications(false, 9)
    ]).subscribe((response: any[]) => {
      this.readNotifications = response[0].pageItems;
      this.unreadNotifications = response[1].pageItems;
      this.unreadTotal = response[1].totalFilteredRecords ?? this.unreadNotifications.length;
      this.setNotifications();
    });
    this.scheduleNext();
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  ngOnDestroy() {
    this.destroy();
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  public destroy() {
    clearTimeout(this.timer);
    this.timer = null;
  }

  setNotifications() {
    // The read list (isRead=true) holds every notification, unread ones too: leave those out, or they show twice.
    const unreadIds = new Set(this.unreadNotifications.map((n) => n.id));
    const readOnly = this.readNotifications.filter(
      (n, i, all) => !unreadIds.has(n.id) && all.findIndex((m) => m.id === n.id) === i
    );
    const length = this.unreadNotifications.length;
    this.displayedReadNotifications = length < 9 ? readOnly.slice(0, 9 - length) : [];
  }

  /** Fetch the unread list once. */
  private refreshUnread() {
    this.notificationsService.getNotifications(false, 9).subscribe((response: any) => {
      this.unreadNotifications = response.pageItems; // Avoid concat duplication
      this.unreadTotal = response.totalFilteredRecords ?? this.unreadNotifications.length;
      this.setNotifications();
    });
  }

  /** The badge: the exact count, "9+" above nine. */
  get badgeText(): string {
    return this.unreadTotal > 9 ? '9+' : `${this.unreadTotal}`;
  }

  /**
   * Today's notifications go under "Today", the rest under "Earlier".
   * The server stamps createdAt in its own clock, which runs on Nepal time (tenants are Asia/Kathmandu),
   * so "today" is the Nepal date, whatever time zone the browser is in.
   */
  isToday(notification: any): boolean {
    const nepalToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date());
    return notification.createdAt?.slice(0, 10) === nepalToday;
  }

  /** The shown items, unread first, then the read ones. */
  private get shown(): any[] {
    return [
      ...this.unreadNotifications,
      ...this.displayedReadNotifications
    ];
  }

  get todayItems(): any[] {
    return this.shown.filter((n) => this.isToday(n));
  }

  get earlierItems(): any[] {
    return this.shown.filter((n) => !this.isToday(n));
  }

  /** True while the notification is still unread (not yet marked read). */
  isUnread(notification: any): boolean {
    return this.unreadNotifications.some((n) => n.id === notification.id);
  }

  /** Opens the full notifications page. */
  seeAll() {
    this.router.navigate(['/notifications']);
  }

  /**
   * Poll the unread list every waitTime seconds. No polling while the menu is hovered or the tab is hidden.
   */
  private scheduleNext() {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.timerPaused || document.hidden) {
      return;
    }
    this.timer = setTimeout(() => {
      this.refreshUnread();
      this.scheduleNext();
    }, this.waitTime * 1000);
  }

  pauseTimer = () => {
    this.timerPaused = true;
    clearTimeout(this.timer);
    this.timer = null;
  };

  // No fetch on leaving the menu: the next poll brings the list up to date.
  resumeTimer = () => {
    this.timerPaused = false;
    this.scheduleNext();
  };
  /**
   * Update read/unread notifications.
   */
  menuClosed() {
    this.markAllRead();
  }

  /**
   * Marks every unread notification as read: on the server and in the list.
   * Nothing to do (and no request) when none are unread.
   */
  markAllRead() {
    if (!this.unreadNotifications.length) {
      return;
    }
    // Update the server for read notifications.
    this.notificationsService.updateNotifications().subscribe(() => {});
    // Update locally for read notifications.
    this.readNotifications = this.unreadNotifications.concat(this.readNotifications);
    this.unreadNotifications = [];
    this.unreadTotal = 0;
    this.setNotifications();
  }

  /**
   * Function to test notifications in case of faulty backend.
   */
  mockNotifications() {
    this.notificationsService.getMockUnreadNotification().subscribe((response: any) => {
      this.unreadNotifications = this.unreadNotifications.concat(response.pageItems);
      this.setNotifications();
    });
  }

  /**
   * Navigate to notification object with proper entity context
   * @param {any} notification Notification object
   * @param {Event} event Click event
   */
  navigateToNotification(notification: any, event: Event): void {
    event.preventDefault();
    // ours: no stopPropagation, so the menu closes after the click and the items are marked read

    const objectType = notification.objectType;
    const objectId = notification.objectId;

    // For entities that don't require parent context (client, group, center, products)
    if ([
        'client',
        'group',
        'center',
        'shareProduct',
        'loanProduct'
      ].includes(objectType)) {
      this.router.navigate([
        this.routeMap[objectType],
        objectId
      ]);
      return;
    }

    // For account types that require parent entity (client/group) ID
    switch (objectType) {
      case 'loan':
        this.notificationsService.getLoanAccount(objectId).subscribe((account) => {
          if (account && (account.clientId || account.groupId)) {
            const entityType = account.clientId ? 'members' : 'groups';
            const entityId = account.clientId || account.groupId;
            this.router.navigate([`/${entityType}/${entityId}/loans-accounts/${account.accountId}`]);
          }
        });
        break;

      case 'savingsAccount':
        this.notificationsService.getSavingsAccount(objectId).subscribe((account) => {
          if (account && (account.clientId || account.groupId)) {
            const entityType = account.clientId ? 'members' : 'groups';
            const entityId = account.clientId || account.groupId;
            this.router.navigate([`/${entityType}/${entityId}/savings-accounts/${account.accountId}`]);
          }
        });
        break;

      case 'fixedDeposit':
        this.notificationsService.getFixedDepositAccount(objectId).subscribe((account) => {
          if (account && (account.clientId || account.groupId)) {
            const entityType = account.clientId ? 'members' : 'groups';
            const entityId = account.clientId || account.groupId;
            this.router.navigate([`/${entityType}/${entityId}/fixed-deposits-accounts/${account.accountId}`]);
          }
        });
        break;

      case 'recurringDepositAccount':
        this.notificationsService.getRecurringDepositAccount(objectId).subscribe((account) => {
          if (account && (account.clientId || account.groupId)) {
            const entityType = account.clientId ? 'members' : 'groups';
            const entityId = account.clientId || account.groupId;
            this.router.navigate([`/${entityType}/${entityId}/recurring-deposits-accounts/${account.accountId}`]);
          }
        });
        break;

      case 'shareAccount':
        this.notificationsService.getShareAccount(objectId).subscribe((account) => {
          if (account && (account.clientId || account.groupId)) {
            const entityType = account.clientId ? 'members' : 'groups';
            const entityId = account.clientId || account.groupId;
            this.router.navigate([`/${entityType}/${entityId}/shares-accounts/${account.accountId}`]);
          }
        });
        break;

      default:
        // Fallback to old behavior for unknown types
        this.router.navigate([
          this.routeMap[objectType],
          objectId
        ]);
    }
  }
}
