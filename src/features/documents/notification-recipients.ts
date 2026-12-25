import { listAllUserProfiles } from "@/features/master-data/user-store";
import { getVerificationSideForRole } from "@/features/verification/rules";
import { authorize } from "@/lib/authz/authorize";
import type { UserProfile, VerificationSide } from "@/lib/domain/types";

/**
 * Menggabungkan akun terkelola dengan akun tambahan (mis. tab Users).
 * Akun terkelola diprioritaskan, termasuk akun yang sudah dinonaktifkan.
 */
export async function listNotificationAccounts(
  additionalAccounts: readonly UserProfile[],
): Promise<UserProfile[]> {
  const managedAccounts = await listAllUserProfiles();
  const managedIds = new Set(managedAccounts.map((account) => account.userId));
  const accounts = new Map(
    managedAccounts.map((account) => [account.email.trim().toLowerCase(), account]),
  );
  for (const account of additionalAccounts) {
    const email = account.email.trim().toLowerCase();
    if (!managedIds.has(account.userId) && !accounts.has(email)) {
      accounts.set(email, account);
    }
  }
  return [...accounts.values()];
}

function canViewProdiDocuments(account: UserProfile, prodiId: string): boolean {
  return authorize(account, "VIEW_DOCUMENTS", { prodiId }).allowed;
}

/** Akun pemeriksa aktif (Dekan, Wadek, LPM); dapat dibatasi pada satu sisi verifikasi. */
export function selectReviewers(
  accounts: readonly UserProfile[],
  prodiId: string,
  side?: VerificationSide,
): UserProfile[] {
  return accounts.filter((account) => {
    const accountSide = getVerificationSideForRole(account.role);
    return (
      accountSide !== null &&
      (side === undefined || accountSide === side) &&
      canViewProdiDocuments(account, prodiId)
    );
  });
}

/** Akun Dosen aktif pada program studi pemilik dokumen. */
export function selectProdiLecturers(
  accounts: readonly UserProfile[],
  prodiId: string,
): UserProfile[] {
  return accounts.filter(
    (account) =>
      account.role === "OPERATOR_PRODI" &&
      account.prodiId?.toUpperCase() === prodiId.toUpperCase() &&
      canViewProdiDocuments(account, prodiId),
  );
}
