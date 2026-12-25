import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { getMysqlPool, isMysqlConfigured } from "@/lib/db/mysql";
import { getTodayIsoDateWib } from "@/lib/format";
import { validateStatusTransition } from "@/features/documents/state-machine";
import type {
  AllowedMimeType,
  Doc,
  DocStatus,
  Role,
  StatusAction,
  UploadHistoryEntry,
  UserProfile,
  VerificationDecision,
  VerificationHistoryDecision,
  VerificationHistoryEntry,
  VerificationSide,
  VerificationVote,
} from "@/lib/domain/types";
import {
  computeStatusFromVotes,
  getVerificationSideForRole,
  hasCrossSideSameUserConflict,
  selectEffectiveVotes,
} from "@/features/verification/rules";

export interface HistoryFilterQuery {
  prodiId?: string;
  userQuery?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
}

interface MockGovernanceState {
  votesByDocVersion: Map<string, VerificationVote[]>;
  uploadHistory: UploadHistoryEntry[];
  verificationHistory: VerificationHistoryEntry[];
}

interface VoteDbRow extends RowDataPacket {
  verifikasi_id: string;
  doc_id: string;
  version_id: string;
  sisi: string;
  user_id: string;
  user_nama: string;
  user_role: string;
  keputusan: string;
  catatan: string;
  dibuat_pada: string;
  diperbarui_pada: string;
}

interface UploadHistoryDbRow extends RowDataPacket {
  history_id: string;
  doc_id: string;
  prodi_id: string;
  kriteria_id: string;
  version_id: string;
  nomor_versi: number;
  user_id: string;
  user_nama: string;
  user_role: string;
  nama_berkas: string;
  ukuran_byte: number;
  mime_type: string;
  drive_file_id: string;
  waktu: string;
}

interface VerificationHistoryDbRow extends RowDataPacket {
  history_id: string;
  doc_id: string;
  prodi_id: string;
  version_id: string;
  sisi: string;
  user_id: string;
  user_nama: string;
  user_role: string;
  keputusan: string;
  catatan: string;
  waktu: string;
}

const globalForGovernance = globalThis as unknown as {
  __simdakMockGovernanceState?: MockGovernanceState;
};

function getMockGovernanceState(): MockGovernanceState {
  if (!globalForGovernance.__simdakMockGovernanceState) {
    globalForGovernance.__simdakMockGovernanceState = {
      votesByDocVersion: new Map(),
      uploadHistory: [],
      verificationHistory: [],
    };
  }
  return globalForGovernance.__simdakMockGovernanceState;
}

export function resetMockGovernanceStore(): void {
  globalForGovernance.__simdakMockGovernanceState = {
    votesByDocVersion: new Map(),
    uploadHistory: [],
    verificationHistory: [],
  };
}

function makeDocVersionKey(docId: string, versionId: string): string {
  return `${docId.trim().toUpperCase()}::${versionId.trim()}`;
}

function mapVoteRow(row: VoteDbRow): VerificationVote {
  return {
    verifikasiId: row.verifikasi_id,
    docId: row.doc_id,
    versionId: row.version_id,
    sisi: row.sisi as VerificationSide,
    userId: row.user_id,
    userNama: row.user_nama,
    userRole: row.user_role as Role,
    keputusan: row.keputusan as VerificationDecision,
    catatan: row.catatan,
    dibuatPada: row.dibuat_pada,
    diperbaruiPada: row.diperbarui_pada,
  };
}

function mapUploadHistoryRow(row: UploadHistoryDbRow): UploadHistoryEntry {
  return {
    historyId: row.history_id,
    docId: row.doc_id,
    prodiId: row.prodi_id,
    kriteriaId: row.kriteria_id,
    versionId: row.version_id,
    nomorVersi: Number(row.nomor_versi),
    userId: row.user_id,
    userNama: row.user_nama,
    userRole: row.user_role as Role,
    namaBerkas: row.nama_berkas,
    ukuranByte: Number(row.ukuran_byte),
    mimeType: row.mime_type as AllowedMimeType,
    driveFileId: row.drive_file_id,
    waktu: row.waktu,
  };
}

