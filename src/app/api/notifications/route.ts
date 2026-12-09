import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/authz/api-guard";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import type { NotificationItem, UserProfile } from "@/lib/domain/types";
import { getDocumentRepository, type DocumentRepository } from "@/lib/repository";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";

async function loadRoleScopedNotifications(
  repo: DocumentRepository,
  user: UserProfile,
): Promise<NotificationItem[]> {
  const ownNotifs = await repo.listNotifications(user.userId);
  if (user.role === "WADEK" && user.userId !== DEMO_USERS.DEKAN.userId) {
    const pimpinanNotifs = await repo.listNotifications(DEMO_USERS.DEKAN.userId);
    const merged = new Map<string, NotificationItem>();
    for (const item of [...ownNotifs, ...pimpinanNotifs]) {
      merged.set(item.notifId, item);
    }
    return Array.from(merged.values()).sort((a, b) => b.dibuatPada.localeCompare(a.dibuatPada));
  }
  return ownNotifs;
}

export async function GET() {
  const authCheck = await requireApiAuth("VIEW_PRODI_DASHBOARD");
  if (authCheck.response) {
    return authCheck.response;
  }
  const user = authCheck.user;

  const repo = getDocumentRepository();
  const notifications = await loadRoleScopedNotifications(repo, user);
  const unreadCount = notifications.filter((item) => !item.dibaca).length;

  return NextResponse.json({
    notifications,
    unreadCount,
  });
}

export async function POST(request: Request) {
  const fetchMetaErr = enforceFetchMetadataIsolation(request);
  if (fetchMetaErr) {
    return fetchMetaErr;
  }

  const authCheck = await requireApiAuth("VIEW_PRODI_DASHBOARD");
  if (authCheck.response) {
    return authCheck.response;
  }
  const user = authCheck.user;

  const repo = getDocumentRepository();
  await repo.markNotificationsRead(user.userId);
  if (user.role === "WADEK" && user.userId !== DEMO_USERS.DEKAN.userId) {
    await repo.markNotificationsRead(DEMO_USERS.DEKAN.userId);
  }
  const notifications = await loadRoleScopedNotifications(repo, user);

  return NextResponse.json({
    notifications,
    unreadCount: 0,
  });
}
