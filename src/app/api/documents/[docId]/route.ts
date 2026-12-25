import { NextResponse } from "next/server";
import { deleteDocumentBodySchema } from "@/features/documents/schemas";
import { requireApiAuth } from "@/lib/authz/api-guard";
import { AuthorizationError } from "@/lib/authz/authorize";
import { GoogleQuotaError } from "@/lib/google/backoff";
import {
  getDocumentRepository,
  RepositoryConflictError,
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
  const { searchParams } = new URL(request.url);
  let rawMode: string | undefined = searchParams.get("mode") ?? undefined;
  let reason: string | undefined;
  let expectedRowVersion: number | undefined;

  try {
    const text = await request.text();
    if (text.trim().length > 0) {
      const parsed = deleteDocumentBodySchema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Format permintaan hapus tidak valid." },
          { status: 400 },
        );
      }
      if (parsed.data.mode) {
        rawMode = parsed.data.mode;
      }
      if (typeof parsed.data.reason === "string") {
        reason = parsed.data.reason;
      }
      expectedRowVersion = parsed.data.expectedRowVersion;
    }
  } catch {
    return NextResponse.json({ error: "Format permintaan hapus tidak valid." }, { status: 400 });
  }

  const mode: "file" | "document" = rawMode === "document" ? "document" : "file";
  if (mode === "file" && expectedRowVersion === undefined) {
    return NextResponse.json(
      { error: "Muat ulang halaman dokumen sebelum menghapus berkas." },
      { status: 400 },
    );
  }

  try {
    const repo = getDocumentRepository();
    const result = await repo.deleteDocumentOrFile(docId, mode, user, reason, expectedRowVersion);
    const detail = mode === "file" ? await repo.getDocument(docId) : null;
    return NextResponse.json({
      deleted: result.deleted,
      mode,
      doc: result.doc,
      detail,
    });
  } catch (err) {
    if (err instanceof AuthorizationError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    if (err instanceof RepositoryConflictError) {
      return NextResponse.json(
        {
          error:
            "Dokumen ini sudah berubah sejak halaman Anda dibuka. Berkas tidak dihapus. Tutup jendela ini, periksa versi terkini, lalu ulangi bila masih diperlukan.",
        },
        { status: err.statusCode },
      );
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
      { error: "Terjadi kesalahan saat menghapus berkas atau dokumen." },
      { status: 500 },
    );
  }
}
