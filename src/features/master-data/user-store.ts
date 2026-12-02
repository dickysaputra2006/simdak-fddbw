import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { getMysqlPool, isMysqlConfigured } from "@/lib/db/mysql";
import { hashPassword, verifyPassword } from "@/lib/db/password";
import { buildInitialSeedUsers } from "@/features/master-data/seed-accounts";
import { DEFAULT_ACTIVE_PRODI_ID } from "@/features/master-data/prodi-catalog";
import { ROLES, type Role, type UserProfile } from "@/lib/domain/types";

export interface StoredUserAccount extends UserProfile {
  username: string;
  passwordHash: string;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PasswordAuthResult =
  | { ok: true; user: UserProfile }
  | { ok: false; reason: "INVALID_CREDENTIALS" | "ACCOUNT_INACTIVE"; message: string };

interface UserDbRow extends RowDataPacket {
  user_id: string;
  username: string;
  email: string;
  nama: string;
  password_hash: string;
  role: string;
  prodi_id: string | null;
  aktif: number | boolean;
  must_change_password: number | boolean;
  created_at: string;
  updated_at: string;
}

const globalForUserStore = globalThis as unknown as {
  __simdakMockUsersMap?: Map<string, StoredUserAccount>;
  __simdakMockUsersInitPromise?: Promise<Map<string, StoredUserAccount>>;
};

function stripSensitiveFields(account: StoredUserAccount): UserProfile {
  return {
    userId: account.userId,
    username: account.username,
    email: account.email,
    nama: account.nama,
    role: account.role,
    prodiId: account.prodiId,
    aktif: account.aktif,
    mustChangePassword: account.mustChangePassword,
  };
}

function mapDbRowToStoredAccount(row: UserDbRow): StoredUserAccount {
  return {
    userId: row.user_id,
    username: row.username,
    email: row.email.trim().toLowerCase(),
    nama: row.nama,
    passwordHash: row.password_hash,
    role: row.role as Role,
    prodiId: row.prodi_id ?? undefined,
    aktif: Boolean(row.aktif),
    mustChangePassword: Boolean(row.must_change_password),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function getMockUserMap(): Promise<Map<string, StoredUserAccount>> {
  if (globalForUserStore.__simdakMockUsersMap) {
    return globalForUserStore.__simdakMockUsersMap;
  }

  if (!globalForUserStore.__simdakMockUsersInitPromise) {
    globalForUserStore.__simdakMockUsersInitPromise = (async () => {
      const defaultPassword = process.env.SEED_DEFAULT_PASSWORD?.trim() || "Simdak2026!";
      const sharedHash = await hashPassword(defaultPassword);
      const nowIso = new Date().toISOString();
      const map = new Map<string, StoredUserAccount>();

      for (const seed of buildInitialSeedUsers()) {
        map.set(seed.userId, {
          userId: seed.userId,
          username: seed.username,
          email: seed.email.toLowerCase(),
          nama: seed.nama,
          passwordHash: sharedHash,
          role: seed.role,
          prodiId: seed.prodiId,
          aktif: seed.aktif,
          mustChangePassword: seed.mustChangePassword,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      globalForUserStore.__simdakMockUsersMap = map;
      return map;
    })();
  }

  return globalForUserStore.__simdakMockUsersInitPromise;
}

export function resetMockUserStore(): void {
  globalForUserStore.__simdakMockUsersMap = undefined;
  globalForUserStore.__simdakMockUsersInitPromise = undefined;
}

/**
 * Menentukan halaman tujuan bawaan setelah login berhasil berdasarkan peran pengguna.
 */
export function getDefaultHomePathForRole(user: UserProfile): string {
  switch (user.role) {
    case "SUPER_ADMIN":
      return "/pengaturan";
    case "DEKAN":
    case "WADEK":
    case "LPM":
      return "/verifikasi";
    case "OPERATOR_PRODI":
      return `/program-studi/${user.prodiId ?? DEFAULT_ACTIVE_PRODI_ID}`;
  }
}

/**
 * Memvalidasi parameter `?next=` agar hanya mengarahkan ke rute internal yang aman.
 */
export function getSafeRedirectTarget(
  nextParam: string | null | undefined,
  fallback: string,
): string {
  const candidate = nextParam?.trim() ?? "";
  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return fallback;
  }
  if (candidate.includes("\\") || candidate.includes("://")) {
    return fallback;
  }
  if (candidate === "/login" || candidate.startsWith("/login?") || candidate.startsWith("/api")) {
    return fallback;
  }
  return candidate;
}

/**
 * Mencari akun pengguna berdasarkan email atau username (case-insensitive).
 */
export async function findAccountByIdentifier(
  identifier: string,
): Promise<StoredUserAccount | null> {
  const normalized = identifier.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (!pool) {
      return null;
    }
    const [rows] = await pool.query<UserDbRow[]>(
      `SELECT user_id, username, email, nama, password_hash, role, prodi_id, aktif, must_change_password, created_at, updated_at
       FROM users
       WHERE LOWER(email) = ? OR LOWER(username) = ?
       LIMIT 1`,
      [normalized, normalized],
    );
    const first = rows[0];
    return first ? mapDbRowToStoredAccount(first) : null;
  }

  const map = await getMockUserMap();
  for (const account of map.values()) {
    if (
      account.email.toLowerCase() === normalized ||
      account.username.toLowerCase() === normalized
    ) {
      return { ...account };
    }
  }
  return null;
}

export async function findUserByEmailOrUsername(identifier: string): Promise<UserProfile | null> {
  const account = await findAccountByIdentifier(identifier);
  return account ? stripSensitiveFields(account) : null;
}

/**
 * Memverifikasi kredensial email/username + kata sandi terhadap hash bcrypt.
 */
export async function authenticateWithPassword(
  identifier: string,
  plainPassword: string,
): Promise<PasswordAuthResult> {
  const account = await findAccountByIdentifier(identifier);
  if (!account) {
    return {
      ok: false,
      reason: "INVALID_CREDENTIALS",
      message: "Email/username atau kata sandi tidak sesuai.",
    };
  }

  if (!account.aktif) {
    return {
      ok: false,
      reason: "ACCOUNT_INACTIVE",
      message: "Akun Anda sedang dinonaktifkan. Silakan hubungi Super Admin.",
    };
  }

  const matches = await verifyPassword(plainPassword, account.passwordHash);
  if (!matches) {
    return {
      ok: false,
      reason: "INVALID_CREDENTIALS",
      message: "Email/username atau kata sandi tidak sesuai.",
    };
  }

  return {
    ok: true,
    user: stripSensitiveFields(account),
  };
}

/**
 * Mengambil seluruh profil akun (tanpa password hash) dari database MySQL atau store bawaan.
 */
export async function listAllUserProfiles(): Promise<UserProfile[]> {
  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      const [rows] = await pool.query<UserDbRow[]>(
        `SELECT user_id, username, email, nama, password_hash, role, prodi_id, aktif, must_change_password, created_at, updated_at
         FROM users
         ORDER BY FIELD(role, 'SUPER_ADMIN', 'DEKAN', 'WADEK', 'LPM', 'OPERATOR_PRODI'), prodi_id, username`,
      );
      return rows.map((row) => stripSensitiveFields(mapDbRowToStoredAccount(row)));
    }
  }

  const map = await getMockUserMap();
  return Array.from(map.values()).map(stripSensitiveFields);
}

export class UserValidationError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "UserValidationError";
  }
}

