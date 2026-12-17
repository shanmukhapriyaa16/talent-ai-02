import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, FileUp, Sparkles, UserCheck } from 'lucide-react';
import { apiRequest } from '../api/client.ts';
import type { AppNotification } from '../types.ts';

interface NotificationCenterProps {
  token: string;
  refreshTrigger?: number;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  token,
  refreshTrigger = 0,
}) => {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{
        notifications: AppNotification[];
        unreadCount: number;
      }>('/api/notifications', {}, token);
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Non-blocking
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications, refreshTrigger]);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const markOneRead = async (id: number) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' }, token);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Ignore
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' }, token);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  const getCategoryIcon = (category: string) => {
    if (category === 'upload') return <FileUp className="h-4 w-4 text-violet-700" />;
    if (category === 'status') return <UserCheck className="h-4 w-4 text-emerald-700" />;
    return <Sparkles className="h-4 w-4 text-blue-700" />;
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) loadNotifications();
        }}
        aria-label="Open notifications"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-violet-300 hover:bg-violet-50/60 transition-colors cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-violet-700 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 z-50 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-950">Notifications</h3>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900 cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {loading && notifications.length === 0 ? (
              <div className="space-y-3 p-4">
                <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center">
                <Bell className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-xs font-semibold text-slate-800">All caught up</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Real activity alerts appear here when resumes or statuses update.
                </p>
              </div>
            ) : (
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => !item.isRead && markOneRead(item.id)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                    item.isRead ? 'bg-white hover:bg-slate-50' : 'bg-violet-50/60 hover:bg-violet-50'
                  }`}
                >
                  <div className="mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg bg-white border border-slate-200 shrink-0">
                    {getCategoryIcon(item.category)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                        {new Date(item.createdAt + 'Z').toLocaleDateString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{item.message}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
