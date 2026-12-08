import { AppShell, type SystemAlertBanner } from "@/components/layout/AppShell";
import {
  getServerCurrentUser,
  isAuthenticatedUser,
  isDemoModeEnabled,
} from "@/features/auth/session";
import { getDocumentRepository } from "@/lib/repository";
import { ensureRuntimeSettingsLoaded } from "@/features/settings/settings-store";
import { getSystemHealth } from "@/features/settings/system-health";
import { DEFAULT_ACTIVE_PRODI_ID } from "@/features/master-data/prodi-catalog";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import type { NotificationItem } from "@/lib/domain/types";

export default async function AppGroupLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await ensureRuntimeSettingsLoaded();
  const user = await getServerCurrentUser();
  const demoMode = isDemoModeEnabled();
  const repo = getDocumentRepository();
  let notifications: NotificationItem[] = [];
  if (isAuthenticatedUser(user)) {
    try {
      const ownNotifs = await repo.listNotifications(user.userId);
      if (user.role === "WADEK" && user.userId !== DEMO_USERS.DEKAN.userId) {
        const pimpinanNotifs = await repo.listNotifications(DEMO_USERS.DEKAN.userId);
        const merged = new Map<string, NotificationItem>();
        for (const item of [...ownNotifs, ...pimpinanNotifs]) {
          merged.set(item.notifId, item);
        }
        notifications = Array.from(merged.values()).sort((a, b) =>
          b.dibuatPada.localeCompare(a.dibuatPada),
        );
      } else {
        notifications = ownNotifs;
      }
    } catch {
      notifications = [];
    }
  }

  let systemAlert: SystemAlertBanner | null = null;
  if (isAuthenticatedUser(user) && user.role === "SUPER_ADMIN") {
    try {
      const health = await getSystemHealth(false);
      if (health.google.tokenExpired) {
        systemAlert = {
          message: health.google.message,
          href: "/pengaturan?tab=google",
        };
      }
    } catch {
      systemAlert = null;
    }
  }

  const activeProdiId =
    isAuthenticatedUser(user) && user.role === "OPERATOR_PRODI"
      ? (user.prodiId ?? DEFAULT_ACTIVE_PRODI_ID)
      : undefined;

  return (
    <AppShell
      user={user}
      demoMode={demoMode}
      initialNotifications={notifications}
      activeProdiId={activeProdiId}
      systemAlert={systemAlert}
    >
      {children}
    </AppShell>
  );
}
