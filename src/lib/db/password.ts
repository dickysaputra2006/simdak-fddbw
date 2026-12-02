import bcrypt from "bcryptjs";

const BCRYPT_ROUNDS = 10;

/**
 * Meng-hash kata sandi mentah menggunakan bcrypt sebelum disimpan ke database.
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  if (!plainPassword || plainPassword.length < 4) {
    throw new Error("Kata sandi minimal terdiri atas 4 karakter.");
  }
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

/**
 * Memverifikasi kecocokan kata sandi masukan terhadap hash bcrypt tersimpan.
 */
export async function verifyPassword(
  plainPassword: string,
  passwordHash: string,
): Promise<boolean> {
  if (!plainPassword || !passwordHash) {
    return false;
  }
  return bcrypt.compare(plainPassword, passwordHash);
}