export interface CreateUserAccountInput {
  username: string;
  email: string;
  nama: string;
  password: string;
  role: Role;
  prodiId?: string;
  aktif?: boolean;
}

export interface UpdateUserAccountInput {
  username?: string;
  email?: string;
  nama?: string;
  password?: string;
  role?: Role;
  prodiId?: string | null;
  aktif?: boolean;
  mustChangePassword?: boolean;
}

function assertValidRole(role: string): Role {
  if (!(ROLES as readonly string[]).includes(role)) {
    throw new UserValidationError(`Peran pengguna tidak valid: ${role}`);
  }
  return role as Role;
}

function validateAndNormalizeUserFields(fields: {
  username: string;
  email: string;
  nama: string;
  role: Role;
  prodiId?: string | null;
}) {
  const username = fields.username.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
    throw new UserValidationError(
      "Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau tanda hubung).",
    );
  }
  const email = fields.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new UserValidationError("Format alamat email tidak valid.");
  }
  const nama = fields.nama.trim();
  if (nama.length < 2) {
    throw new UserValidationError("Nama lengkap minimal 2 karakter.");
  }
  const role = assertValidRole(fields.role);
  const normalizedProdi = fields.prodiId?.trim() ? fields.prodiId.trim().toUpperCase() : undefined;
  if (role === "OPERATOR_PRODI" && !normalizedProdi) {
    throw new UserValidationError("Akun Dosen Program Studi wajib memilih Program Studi.");
  }
  return {
    username,
    email,
    nama,
    role,
    prodiId: role === "OPERATOR_PRODI" ? normalizedProdi : normalizedProdi,
  };
}

