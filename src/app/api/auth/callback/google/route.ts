import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  createSignedSessionToken,
  DEMO_ROLE_COOKIE_NAME,
  getSessionCookieName,
  resolvePublicBaseUrl,
  SESSION_MAX_AGE_SECONDS,
  verifyGoogleUserAllowlist,
} from "@/features/auth/session";
import { getEffectiveGoogleConfigAsync } from "@/features/settings/settings-store";
import { exchangeGoogleCodeForEmail } from "@/lib/google/oauth-client";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const baseUrl = resolvePublicBaseUrl(request);

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("simdak_oauth_state")?.value;

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(new URL("/login?error=unregistered", baseUrl));
  }

  const config = await getEffectiveGoogleConfigAsync();
  const redirectUri = `${baseUrl}/api/auth/callback/google`;

  try {
    const email = await exchangeGoogleCodeForEmail({
      clientId: config.oauthClientId,
      clientSecret: config.oauthClientSecret,
      redirectUri,
      code,
    });

    const verification = await verifyGoogleUserAllowlist(email, undefined, {
      ...process.env,
      ...(config.allowedEmailDomain ? { ALLOWED_EMAIL_DOMAIN: config.allowedEmailDomain } : {}),
    });
    if (!verification.allowed || !verification.user) {
      const errParam = verification.errorCode === "DOMAIN_NOT_ALLOWED" ? "domain" : "unregistered";
      return NextResponse.redirect(new URL(`/login?error=${errParam}`, baseUrl));
    }

    const sessionToken = createSignedSessionToken(verification.user.email);
    const cookieName = getSessionCookieName();
    const isSecure = cookieName.startsWith("__Host-");

    const response = NextResponse.redirect(new URL("/", baseUrl));
    response.cookies.delete("simdak_oauth_state");
    response.cookies.delete(DEMO_ROLE_COOKIE_NAME);
    response.cookies.set(cookieName, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure,
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });
    return response;
  } catch {
    return NextResponse.redirect(new URL("/login?error=unregistered", baseUrl));
  }
}
