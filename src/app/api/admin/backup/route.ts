import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/authz/api-guard";
import {
  createRepositoryBackupSnapshot,
  verifyBackupSnapshotIntegrity,
} from "@/features/settings/backup";
import { recordBackupDownloaded } from "@/features/settings/system-health";
import { getDocumentRepository } from "@/lib/repository";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  const fetchMetaErr = enforceFetchMetadataIsolation(request);
  if (fetchMetaErr) {
    return fetchMetaErr;
  }

  const authCheck = await requireApiAuth("MANAGE_USERS_AND_PRODI");
  if (authCheck.response) {
    return authCheck.response;
  }
  const user = authCheck.user;

  const rateErr = enforceRateLimitResponse(request, "admin", user.userId);
  if (rateErr) {
    return rateErr;
  }

  const repo = getDocumentRepository();
  const snapshot = await createRepositoryBackupSnapshot(repo, user.email);
  const { searchParams } = new URL(request.url);
  const isDownload = searchParams.get("download") === "1";

  if (isDownload) {
    recordBackupDownloaded();
    return new NextResponse(JSON.stringify(snapshot, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="Cadangan_Spreadsheet_Sistem_Dokumen_Akreditasi.json"',
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(snapshot, {
    status: 200,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  const fetchMetaErr = enforceFetchMetadataIsolation(request);
  if (fetchMetaErr) {
    return fetchMetaErr;
  }

  const authCheck = await requireApiAuth("MANAGE_USERS_AND_PRODI");
  if (authCheck.response) {
    return authCheck.response;
  }
  const user = authCheck.user;

  const rateErr = enforceRateLimitResponse(request, "admin", user.userId);
  if (rateErr) {
    return rateErr;
  }

  let body: { snapshot?: unknown } = {};
  try {
    body = (await request.json()) as { snapshot?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Format berkas cadangan JSON tidak valid." },
      { status: 400 },
    );
  }

  const verification = verifyBackupSnapshotIntegrity(body.snapshot);
  if (!verification.valid) {
    return NextResponse.json(
      {
        valid: false,
        error: verification.error ?? "Berkas cadangan tidak lolos verifikasi integritas.",
      },
      { status: 400 },
    );
  }

  return NextResponse.json({
    valid: true,
    computedChecksum: verification.computedChecksum,
    message: "Berkas cadangan (10 tab) lolos verifikasi integritas SHA-256 dan siap dipulihkan.",
  });
}