function mapVerificationHistoryRow(row: VerificationHistoryDbRow): VerificationHistoryEntry {
  return {
    historyId: row.history_id,
    docId: row.doc_id,
    prodiId: row.prodi_id,
    versionId: row.version_id,
    sisi: row.sisi as VerificationSide | "SEMUA",
    userId: row.user_id,
    userNama: row.user_nama,
    userRole: row.user_role as Role,
    keputusan: row.keputusan as VerificationHistoryDecision,
    catatan: row.catatan,
    waktu: row.waktu,
  };
}

export async function getVotesForVersion(
  docId: string,
  versionId: string,
): Promise<VerificationVote[]> {
  if (!docId || !versionId) {
    return [];
  }

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      const [rows] = await pool.query<VoteDbRow[]>(
        `SELECT verifikasi_id, doc_id, version_id, sisi, user_id, user_nama, user_role, keputusan, catatan, dibuat_pada, diperbarui_pada
         FROM verifikasi
         WHERE doc_id = ? AND version_id = ?
         ORDER BY FIELD(sisi, 'PIMPINAN', 'LPM')`,
        [docId, versionId],
      );
      return rows.map(mapVoteRow);
    }
  }

  const state = getMockGovernanceState();
  const list = state.votesByDocVersion.get(makeDocVersionKey(docId, versionId)) ?? [];
  return list.map((item) => ({ ...item }));
}

export async function listVotesForDocuments(
  docs: ReadonlyArray<Pick<Doc, "docId" | "currentVersionId" | "status" | "diperbaruiPada">>,
): Promise<Record<string, VerificationVote[]>> {
  const targets = docs.filter((item) => item.currentVersionId.trim().length > 0);
  if (targets.length === 0) {
    return {};
  }

  const entries = await Promise.all(
    targets.map(async (item) => {
      const votes = await getVotesForVersion(item.docId, item.currentVersionId);
      return [item.docId, selectEffectiveVotes(item, votes)] as const;
    }),
  );

  const result: Record<string, VerificationVote[]> = {};
  for (const [docId, votes] of entries) {
    if (votes.length > 0) {
      result[docId] = votes;
    }
  }
  return result;
}

/**
 * Menyembunyikan identitas pribadi penilai (userId/userNama) untuk peran selain SUPER_ADMIN,
 * sambil tetap mempertahankan status sisi & waktu keputusan untuk kebutuhan UI.
 */
export function maskVotesForViewer(
  votesByDocId: Readonly<Record<string, readonly VerificationVote[]>>,
  viewerRole: Role,
): Record<string, VerificationVote[]> {
  const includeIdentity = viewerRole === "SUPER_ADMIN";
  const masked: Record<string, VerificationVote[]> = {};
  for (const [docId, votes] of Object.entries(votesByDocId)) {
    masked[docId] = votes.map((vote) =>
      includeIdentity ? { ...vote } : { ...vote, userId: "", userNama: "" },
    );
  }
  return masked;
}

async function upsertVerificationVote(input: {
  docId: string;
  versionId: string;
  sisi: VerificationSide;
  userId: string;
  userNama: string;
  userRole: Role;
  keputusan: VerificationDecision;
  catatan: string;
  waktu: string;
}): Promise<VerificationVote> {
  const nowIso = input.waktu;
  const verifikasiId = `VER-${crypto.randomUUID()}`;

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(
        `INSERT INTO verifikasi
           (verifikasi_id, doc_id, version_id, sisi, user_id, user_nama, user_role, keputusan, catatan, dibuat_pada, diperbarui_pada)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           user_id = VALUES(user_id),
           user_nama = VALUES(user_nama),
           user_role = VALUES(user_role),
           keputusan = VALUES(keputusan),
           catatan = VALUES(catatan),
           diperbarui_pada = VALUES(diperbarui_pada)`,
        [
          verifikasiId,
          input.docId,
          input.versionId,
          input.sisi,
          input.userId,
          input.userNama,
          input.userRole,
          input.keputusan,
          input.catatan,
          nowIso,
          nowIso,
        ],
      );
      const votes = await getVotesForVersion(input.docId, input.versionId);
      const saved = votes.find((v) => v.sisi === input.sisi);
      if (saved) {
        return saved;
      }
    }
  }

  const state = getMockGovernanceState();
  const key = makeDocVersionKey(input.docId, input.versionId);
  const existing = state.votesByDocVersion.get(key) ?? [];
  const existingIdx = existing.findIndex((v) => v.sisi === input.sisi);

  if (existingIdx >= 0) {
    const prev = existing[existingIdx]!;
    const updated: VerificationVote = {
      ...prev,
      userId: input.userId,
      userNama: input.userNama,
      userRole: input.userRole,
      keputusan: input.keputusan,
      catatan: input.catatan,
      diperbaruiPada: nowIso,
    };
    existing[existingIdx] = updated;
    state.votesByDocVersion.set(key, existing);
    return { ...updated };
  }

  const created: VerificationVote = {
    verifikasiId,
    docId: input.docId,
    versionId: input.versionId,
    sisi: input.sisi,
    userId: input.userId,
    userNama: input.userNama,
    userRole: input.userRole,
    keputusan: input.keputusan,
    catatan: input.catatan,
    dibuatPada: nowIso,
    diperbaruiPada: nowIso,
  };
  existing.push(created);
  state.votesByDocVersion.set(key, existing);
  return { ...created };
}

