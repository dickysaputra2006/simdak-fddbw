import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/authz/api-guard";
import { getSystemHealth } from "@/features/settings/system-health";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

/**
 * Endpoint pemeriksaan kesehatan sistem & token Google (khusus Super Admin).
 */
export async function GET(request: Request) {
  const authCheck = await requireApiAuth("MANAGE_USERS_AND_PRODI");
  if (authCheck.response) {
    return authCheck.response;
  }

  const rateErr = enforceRateLimitResponse(request, "admin", authCheck.user.userId);
  if (rateErr) {
    return rateErr;
  }

  const { searchParams } = new URL(request.url);
  const forceRefresh =
    searchParams.get("refresh") === "1" || searchParams.get("refresh") === "true";

  const health = await getSystemHealth(forceRefresh);

  return NextResponse.json(
    { health },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    },
  );
}
