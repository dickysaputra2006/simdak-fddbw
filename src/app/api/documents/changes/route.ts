import { NextResponse } from "next/server";
import { requireAuthenticatedApiUser } from "@/lib/authz/api-guard";
import { getDocumentRepository } from "@/lib/repository";

/**
 * Mengembalikan penanda perubahan dokumen terbaru (tanpa membocorkan isi dokumen)
 * untuk mendeteksi pembaruan saat tab browser dibuka kembali.
 */
export async function GET() {
  const authCheck = await requireAuthenticatedApiUser();
  if (authCheck.response) {
    return authCheck.response;
  }

  const repo = getDocumentRepository();
  const latestLogs = await repo.listAuditLogs(1);
  const latest = latestLogs[0];
  const marker = latest ? `${latest.logId}:${latest.waktu}` : "empty";

  return NextResponse.json(
    {
      marker,
      checkedAt: new Date().toISOString(),
    },
    {
      headers: {
        "Cache-Control": "private, no-store",
      },
    },
  );
}
