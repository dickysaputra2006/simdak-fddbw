import crypto from "node:crypto";
import {
  selectProdiLecturers,
  selectReviewers,
} from "@/features/documents/notification-recipients";
import { getVerificationSideForRole } from "@/features/verification/rules";
import type {
  Doc,
  Note,
  NotificationItem,
  UserProfile,
  VerificationSide,
} from "@/lib/domain/types";

const NOTE_PREVIEW_LENGTH = 80;

const SIDE_LABELS: Record<VerificationSide, string> = { PIMPINAN: "Pimpinan", LPM: "LPM" };

function createNotifications(
  recipients: readonly UserProfile[],
  sender: UserProfile,
  content: Pick<NotificationItem, "docId" | "pesan" | "dibuatPada">,
): NotificationItem[] {
  const senderEmail = sender.email.trim().toLowerCase();
  return recipients
    .filter(
      (account) =>
        account.userId !== sender.userId && account.email.trim().toLowerCase() !== senderEmail,
    )
    .map((account) => ({
      notifId: `NOTIF-${crypto.randomUUID()}`,
      userId: account.userId,
      dibaca: false,
      ...content,
    }));
}

/**
 * Notifikasi keputusan verifikasi: hasil akhir untuk Dosen prodi, sedangkan persetujuan satu sisi
 * untuk semua pemeriksa di sisi lainnya. `doc` adalah dokumen setelah keputusan disimpan.
 */
export function buildVerificationNotifications(params: {
  doc: Doc;
  sisi: VerificationSide;
  by: UserProfile;
  note?: string;
  accounts: readonly UserProfile[];
}): NotificationItem[] {
  const { doc, sisi, by, note, accounts } = params;
  const content = { docId: doc.docId, dibuatPada: doc.diperbaruiPada };

  if (doc.status === "MENUNGGU_VERIFIKASI") {
    const otherSide: VerificationSide = sisi === "PIMPINAN" ? "LPM" : "PIMPINAN";
    return createNotifications(selectReviewers(accounts, doc.prodiId, otherSide), by, {
      ...content,
      pesan: `Pihak ${SIDE_LABELS[sisi]} menyetujui ${doc.docId}; menunggu pihak ${SIDE_LABELS[otherSide]}.`,
    });
  }

  return createNotifications(selectProdiLecturers(accounts, doc.prodiId), by, {
    ...content,
    pesan:
      doc.status === "DISETUJUI"
        ? `Dokumen ${doc.docId} (${doc.namaDokumen}) telah disetujui kedua pihak (Pimpinan dan LPM).`
        : `Dokumen ${doc.docId} (${doc.namaDokumen}) memerlukan revisi (${by.nama}): ${note?.trim() ?? ""}`,
  });
}

/** Notifikasi catatan: dari pemeriksa untuk Dosen prodi, selain itu untuk semua pemeriksa. */
export function buildNoteNotifications(params: {
  doc: Doc;
  note: Note;
  by: UserProfile;
  accounts: readonly UserProfile[];
}): NotificationItem[] {
  const { doc, note, by, accounts } = params;
  const recipients = getVerificationSideForRole(by.role)
    ? selectProdiLecturers(accounts, doc.prodiId)
    : selectReviewers(accounts, doc.prodiId);
  return createNotifications(recipients, by, {
    docId: doc.docId,
    pesan: `Catatan baru dari ${by.nama} pada ${doc.docId}: ${note.isi.slice(0, NOTE_PREVIEW_LENGTH)}`,
    dibuatPada: note.dibuatPada,
  });
}
