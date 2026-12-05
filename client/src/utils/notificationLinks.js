import { ROUTES } from '../constants/Routes';

// Older notifications were saved with links that don't exist in the portal router.
const LEGACY_URL_MAP = {
  '/lead': `${ROUTES.LEAD_MANAGEMENT}?tab=online`,
  '/fees/students': `${ROUTES.FEES_MANAGEMENT}?tab=students`,
  '/fees/payments': `${ROUTES.FEES_MANAGEMENT}?tab=payments-history`,
  '/fees/settings': `${ROUTES.FEES_MANAGEMENT}?tab=settings`,
  '/certificates': ROUTES.CERTIFICATE_MANAGEMENT,
};

const PORTAL_PREFIXES = [
  ROUTES.ATTENDANCE,
  ROUTES.FEES_MANAGEMENT,
  ROUTES.LEAD_MANAGEMENT,
  ROUTES.CERTIFICATE_MANAGEMENT,
  ROUTES.DASHBOARD,
  ROUTES.SETTINGS,
  ROUTES.NOTIFICATIONS,
];

const has = (value, word) => String(value || '').toLowerCase().includes(word);

/**
 * Work out where in the admin portal a notification should take the user.
 * Uses the notification's type/reference first (so old records also land in the right place),
 * then its saved actionUrl, and finally the notifications center.
 */
export const getNotificationLink = (n) => {
  if (!n) return ROUTES.NOTIFICATIONS;
  const refId = n.referenceId ? String(n.referenceId) : '';

  // Attendance: leave requests / cancellations -> Leaves tab with that leave opened
  if (n.referenceType === 'Leave' || n.type === 'leave_request' || has(n.title, 'leave')) {
    return refId
      ? `${ROUTES.ATTENDANCE}?tab=leaves&leaveId=${refId}`
      : `${ROUTES.ATTENDANCE}?tab=leaves`;
  }

  // Attendance: new employee registration -> Pending approvals tab
  if (n.type === 'new_registration' || n.referenceType === 'Employee' || has(n.title, 'employee request')) {
    return `${ROUTES.ATTENDANCE}?tab=pending`;
  }

  // Fees
  if (n.referenceType === 'Student' && refId) {
    return `${ROUTES.FEES_MANAGEMENT}?tab=student-profile&studentId=${refId}`;
  }
  if (n.referenceType === 'Payment') {
    return `${ROUTES.FEES_MANAGEMENT}?tab=payments-history`;
  }

  const url = n.actionUrl || '';
  if (LEGACY_URL_MAP[url]) return LEGACY_URL_MAP[url];
  if (PORTAL_PREFIXES.some((p) => url === p || url.startsWith(`${p}?`) || url.startsWith(`${p}/`))) {
    return url;
  }

  // Module-level fallbacks
  if (n.module === 'Attendance') return ROUTES.ATTENDANCE;
  if (n.module === 'Admissions' || n.module === 'Lead Management') return `${ROUTES.LEAD_MANAGEMENT}?tab=online`;
  if (n.module === 'Fees Management') return ROUTES.FEES_MANAGEMENT;
  if (n.module === 'Academics' || n.module === 'Certificate Management') return ROUTES.CERTIFICATE_MANAGEMENT;

  return ROUTES.NOTIFICATIONS;
};

// Fired after notifications are read/changed so every bell (navbar, attendance page) refreshes at once.
export const NOTIFICATIONS_CHANGED_EVENT = 'erp-notifications-changed';
export const notifyNotificationsChanged = () => {
  window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGED_EVENT));
};
