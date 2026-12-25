import { expect, test } from "@playwright/test";

const WARNING =
  "Keputusan Anda sudah tersimpan, tetapi notifikasi gagal dicatat. Beri tahu pihak terkait secara langsung.";

test("peringatan verifikasi tetap tampil sampai ditutup dan keputusan tidak bisa dikirim ulang", async ({
  page,
}) => {
  await page.request.post("/api/demo-role", {
    data: { role: "DEKAN", resetSeed: true, seedMode: "demo" },
  });
  // Keputusan disimpan sungguhan di data simulasi; hanya peringatannya yang ditambahkan.
  await page.route("**/api/documents/*/transition", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), warning: WARNING } });
  });

  await page.goto("/dokumen/DOC-TI-001");
  await page.getByTestId("btn-approve-doc").click();
  await page.getByTestId("verify-submit-button").click();

  const dialog = page.getByTestId("verify-dialog");
  await expect(dialog.getByTestId("verify-dialog-warning")).toHaveText(WARNING);
  await expect(page.getByTestId("verify-submit-button")).toHaveCount(0);

  await dialog.getByRole("button", { name: "Tutup", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId("side-already-voted-badge")).toBeVisible();
  await expect(page.getByTestId("btn-approve-doc")).toBeDisabled();

  await page.request.post("/api/demo-role", {
    data: { role: "OPERATOR_PRODI", resetSeed: true, seedMode: "env" },
  });
});
