import { NextResponse } from "next/server";
import { resetVerificationSchema } from "@/features/verification/schemas";
import { requireApiAuth } from "@/lib/authz/api-guard";
import { AuthorizationError } from "@/lib/authz/authorize";
import { GoogleQuotaError } from "@/lib/google/backoff";
import { getDocumentRepository, RepositoryValidationError } from "@/lib/repository";
import type { VerificationSide } from "@/lib/domain/types";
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
  let side: VerificationSide | undefined;
  let reason: string | undefined;

  try {
    const text = await request.text();
    if (text.trim().length > 0) {
      const parsed = resetVerificationSchema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        return NextResponse.json(
          {
            error:
              parsed.error.issues[0]?.message ?? "Format permintaan reset verifikasi tidak valid.",
          },
          { status: 400 },
        );
      }
      side = parsed.data.side;
      if (typeof parsed.data.reason === "string") {
        reason = parsed.data.reason;
      }
    }
  } catch {
    return NextResponse.json(
      { error: "Format permintaan reset verifikasi tidak valid." },
      { status: 400 },
    );
  }

  try {
    const repo = getDocumentRepository();
    await repo.resetDocumentVerification(docId, user, side, reason);
    const detail = await repo.getDocument(docId);
    return NextResponse.json({ detail });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof RepositoryValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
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
