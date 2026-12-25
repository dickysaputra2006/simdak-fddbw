import type {
  Doc,
  DocStatus,
  Role,
  VerificationDecision,
  VerificationSide,
  VerificationVote,
} from "@/lib/domain/types";

/**
 * Menentukan sisi verifikasi untuk sebuah peran:
 * - DEKAN & WADEK -> PIMPINAN (Sisi Pimpinan Fakultas)
 * - LPM -> LPM (Sisi Lembaga Penjaminan Mutu)
 */
export function getVerificationSideForRole(role: Role): VerificationSide | null {
  if (role === "DEKAN" || role === "WADEK") {
    return "PIMPINAN";
  }
  if (role === "LPM") {
    return "LPM";
  }
  return null;
}

/**
 * Menghitung status akhir dokumen berdasarkan gabungan keputusan kedua sisi verifikasi (Pimpinan dan LPM):
 * - Jika salah satu menolak -> PERLU_REVISI
 * - Jika kedua sisi menyetujui -> DISETUJUI
 * - Selain itu (salah satu/keduanya belum memutuskan dan belum ada penolakan) -> MENUNGGU_VERIFIKASI
 */
export function computeTwoSidedStatus(
  pimpinanDecision: VerificationDecision | null,
  lpmDecision: VerificationDecision | null,
): DocStatus {
  if (pimpinanDecision === "TOLAK" || lpmDecision === "TOLAK") {
    return "PERLU_REVISI";
  }
  if (pimpinanDecision === "SETUJU" && lpmDecision === "SETUJU") {
    return "DISETUJUI";
  }
  return "MENUNGGU_VERIFIKASI";
}

/**
 * Menghitung status akhir dokumen langsung dari daftar suara aktif versi terkini.
 */
export function computeStatusFromVotes(votes: readonly VerificationVote[]): DocStatus {
  const pimpinanVote = votes.find((v) => v.sisi === "PIMPINAN")?.keputusan ?? null;
  const lpmVote = votes.find((v) => v.sisi === "LPM")?.keputusan ?? null;
  return computeTwoSidedStatus(pimpinanVote, lpmVote);
}

/**
 * Menyaring suara yang sudah berlaku. Suara disimpan sebelum status dokumen dan memakai waktu yang
 * sama dengan `diperbaruiPada` dokumen. Jadi, selama dokumen masih menunggu, suara yang lebih baru
 * daripada dokumennya berasal dari penulisan status yang gagal atau belum sampai.
 */
export function selectEffectiveVotes(
  doc: Pick<Doc, "status" | "diperbaruiPada">,
  votes: readonly VerificationVote[],
): VerificationVote[] {
  const savedAt = Date.parse(doc.diperbaruiPada);
  if (doc.status !== "MENUNGGU_VERIFIKASI" || Number.isNaN(savedAt)) {
    return [...votes];
  }
  return votes.filter((vote) => !(Date.parse(vote.diperbaruiPada) > savedAt));
}

/**
 * Memastikan satu akun tidak dapat mewakili kedua sisi verifikasi sekaligus pada versi yang sama.
 */
export function hasCrossSideSameUserConflict(
  existingVotes: readonly VerificationVote[],
  targetSide: VerificationSide,
  userId: string,
): boolean {
  const normalizedUserId = userId.trim().toLowerCase();
  return existingVotes.some(
    (vote) => vote.sisi !== targetSide && vote.userId.trim().toLowerCase() === normalizedUserId,
  );
}

/**
 * Mengambil suara aktif milik sisi peran tertentu pada versi dokumen terkini.
 * DEKAN dan WADEK berbagi sisi PIMPINAN; LPM memegang sisi LPM.
 */
export function getSideVoteForRole(
  votes: readonly VerificationVote[],
  role: Role,
): VerificationVote | undefined {
  const sisi = getVerificationSideForRole(role);
  if (!sisi) {
    return undefined;
  }
  return votes.find((vote) => vote.sisi === sisi);
}

/**
 * Mengembalikan true apabila sisi peran pengguna sudah memberi keputusan pada versi dokumen terkini.
 */
export function hasSideAlreadyVoted(votes: readonly VerificationVote[], role: Role): boolean {
  return Boolean(getSideVoteForRole(votes, role));
}
