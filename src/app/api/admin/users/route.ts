import { NextResponse } from "next/server";
import { createUserSchema } from "@/features/master-data/schemas";
import { requireAdminApiGuard } from "@/lib/authz/api-guard";
import { getDocumentRepository } from "@/lib/repository";
import {
  createUserAccount,
  listAllUserProfiles,
  UserValidationError,
} from "@/features/master-data/user-store";

export async function GET(request: Request) {
  const guard = await requireAdminApiGuard(request, false);
  if (guard.response) {
    return guard.response;
  }

  const users = await listAllUserProfiles();
  return NextResponse.json({ users });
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
    return NextResponse.json({ error: "Format payload akun tidak valid." }, { status: 400 });
  }

  const parsed = createUserSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format payload akun tidak valid." },
      { status: 400 },
    );
  }
  const body = parsed.data;

  try {
    const created = await createUserAccount({
      username: body.username ?? "",
      email: body.email ?? "",
      nama: body.nama ?? "",
      password: body.password ?? "",
      role: body.role ?? "OPERATOR_PRODI",
      prodiId: body.prodiId ?? undefined,
      aktif: body.aktif,
    });

    await getDocumentRepository().recordAuditLog({
      userId: guard.user.userId,
      aksi: "TAMBAH_AKUN",
      entitas: "Users",
      entitasId: created.userId,
      sebelum: "-",
      sesudah: `${created.username ?? created.email} (${created.role}${created.prodiId ? `:${created.prodiId}` : ""})`,
    });

    const users = await listAllUserProfiles();
    return NextResponse.json({ user: created, users }, { status: 201 });
  } catch (err) {
    if (err instanceof UserValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat membuat akun pengguna." },
      { status: 500 },
    );
  }
}
