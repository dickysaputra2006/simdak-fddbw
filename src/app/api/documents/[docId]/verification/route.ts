import { NextResponse } from "next/server";
import { resetVerificationSchema } from "@/features/verification/schemas";
import { requireApiAuth } from "@/lib/authz/api-guard";
import { AuthorizationError } from "@/lib/authz/authorize";
import { GoogleQuotaError } from "@/lib/google/backoff";
import {
  getDocumentRepository,
  RepositoryValidationError,
  RepositoryWriteError,
} from "@/lib/repository";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

export interface RouteContext {
  params: Promise<{ docId: string }>;
}

export async function DELETE(request: Request, context: RouteContext) {
  const fetchMetaErr = enforceFetchMetadataIsolation(request);
  if (fetchMetaErr) {
    return fetchMetaErr;
  }

  const authCheck = await requireApiAuth("DELETE_DOCUMENT_OR_VERIFICATION");
  if (authCheck.response) {
    return authCheck.response;
  }
  const user = authCheck.user;

  const rateErr = enforceRateLimitResponse(request, "admin", user.userId);
  if (rateErr) {
    return rateErr;
  }

  const { docId } = await context.params;
  let body: unknown;
  try {
    const text = await request.text();
    body = text.trim() ? JSON.parse(text) : {};
  } catch {
    return NextResponse.json(
      { error: "Format permintaan reset verifikasi tidak valid." },
      { status: 400 },
    );
  }
  const parsed = resetVerificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Permintaan atur ulang verifikasi tidak valid." },
      { status: 400 },
    );
  }

  try {
    const repo = getDocumentRepository();
    await repo.resetDocumentVerification(docId, user, parsed.data.side, parsed.data.reason);
    const detail = await repo.getDocument(docId);
    return NextResponse.json({ detail });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof RepositoryValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof RepositoryWriteError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof GoogleQuotaError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghapus status verifikasi dokumen." },
      { status: 500 },
    );
  }
}
