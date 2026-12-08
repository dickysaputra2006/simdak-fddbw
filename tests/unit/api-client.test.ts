import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiClientError,
  apiFetchJson,
  buildExpiredLoginUrl,
} from "@/lib/api-client";

describe("apiFetchJson & penanganan sesi kedaluwarsa (HTTP 401)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("membangun URL login sesi berakhir dengan parameter next internal yang aman", () => {
    expect(buildExpiredLoginUrl("/dokumen?prodiId=TI")).toBe(
      "/login?reason=expired&next=%2Fdokumen%3FprodiId%3DTI",
    );
    expect(buildExpiredLoginUrl("/login?error=credentials")).toBe("/login?reason=expired");
    expect(buildExpiredLoginUrl("//evil.example")).toBe("/login?reason=expired");
    expect(buildExpiredLoginUrl("https://evil.example")).toBe("/login?reason=expired");
    expect(buildExpiredLoginUrl(undefined)).toBe("/login?reason=expired");
  });

  it("mengembalikan payload JSON saat respons 200 OK", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true, count: 2 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    const data = await apiFetchJson<{ ok: boolean; count: number }>("/api/test");
    expect(data).toEqual({ ok: true, count: 2 });
  });

  it("melempar ApiClientError dengan pesan server saat respons 400", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Input tidak valid." }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(apiFetchJson("/api/test", { method: "POST", body: "{}" })).rejects.toMatchObject({
      name: "ApiClientError",
      status: 400,
      message: "Input tidak valid.",
    });
  });

  it("mengarahkan ke /login?reason=expired dan melempar ApiClientError saat HTTP 401", async () => {
    const assignMock = vi.fn();
    vi.stubGlobal("window", {
      location: {
        pathname: "/verifikasi",
        search: "?status=MENUNGGU_VERIFIKASI",
        assign: assignMock,
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Sesi berakhir." }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    let caught: unknown;
    try {
      await apiFetchJson("/api/documents/DOC-TI-001/transition", { method: "POST", body: "{}" });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiClientError);
    expect((caught as ApiClientError).status).toBe(401);
    expect(assignMock).toHaveBeenCalledWith(
      "/login?reason=expired&next=%2Fverifikasi%3Fstatus%3DMENUNGGU_VERIFIKASI",
    );
  });
});
