import { NextResponse } from "next/server";
import { createCriterionSchema } from "@/features/master-data/schemas";
import { requireAdminApiGuard } from "@/lib/authz/api-guard";
import { getDocumentRepository } from "@/lib/repository";
import {
  createMasterCriterion,
  listMasterCriteria,
  MasterValidationError,
} from "@/features/master-data/master-store";

export async function GET(request: Request) {
  const guard = await requireAdminApiGuard(request, false);
  if (guard.response) {
    return guard.response;
  }

  const criteria = await listMasterCriteria(true);
  return NextResponse.json({ criteria });
}

export async function POST(request: Request) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Format data kriteria tidak valid." }, { status: 400 });
  }

  const parsed = createCriterionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format data kriteria tidak valid." },
      { status: 400 },
    );
  }
  const body = parsed.data;

  try {
    const created = await createMasterCriterion({
      kriteriaId: body.kriteriaId ?? "",
      nama: body.nama ?? "",
      urutan: body.urutan,
      ikon: body.ikon,
    });

    await getDocumentRepository().recordAuditLog({
      userId: guard.user.userId,
      aksi: "TAMBAH_KRITERIA",
      entitas: "Kriteria",
      entitasId: created.kriteriaId,
      sebelum: "-",
      sesudah: `${created.kriteriaId} - ${created.nama}`,
    });

    const criteria = await listMasterCriteria(true);
    return NextResponse.json({ criterion: created, criteria }, { status: 201 });
  } catch (err) {
    if (err instanceof MasterValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menambahkan kriteria." },
      { status: 500 },
    );
  }
}