/**
 * Menghapus suara verifikasi aktif pada versi dokumen tertentu (khusus aksi reset/hapus Super Admin).
 */
export async function clearVotesForVersion(
  docId: string,
  versionId: string,
  side?: VerificationSide,
): Promise<number> {
  if (!docId || !versionId) {
    return 0;
  }

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      if (side) {
        const [res] = await pool.execute(
          `DELETE FROM verifikasi WHERE doc_id = ? AND version_id = ? AND sisi = ?`,
          [docId, versionId, side],
        );
        return (res as { affectedRows?: number }).affectedRows ?? 0;
      }
      const [res] = await pool.execute(
        `DELETE FROM verifikasi WHERE doc_id = ? AND version_id = ?`,
        [docId, versionId],
      );
      return (res as { affectedRows?: number }).affectedRows ?? 0;
    }
  }

  const state = getMockGovernanceState();
  const key = makeDocVersionKey(docId, versionId);
  const existing = state.votesByDocVersion.get(key) ?? [];
  if (existing.length === 0) {
    return 0;
  }
  if (!side) {
    const count = existing.length;
    state.votesByDocVersion.delete(key);
    return count;
  }
  const remaining = existing.filter((v) => v.sisi !== side);
  const removedCount = existing.length - remaining.length;
  if (remaining.length === 0) {
    state.votesByDocVersion.delete(key);
  } else {
    state.votesByDocVersion.set(key, remaining);
  }
  return removedCount;
}

/**
 * Membuang suara yang status dokumennya tidak pernah tersimpan, lalu mengembalikan suara yang berlaku.
 * Wajib dipanggil sebelum `diperbaruiPada` dokumen berubah agar suara tersebut tidak ikut berlaku.
 */
export async function discardDormantVotes(doc: Doc, versionId: string): Promise<VerificationVote[]> {
  const votes = await getVotesForVersion(doc.docId, versionId);
  const effectiveVotes = selectEffectiveVotes(doc, votes);
  const effectiveSides = new Set(effectiveVotes.map((vote) => vote.sisi));
  for (const vote of votes) {
    if (!effectiveSides.has(vote.sisi)) {
      await clearVotesForVersion(doc.docId, versionId, vote.sisi);
    }
  }
  return effectiveVotes;
}

/**
 * Mencatat riwayat unggahan secara append-only (tanpa API ubah/hapus).
 */