/**
 * Membuat akun baru untuk peran apa pun (khusus Super Admin).
 */
export async function createUserAccount(input: CreateUserAccountInput): Promise<UserProfile> {
  const clean = validateAndNormalizeUserFields({
    username: input.username,
    email: input.email,
    nama: input.nama,
    role: input.role,
    prodiId: input.prodiId,
  });

  if (!input.password || input.password.length < 8) {
    throw new UserValidationError("Kata sandi minimal 8 karakter.");
  }

  const existingByEmail = await findAccountByIdentifier(clean.email);
  if (existingByEmail) {
    throw new UserValidationError(`Email "${clean.email}" sudah terdaftar.`);
  }
  const existingByUsername = await findAccountByIdentifier(clean.username);
  if (existingByUsername) {
    throw new UserValidationError(`Username "${clean.username}" sudah digunakan.`);
  }

  const passwordHash = await hashPassword(input.password);
  const nowIso = new Date().toISOString();
  const userId = `usr-${clean.role.toLowerCase().replaceAll("_", "-")}-${crypto.randomUUID().slice(0, 8)}`;
  const aktif = input.aktif !== false;

  const account: StoredUserAccount = {
    userId,
    username: clean.username,
    email: clean.email,
    nama: clean.nama,
    passwordHash,
    role: clean.role,
    prodiId: clean.prodiId,
    aktif,
    mustChangePassword: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(
        `INSERT INTO users
           (user_id, username, email, nama, password_hash, role, prodi_id, aktif, must_change_password, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          account.userId,
          account.username,
          account.email,
          account.nama,
          account.passwordHash,
          account.role,
          account.prodiId ?? null,
          account.aktif ? 1 : 0,
          account.mustChangePassword ? 1 : 0,
          account.createdAt,
          account.updatedAt,
        ],
      );
      return stripSensitiveFields(account);
    }
  }

  const map = await getMockUserMap();
  map.set(account.userId, account);
  return stripSensitiveFields(account);
}

/**
 * Memperbarui data akun pengguna atau mereset kata sandi (khusus Super Admin).
 */
export async function updateUserAccount(
  userId: string,
  patch: UpdateUserAccountInput,
  actor: UserProfile,
): Promise<{ before: UserProfile; after: UserProfile }> {
  const targetId = userId.trim();
  const all = await listAllUserProfiles();
  const existingProfile = all.find((u) => u.userId === targetId);
  if (!existingProfile) {
    throw new UserValidationError(`Akun pengguna tidak ditemukan: ${userId}`);
  }

  if (targetId === actor.userId) {
    if (patch.aktif === false) {
      throw new UserValidationError(
        "Anda tidak dapat menonaktifkan akun Super Admin Anda sendiri.",
      );
    }
    if (patch.role && patch.role !== "SUPER_ADMIN") {
      throw new UserValidationError("Anda tidak dapat menurunkan peran akun Anda sendiri.");
    }
  }

  const clean = validateAndNormalizeUserFields({
    username: patch.username ?? existingProfile.username ?? existingProfile.userId,
    email: patch.email ?? existingProfile.email,
    nama: patch.nama ?? existingProfile.nama,
    role: patch.role ?? existingProfile.role,
    prodiId: patch.prodiId === null ? undefined : (patch.prodiId ?? existingProfile.prodiId),
  });

  const duplicateEmail = all.find(
    (u) => u.userId !== targetId && u.email.toLowerCase() === clean.email,
  );
  if (duplicateEmail) {
    throw new UserValidationError(`Email "${clean.email}" sudah digunakan oleh akun lain.`);
  }
  const duplicateUsername = all.find(
    (u) => u.userId !== targetId && (u.username ?? "").toLowerCase() === clean.username,
  );
  if (duplicateUsername) {
    throw new UserValidationError(`Username "${clean.username}" sudah digunakan oleh akun lain.`);
  }

  let newPasswordHash: string | null = null;
  if (patch.password !== undefined && patch.password.trim().length > 0) {
    if (patch.password.length < 8) {
      throw new UserValidationError("Kata sandi baru minimal 8 karakter.");
    }
    newPasswordHash = await hashPassword(patch.password);
  }

  const nowIso = new Date().toISOString();
  const nextAktif = patch.aktif !== undefined ? patch.aktif : existingProfile.aktif;
  const nextMustChange =
    patch.mustChangePassword !== undefined
      ? patch.mustChangePassword
      : Boolean(newPasswordHash ?? existingProfile.mustChangePassword);

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      if (newPasswordHash) {
        await pool.execute(
          `UPDATE users
           SET username = ?, email = ?, nama = ?, password_hash = ?, role = ?, prodi_id = ?, aktif = ?, must_change_password = ?, updated_at = ?
           WHERE user_id = ?`,
          [
            clean.username,
            clean.email,
            clean.nama,
            newPasswordHash,
            clean.role,
            clean.prodiId ?? null,
            nextAktif ? 1 : 0,
            nextMustChange ? 1 : 0,
            nowIso,
            targetId,
          ],
        );
      } else {
        await pool.execute(
          `UPDATE users
           SET username = ?, email = ?, nama = ?, role = ?, prodi_id = ?, aktif = ?, must_change_password = ?, updated_at = ?
           WHERE user_id = ?`,
          [
            clean.username,
            clean.email,
            clean.nama,
            clean.role,
            clean.prodiId ?? null,
            nextAktif ? 1 : 0,
            nextMustChange ? 1 : 0,
            nowIso,
            targetId,
          ],
        );
      }

      const updated = await findUserByEmailOrUsername(clean.email);
      return {
        before: existingProfile,
        after: updated ?? {
          ...existingProfile,
          ...clean,
          aktif: nextAktif,
          mustChangePassword: nextMustChange,
        },
      };
    }
  }

  const map = await getMockUserMap();
  const stored = map.get(targetId);
  if (!stored) {
    throw new UserValidationError(`Akun pengguna tidak ditemukan: ${userId}`);
  }
  const updatedStored: StoredUserAccount = {
    ...stored,
    username: clean.username,
    email: clean.email,
    nama: clean.nama,
    passwordHash: newPasswordHash ?? stored.passwordHash,
    role: clean.role,
    prodiId: clean.prodiId,
    aktif: nextAktif,
    mustChangePassword: nextMustChange,
    updatedAt: nowIso,
  };
  map.set(targetId, updatedStored);
  return {
    before: existingProfile,
    after: stripSensitiveFields(updatedStored),
  };
}

/**
 * Menghapus akun pengguna (dengan proteksi agar Super Admin tidak dapat menghapus akunnya sendiri).
 */
export async function deleteUserAccount(userId: string, actor: UserProfile): Promise<UserProfile> {
  const targetId = userId.trim();
  if (targetId === actor.userId) {
    throw new UserValidationError("Anda tidak dapat menghapus akun Super Admin Anda sendiri.");
  }

  const all = await listAllUserProfiles();
  const target = all.find((u) => u.userId === targetId);
  if (!target) {
    throw new UserValidationError(`Akun pengguna tidak ditemukan: ${userId}`);
  }

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(`DELETE FROM users WHERE user_id = ?`, [targetId]);
      return target;
    }
  }

  const map = await getMockUserMap();
  map.delete(targetId);
  return target;
}
