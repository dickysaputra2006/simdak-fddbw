import { NextResponse } from "next/server";
import { createNoteSchema } from "@/features/documents/schemas";
import { forbiddenJsonResponse, requireAuthenticatedApiUser } from "@/lib/authz/api-guard";
import { authorize } from "@/lib/authz/authorize";
import { getDocumentRepository, RepositoryValidationError } from "@/lib/repository";
import type { NoteKind } from "@/lib/domain/types";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

export interface RouteContext {
  params: Promise<{ docId: string }>;
}

export async function POST(request: Request, context: RouteContext) {
  const fetchMetaErr = enforceFetchMetadataIsolation(request);
  if (fetchMetaErr) {
    return fetchMetaErr;
  }

  const { docId } = await context.params;
  const authCheck = await requireAuthenticatedApiUser();
  if (authCheck.response) {
    return authCheck.response;
  }
  const user = authCheck.user;
  const repo = getDocumentRepository();

  const detail = await repo.getDocument(docId);
  if (!detail) {
    return NextResponse.json({ error: "Dokumen tidak ditemukan." }, { status: 404 });
  }

  const action =
    user.role === "OPERATOR_PRODI" || user.role === "SUPER_ADMIN"
      ? "REPLY_REVISION_NOTE"
      : "ADD_NOTE";
  const decision = authorize(user, action, {
    prodiId: detail.doc.prodiId,
    docStatus: detail.doc.status,
  });

  if (!decision.allowed) {
    return forbiddenJsonResponse(
      decision.reason ?? "Anda tidak memiliki izin menambahkan catatan.",
    );
  }

  const rateErr = enforceRateLimitResponse(request, "note", user.userId);
  if (rateErr) {
    return rateErr;
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }

  const parsed = createNoteSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format permintaan tidak valid." },
      { status: 400 },
    );
  }
  const payload = parsed.data;

  const jenis: NoteKind =
    user.role === "OPERATOR_PRODI" || user.role === "SUPER_ADMIN"
      ? "BALASAN_REVISI"
      : user.role === "WADEK"
        ? "PRA_VERIFIKASI"
        : "VERIFIKASI";

  try {
    await repo.addNote(
      detail.doc.docId,
      {
        versionId: payload.versionId ?? detail.doc.currentVersionId,
        jenis,
        isi: payload.isi ?? "",
      },
      user,
    );
    const updatedDetail = await repo.getDocument(detail.doc.docId);
    return NextResponse.json({ detail: updatedDetail }, { status: 201 });
  } catch (err) {
    if (err instanceof RepositoryValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan catatan." },
      { status: 500 },
    );
  }
}
