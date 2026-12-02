import { NextResponse } from "next/server";
import { authorize, type AuthAction, type AuthResource } from "@/lib/authz/authorize";
import { getServerCurrentUser, isAuthenticatedUser } from "@/features/auth/session";
import type { UserProfile } from "@/lib/domain/types";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

export function unauthorizedJsonResponse(
  message = "Silakan masuk terlebih dahulu untuk mengakses fitur ini.",
): NextResponse {
  return NextResponse.json({ error: message }, { status: 401 });
}

export function forbiddenJsonResponse(
  reason = "Anda tidak memiliki izin untuk melakukan tindakan ini.",
): NextResponse {
  return NextResponse.json({ error: reason }, { status: 403 });
}

export async function requireAuthenticatedApiUser(): Promise<
  { user: UserProfile; response: null } | { user: null; response: NextResponse }
> {
  const user = await getServerCurrentUser();
  if (!isAuthenticatedUser(user)) {
    return { user: null, response: unauthorizedJsonResponse() };
  }
  return { user, response: null };
}

export async function requireApiAuth(
  action: AuthAction,
  resource?: AuthResource,
): Promise<{ user: UserProfile; response: null } | { user: null; response: NextResponse }> {
  const authCheck = await requireAuthenticatedApiUser();
  if (authCheck.response) {
    return authCheck;
  }

  const decision = authorize(authCheck.user, action, resource);
  if (!decision.allowed) {
    return { user: null, response: forbiddenJsonResponse(decision.reason) };
  }

  return { user: authCheck.user, response: null };
}

export async function requireAdminApiGuard(
  request: Request,
  isMutation: boolean,
): Promise<{ user: UserProfile; response: null } | { user: null; response: NextResponse }> {
  if (isMutation) {
    const fetchMetaErr = enforceFetchMetadataIsolation(request);
    if (fetchMetaErr) {
      return { user: null, response: fetchMetaErr };
    }
  }

  const authCheck = await requireApiAuth("MANAGE_USERS_AND_PRODI");
  if (authCheck.response) {
    return authCheck;
  }

  const rateErr = enforceRateLimitResponse(request, "admin", authCheck.user.userId);
  if (rateErr) {
    return { user: null, response: rateErr };
  }

  return { user: authCheck.user, response: null };
}