export async function recordUploadHistory(
  entry: Omit<UploadHistoryEntry, "historyId">,
): Promise<UploadHistoryEntry> {
  const created: UploadHistoryEntry = {
    historyId: `UPL-${crypto.randomUUID()}`,
    ...entry,
  };

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(
        `INSERT INTO riwayat_upload
           (history_id, doc_id, prodi_id, kriteria_id, version_id, nomor_versi, user_id, user_nama, user_role, nama_berkas, ukuran_byte, mime_type, drive_file_id, waktu)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          created.historyId,
          created.docId,
          created.prodiId,
          created.kriteriaId,
          created.versionId,
          created.nomorVersi,
          created.userId,
          created.userNama,
          created.userRole,
          created.namaBerkas,
          created.ukuranByte,
          created.mimeType,
          created.driveFileId,
          created.waktu,
        ],
      );
      return created;
    }
  }

  const state = getMockGovernanceState();
  state.uploadHistory.unshift(created);
  return { ...created };
}

/**
 * Mencatat riwayat keputusan verifikasi secara append-only (tanpa API ubah/hapus).
 */
export async function recordVerificationHistory(
  entry: Omit<VerificationHistoryEntry, "historyId">,
): Promise<VerificationHistoryEntry> {
  const created: VerificationHistoryEntry = {
    historyId: `VERH-${crypto.randomUUID()}`,
    ...entry,
  };

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(
        `INSERT INTO riwayat_verifikasi
           (history_id, doc_id, prodi_id, version_id, sisi, user_id, user_nama, user_role, keputusan, catatan, waktu)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          created.historyId,
          created.docId,
          created.prodiId,
          created.versionId,
          created.sisi,
          created.userId,
          created.userNama,
          created.userRole,
          created.keputusan,
          created.catatan,
          created.waktu,
        ],
      );
      return created;
    }
  }

  const state = getMockGovernanceState();
  state.verificationHistory.unshift(created);
  return { ...created };
}

function matchesHistoryFilter(
  item: { prodiId: string; userId: string; userNama: string; docId: string; waktu: string },
  filter: HistoryFilterQuery,
): boolean {
  const prodiFilter = filter.prodiId?.trim().toUpperCase();
  if (prodiFilter && prodiFilter !== "ALL" && item.prodiId.toUpperCase() !== prodiFilter) {
    return false;
  }

  const userQ = filter.userQuery?.trim().toLowerCase();
  if (userQ) {
    const hay = `${item.userId} ${item.userNama} ${item.docId}`.toLowerCase();
    if (!hay.includes(userQ)) {
      return false;
    }
  }

  const datePart = item.waktu.slice(0, 10);
  const from = filter.fromDate?.trim();
  if (from && datePart < from) {
    return false;
  }
  const to = filter.toDate?.trim();
  if (to && datePart > to) {
    return false;
  }

  return true;
}

export const MIN_HISTORY_DATE = "2026-01-01";

export type NormalizedHistoryDateRange =
  { ok: true; fromDate?: string; toDate?: string } | { ok: false; error: string };

/**
 * Memvalidasi serta membatasi rentang tanggal riwayat antara 2026-01-01 dan hari ini (WIB).
 */
export function normalizeHistoryDateRange(
  rawFrom: string | null | undefined,
  rawTo: string | null | undefined,
  todayIso: string = getTodayIsoDateWib(),
): NormalizedHistoryDateRange {
  const maxDate = todayIso >= MIN_HISTORY_DATE ? todayIso : MIN_HISTORY_DATE;
  const isoPattern = /^\d{4}-\d{2}-\d{2}$/;

  const clampDate = (raw: string | null | undefined): string | undefined => {
    const trimmed = raw?.trim();
    if (!trimmed) {
      return undefined;
    }
    if (!isoPattern.test(trimmed)) {
      return undefined;
    }
    if (trimmed < MIN_HISTORY_DATE) {
      return MIN_HISTORY_DATE;
    }
    if (trimmed > maxDate) {
      return maxDate;
    }
    return trimmed;
  };

  const fromDate = clampDate(rawFrom);
  const toDate = clampDate(rawTo);

  if (fromDate && toDate && toDate < fromDate) {
    return {
      ok: false,
      error: 'Tanggal "Sampai" tidak boleh lebih awal dari tanggal "Mulai dari".',
    };
  }

  return { ok: true, fromDate, toDate };
}

