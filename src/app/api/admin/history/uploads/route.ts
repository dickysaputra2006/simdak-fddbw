import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/authz/api-guard";
import { listUploadHistory } from "@/features/governance/store";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

/**
 * Endpoint riwayat unggahan dokumen (hanya baca / append-only untuk Super Admin).
 */
export async function GET(request: Request) {
  const authCheck = await requireApiAuth("VIEW_AUDIT_LOG");
  if (authCheck.response) {
    return authCheck.response;
  }

  const rateErr = enforceRateLimitResponse(request, "admin", authCheck.user.userId);
  if (rateErr) {
    return rateErr;
  }

  const { searchParams } = new URL(request.url);
  const rawLimit = searchParams.get("limit");
  const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : undefined;

  const items = await listUploadHistory({
    prodiId: searchParams.get("prodiId") ?? undefined,
    userQuery: searchParams.get("user") ?? undefined,
    fromDate: searchParams.get("from") ?? undefined,
    toDate: searchParams.get("to") ?? undefined,
    limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
  });

  return NextResponse.json(
    { items },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    },
  );
}
