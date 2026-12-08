import crypto from "node:crypto";

const ENCRYPTED_PREFIX = "enc:v1:";
const KEY_SALT = "simdak-fddbw-settings-aes256gcm";

const globalForCrypto = globalThis as unknown as {
  __simdakDerivedKey?: { secret: string; key: Buffer };
};

function getRawEncryptionSecret(env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.SETTINGS_ENCRYPTION_KEY?.trim() || env.SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (env.NODE_ENV === "production") {
    throw new Error(
      "SETTINGS_ENCRYPTION_KEY wajib diisi pada lingkungan produksi untuk enkripsi kredensial.",
    );
  }
  return "simdak-dev-settings-key-change-me";
}

function getDerivedAesKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const secret = getRawEncryptionSecret(env);
  if (globalForCrypto.__simdakDerivedKey?.secret === secret) {
    return globalForCrypto.__simdakDerivedKey.key;
  }
  const key = crypto.scryptSync(secret, KEY_SALT, 32);
  globalForCrypto.__simdakDerivedKey = { secret, key };
  return key;
}

/**
 * Mengenkripsi nilai rahasia menggunakan AES-256-GCM sebelum disimpan ke database `settings`.
 */
export function encryptSecretValue(
  plaintext: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (!plaintext) {
    return "";
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getDerivedAesKey(env), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

/**
 * Mendekripsi nilai rahasia terenkripsi AES-256-GCM.
 * Jika nilai belum berawalan `enc:v1:`, dikembalikan apa adanya untuk kompatibilitas migrasi awal.
 */
export function decryptSecretValue(
  stored: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (!stored) {
    return "";
  }
  if (!stored.startsWith(ENCRYPTED_PREFIX)) {
    return stored;
  }
  const payload = stored.slice(ENCRYPTED_PREFIX.length);
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Format nilai terenkripsi pada settings tidak valid.");
  }
  const [ivB64, tagB64, cipherB64] = parts;
  if (!ivB64 || !tagB64 || !cipherB64) {
    throw new Error("Bagian payload enkripsi tidak lengkap.");
  }
  const iv = Buffer.from(ivB64, "base64url");
  const tag = Buffer.from(tagB64, "base64url");
  const encrypted = Buffer.from(cipherB64, "base64url");

  const decipher = crypto.createDecipheriv("aes-256-gcm", getDerivedAesKey(env), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

/**
 * Mem-mask nilai rahasia untuk ditampilkan di UI admin tanpa membocorkan nilai penuh.
 */
export function maskSecretValue(plaintext: string): string {
  const trimmed = plaintext.trim();
  if (!trimmed) {
    return "";
  }
  if (trimmed.length <= 4) {
    return "••••";
  }
  return `••••${trimmed.slice(-4)}`;
}

export function isMaskedPlaceholder(value: string | undefined): boolean {
  if (!value) {
    return false;
  }
  return value.trim().startsWith("••••");
}
