import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, X, ChevronRight, BellRing } from 'lucide-react';
import axiosInstance from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { ROUTES } from '../constants/Routes';
import {
  getNotificationLink,
  notifyNotificationsChanged,
  NOTIFICATIONS_CHANGED_EVENT
} from '../utils/notificationLinks';

const VISIBLE_POLL_MS = 20000;   // tab open: check every 20s
const HIDDEN_POLL_MS = 60000;    // tab in background: check every 60s (for desktop alerts)
const TOAST_DURATION_MS = 10000;
const MAX_TOASTS = 3;
const SUMMARY_SHOWN_KEY = 'erp_unread_summary_shown';

// Routes where the admin portal alerts must not run
const PUBLIC_PREFIXES = [ROUTES.LOGIN, ROUTES.VERIFY_CERTIFICATE, ROUTES.EMPLOYEE_SPLASH];

const MODULE_BADGE = {
  Attendance: 'text-blue-600 bg-blue-50',
  'Fees Management': 'text-amber-600 bg-amber-50',
  Admissions: 'text-violet-600 bg-violet-50',
  'Lead Management': 'text-violet-600 bg-violet-50',
  Academics: 'text-teal-600 bg-teal-50',
};

const timeAgo = (dateStr) => {
  const diff = Math.max(0, Date.now() - new Date(dateStr).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
};

// Short two-tone chime generated in the browser (no audio file needed)
const playChime = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [880, 1320].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.15;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.32);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1000);
  } catch {
    // Browser blocked audio (no user interaction yet) — ignore
  }
};

const canUseDesktopAlerts = () => typeof window !== 'undefined' && 'Notification' in window;

function NotificationCard({ n, onOpen, onDismiss, compact = false }) {
  return (
    <div
      onClick={() => onOpen(n)}
      className="group relative cursor-pointer rounded-xl border border-slate-200 bg-white p-3 pr-8 shadow-sm transition-all hover:border-rose-200 hover:bg-rose-50/30"
    >
      <div className="mb-1 flex items-center justify-between gap-2 text-[9px]">
        <span className={`rounded px-1.5 py-0.5 font-extrabold uppercase ${MODULE_BADGE[n.module] || 'text-slate-500 bg-slate-100'}`}>
          {n.module || 'System'}
        </span>
        <span className="font-semibold text-slate-400">{timeAgo(n.createdAt)}</span>
      </div>
      <h4 className="text-xs font-extrabold leading-tight text-slate-800">{n.title || 'Notification'}</h4>
      <p className={`mt-0.5 text-[11px] font-medium leading-snug text-slate-500 ${compact ? 'line-clamp-1' : 'line-clamp-2'}`}>
        {n.message}
      </p>
      <span className="mt-1 flex items-center gap-0.5 text-[9px] font-black uppercase tracking-wider text-[#E31C1C] opacity-0 transition-opacity group-hover:opacity-100">
        Open <ChevronRight size={10} />
      </span>
      {onDismiss && (
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onDismiss(n); }}
          className="absolute right-2 top-2 rounded-md border-0 bg-transparent p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          title="Dismiss"
        >
          <X size={12} />
        </button>
      )}
    </div>
  );
}

/**
 * Global real-time alert layer for the admin portal.
 * - On portal open: shows a summary of unread alerts (once per browser session).
 * - While open: pops a toast + chime (and a desktop notification if the tab is in background)
 *   as soon as a new notification arrives.
 * - Clicking any alert marks it read and navigates to the exact place it refers to.
 */
