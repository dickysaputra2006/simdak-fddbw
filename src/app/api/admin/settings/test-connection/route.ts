import { NextResponse } from "next/server";
import { requireAdminApiGuard } from "@/lib/authz/api-guard";
import { testGoogleConnection } from "@/lib/google/connection-test";
import {
  type ManagedSettingKey,
  resolveDraftGoogleConfig,
} from "@/features/settings/settings-store";

export async function POST(request: Request) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  let body: {
    draft?: Partial<Record<ManagedSettingKey, string>>;
  } = {};

  try {
    body = (await request.json()) as typeof body;
  } catch {
    // Jika body kosong, uji konfigurasi yang sedang aktif
    body = {};
  }

  try {
    const config = await resolveDraftGoogleConfig(body.draft);
    const result = await testGoogleConnection(config);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memvalidasi konfigurasi Google.";
    return NextResponse.json({ ok: false, message }, { status: 400 });
  }
}
