import { NextResponse } from "next/server";
import { forbiddenJsonResponse, requireAuthenticatedApiUser } from "@/lib/authz/api-guard";
import { authorize } from "@/lib/authz/authorize";
import { GoogleQuotaError } from "@/lib/google/backoff";
import { computeSha256Hex } from "@/lib/google/drive-client";
import {
  getDocumentRepository,
  RepositoryConflictError,
  RepositoryValidationError,
} from "@/lib/repository";
import {
  MAX_UPLOAD_SIZE_BYTES,
  validateUploadedFileInput,
} from "@/features/documents/state-machine";
import { getEffectiveGoogleConfigAsync } from "@/features/settings/settings-store";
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
    detail.doc.status === "BELUM_DIUNGGAH" ? "UPLOAD_INITIAL_DOCUMENT" : "UPLOAD_NEW_VERSION";
  const decision = authorize(user, action, {
    prodiId: detail.doc.prodiId,
    docStatus: detail.doc.status,
  });

  if (!decision.allowed) {
    return forbiddenJsonResponse(
      decision.reason ?? "Anda tidak memiliki izin untuk mengunggah berkas ini.",
    );
  }

  const rateErr = enforceRateLimitResponse(request, "upload", user.userId);
  if (rateErr) {
    return rateErr;
  }

  const contentType = request.headers.get("content-type") ?? "";
  let namaBerkas = "";
  let mimeType: string | undefined;
  let effectiveSize = 0;
  let deskripsi = "";
  let replyNote: string | undefined;
  let expectedRowVersionRaw: number | undefined;
  let contentBytes: Uint8Array | undefined;

  if (contentType.includes("multipart/form-data")) {
    try {
      const formData = await request.formData();
      const uploadedEntry = formData.get("file");
      const rawName = formData.get("namaBerkas");
      const rawMime = formData.get("mimeType");
      const rawSize = formData.get("ukuranByte");
      const rawDesc = formData.get("deskripsi");
      const rawReply = formData.get("replyNote");
      const rawRowVer = formData.get("expectedRowVersion");

      if (!(uploadedEntry instanceof File) || uploadedEntry.size <= 0) {
        return NextResponse.json(
          { error: "Berkas dokumen wajib dipilih dan tidak boleh kosong." },
          { status: 400 },
        );
      }

      const buffer = await uploadedEntry.arrayBuffer();
      contentBytes = new Uint8Array(buffer);
      if (contentBytes.byteLength <= 0) {
        return NextResponse.json(
          { error: "Berkas dokumen wajib dipilih dan tidak boleh kosong." },
          { status: 400 },
        );
      }
      namaBerkas =
        typeof rawName === "string" && rawName.trim().length > 0
          ? rawName.trim()
          : uploadedEntry.name;
      mimeType =
        typeof rawMime === "string" && rawMime.trim().length > 0
          ? rawMime.trim()
          : uploadedEntry.type || undefined;
      effectiveSize = contentBytes.byteLength;
      void rawSize;

      deskripsi = typeof rawDesc === "string" ? rawDesc : "";
      replyNote =
        typeof rawReply === "string" && rawReply.trim().length > 0 ? rawReply.trim() : undefined;
      if (typeof rawRowVer === "string" && rawRowVer.trim() !== "") {
        const parsedRowVer = Number.parseInt(rawRowVer, 10);
        if (Number.isFinite(parsedRowVer)) {
          expectedRowVersionRaw = parsedRowVer;
        }
      }
    } catch {
      return NextResponse.json(
        { error: "Format data multipart unggahan tidak valid." },
        { status: 400 },
      );
    }
  } else {
    let payload: {
      namaBerkas?: string;
      mimeType?: string;
      ukuranByte?: number;
      deskripsi?: string;
      replyNote?: string;
      expectedRowVersion?: number;
      contentBase64?: string;
    } = {};

    try {
      payload = (await request.json()) as typeof payload;
    } catch {
      return NextResponse.json({ error: "Format data unggahan tidak valid." }, { status: 400 });
    }

    if (typeof payload.contentBase64 === "string" && payload.contentBase64.length > 0) {
      contentBytes = new Uint8Array(Buffer.from(payload.contentBase64, "base64"));
    }

    if (!contentBytes || contentBytes.byteLength <= 0) {
      return NextResponse.json(
        { error: "Berkas dokumen wajib dipilih dan tidak boleh kosong." },
        { status: 400 },
      );
    }

    namaBerkas = payload.namaBerkas ?? "";
    mimeType = payload.mimeType;
    effectiveSize = contentBytes.byteLength;
    deskripsi = payload.deskripsi?.trim() ?? "";
    replyNote = payload.replyNote;
    expectedRowVersionRaw = payload.expectedRowVersion;
  }

  const googleConfig = await getEffectiveGoogleConfigAsync();
  const configuredMaxMb = googleConfig.uploadMaxMb;
  const maxSizeBytes =
    Number.isFinite(configuredMaxMb) && configuredMaxMb > 0
      ? configuredMaxMb * 1024 * 1024
      : MAX_UPLOAD_SIZE_BYTES;

  const fileValidation = validateUploadedFileInput({
    namaBerkas,
    mimeType,
    ukuranByte: effectiveSize,
    maxSizeBytes,
    contentBytes,
  });

  if (!fileValidation.valid || !fileValidation.sanitizedFileName || !fileValidation.mimeType) {
    return NextResponse.json(
      { error: fileValidation.error ?? "Berkas tidak lolos validasi." },
      { status: 400 },
    );
  }

  const expectedRowVersion =
    typeof expectedRowVersionRaw === "number" ? expectedRowVersionRaw : detail.doc.rowVersion;

  const sha256 = contentBytes
    ? computeSha256Hex(contentBytes)
    : computeSha256Hex(`${detail.doc.docId}:${fileValidation.sanitizedFileName}:${effectiveSize}`);

  try {
    const updatedDoc = await repo.createVersion(
      detail.doc.docId,
      {
        namaBerkas: fileValidation.sanitizedFileName,
        mimeType: fileValidation.mimeType,
        ukuranByte: effectiveSize,
        deskripsi: deskripsi.trim(),
        sha256,
        contentBytes,
      },
      user,
      expectedRowVersion,
      replyNote,
    );

    const updatedDetail = await repo.getDocument(updatedDoc.docId);
    return NextResponse.json({ detail: updatedDetail }, { status: 201 });
  } catch (err) {
    if (err instanceof RepositoryConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof RepositoryValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof GoogleQuotaError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan versi dokumen." },
      { status: 500 },
    );
  }
}