export async function listUploadHistory(
  filter: HistoryFilterQuery = {},
): Promise<UploadHistoryEntry[]> {
  const limit = filter.limit && filter.limit > 0 ? Math.min(filter.limit, 500) : 200;

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      const conditions: string[] = [];
      const params: Array<string | number> = [];

      const prodiFilter = filter.prodiId?.trim().toUpperCase();
      if (prodiFilter && prodiFilter !== "ALL") {
        conditions.push("UPPER(prodi_id) = ?");
        params.push(prodiFilter);
      }

      const userQ = filter.userQuery?.trim().toLowerCase();
      if (userQ) {
        const pattern = `%${userQ}%`;
        conditions.push(
          "(LOWER(user_id) LIKE ? OR LOWER(user_nama) LIKE ? OR LOWER(doc_id) LIKE ?)",
        );
        params.push(pattern, pattern, pattern);
      }

      const from = filter.fromDate?.trim();
      if (from) {
        conditions.push("SUBSTRING(waktu, 1, 10) >= ?");
        params.push(from);
      }

      const to = filter.toDate?.trim();
      if (to) {
        conditions.push("SUBSTRING(waktu, 1, 10) <= ?");
        params.push(to);
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      params.push(limit);

      const [rows] = await pool.query<UploadHistoryDbRow[]>(
        `SELECT history_id, doc_id, prodi_id, kriteria_id, version_id, nomor_versi, user_id, user_nama, user_role, nama_berkas, ukuran_byte, mime_type, drive_file_id, waktu
         FROM riwayat_upload
         ${whereSql}
         ORDER BY waktu DESC
         LIMIT ?`,
        params,
      );
      return rows.map(mapUploadHistoryRow);
    }
  }

  const state = getMockGovernanceState();
  return state.uploadHistory
    .filter((item) => matchesHistoryFilter(item, filter))
    .slice(0, limit)
    .map((item) => ({ ...item }));
}

export async function listVerificationHistory(
  filter: HistoryFilterQuery = {},
): Promise<VerificationHistoryEntry[]> {
  const limit = filter.limit && filter.limit > 0 ? Math.min(filter.limit, 500) : 200;

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      const conditions: string[] = [];
      const params: Array<string | number> = [];

      const prodiFilter = filter.prodiId?.trim().toUpperCase();
      if (prodiFilter && prodiFilter !== "ALL") {
        conditions.push("UPPER(prodi_id) = ?");
        params.push(prodiFilter);
      }

      const userQ = filter.userQuery?.trim().toLowerCase();
      if (userQ) {
        const pattern = `%${userQ}%`;
        conditions.push(
          "(LOWER(user_id) LIKE ? OR LOWER(user_nama) LIKE ? OR LOWER(doc_id) LIKE ?)",
        );
        params.push(pattern, pattern, pattern);
      }

      const from = filter.fromDate?.trim();
      if (from) {
        conditions.push("SUBSTRING(waktu, 1, 10) >= ?");
        params.push(from);
      }

      const to = filter.toDate?.trim();
      if (to) {
        conditions.push("SUBSTRING(waktu, 1, 10) <= ?");
        params.push(to);
      }

      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      params.push(limit);

      const [rows] = await pool.query<VerificationHistoryDbRow[]>(
        `SELECT history_id, doc_id, prodi_id, version_id, sisi, user_id, user_nama, user_role, keputusan, catatan, waktu
         FROM riwayat_verifikasi
         ${whereSql}
         ORDER BY waktu DESC
         LIMIT ?`,
        params,
      );
      return rows.map(mapVerificationHistoryRow);
    }
  }

  const state = getMockGovernanceState();
  return state.verificationHistory
    .filter((item) => matchesHistoryFilter(item, filter))
    .slice(0, limit)
    .map((item) => ({ ...item }));
}

export type TwoSidedVoteResult =
  | {
      ok: true;
      nextStatus: DocStatus;
      vote: VerificationVote;
    }
  | {
      ok: false;
      error: string;
    };

const DECISION_BY_ACTION: Record<StatusAction, VerificationDecision> = {
  APPROVE: "SETUJU",
  REQUEST_REVISION: "TOLAK",
  REVOKE_APPROVAL: "TOLAK",
};

function getActiveVersionId(doc: Doc): string {
  return (
    doc.currentVersionId ||
    `${doc.docId}-${doc.versiTerkini && doc.versiTerkini !== "-" ? doc.versiTerkini : "v1"}`
  );
}

/**
 * Memproses suara verifikasi dua sisi (Pimpinan + LPM), menyimpannya ke tabel `verifikasi`, dan
 * menghitung status dokumen berikutnya. Suara baru berlaku setelah pemanggil menyimpan status itu
 * dengan `diperbaruiPada` = `waktu`; riwayat dicatat sesudahnya lewat `recordVoteHistory`.
 */
