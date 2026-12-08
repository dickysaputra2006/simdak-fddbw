import crypto from "node:crypto";
import { cookies } from "next/headers";
import { isAuthenticatedUser } from "@/lib/authz/authorize";
import { getDocumentRepository, type DocumentRepository } from "@/lib/repository";
import { findUserByEmailOrUsername } from "@/features/master-data/user-store";
import { DEFAULT_DEMO_USER, DEMO_USERS } from "@/lib/domain/demo-users";
import { ROLES, type Role, type UserProfile } from "@/lib/domain/types";

export const DEMO_ROLE_COOKIE_NAME = "simdak_demo_role";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8; // 8 jam

export interface SessionTokenPayload {
  email: string;
  issuedAt: number;
  expiresAt: number;
}

export interface AllowlistVerificationResult {
  allowed: boolean;
  errorCode?: "UNREGISTERED_ACCOUNT" | "DOMAIN_NOT_ALLOWED";
  message?: string;
  user?: UserProfile;
}

export const UNAUTHENTICATED_USER: UserProfile = {
  userId: "UNAUTHENTICATED",
  email: "",
  nama: "Pengunjung Publik",
  role: "OPERATOR_PRODI",
  aktif: false,
};

export { isAuthenticatedUser };

/**
 * Menentukan nama cookie sesi berdasarkan protokol lingkungan berjalan:
 * Menggunakan awalan `__Host-` ketika berjalan di konteks HTTPS produksi.
 */
export function getSessionCookieName(env: NodeJS.ProcessEnv = process.env): string {
  const isSecureHttps =
    env.NODE_ENV === "production" &&
    (env.NEXTAUTH_URL ?? "").trim().toLowerCase().startsWith("https://");
  return isSecureHttps ? "__Host-simdak_session" : "simdak_session";
}

function getSigningSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.NEXTAUTH_SECRET?.trim();
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (env.NODE_ENV === "production") {
    throw new Error("NEXTAUTH_SECRET wajib diisi minimal 16 karakter pada lingkungan produksi.");
  }
  return "simdak-fddbw-dev-secret-key-do-not-use-in-prod";
}

export function createSignedSessionToken(
  email: string,
  nowMs = Date.now(),
  ttlSeconds = SESSION_MAX_AGE_SECONDS,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const payload: SessionTokenPayload = {
    email: email.trim().toLowerCase(),
    issuedAt: nowMs,
    expiresAt: nowMs + ttlSeconds * 1000,
  };
  const payloadBase64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", getSigningSecret(env))
    .update(payloadBase64)
    .digest("base64url");
  return `${payloadBase64}.${signature}`;
}

export function verifySignedSessionToken(
  token: string | undefined | null,
  nowMs = Date.now(),
  env: NodeJS.ProcessEnv = process.env,
): SessionTokenPayload | null {
  if (!token || !token.includes(".")) {
    return null;
  }
  const [payloadBase64, providedSig] = token.split(".");
  if (!payloadBase64 || !providedSig) {
    return null;
  }

  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret(env))
    .update(payloadBase64)
    .digest("base64url");

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.byteLength !== b.byteLength || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(payloadBase64, "base64url").toString("utf8"),
    ) as SessionTokenPayload;
    if (!decoded || typeof decoded.email !== "string" || typeof decoded.expiresAt !== "number") {
      return null;
    }
    if (nowMs >= decoded.expiresAt) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Menentukan base URL publik aplikasi (penting di balik reverse proxy/VPS seperti https://simdak.my.id)
 * agar `redirect_uri` OAuth Google selalu cocok dengan domain publik.
 */
export function resolvePublicBaseUrl(
  request: Request,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const configuredUrl = env.NEXTAUTH_URL?.trim().replace(/\/+$/, "");
  if (configuredUrl) {
    return configuredUrl;
  }

  if (env.NODE_ENV === "production") {
    throw new Error("NEXTAUTH_URL wajib diisi pada lingkungan produksi.");
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const hostHeader = forwardedHost || request.headers.get("host")?.split(",")[0]?.trim();
  if (hostHeader) {
    const rawProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const isLocalHost =
      hostHeader.startsWith("localhost") ||
      hostHeader.startsWith("127.0.0.1") ||
      hostHeader.startsWith("[::1]");
    const proto = rawProto || (isLocalHost ? "http" : "https");
    return `${proto}://${hostHeader}`;
  }

  return new URL(request.url).origin;
}

/**
 * Memeriksa apakah email pengguna Google masuk dalam daftar izin (allowlist) akun aktif
 * pada database MySQL/user-store maupun tab `Users` Google Sheets,
 * serta mematuhi pembatasan domain email institusi bila diatur.
 * Role dan `prodiId` selalu dibaca dari server, bukan dari token klien.
 */
export async function verifyGoogleUserAllowlist(
  email: string,
  repo: DocumentRepository = getDocumentRepository(),
  env: NodeJS.ProcessEnv = process.env,
): Promise<AllowlistVerificationResult> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes("@")) {
    return {
      allowed: false,
      errorCode: "UNREGISTERED_ACCOUNT",
      message: "Akun belum terdaftar.",
    };
  }

  const allowedDomain = env.ALLOWED_EMAIL_DOMAIN?.trim().toLowerCase();
  if (allowedDomain && !normalizedEmail.endsWith(`@${allowedDomain}`)) {
    return {
      allowed: false,
      errorCode: "DOMAIN_NOT_ALLOWED",
      message: `Hanya email berdomain @${allowedDomain} yang diizinkan masuk.`,
    };
  }

  const dbOrStoreUser = await findUserByEmailOrUsername(normalizedEmail);
  if (dbOrStoreUser) {
    if (!dbOrStoreUser.aktif) {
      return {
        allowed: false,
        errorCode: "UNREGISTERED_ACCOUNT",
        message: "Akun belum terdaftar atau sedang dinonaktifkan.",
      };
    }
    return {
      allowed: true,
      user: dbOrStoreUser,
    };
  }

  const registeredUser = await repo.findUserByEmail(normalizedEmail);
  if (!registeredUser || !registeredUser.aktif) {
    return {
      allowed: false,
      errorCode: "UNREGISTERED_ACCOUNT",
      message: "Akun belum terdaftar atau sedang dinonaktifkan.",
    };
  }

  return {
    allowed: true,
    user: registeredUser,
  };
}

