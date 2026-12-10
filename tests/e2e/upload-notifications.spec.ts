import { expect, test } from "@playwright/test";
import type { NotificationItem } from "@/lib/domain/types";

test("notifikasi unggahan masuk ke akun verifikator dan dibaca per akun", async ({
  page,
  playwright,
  baseURL,
  isMobile,
}) => {
  test.setTimeout(60_000);
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });

  const docApi = "/api/documents/DOC-TI-007";
  const signIn = async (request: typeof page.request, identifier: string) => {
    const response = await request.post("/api/auth/login", {
      data: { identifier, password: "Simdak2026!" },
    });
    expect(response.ok()).toBe(true);
    return (await response.json()).user.userId as string;
  };
  const getNotifications = async (request: typeof page.request) => {
    const response = await request.get("/api/notifications");
    expect(response.ok()).toBe(true);
    const data: { notifications: NotificationItem[] } = await response.json();
    return data.notifications.filter((item) => item.docId === "DOC-TI-007");
  };
  const dekan = await playwright.request.newContext({ baseURL });
  const lpm = await playwright.request.newContext({ baseURL });
  const dosen = await playwright.request.newContext({ baseURL });
  try {
    await page.request.post("/api/demo-role", {
      data: { role: "WADEK", resetSeed: true, seedMode: "demo" },
    });
    const wadekId = await signIn(page.request, "wadek1");
    const dekanId = await signIn(dekan, "dekan1");
    const lpmId = await signIn(lpm, "lpm1");
    await signIn(dosen, "dosen1.ti");
    expect(wadekId).toBe("usr-wadek-1");
    expect(dekanId).toBe("usr-dekan-1");
    await page.goto("/dokumen/DOC-TI-007");

    const bell = page.getByTestId(
      isMobile ? "topbar-notifications-trigger-mobile" : "topbar-notifications-trigger-desktop",
    );
    await expect(bell).toHaveAccessibleName(/Tidak ada notifikasi baru/i);
    const upload = (expectedRowVersion: number) =>
      dosen.post(`${docApi}/versions`, {
        multipart: {
          file: {
            name: "visi-misi.pdf",
            mimeType: "application/pdf",
            buffer: Buffer.from("%PDF-1.4\n% Dokumen uji\n"),
          },
          expectedRowVersion: String(expectedRowVersion),
        },
      });
    const invalid = await dosen.post(`${docApi}/versions`, { multipart: { deskripsi: "" } });
    expect(invalid.status()).toBe(400);
    for (const request of [dekan, lpm, page.request]) {
      expect(await getNotifications(request)).toHaveLength(0);
    }

    expect((await upload(1)).ok()).toBe(true);
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(bell).toHaveAccessibleName(/1 .*belum dibaca/i);

    const revision = await dekan.post(`${docApi}/transition`, {
      data: { action: "REQUEST_REVISION", note: "Lengkapi lampiran." },
    });
    expect(revision.ok()).toBe(true);
    expect((await upload(3)).ok()).toBe(true);
    expect((await upload(3)).ok()).toBe(false);

    for (const [request, userId] of [
      [dekan, dekanId],
      [lpm, lpmId],
      [page.request, wadekId],
    ] as const) {
      const notifications = await getNotifications(request);
      expect(notifications.map((item) => item.userId)).toEqual([userId, userId]);
      expect(notifications.map((item) => item.pesan)).toEqual([
        expect.stringMatching(/\(v2\).*Teknologi Informasi/),
        expect.stringMatching(/\(v1\).*Teknologi Informasi/),
      ]);
    }

    await bell.click();
    const dialog = page.getByTestId("role-switcher-dialog");
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => {
        document.documentElement.dataset.theme = value;
      }, theme);
      await expect(dialog.getByRole("link", { name: /\(v2\)/ })).toHaveAttribute(
        "href",
        "/dokumen/DOC-TI-007",
      );
    }
    await dialog.getByRole("button", { name: "Tandai Semua Sudah Dibaca" }).click();
    await expect(dialog.getByText("Notifikasi Terbaru (0)")).toBeVisible();
    for (const request of [dekan, lpm]) {
      expect((await getNotifications(request)).every((item) => !item.dibaca)).toBe(true);
    }
    expect(consoleErrors).toEqual([]);
  } finally {
    await page.request.post("/api/demo-role", {
      data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "env" },
    });
    await Promise.all([dekan.dispose(), lpm.dispose(), dosen.dispose()]);
  }
});
