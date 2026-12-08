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

  it("menolak berkas PDF palsu dengan isi bukan header %PDF- (magic bytes tidak cocok)", async () => {
    const formData = new FormData();
    formData.append(
      "file",
      new File([Buffer.from("<html><body>bukan pdf</body></html>")], "palsu.pdf", {
        type: "application/pdf",
      }),
    );
    formData.append("namaBerkas", "palsu.pdf");

    const request = new Request("http://localhost:3000/api/documents/DOC-TI-007/versions", {
      method: "POST",
      body: formData,
    });

    const response = await POST(request, { params: Promise.resolve({ docId: "DOC-TI-007" }) });
    const body = (await response.json()) as { error?: string };

    expect(response.status).toBe(400);
    expect(body.error).toContain("header berkas");
  });

  it("menerima unggahan DOCX valid dengan header PK ZIP (HTTP 201)", async () => {
    const validZipBytes = Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]);
    const validForm = new FormData();
    validForm.append(
      "file",
      new File([validZipBytes], "panduan.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );
    validForm.append("namaBerkas", "panduan.docx");

    const validRes = await POST(
      new Request("http://localhost:3000/api/documents/DOC-TI-007/versions", {
        method: "POST",
        body: validForm,
      }),
      { params: Promise.resolve({ docId: "DOC-TI-007" }) },
    );
    expect(validRes.status).toBe(201);
  });

  it("menolak unggahan DOCX berisi teks biasa yang bukan PK ZIP (HTTP 400)", async () => {
    const invalidForm = new FormData();
    invalidForm.append(
      "file",
      new File([Buffer.from("plain text bukan docx")], "palsu.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );
    invalidForm.append("namaBerkas", "palsu.docx");

    const invalidRes = await POST(
      new Request("http://localhost:3000/api/documents/DOC-TI-007/versions", {
        method: "POST",
        body: invalidForm,
      }),
      { params: Promise.resolve({ docId: "DOC-TI-007" }) },
    );
    expect(invalidRes.status).toBe(400);
  });

  it("menghormati batas maxSizeBytes dinamis pada validateUploadedFileInput", async () => {
    const { validateUploadedFileInput } = await import("@/features/documents/state-machine");
    const tooLargeFor5Mb = validateUploadedFileInput({
      namaBerkas: "besar.pdf",
      mimeType: "application/pdf",
      ukuranByte: 6 * 1024 * 1024,
      maxSizeBytes: 5 * 1024 * 1024,
      contentBytes: Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d]),
    });
    expect(tooLargeFor5Mb.valid).toBe(false);
    expect(tooLargeFor5Mb.error).toContain("5 MB");
  });
});
