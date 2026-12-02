import { AppShell } from "@/components/layout/AppShell";
import {
  getServerCurrentUser,
  isAuthenticatedUser,
  isDemoModeEnabled,
} from "@/features/auth/session";
import { getDocumentRepository } from "@/lib/repository";
import { ensureRuntimeSettingsLoaded } from "@/features/settings/settings-store";
import { DEFAULT_ACTIVE_PRODI_ID } from "@/features/master-data/prodi-catalog";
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
      notifications = await repo.listNotifications(user.userId);
    } catch {
      notifications = [];
    }
  }

  return (
    <AppShell
      user={user}
      demoMode={demoMode}
      initialNotifications={notifications}
      activeProdiId={DEFAULT_ACTIVE_PRODI_ID}
    >
      {children}
    </AppShell>
  );
}
