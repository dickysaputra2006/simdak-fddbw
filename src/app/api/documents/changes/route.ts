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
  const logs = await repo.listAuditLogs(Number.MAX_SAFE_INTEGER);
  const latest = logs[0];
  // Jumlah log ikut dihitung karena log baru bisa bertanda waktu lebih lama daripada log terakhir.
  const marker = latest ? `${latest.logId}:${latest.waktu}:${logs.length}` : "empty";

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
