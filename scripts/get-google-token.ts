import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { google } from "googleapis";
import { GOOGLE_API_SCOPES, getGoogleIntegrationConfig } from "../src/lib/google/config.ts";

function upsertEnvLocalValue(key: string, value: string): void {
  const envLocalPath = path.resolve(process.cwd(), ".env.local");
  const existing = fs.existsSync(envLocalPath) ? fs.readFileSync(envLocalPath, "utf8") : "";
  const lines = existing ? existing.split(/\r?\n/) : [];
  let replaced = false;

  const updatedLines = lines.map((line) => {
    if (line.trim().startsWith(`${key}=`)) {
      replaced = true;
      return `${key}=${value}`;
    }
    return line;
  });

  if (!replaced) {
    updatedLines.push(`${key}=${value}`);
  }

  fs.writeFileSync(
    envLocalPath,
    `${updatedLines.filter((l, i, arr) => i < arr.length - 1 || l !== "").join("\n")}\n`,
    "utf8",
  );
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function main() {
  const args = process.argv.slice(2);
  const saveToEnvLocal = args.includes("--save");
  const portArg = args.find((a) => a.startsWith("--port="));
  const parsedPort = portArg ? Number.parseInt(portArg.slice("--port=".length), 10) : 4319;
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 4319;

  const config = getGoogleIntegrationConfig(process.env);
  if (!config.oauthClientId || !config.oauthClientSecret) {
    console.error(
      "[google:auth] GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET belum diisi di .env.local.",
    );
    console.error("[google:auth] Langkah penyiapan:");
    console.error("  1. Buat OAuth 2.0 Client ID di Google Cloud Console.");
    console.error(`  2. Tambahkan Redirect URI: http://localhost:${port}/oauth2callback`);
    console.error("  3. Isi GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET di .env.local.");
    console.error("  4. Jalankan ulang: pnpm google:auth -- --save");
    process.exitCode = 1;
    return;
  }

  const redirectUri = `http://localhost:${port}/oauth2callback`;
  const oauth2 = new google.auth.OAuth2(
    config.oauthClientId,
    config.oauthClientSecret,
    redirectUri,
  );

  const authUrl = oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [...GOOGLE_API_SCOPES.oauthDriveFull],
  });

  await new Promise<void>((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url ?? "/", `http://localhost:${port}`);
        if (reqUrl.pathname !== "/oauth2callback") {
          res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
          res.end("Halaman tidak ditemukan. Silakan buka tautan otorisasi Google.");
          return;
        }

        const errorParam = reqUrl.searchParams.get("error");
        if (errorParam) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end(
            `<h2>Otorisasi Dibatalkan</h2><p>Google mengembalikan galat: ${escapeHtml(errorParam)}</p>`,
          );
          server.close();
          reject(new Error(`Otorisasi dibatalkan (${errorParam}).`));
          return;
        }

        const code = reqUrl.searchParams.get("code");
        if (!code) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end("<h2>Kode Otorisasi Tidak Ditemukan</h2>");
          return;
        }

        const { tokens } = await oauth2.getToken(code);
        const refreshToken = tokens.refresh_token;
        if (!refreshToken) {
          res.writeHead(400, { "Content-Type": "text/html; charset=utf-8" });
          res.end(
            "<h2>Refresh Token Tidak Diterima</h2><p>Cabut akses aplikasi di akun Google lalu ulangi izin dengan prompt consent.</p>",
          );
          server.close();
          reject(new Error("Google tidak mengembalikan refresh_token."));
          return;
        }

        if (saveToEnvLocal) {
          upsertEnvLocalValue("GOOGLE_DRIVE_AUTH_MODE", "oauth");
          upsertEnvLocalValue("GOOGLE_OAUTH_REFRESH_TOKEN", refreshToken);
          console.info(
            "[google:auth] GOOGLE_OAUTH_REFRESH_TOKEN dan GOOGLE_DRIVE_AUTH_MODE=oauth berhasil disimpan ke .env.local.",
          );
        } else {
          console.info("[google:auth] Refresh token berhasil diperoleh.");
          console.info(
            "[google:auth] Salin baris berikut ke .env.local (atau jalankan ulang dengan -- --save):",
          );
          console.info("GOOGLE_DRIVE_AUTH_MODE=oauth");
          console.info(`GOOGLE_OAUTH_REFRESH_TOKEN=${refreshToken}`);
        }

        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(
          "<h2>Otorisasi SIMDAK FDDBW Berhasil</h2><p>Silakan tutup tab browser ini dan kembali ke terminal Anda.</p>",
        );
        server.close();
        resolve();
      } catch (err) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Terjadi galat saat menukar kode otorisasi Google.");
        server.close();
        reject(err);
      }
    });

    server.listen(port, "127.0.0.1", () => {
      console.info(
        "[google:auth] Buka tautan berikut di browser dan setujui akses Drive + Sheets:",
      );
      console.info("");
      console.info(authUrl);
      console.info("");
      console.info(`[google:auth] Menunggu persetujuan pada ${redirectUri} ...`);
    });
  });
}

const isDirectExecution = process.argv[1]
  ?.replace(/\\/g, "/")
  .endsWith("scripts/get-google-token.ts");
if (isDirectExecution) {
  main().catch((err: unknown) => {
    console.error(
      "[google:auth] Gagal memperoleh token OAuth:",
      err instanceof Error ? err.message : String(err),
    );
    process.exitCode = 1;
  });
}
