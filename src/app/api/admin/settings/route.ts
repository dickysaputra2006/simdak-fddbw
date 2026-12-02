import { NextResponse } from "next/server";
import { updateManagedSettingsSchema } from "@/features/settings/schemas";
import { requireAdminApiGuard } from "@/lib/authz/api-guard";
import { getDocumentRepository, resetActiveDocumentRepository } from "@/lib/repository";
import { getMaskedSettingsSummary, saveManagedSettings } from "@/features/settings/settings-store";

export async function GET(request: Request) {
  const guard = await requireAdminApiGuard(request, false);
  if (guard.response) {
    return guard.response;
  }

  const settings = await getMaskedSettingsSummary();
  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Format payload pengaturan tidak valid." }, { status: 400 });
  }

  const parsed = updateManagedSettingsSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Objek pengaturan wajib disertakan." },
      { status: 400 },
    );
  }
  const body = parsed.data;

  try {
    const result = await saveManagedSettings(body.settings, guard.user);
    resetActiveDocumentRepository();

    if (result.changedKeys.length > 0) {
      await getDocumentRepository().recordAuditLog({
        userId: guard.user.userId,
        aksi: "UBAH_PENGATURAN",
        entitas: "Settings",
        entitasId: "GOOGLE_INTEGRATION",
        sebelum: "-",
        sesudah: `Kunci diperbarui: ${result.changedKeys.join(", ")}`,
      });
    }

    return NextResponse.json({
      changedKeys: result.changedKeys,
      settings: result.summary,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan pengaturan sistem.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