export default function NotificationWatcher() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [toasts, setToasts] = useState([]);
  const [summary, setSummary] = useState(null); // { items, total } | null
  const [desktopPermission, setDesktopPermission] = useState(
    canUseDesktopAlerts() ? Notification.permission : 'unsupported'
  );

  const seenIdsRef = useRef(null); // null until first successful fetch
  const fetchingRef = useRef(false);
  const openNotificationRef = useRef(null);
  const baseTitleRef = useRef(document.title.replace(/^\(\d+\)\s*/, ''));

  const isPublicRoute = PUBLIC_PREFIXES.some(
    (p) => location.pathname === p || location.pathname.startsWith(`${p}/`)
  );
  const isActive = Boolean(user) && !isPublicRoute;

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t._id !== id));
  }, []);

  const showDesktopAlert = useCallback((n) => {
    if (!canUseDesktopAlerts() || Notification.permission !== 'granted') return;
    try {
      const desktop = new Notification(n.title || 'New notification', {
        body: n.message || '',
        tag: String(n._id),
      });
      desktop.onclick = () => {
        window.focus();
        openNotificationRef.current?.(n);
        desktop.close();
      };
    } catch {
      // Some browsers only allow notifications from a service worker — ignore
    }
  }, []);

  const fetchUnread = useCallback(async () => {
    if (fetchingRef.current || !localStorage.getItem('token')) return;
    fetchingRef.current = true;
    try {
      const res = await axiosInstance.get('/notifications', {
        params: { isRead: 'false', limit: 20 },
        skipCache: true,
      });
      const list = res.data?.data?.notifications || [];
      const total = res.data?.data?.total ?? list.length;

      // Unread count in the browser tab title, e.g. "(3) ERP Portal"
      document.title = total > 0 ? `(${total}) ${baseTitleRef.current}` : baseTitleRef.current;

      if (seenIdsRef.current === null) {
        // First load after portal opens
        seenIdsRef.current = new Set(list.map((n) => String(n._id)));
        let alreadyShown = false;
        try { alreadyShown = sessionStorage.getItem(SUMMARY_SHOWN_KEY) === '1'; } catch { /* ignore */ }
        if (list.length > 0 && !alreadyShown) {
          setSummary({ items: list.slice(0, 5), total });
          try { sessionStorage.setItem(SUMMARY_SHOWN_KEY, '1'); } catch { /* ignore */ }
        }
        return;
      }

      const fresh = list.filter((n) => !seenIdsRef.current.has(String(n._id)));
      if (fresh.length === 0) return;
      fresh.forEach((n) => seenIdsRef.current.add(String(n._id)));

      // Oldest first so the newest ends up on top of the stack
      const ordered = [...fresh].reverse();
      setToasts((prev) => [...ordered, ...prev].slice(0, MAX_TOASTS));
      ordered.forEach((n) => setTimeout(() => dismissToast(n._id), TOAST_DURATION_MS));

      playChime();
      if (document.hidden) fresh.slice(0, 3).forEach(showDesktopAlert);
    } catch {
      // Network/auth errors are handled by the axios interceptor; try again next tick
    } finally {
      fetchingRef.current = false;
    }
  }, [dismissToast, showDesktopAlert]);

  const openNotification = useCallback(async (n) => {
    dismissToast(n._id);
    setSummary((prev) => {
      if (!prev) return prev;
      const items = prev.items.filter((i) => i._id !== n._id);
      return items.length ? { ...prev, items, total: Math.max(0, prev.total - 1) } : null;
    });
    navigate(getNotificationLink(n));
    if (!n.isRead) {
      try {
        await axiosInstance.put(`/notifications/read/${n._id}`);
      } catch {
        // Navigation already happened; marking read can fail silently
      }
      notifyNotificationsChanged();
    }
  }, [dismissToast, navigate]);

  // Lets the desktop notification click handler call the latest openNotification
  useEffect(() => { openNotificationRef.current = openNotification; }, [openNotification]);

  // Polling loop: faster while visible, slower in background
  useEffect(() => {
    if (!isActive) return undefined;
    let timer;
    const tick = async () => {
      await fetchUnread();
      timer = setTimeout(tick, document.hidden ? HIDDEN_POLL_MS : VISIBLE_POLL_MS);
    };
    tick();

    const onVisible = () => { if (!document.hidden) fetchUnread(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, fetchUnread);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, fetchUnread);
    };
  }, [isActive, fetchUnread]);

  // Reset when the admin logs out so the next login shows the summary again
  useEffect(() => {
    if (user) return;
    seenIdsRef.current = null;
    setToasts([]);
    setSummary(null);
    document.title = baseTitleRef.current;
    try { sessionStorage.removeItem(SUMMARY_SHOWN_KEY); } catch { /* ignore */ }
  }, [user]);

  const enableDesktopAlerts = async () => {
    if (!canUseDesktopAlerts()) return;
    try {
      const result = await Notification.requestPermission();
      setDesktopPermission(result);
    } catch {
      // ignore
    }
  };

  if (!isActive || (toasts.length === 0 && !summary)) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[1000] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-3">
      {/* Live toasts for newly arrived notifications */}
      {toasts.map((n) => (
        <div key={n._id} className="pointer-events-auto animate-fade-in rounded-2xl border border-rose-100 bg-white p-2 shadow-2xl">
          <div className="flex items-center gap-1.5 px-1.5 pb-1.5 pt-0.5 text-[10px] font-black uppercase tracking-wider text-[#E31C1C]">
            <BellRing size={12} className="animate-bell-ring" />
            New Alert
          </div>
          <NotificationCard n={n} onOpen={openNotification} onDismiss={(x) => dismissToast(x._id)} />
        </div>
      ))}

      {/* Unread summary shown when the portal is opened */}
      {summary && (
        <div className="pointer-events-auto animate-fade-in rounded-2xl border border-slate-200 bg-[#FAF9F6] p-3 shadow-2xl">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#E31C1C] text-white">
                <Bell size={14} />
              </span>
              <div>
                <p className="text-xs font-black leading-tight text-slate-800">Unread Alerts</p>
                <p className="text-[10px] font-semibold text-slate-500">
                  {summary.total} pending notification{summary.total !== 1 ? 's' : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSummary(null)}
              className="rounded-md border-0 bg-transparent p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
              title="Close"
            >
              <X size={14} />
            </button>
          </div>

          <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-0.5">
            {summary.items.map((n) => (
              <NotificationCard key={n._id} n={n} onOpen={openNotification} compact />
            ))}
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
            {desktopPermission === 'default' ? (
              <button
                type="button"
                onClick={enableDesktopAlerts}
                className="border-0 bg-transparent text-[10px] font-bold text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
              >
                Enable desktop alerts
              </button>
            ) : <span />}
            <button
              type="button"
              onClick={() => { setSummary(null); navigate(ROUTES.NOTIFICATIONS); }}
              className="border-0 bg-transparent text-[10px] font-black uppercase tracking-wider text-[#E31C1C] hover:underline cursor-pointer"
            >
              View all →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
