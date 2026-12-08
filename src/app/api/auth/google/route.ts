import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { googleAllowlistSchema } from "@/features/auth/schemas";
import {
  createSignedSessionToken,
  DEMO_ROLE_COOKIE_NAME,
  getSessionCookieName,
  isDemoModeEnabled,
  resolvePublicBaseUrl,
  SESSION_MAX_AGE_SECONDS,
  verifyGoogleUserAllowlist,
} from "@/features/auth/session";
import { getEffectiveGoogleConfigAsync } from "@/features/settings/settings-store";
import { buildGoogleOAuthUrl } from "@/lib/google/oauth-client";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  const config = await getEffectiveGoogleConfigAsync();
  const baseUrl = resolvePublicBaseUrl(request);

  if (!config.oauthClientId || !config.oauthClientSecret) {
    return NextResponse.redirect(new URL("/login?error=unregistered", baseUrl), {
      headers: {
        "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
      },
    });
  }

  const state = crypto.randomBytes(16).toString("hex");
  const redirectUri = `${baseUrl}/api/auth/callback/google`;
  const authUrl = buildGoogleOAuthUrl({
    clientId: config.oauthClientId,
    clientSecret: config.oauthClientSecret,
    redirectUri,
    state,
  });

  const response = NextResponse.redirect(authUrl, {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    },
  });

  response.cookies.set("simdak_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: baseUrl.startsWith("https://"),
    path: "/",
    maxAge: 600,
  });

  return response;
}

export async function POST(request: Request) {
  const fetchMetaErr = enforceFetchMetadataIsolation(request);
  if (fetchMetaErr) {
    return fetchMetaErr;
  }

  if (!isDemoModeEnabled()) {
    return NextResponse.json(
      { error: "Login allowlist tanpa kata sandi hanya tersedia pada mode demo." },
      { status: 403 },
    );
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
      { error: "Format permintaan autentikasi tidak valid." },
      { status: 400 },
    );
  }

  const parsed = googleAllowlistSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format permintaan autentikasi tidak valid." },
      { status: 400 },
    );
  }

  const email = parsed.data.email;
  const verification = await verifyGoogleUserAllowlist(email);

  if (!verification.allowed || !verification.user) {
    return NextResponse.json(
      {
        allowed: false,
        errorCode: verification.errorCode ?? "UNREGISTERED_ACCOUNT",
        error: verification.message ?? "Akun belum terdaftar.",
      },
      { status: 200 },
    );
  }

  const token = createSignedSessionToken(verification.user.email);
  const cookieName = getSessionCookieName();
  const isSecure = cookieName.startsWith("__Host-");

  const response = NextResponse.json({
    allowed: true,
    user: verification.user,
  });

  response.cookies.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecure,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
  response.cookies.delete(DEMO_ROLE_COOKIE_NAME);

  return response;
}
