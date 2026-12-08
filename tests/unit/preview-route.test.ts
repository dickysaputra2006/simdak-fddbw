import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import { resetMockRepositoryState } from "@/lib/repository/mock/mock-repository";

vi.mock("@/features/auth/session", async () => {
  const actual =
    await vi.importActual<typeof import("@/features/auth/session")>("@/features/auth/session");
  return {
    ...actual,
    getServerCurrentUser: vi.fn(async () => DEMO_USERS.OPERATOR_PRODI),
  };
});

import { GET } from "@/app/api/documents/[docId]/preview/route";

describe("Fix #8 — Endpoint pratinjau mendukung unduh (?download=1) dan cache privat Android", () => {
  beforeEach(() => {
    resetMockRepositoryState();
  });

  it("mengembalikan disposition inline + Cache-Control private, max-age=60 saat ?raw=1", async () => {
    const req = new Request("http://localhost:3000/api/documents/DOC-TI-003/preview?v=1&raw=1");
    const res = await GET(req, { params: Promise.resolve({ docId: "DOC-TI-003" }) });

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toContain("inline;");
    expect(res.headers.get("cache-control")).toBe("private, max-age=60");
  });

  it("memaksa Content-Disposition: attachment saat ?raw=1&download=1 dan menyertakan downloadUrl pada metadata", async () => {
    const metaReq = new Request("http://localhost:3000/api/documents/DOC-TI-003/preview?v=1");
    const metaRes = await GET(metaReq, { params: Promise.resolve({ docId: "DOC-TI-003" }) });
    const meta = (await metaRes.json()) as { streamUrl?: string; downloadUrl?: string };

    expect(metaRes.status).toBe(200);
    expect(meta.streamUrl).toBe("/api/documents/DOC-TI-003/preview?v=1&raw=1");
    expect(meta.downloadUrl).toBe("/api/documents/DOC-TI-003/preview?v=1&raw=1&download=1");

    const dlReq = new Request(
      "http://localhost:3000/api/documents/DOC-TI-003/preview?v=1&raw=1&download=1",
    );
    const dlRes = await GET(dlReq, { params: Promise.resolve({ docId: "DOC-TI-003" }) });

    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get("content-disposition")).toContain("attachment;");
    expect(dlRes.headers.get("cache-control")).toBe("private, max-age=60");
  });
});
