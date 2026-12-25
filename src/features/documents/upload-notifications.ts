import {
  listNotificationAccounts,
  selectReviewers,
} from "@/features/documents/notification-recipients";
import type { Doc, NotificationItem, UserProfile } from "@/lib/domain/types";

export async function buildUploadNotifications(
  doc: Doc,
  prodiName: string,
  additionalAccounts: readonly UserProfile[],
): Promise<NotificationItem[]> {
  const accounts = await listNotificationAccounts(additionalAccounts);
  const notifications = new Map<string, NotificationItem>();
  for (const user of selectReviewers(accounts, doc.prodiId)) {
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
