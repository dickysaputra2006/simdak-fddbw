"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { apiFetchJson } from "@/lib/api-client";
import { isAuthenticatedUser } from "@/lib/authz/authorize";
import { DEFAULT_DEMO_USER, DEMO_USERS } from "@/lib/domain/demo-users";
import type { NotificationItem, Role, UserProfile } from "@/lib/domain/types";

const NOTIFICATION_REFRESH_INTERVAL_MS = 30_000;

export interface RoleContextValue {
  user: UserProfile;
  demoMode: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  switching: boolean;
  switchRole: (role: Role) => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  openRoleSwitcher: () => void;
}

const RoleContext = createContext<RoleContextValue>({
  user: DEFAULT_DEMO_USER,
  demoMode: true,
  notifications: [],
  unreadCount: 0,
  switching: false,
  switchRole: async () => {},
  refreshNotifications: async () => {},
  markAllNotificationsRead: async () => {},
  openRoleSwitcher: () => {},
});

export interface RoleProviderProps {
  initialUser: UserProfile;
  demoMode: boolean;
  initialNotifications: NotificationItem[];
  onOpenRoleSwitcher: () => void;
  children: ReactNode;
}

export function RoleProvider({
  initialUser,
  demoMode,
  initialNotifications,
  onOpenRoleSwitcher,
  children,
}: RoleProviderProps) {
  const router = useRouter();
  const [overrideUser, setOverrideUser] = useState<UserProfile | null>(null);
  const [overrideNotifications, setOverrideNotifications] = useState<NotificationItem[] | null>(
    null,
  );
  const [switching, setSwitching] = useState(false);
  const notificationRequest = useRef(0);
  const markingNotificationsRead = useRef(false);

  const user = overrideUser ?? initialUser;
  const notifications = overrideNotifications ?? initialNotifications;

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticatedUser(user) || switching || markingNotificationsRead.current) {
      return;
    }
    const request = ++notificationRequest.current;
    try {
      const data = await apiFetchJson<{ notifications?: NotificationItem[] }>(
        "/api/notifications",
        { cache: "no-store", redirectOn401: false },
      );
      if (request === notificationRequest.current && Array.isArray(data.notifications)) {
        setOverrideNotifications(data.notifications);
      }
    } catch {
      // Pemeriksaan latar tidak mengganggu navigasi saat sesi berakhir.
    }
  }, [switching, user]);

  useEffect(() => {
    if (!isAuthenticatedUser(user) || (user.role === "SUPER_ADMIN" && !demoMode)) {
      return;
    }
    const refreshVisible = () => {
      if (document.visibilityState === "visible") {
        void refreshNotifications();
      }
    };
    const timer = window.setInterval(refreshVisible, NOTIFICATION_REFRESH_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [demoMode, refreshNotifications, user]);

  const switchRole = useCallback(
    async (role: Role) => {
      if (!demoMode) {
        return;
      }
      notificationRequest.current += 1;
      setSwitching(true);
      try {
        const res = await fetch("/api/demo-role", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            user?: UserProfile;
            notifications?: NotificationItem[];
          };
          setOverrideUser(data.user ?? DEMO_USERS[role]);
          if (Array.isArray(data.notifications)) {
            setOverrideNotifications(data.notifications);
          }
          router.refresh();
        }
      } finally {
        setSwitching(false);
      }
    },
    [demoMode, router],
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!isAuthenticatedUser(user) || switching || markingNotificationsRead.current) {
      return;
    }
    const request = ++notificationRequest.current;
    markingNotificationsRead.current = true;
    try {
      const data = await apiFetchJson<{ notifications?: NotificationItem[] }>(
        "/api/notifications",
        { method: "POST" },
      );
      if (request === notificationRequest.current && Array.isArray(data.notifications)) {
        setOverrideNotifications(data.notifications);
      }
    } catch {
      // Abaikan kegagalan jaringan sementara
    } finally {
      markingNotificationsRead.current = false;
    }
  }, [switching, user]);

  const unreadCount = notifications.filter((item) => !item.dibaca).length;

  return (
    <RoleContext.Provider
      value={{
        user,
        demoMode,
        notifications,
        unreadCount,
        switching,
        switchRole,
        refreshNotifications,
        markAllNotificationsRead,
        openRoleSwitcher: () => {
          onOpenRoleSwitcher();
          void refreshNotifications();
        },
      }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole(): RoleContextValue {
  return useContext(RoleContext);
}
