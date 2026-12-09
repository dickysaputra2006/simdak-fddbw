import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/authz/api-guard";
import { listVerificationHistory, normalizeHistoryDateRange } from "@/features/governance/store";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

/**
 * Endpoint riwayat verifikasi dokumen (hanya baca / append-only untuk Super Admin).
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
  const dateRange = normalizeHistoryDateRange(searchParams.get("from"), searchParams.get("to"));
  if (!dateRange.ok) {
    return NextResponse.json({ error: dateRange.error }, { status: 400 });
  }

  const items = await listVerificationHistory({
    prodiId: searchParams.get("prodiId") ?? undefined,
    userQuery: searchParams.get("user") ?? undefined,
    fromDate: dateRange.fromDate,
    toDate: dateRange.toDate,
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