/**
 * Memastikan konfigurasi keamanan lingkungan produksi berjalan aman:
 * Menolak berjalan pada NODE_ENV=production bila DEMO_MODE=true dan DATA_SOURCE=google.
 */
export function assertSafeAuthConfiguration(env: NodeJS.ProcessEnv = process.env): void {
  const isProd = env.NODE_ENV === "production";
  const isDemo = env.DEMO_MODE === "true" || env.NEXT_PUBLIC_DEMO_MODE === "true";
  const isGoogleSource = env.DATA_SOURCE === "google";

  if (isProd && isDemo && isGoogleSource) {
    throw new Error(
      "Konfigurasi tidak aman: DEMO_MODE=true tidak diizinkan bersamaan dengan DATA_SOURCE=google pada lingkungan produksi.",
    );
  }
}

export function isDemoModeEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  assertSafeAuthConfiguration(env);
  if (env.NEXT_PUBLIC_DEMO_MODE === "false") {
    return false;
  }
  return env.DEMO_MODE === "true";
}

export function parseRoleOrDefault(rawRole?: string | null): Role {
  if (rawRole && (ROLES as readonly string[]).includes(rawRole)) {
    return rawRole as Role;
  }
  return DEFAULT_DEMO_USER.role;
}

/**
 * Mengambil profil pengguna aktif di sisi server (Server Component / Route Handler).
 * - Jika kuki sesi terverifikasi ada, mencocokkan ke tabel `users` MySQL/store lokal lalu fallback ke allowlist Google Sheets.
 * - Jika `DEMO_MODE=true` dan kuki `simdak_demo_role` disetel eksplisit ke salah satu role valid, memakai profil demo tersebut.
 * - Jika belum masuk, mengembalikan `UNAUTHENTICATED_USER` (mode Pengunjung Publik / read-only).
 */
export async function getServerCurrentUser(): Promise<UserProfile> {
  assertSafeAuthConfiguration();
  const cookieStore = await cookies();

  const sessionCookieName = getSessionCookieName();
  const rawSessionToken =
    cookieStore.get(sessionCookieName)?.value ?? cookieStore.get("simdak_session")?.value;

  const verifiedToken = verifySignedSessionToken(rawSessionToken);
  if (verifiedToken) {
    const dbUser = await findUserByEmailOrUsername(verifiedToken.email);
    if (dbUser) {
      return dbUser.aktif ? dbUser : UNAUTHENTICATED_USER;
    }

    const repo = getDocumentRepository();
    const allowlist = await verifyGoogleUserAllowlist(verifiedToken.email, repo);
    if (allowlist.allowed && allowlist.user) {
      return allowlist.user;
    }
    return UNAUTHENTICATED_USER;
  }

  if (isDemoModeEnabled()) {
    const roleCookie = cookieStore.get(DEMO_ROLE_COOKIE_NAME)?.value;
    if (roleCookie && (ROLES as readonly string[]).includes(roleCookie)) {
      return DEMO_USERS[roleCookie as Role];
    }
  }

  return UNAUTHENTICATED_USER;
}
