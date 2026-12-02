import { NextResponse } from "next/server";
import { createOrUpdateProdiSchema } from "@/features/master-data/schemas";
import { requireAdminApiGuard } from "@/lib/authz/api-guard";
import { getDocumentRepository, RepositoryValidationError } from "@/lib/repository";
import {
  createMasterProdi,
  listMasterProdi,
  MasterValidationError,
} from "@/features/master-data/master-store";

export async function GET(request: Request) {
  const guard = await requireAdminApiGuard(request, false);
  if (guard.response) {
    return guard.response;
  }

  const prodiList = await listMasterProdi();
  return NextResponse.json({ prodiList });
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
    return NextResponse.json(
      { error: "Format permintaan Program Studi tidak valid." },
      { status: 400 },
    );
  }

  const parsed = createOrUpdateProdiSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Kode identitas Program Studi (prodiId) wajib diisi.",
      },
      { status: 400 },
    );
  }
  const payload = parsed.data;

  const repo = getDocumentRepository();
  try {
    if (payload.mode === "create") {
      const created = await createMasterProdi({
        prodiId: payload.prodiId,
        kodeProdi: payload.kodeProdi ?? "",
        nama: payload.nama ?? "",
        instrumenId: payload.instrumenId,
        aktif: payload.aktif,
      });

      await repo.recordAuditLog({
        userId: guard.user.userId,
        aksi: "TAMBAH_PRODI",
        entitas: "Prodi",
        entitasId: created.prodiId,
        sebelum: "-",
        sesudah: `${created.kodeProdi} - ${created.nama}`,
      });

      const prodiList = await listMasterProdi();
      return NextResponse.json({ prodi: created, prodiList }, { status: 201 });
    }

    const updated = await repo.updateProdi(
      payload.prodiId,
      {
        nama: payload.nama,
        instrumenId: payload.instrumenId,
        aktif: payload.aktif,
      },
      guard.user,
    );
    const prodiList = await listMasterProdi();
    return NextResponse.json({ prodi: updated, prodiList });
  } catch (err) {
    if (err instanceof RepositoryValidationError || err instanceof MasterValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses Program Studi." },
      { status: 500 },
    );
  }
}
