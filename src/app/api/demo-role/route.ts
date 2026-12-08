import { NextResponse } from "next/server";
import { demoRoleSwitchSchema } from "@/features/auth/schemas";
import {
  DEMO_ROLE_COOKIE_NAME,
  getServerCurrentUser,
  getSessionCookieName,
  isDemoModeEnabled,
  parseRoleOrDefault,
} from "@/features/auth/session";
import { getDocumentRepository } from "@/lib/repository";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";
import { resetAllRateLimiters } from "@/lib/security/rate-limit";

export async function GET() {
  const user = await getServerCurrentUser();
  const repo = getDocumentRepository();
  const notifications = await repo.listNotifications(user.userId);
  const unreadCount = notifications.filter((item) => !item.dibaca).length;

  return NextResponse.json({
    user,
    demoMode: isDemoModeEnabled(),
    notifications,
    unreadCount,
  });
}

export async function POST(request: Request) {
  const fetchMetaErr = enforceFetchMetadataIsolation(request);
  if (fetchMetaErr) {
    return fetchMetaErr;
  }

  if (!isDemoModeEnabled()) {
    return NextResponse.json(
      { error: "Pengalih peran hanya tersedia pada mode prototipe (DEMO_MODE=true)." },
      { status: 403 },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }

  const parsed = demoRoleSwitchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format permintaan tidak valid." },
      { status: 400 },
    );
  }
  const body = parsed.data;

  if (body.resetSeed) {
    resetMockRepositoryState(body.seedMode ?? "demo");
    resetAllRateLimiters();
  }

  const nextRole = parseRoleOrDefault(body.role);
  const nextUser = DEMO_USERS[nextRole];
  const repo = getDocumentRepository();
  const notifications = await repo.listNotifications(nextUser.userId);
  const unreadCount = notifications.filter((item) => !item.dibaca).length;

  const response = NextResponse.json({
    user: nextUser,
    demoMode: true,
    notifications,
    unreadCount,
  });

  // Bersihkan cookie sesi login nyata agar penggantian peran di mode demo langsung berlaku tanpa perlu logout manual
  const sessionCookieName = getSessionCookieName();
  response.cookies.delete(sessionCookieName);
  if (sessionCookieName !== "simdak_session") {
    response.cookies.delete("simdak_session");
  }

  response.cookies.set(DEMO_ROLE_COOKIE_NAME, nextRole, {
    path: "/",
    httpOnly: false,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7,
  });

  return response;
}
