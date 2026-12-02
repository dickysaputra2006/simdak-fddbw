import { NextResponse } from "next/server";
import { updateUserSchema } from "@/features/master-data/schemas";
import { requireAdminApiGuard } from "@/lib/authz/api-guard";
import { getDocumentRepository } from "@/lib/repository";
import {
  deleteUserAccount,
  listAllUserProfiles,
  updateUserAccount,
  UserValidationError,
} from "@/features/master-data/user-store";

interface RouteContext {
  params: Promise<{ userId: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  const { userId } = await context.params;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Format pembaruan akun tidak valid." }, { status: 400 });
  }

  const parsed = updateUserSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format pembaruan akun tidak valid." },
      { status: 400 },
    );
  }
  const body = parsed.data;

  try {
    const { before, after } = await updateUserAccount(userId, body, guard.user);

    await getDocumentRepository().recordAuditLog({
      userId: guard.user.userId,
      aksi: "UBAH_AKUN",
      entitas: "Users",
      entitasId: after.userId,
      sebelum: `${before.nama} (${before.role}, aktif=${before.aktif})`,
      sesudah: `${after.nama} (${after.role}, aktif=${after.aktif}${body.password ? ", sandi=direset" : ""})`,
    });

    const users = await listAllUserProfiles();
    return NextResponse.json({ user: after, users });
  } catch (err) {
    if (err instanceof UserValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui akun pengguna." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const guard = await requireAdminApiGuard(request, true);
  if (guard.response) {
    return guard.response;
  }

  const { userId } = await context.params;

  try {
    const removed = await deleteUserAccount(userId, guard.user);

    await getDocumentRepository().recordAuditLog({
      userId: guard.user.userId,
      aksi: "HAPUS_AKUN",
      entitas: "Users",
      entitasId: removed.userId,
      sebelum: `${removed.nama} (${removed.role})`,
      sesudah: "DIHAPUS",
    });

    const users = await listAllUserProfiles();
    return NextResponse.json({ deleted: true, user: removed, users });
  } catch (err) {
    if (err instanceof UserValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghapus akun pengguna." },
      { status: 500 },
    );
  }
}
