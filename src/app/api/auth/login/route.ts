import { NextResponse } from "next/server";
import { loginPayloadSchema } from "@/features/auth/schemas";
import {
  createSignedSessionToken,
  DEMO_ROLE_COOKIE_NAME,
  getSessionCookieName,
  SESSION_MAX_AGE_SECONDS,
} from "@/features/auth/session";
import {
  authenticateWithPassword,
  getDefaultHomePathForRole,
  getSafeRedirectTarget,
} from "@/features/master-data/user-store";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  const fetchMetaErr = enforceFetchMetadataIsolation(request);
  if (fetchMetaErr) {
    return fetchMetaErr;
  }

  const rateErr = enforceRateLimitResponse(request, "auth");
  if (rateErr) {
    return rateErr;
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format permintaan masuk tidak valid." },
      { status: 400 },
    );
  }

  const parsed = loginPayloadSchema.safeParse(rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Data masuk tidak lengkap.";
    return NextResponse.json({ ok: false, error: firstIssue }, { status: 400 });
  }

  const authResult = await authenticateWithPassword(parsed.data.identifier, parsed.data.password);
  if (!authResult.ok) {
    return NextResponse.json(
      {
        ok: false,
        errorCode: authResult.reason,
        error: authResult.message,
      },
      { status: 401 },
    );
  }

  const sessionToken = createSignedSessionToken(authResult.user.email);
  const cookieName = getSessionCookieName();
  const redirectTo = getSafeRedirectTarget(
    parsed.data.next,
    getDefaultHomePathForRole(authResult.user),
  );

  const response = NextResponse.json(
    {
      ok: true,
      user: authResult.user,
      redirectTo,
    },
    { status: 200 },
  );

  response.cookies.set(cookieName, sessionToken, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  response.cookies.delete(DEMO_ROLE_COOKIE_NAME);
  return response;
}
