import { NextResponse } from "next/server";
import { createProdiSectionSchema } from "@/features/master-data/schemas";
import { requireAdminApiGuard } from "@/lib/authz/api-guard";
import { getDocumentRepository } from "@/lib/repository";
import {
  createProdiSection,
  listProdiSections,
  MasterValidationError,
} from "@/features/master-data/master-store";
import { DEFAULT_ACTIVE_PRODI_ID } from "@/features/master-data/prodi-catalog";

export async function GET(request: Request) {
  const guard = await requireAdminApiGuard(request, false);
  if (guard.response) {
    return guard.response;
  }

  const { searchParams } = new URL(request.url);
  const prodiId = searchParams.get("prodiId")?.trim() || DEFAULT_ACTIVE_PRODI_ID;
  const includeInactive = searchParams.get("includeInactive") === "1";

  const sections = await listProdiSections(prodiId, includeInactive);
  return NextResponse.json({ prodiId, sections });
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
    return NextResponse.json({ error: "Format data bagian prodi tidak valid." }, { status: 400 });
  }

  const parsed = createProdiSectionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format data bagian prodi tidak valid." },
      { status: 400 },
    );
  }
  const body = parsed.data;

  try {
    const created = await createProdiSection({
      prodiId: body.prodiId ?? "",
      kriteriaId: body.kriteriaId ?? "",
      subkriteriaId: body.subkriteriaId ?? "",
      nama: body.nama ?? "",
      urutan: body.urutan,
    });

    await getDocumentRepository().recordAuditLog({
      userId: guard.user.userId,
      aksi: "TAMBAH_BAGIAN_PRODI",
      entitas: "ProdiBagian",
      entitasId: created.bagianId,
      sebelum: "-",
      sesudah: `${created.prodiId} / ${created.subkriteriaId} - ${created.nama}`,
    });

    const sections = await listProdiSections(created.prodiId, true);
    return NextResponse.json({ section: created, sections }, { status: 201 });
  } catch (err) {
    if (err instanceof MasterValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan bagian Program Studi." },
      { status: 500 },
    );
  }
}