export async function applyTwoSidedVerificationVote(params: {
  doc: Doc;
  action: StatusAction;
  by: UserProfile;
  note?: string;
  waktu: string;
}): Promise<TwoSidedVoteResult> {
  const { doc, action, by, note, waktu } = params;
  const sisi = getVerificationSideForRole(by.role);
  if (!sisi) {
    return {
      ok: false,
      error: "Hanya Dekan, Wakil Dekan, atau LPM yang berwenang memverifikasi dokumen.",
    };
  }

  const stateCheck = validateStatusTransition(doc.status, action, by.role, note);
  if (!stateCheck.valid) {
    return {
      ok: false,
      error: stateCheck.error ?? "Transisi status verifikasi tidak diizinkan.",
    };
  }

  const versionId = getActiveVersionId(doc);
  const existingVotes = await discardDormantVotes(doc, versionId);
  if (computeStatusFromVotes(existingVotes) === "DISETUJUI") {
    return {
      ok: false,
      error: "Persetujuan final hanya dapat diatur ulang oleh Super Admin.",
    };
  }
  if (hasCrossSideSameUserConflict(existingVotes, sisi, by.userId)) {
    return {
      ok: false,
      error: "Satu akun tidak diperbolehkan mewakili sisi Pimpinan dan LPM secara bersamaan.",
    };
  }

  if (
    doc.status === "MENUNGGU_VERIFIKASI" &&
    existingVotes.some((vote) => vote.sisi === sisi)
  ) {
    const sideName = sisi === "PIMPINAN" ? "Pimpinan (Dekan / Wakil Dekan)" : "LPM";
    return {
      ok: false,
      error: `Sisi ${sideName} sudah memberikan keputusan verifikasi pada versi dokumen ini.`,
    };
  }

  const vote = await upsertVerificationVote({
    docId: doc.docId,
    versionId,
    sisi,
    userId: by.userId,
    userNama: by.nama,
    userRole: by.role,
    keputusan: DECISION_BY_ACTION[action],
    catatan: note?.trim() ?? "",
    waktu,
  });

  const updatedVotes = await getVotesForVersion(doc.docId, versionId);
  return { ok: true, nextStatus: computeStatusFromVotes(updatedVotes), vote };
}

/** Mencatat riwayat sebuah suara setelah status dokumennya tersimpan. */
export async function recordVoteHistory(doc: Doc, vote: VerificationVote): Promise<void> {
  await recordVerificationHistory({
    docId: vote.docId,
    prodiId: doc.prodiId,
    versionId: vote.versionId,
    sisi: vote.sisi,
    userId: vote.userId,
    userNama: vote.userNama,
    userRole: vote.userRole,
    keputusan: vote.keputusan,
    catatan: vote.catatan,
    waktu: vote.diperbaruiPada,
  });
}

/**
 * Mencari keputusan yang sama milik `by` yang statusnya sudah tersimpan tetapi belum punya riwayat,
 * yaitu ketika jawaban Google terputus dan pemeriksa mengirim ulang keputusannya.
 */
export async function findUnrecordedVote(params: {
  doc: Doc;
  action: StatusAction;
  by: UserProfile;
  expectedRowVersion: number;
}): Promise<VerificationVote | null> {
  const { doc, action, by, expectedRowVersion } = params;
  if (doc.rowVersion !== expectedRowVersion + 1) {
    return null;
  }
  const votes = await getVotesForVersion(doc.docId, getActiveVersionId(doc));
  const vote = votes.find(
    (item) =>
      item.userId === by.userId &&
      item.keputusan === DECISION_BY_ACTION[action] &&
      item.diperbaruiPada === doc.diperbaruiPada,
  );
  if (!vote) {
    return null;
  }
  const history = await listVerificationHistory({ userQuery: doc.docId, limit: 500 });
  const isRecorded = history.some(
    (entry) =>
      entry.docId === vote.docId &&
      entry.versionId === vote.versionId &&
      entry.sisi === vote.sisi &&
      entry.waktu === vote.diperbaruiPada,
  );
  return isRecorded ? null : vote;
}
