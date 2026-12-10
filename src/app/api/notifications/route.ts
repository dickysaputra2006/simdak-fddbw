import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/authz/api-guard";
import { getDocumentRepository } from "@/lib/repository";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";

export async function GET() {
  const authCheck = await requireApiAuth("VIEW_PRODI_DASHBOARD");
  if (authCheck.response) {
    return authCheck.response;
  }
  const user = authCheck.user;

  const repo = getDocumentRepository();
  const notifications = await repo.listNotifications(user.userId);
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
  const notifications = await repo.listNotifications(user.userId);

  return NextResponse.json({
    notifications,
    unreadCount: notifications.filter((item) => !item.dibaca).length,
  });
}
