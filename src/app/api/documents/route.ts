import { NextResponse } from "next/server";
import { createDocumentSchema } from "@/features/documents/schemas";
import { forbiddenJsonResponse, requireAuthenticatedApiUser } from "@/lib/authz/api-guard";
import { authorize } from "@/lib/authz/authorize";
import { GoogleQuotaError } from "@/lib/google/backoff";
import { getDocumentRepository, RepositoryValidationError } from "@/lib/repository";
import { enforceFetchMetadataIsolation } from "@/lib/security/headers";
import { enforceRateLimitResponse } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  const fetchMetaErr = enforceFetchMetadataIsolation(request);
  if (fetchMetaErr) {
    return fetchMetaErr;
  }

  const authCheck = await requireAuthenticatedApiUser();
  if (authCheck.response) {
    return authCheck.response;
  }
  const user = authCheck.user;

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format permintaan tambah dokumen tidak valid." },
      { status: 400 },
    );
  }

  const parsed = createDocumentSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Format permintaan tambah dokumen tidak valid." },
      { status: 400 },
    );
  }
  const payload = parsed.data;

  const prodiId = (payload.prodiId || user.prodiId || "TI").trim();
  const decision = authorize(user, "UPLOAD_INITIAL_DOCUMENT", {
    prodiId,
    docStatus: "BELUM_DIUNGGAH",
  });

  if (!decision.allowed) {
    return forbiddenJsonResponse(
      decision.reason ?? "Anda tidak memiliki izin menambahkan kebutuhan dokumen baru.",
    );
  }

  const rateErr = enforceRateLimitResponse(request, "upload", user.userId);
  if (rateErr) {
    return rateErr;
  }

  try {
    const repo = getDocumentRepository();
    const doc = await repo.createDocument(
      {
        prodiId,
        kriteriaId: payload.kriteriaId ?? "",
        subkriteriaId: payload.subkriteriaId ?? "",
        namaDokumen: payload.namaDokumen ?? "",
        deskripsi: payload.deskripsi,
      },
      user,
    );

    return NextResponse.json({ doc }, { status: 201 });
  } catch (err) {
    if (err instanceof RepositoryValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof GoogleQuotaError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan kebutuhan dokumen baru." },
      { status: 500 },
    );
  }
}
