import { listAllUserProfiles } from "@/features/master-data/user-store";
import { authorize } from "@/lib/authz/authorize";
import type { Doc, NotificationItem, UserProfile } from "@/lib/domain/types";

export async function buildUploadNotifications(
  doc: Doc,
  prodiName: string,
  additionalAccounts: readonly UserProfile[],
): Promise<NotificationItem[]> {
  const managedAccounts = await listAllUserProfiles();
  const managedIds = new Set(managedAccounts.map((account) => account.userId));
  const accounts = new Map(
    managedAccounts.map((account) => [account.email.trim().toLowerCase(), account]),
  );
  // Akun terkelola diprioritaskan, termasuk akun yang sudah dinonaktifkan.
  for (const account of additionalAccounts) {
    const email = account.email.trim().toLowerCase();
    if (!managedIds.has(account.userId) && !accounts.has(email)) {
      accounts.set(email, account);
    }
  }

  const notifications = new Map<string, NotificationItem>();
  for (const user of accounts.values()) {
    if (user.role !== "DEKAN" && user.role !== "WADEK" && user.role !== "LPM") {
      continue;
    }
    if (!authorize(user, "VIEW_DOCUMENTS", { prodiId: doc.prodiId }).allowed) {
      continue;
    }
    const notifId = `NOTIF-UPLOAD-${doc.currentVersionId}-${doc.rowVersion}-${user.userId}`;
    notifications.set(notifId, {
      notifId,
      userId: user.userId,
      docId: doc.docId,
      pesan: `Dokumen ${doc.namaDokumen} (${doc.versiTerkini}) dari ${prodiName} menunggu verifikasi.`,
      dibaca: false,
      dibuatPada: doc.diperbaruiPada,
    });
  }
  return [...notifications.values()];
}
