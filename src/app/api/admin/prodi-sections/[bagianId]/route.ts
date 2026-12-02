import { NextResponse } from "next/server";
import { updateProdiSectionSchema } from "@/features/master-data/schemas";
import { requireAdminApiGuard } from "@/lib/authz/api-guard";
import { getDocumentRepository } from "@/lib/repository";
import {
  deleteProdiSection,
  listProdiSections,
  MasterValidationError,
  updateProdiSection,
} from "@/features/master-data/master-store";

interface RouteContext {
  params: Promise<{ bagianId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  const { bagianId } = await context.params;
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format pembaruan bagian prodi tidak valid." },
      { status: 400 },
    );
  }

  const parsed = updateProdiSectionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format pembaruan bagian prodi tidak valid." },
      { status: 400 },
    );
  }
  const body = parsed.data;

  try {
    const { before, after } = await updateProdiSection(bagianId, body);
    await getDocumentRepository().recordAuditLog({
      userId: guard.user.userId,
      aksi: "UBAH_BAGIAN_PRODI",
      entitas: "ProdiBagian",
      entitasId: after.bagianId,
      sebelum: `${before.nama} (aktif=${before.aktif})`,
      sesudah: `${after.nama} (aktif=${after.aktif})`,
    });

    const sections = await listProdiSections(after.prodiId, true);
    return NextResponse.json({ section: after, sections });
  } catch (err) {
    if (err instanceof MasterValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui bagian Program Studi." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  const { bagianId } = await context.params;

  try {
    const { before, after } = await deleteProdiSection(bagianId);
    await getDocumentRepository().recordAuditLog({
      userId: guard.user.userId,
      aksi: "NONAKTIFKAN_BAGIAN_PRODI",
      entitas: "ProdiBagian",
      entitasId: after.bagianId,
      sebelum: `${before.nama} (aktif=${before.aktif})`,
      sesudah: `${after.nama} (aktif=false)`,
    });

    const sections = await listProdiSections(after.prodiId, true);
    return NextResponse.json({ deleted: true, softDeleted: true, section: after, sections });
  } catch (err) {
    if (err instanceof MasterValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghapus bagian Program Studi." },
      { status: 500 },
    );
  }
}
