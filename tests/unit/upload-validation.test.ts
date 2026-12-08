import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";

vi.mock("@/lib/authz/api-guard", async () => {
  const actual =
    await vi.importActual<typeof import("@/lib/authz/api-guard")>("@/lib/authz/api-guard");
  return {
    ...actual,
    requireAuthenticatedApiUser: vi.fn(async () => ({
      user: DEMO_USERS.OPERATOR_PRODI,
      response: null,
    })),
  };
});

import { POST } from "@/app/api/documents/[docId]/versions/route";

describe("Fix #6 — Validasi API unggah dokumen wajib berkas nyata", () => {
  beforeEach(() => {
    resetMockRepositoryState();
  });

  it("menolak multipart/form-data tanpa lampiran File nyata dengan HTTP 400", async () => {
    const formData = new FormData();
    formData.append("namaBerkas", "Dokumen_Kosong.pdf");
    formData.append("mimeType", "application/pdf");
    formData.append("ukuranByte", "1450000");

    const request = new Request("http://localhost:3000/api/documents/DOC-TI-007/versions", {
      method: "POST",
      body: formData,
    });

    const response = await POST(request, { params: Promise.resolve({ docId: "DOC-TI-007" }) });
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(400);
    expect(body.error).toContain("wajib dipilih");
  });

  it("menolak multipart/form-data dengan File 0 byte (kosong) dengan HTTP 400", async () => {
    const formData = new FormData();
    formData.append("file", new File([], "kosong.pdf", { type: "application/pdf" }));
    formData.append("namaBerkas", "kosong.pdf");

    const request = new Request("http://localhost:3000/api/documents/DOC-TI-007/versions", {
      method: "POST",
      body: formData,
    });

    const response = await POST(request, { params: Promise.resolve({ docId: "DOC-TI-007" }) });
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(400);
    expect(body.error).toContain("tidak boleh kosong");
  });

  it("menolak payload JSON tanpa contentBase64 nyata dengan HTTP 400", async () => {
    const request = new Request("http://localhost:3000/api/documents/DOC-TI-007/versions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        namaBerkas: "kosong.pdf",
        mimeType: "application/pdf",
        ukuranByte: 1024,
      }),
    });

    const response = await POST(request, { params: Promise.resolve({ docId: "DOC-TI-007" }) });
    expect(response.status).toBe(400);
  });

  it("menerima unggahan multipart/form-data dengan berkas PDF nyata (HTTP 201)", async () => {
    const formData = new FormData();
    formData.append(
      "file",
      new File([Buffer.from("%PDF-1.4\n% nyata\n")], "bukti_nyata.pdf", {
        type: "application/pdf",
      }),
    );
    formData.append("namaBerkas", "bukti_nyata.pdf");
    formData.append("deskripsi", "Unggahan valid dengan isi PDF.");

    const request = new Request("http://localhost:3000/api/documents/DOC-TI-007/versions", {
      method: "POST",
      body: formData,
    });

    const response = await POST(request, { params: Promise.resolve({ docId: "DOC-TI-007" }) });
    const body = (await response.json()) as { detail?: { doc: { status: string } } };

    expect(response.status).toBe(201);
    expect(body.detail?.doc.status).toBe("MENUNGGU_VERIFIKASI");
  });
});
