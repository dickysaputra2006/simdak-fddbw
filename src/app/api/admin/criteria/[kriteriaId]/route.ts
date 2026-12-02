import { NextResponse } from "next/server";
import { updateCriterionSchema } from "@/features/master-data/schemas";
import { requireAdminApiGuard } from "@/lib/authz/api-guard";
import { getDocumentRepository } from "@/lib/repository";
import {
  deleteMasterCriterion,
  listMasterCriteria,
  listMasterProdi,
  MasterValidationError,
  updateMasterCriterion,
} from "@/features/master-data/master-store";

interface RouteContext {
  params: Promise<{ kriteriaId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  const { kriteriaId } = await context.params;
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Format pembaruan kriteria tidak valid." }, { status: 400 });
  }

  const parsed = updateCriterionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format pembaruan kriteria tidak valid." },
      { status: 400 },
    );
  }
  const body = parsed.data;

  try {
    const { before, after } = await updateMasterCriterion(kriteriaId, body);
    await getDocumentRepository().recordAuditLog({
      userId: guard.user.userId,
      aksi: "UBAH_KRITERIA",
      entitas: "Kriteria",
      entitasId: after.kriteriaId,
      sebelum: `${before.nama} (aktif=${before.aktif})`,
      sesudah: `${after.nama} (aktif=${after.aktif})`,
    });

    const criteria = await listMasterCriteria(true);
    return NextResponse.json({ criterion: after, criteria });
  } catch (err) {
    if (err instanceof MasterValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui kriteria." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  const { kriteriaId } = await context.params;
  const repo = getDocumentRepository();

  try {
    const prodiList = await listMasterProdi();
    const docChecks = await Promise.all(
      prodiList.map((p) =>
        repo.listDocuments({
          prodiId: p.prodiId,
          kriteriaId,
          page: 1,
          pageSize: 1,
        }),
      ),
    );
    const hasDocuments = docChecks.some((page) => page.total > 0);
    const { softDeleted, criterion } = await deleteMasterCriterion(kriteriaId, hasDocuments);

    await repo.recordAuditLog({
      userId: guard.user.userId,
      aksi: softDeleted ? "NONAKTIFKAN_KRITERIA" : "HAPUS_KRITERIA",
      entitas: "Kriteria",
      entitasId: criterion.kriteriaId,
      sebelum: criterion.nama,
      sesudah: softDeleted ? "NONAKTIF (soft delete)" : "DIHAPUS",
    });

    const criteria = await listMasterCriteria(true);
    return NextResponse.json({ deleted: true, softDeleted, criterion, criteria });
  } catch (err) {
    if (err instanceof MasterValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghapus kriteria." },
      { status: 500 },
    );
  }
}
