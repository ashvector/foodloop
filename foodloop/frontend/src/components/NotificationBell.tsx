import React, { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { apiRequest } from "../api/client";

interface NotificationItem {
  id: number;
  title: string;
  message: string;
  category: string;
  is_read: boolean;
  created_at: string;
}

export const NotificationBell: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);

  const load = async () => {
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>("/notifications");
      setItems(res.notifications);
    } catch {
      // keep silent in header
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const unreadCount = items.filter((n) => !n.is_read).length;

  const markAllRead = async () => {
    await apiRequest("/notifications/read-all", { method: "POST" });
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          void load();
        }}
        className="relative p-2 rounded-lg bg-forest-800 hover:bg-forest-700 text-cream-50 transition"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-[10px] font-bold text-white flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 bg-white text-stone-900 rounded-xl border border-cream-200 shadow-lg z-50 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-cream-200 flex items-center justify-between bg-cream-50">
            <span className="text-xs font-semibold text-forest-900">Notifications</span>
            {unreadCount > 0 && (
              <button
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-cream-200">
            {items.length === 0 && (
              <p className="p-4 text-xs text-stone-500 text-center">No notifications yet.</p>
            )}
            {items.map((n) => (
              <div
                key={n.id}
                className={`p-3 text-xs ${n.is_read ? "bg-white" : "bg-emerald-50/40"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-forest-900">{n.title}</p>
                  {!n.is_read && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                </div>
                <p className="text-stone-600 mt-0.5 leading-relaxed">{n.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
