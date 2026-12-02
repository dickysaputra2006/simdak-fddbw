import { NextResponse } from "next/server";
import { updateProdiSchema } from "@/features/master-data/schemas";
import { requireAdminApiGuard } from "@/lib/authz/api-guard";
import { getDocumentRepository } from "@/lib/repository";
import {
  deleteMasterProdi,
  listMasterProdi,
  MasterValidationError,
  updateMasterProdi,
} from "@/features/master-data/master-store";

interface RouteContext {
  params: Promise<{ prodiId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  const { prodiId } = await context.params;
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format pembaruan Program Studi tidak valid." },
      { status: 400 },
    );
  }

  const parsed = updateProdiSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format pembaruan Program Studi tidak valid." },
      { status: 400 },
    );
  }
  const body = parsed.data;

  try {
    const { before, after } = await updateMasterProdi(prodiId, body);
    await getDocumentRepository().recordAuditLog({
      userId: guard.user.userId,
      aksi: "UBAH_PRODI",
      entitas: "Prodi",
      entitasId: after.prodiId,
      sebelum: `${before.kodeProdi} - ${before.nama} (aktif=${before.aktif})`,
      sesudah: `${after.kodeProdi} - ${after.nama} (aktif=${after.aktif})`,
    });

    const prodiList = await listMasterProdi();
    return NextResponse.json({ prodi: after, prodiList });
  } catch (err) {
    if (err instanceof MasterValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui Program Studi." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  const { prodiId } = await context.params;
  const repo = getDocumentRepository();

  try {
    const docsPage = await repo.listDocuments({ prodiId, page: 1, pageSize: 1 });
    const hasDocuments = docsPage.total > 0;
    const { softDeleted, prodi } = await deleteMasterProdi(prodiId, hasDocuments);

    await repo.recordAuditLog({
      userId: guard.user.userId,
      aksi: softDeleted ? "NONAKTIFKAN_PRODI" : "HAPUS_PRODI",
      entitas: "Prodi",
      entitasId: prodi.prodiId,
      sebelum: prodi.nama,
      sesudah: softDeleted ? "NONAKTIF (soft delete)" : "DIHAPUS",
    });

    const prodiList = await listMasterProdi();
    return NextResponse.json({ deleted: true, softDeleted, prodi, prodiList });
  } catch (err) {
    if (err instanceof MasterValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghapus Program Studi." },
      { status: 500 },
    );
  }
}
