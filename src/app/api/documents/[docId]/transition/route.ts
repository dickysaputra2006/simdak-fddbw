import { NextResponse } from "next/server";
import { transitionDocumentSchema } from "@/features/verification/schemas";
import { forbiddenJsonResponse, requireAuthenticatedApiUser } from "@/lib/authz/api-guard";
import { authorize } from "@/lib/authz/authorize";
import {
  getDocumentRepository,
  RepositoryConflictError,
  RepositoryValidationError,
} from "@/lib/repository";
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

  const decision = authorize(user, "VERIFY_DOCUMENT", {
    prodiId: detail.doc.prodiId,
    docStatus: detail.doc.status,
  });

  if (!decision.allowed) {
    return forbiddenJsonResponse(decision.reason ?? "Anda tidak memiliki izin verifikasi dokumen.");
  }

  const rateErr = enforceRateLimitResponse(request, "transition", user.userId);
  if (rateErr) {
    return rateErr;
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Format permintaan tidak valid." }, { status: 400 });
  }

  const parsed = transitionDocumentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Tindakan verifikasi tidak dikenali." },
      { status: 400 },
    );
  }
  const payload = parsed.data;

  const expectedRowVersion =
    typeof payload.expectedRowVersion === "number"
      ? payload.expectedRowVersion
      : detail.doc.rowVersion;

  try {
    const updatedDoc = await repo.transition(
      detail.doc.docId,
      payload.action,
      user,
      payload.note,
      expectedRowVersion,
    );
    const updatedDetail = await repo.getDocument(updatedDoc.docId);
    return NextResponse.json({ detail: updatedDetail });
  } catch (err) {
    if (err instanceof RepositoryConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof RepositoryValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses perubahan status." },
      { status: 500 },
    );
  }
}
