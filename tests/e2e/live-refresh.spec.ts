import { type APIRequestContext, type Browser, expect, type Page, test } from "@playwright/test";

const DOC_ID = "DOC-TI-007";
const DOC_API = `/api/documents/${DOC_ID}`;
/** Sedikit di atas jeda minimum antarpemeriksaan di `useLiveRefresh`. */
const RECHECK_WAIT_MS = 5_300;

async function useRole(request: APIRequestContext, role: string, resetSeed = false): Promise<void> {
  const response = await request.post("/api/demo-role", {
    data: resetSeed ? { role, resetSeed, seedMode: "demo" } : { role },
  });
  expect(response.ok()).toBe(true);
}

async function upload(request: APIRequestContext, version: number): Promise<void> {
  const response = await request.post(`${DOC_API}/versions`, {
    multipart: {
      file: {
        name: `berkas-v${version}.pdf`,
        mimeType: "application/pdf",
        buffer: Buffer.from(`%PDF-1.4\n% berkas v${version}\n`),
      },
    },
  });
  expect(response.ok(), await response.text()).toBe(true);
}

async function decide(request: APIRequestContext, action: string, note?: string): Promise<void> {
  const response = await request.post(`${DOC_API}/transition`, { data: { action, note } });
  expect(response.ok(), await response.text()).toBe(true);
}

/** Pengguna lain dengan sesi terpisah dari halaman yang diuji. */
async function otherUser(browser: Browser): Promise<APIRequestContext> {
  return (await browser.newContext()).request;
}

/** Membuka halaman dan menunggu penanda perubahan awalnya tercatat. */
async function openPage(page: Page, url: string): Promise<void> {
  const baseline = page.waitForResponse("**/api/documents/changes");
  await page.goto(url);
  await baseline;
}

async function returnToTab(page: Page): Promise<void> {
  await page.waitForTimeout(RECHECK_WAIT_MS);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}

test.describe("Dokumen ikut segar saat tab dibuka kembali", () => {
  let other: APIRequestContext;

  test.beforeEach(async ({ page, browser }) => {
    other = await otherUser(browser);
    await useRole(other, "OPERATOR_PRODI", true);
    await upload(other, 1);
    await useRole(page.request, "DEKAN");
  });

  test("daftar Dokumen menampilkan status terbaru dan pencarian tetap terisi", async ({ page }) => {
    await openPage(page, "/dokumen?prodiId=TI");
    await page.getByTestId("document-search-input").fill(DOC_ID);
    const row = page.getByTestId(`doc-row-${DOC_ID}`);
    await expect(row).toContainText("Menunggu Verifikasi");

    await useRole(other, "LPM");
    await decide(other, "REQUEST_REVISION", "Mohon lengkapi lampiran.");
    // Mengetik lagi tidak boleh membuat perubahan tadi terlewat.
    await page.getByTestId("document-search-input").fill(DOC_ID.toLowerCase());
    await returnToTab(page);

    await expect(row).toContainText("Perlu Revisi");
    await expect(page.getByTestId("document-search-input")).toHaveValue(DOC_ID.toLowerCase());
    await expect(page.getByTestId("live-refresh-badge")).toBeVisible();
  });

  test("daftar Dokumen tidak tertahan pada keputusan sendiri yang sudah usang", async ({
    page,
  }) => {
    await openPage(page, "/dokumen?prodiId=TI");
    await page.getByTestId("document-search-input").fill(DOC_ID);
    await page.getByTestId(`quick-verify-${DOC_ID}`).click();
    await page.getByTestId("verify-submit-button").click();
    await expect(page.getByTestId("table-success-banner")).toBeVisible();

    await useRole(other, "LPM");
    await decide(other, "APPROVE");
    await returnToTab(page);

    await expect(page.getByTestId(`doc-row-${DOC_ID}`)).toContainText("Disetujui");
  });

  test("Rincian Dokumen menampilkan keputusan pihak lain", async ({ page }) => {
    await openPage(page, `/dokumen/${DOC_ID}`);
    await expect(page.getByTestId("vote-card-LPM")).toContainText("Menunggu Keputusan");

    await useRole(other, "LPM");
    await decide(other, "APPROVE");
    await returnToTab(page);

    await expect(page.getByTestId("vote-card-LPM")).toContainText("Setuju");
  });

  test("dialog yang terbuka tidak berpindah diam-diam ke versi baru", async ({ page }) => {
    await openPage(page, `/dokumen/${DOC_ID}`);
    await page.getByTestId("btn-approve-doc").click();

    await useRole(other, "LPM");
    await decide(other, "REQUEST_REVISION", "Mohon lengkapi lampiran.");
    await useRole(other, "OPERATOR_PRODI");
    await upload(other, 2);
    const refreshed = page.waitForResponse((response) => response.url().includes("_rsc="));
    await returnToTab(page);
    await (await refreshed).finished();

    const decision = page.waitForResponse(`**${DOC_API}/transition`);
    await page.getByTestId("verify-submit-button").click();
    expect((await decision).status()).toBe(409);

    await page
      .getByTestId("verify-dialog")
      .getByRole("button", { name: "Batal", exact: true })
      .click();
    await expect(page.locator('[data-meta-row="versi"]')).toContainText("v2");
    await expect(page.getByTestId("vote-card-PIMPINAN")).toContainText("Menunggu Keputusan");
  });

  test("Super Admin tidak bisa menghapus v2 dari halaman yang masih menampilkan v1", async ({
    page,
  }) => {
    await useRole(page.request, "SUPER_ADMIN");
    await openPage(page, `/dokumen/${DOC_ID}`);
    await expect(page.locator('[data-meta-row="versi"]')).toContainText("v1");

    await useRole(other, "LPM");
    await decide(other, "REQUEST_REVISION", "Mohon lengkapi lampiran.");
    await useRole(other, "OPERATOR_PRODI");
    await upload(other, 2);

    await page.getByTestId("btn-admin-delete-file").click();
    await page.getByTestId("admin-confirm-submit").click();
    const dialog = page.getByTestId("admin-confirm-dialog");
    await expect(dialog.getByRole("alert")).toContainText("Berkas tidak dihapus");

    await dialog.getByRole("button", { name: "Batal", exact: true }).click();
    await expect(page.locator('[data-meta-row="versi"]')).toContainText("v2");
  });
});
