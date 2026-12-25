import { listNotificationAccounts } from "@/features/documents/notification-recipients";
import {
  buildNoteNotifications,
  buildVerificationNotifications,
} from "@/features/documents/review-notifications";
import { buildUploadNotifications } from "@/features/documents/upload-notifications";
import fs from "node:fs";
import path from "node:path";
import { parseSeedCsv, type ParsedSeedStore } from "@/lib/repository/mock/csv-parser";
import {
  RepositoryConflictError,
  RepositoryValidationError,
  type CreateDocumentInput,
  type DocumentListQuery,
  type DocumentRepository,
  type ProdiUpdateInput,
  type RepositoryBackupData,
} from "@/lib/repository";
import { buildNextDocumentId } from "@/lib/repository/document-id";
import { compareDocsByLatestUpdate } from "@/lib/repository/ordering";
import {
  applyTwoSidedVerificationVote,
  clearVotesForVersion,
  getVotesForVersion,
  recordUploadHistory,
  recordVerificationHistory,
  recordVoteHistory,
  resetMockGovernanceStore,
} from "@/features/governance/store";
import { withVerificationWrite } from "@/features/governance/verification-lock";
import {
  listActiveSubcriteriaForScope,
  listMasterCriteria,
  listMasterProdi,
  listProdiSections,
  resetMockMasterStore,
  updateMasterProdi,
} from "@/features/master-data/master-store";
import { resetMockSettingsStore } from "@/features/settings/settings-store";
import { resetMockUserStore } from "@/features/master-data/user-store";
import { DEMO_USERS } from "@/lib/domain/demo-users";
import { DEFAULT_INSTRUMEN, INITIAL_PRODI_LIST } from "@/features/master-data/prodi-catalog";
import { assertAuthorized } from "@/lib/authz/authorize";
import {
  validateUploadedFileInput,
  validateUploadTransition,
} from "@/features/documents/state-machine";
import type {
  AuditLogEntry,
  CriterionStats,
  Doc,
  DocDetail,
  Instrumen,
  Kriteria,
  NewNote,
  Note,
  NotificationItem,
  Page,
  Prodi,
  Stats,
  StatusAction,
  Subkriteria,
  UploadedFile,
  UserProfile,
  VerificationSide,
} from "@/lib/domain/types";
import { computeStatusFromVotes } from "@/features/verification/rules";
import { calculateCriteriaStats, calculateStats, filterDocsByScope } from "@/lib/stats";

const DEFAULT_PAGE_SIZE = 25;

interface MockMemoryState extends ParsedSeedStore {
  prodiList: Prodi[];
  auditLogs: AuditLogEntry[];
  notifications: NotificationItem[];
  fileBytesByVersionId: Map<string, Uint8Array>;
}

export type MockSeedMode = "demo" | "empty";

const globalForMockState = globalThis as unknown as {
  __simdakMockState?: MockMemoryState | null;
  __simdakMockSeedMode?: MockSeedMode | null;
};

/** Akun contoh hanya ikut diberi tahu saat pengalih peran demo aktif. */
function listDemoModeAccounts(): UserProfile[] {
  return process.env.DEMO_MODE === "true" && process.env.NEXT_PUBLIC_DEMO_MODE !== "false"
    ? Object.values(DEMO_USERS)
    : [];
}

function resolveMockSeedMode(): MockSeedMode {
  if (globalForMockState.__simdakMockSeedMode) {
    return globalForMockState.__simdakMockSeedMode;
  }
  return process.env.MOCK_SEED_MODE?.trim().toLowerCase() === "demo" ? "demo" : "empty";
}

function createInitialAuditLogs(docs: readonly Doc[]): AuditLogEntry[] {
  const lockedIds = ["DOC-TI-001", "DOC-TI-002", "DOC-TI-003"];
  const entries: AuditLogEntry[] = [];

  for (const docId of lockedIds) {
    const doc = docs.find((item) => item.docId === docId);
    if (!doc) {
      continue;
    }

    if (doc.status === "DISETUJUI") {
      entries.push({
        logId: `LOG-${doc.docId}-APPROVE`,
        waktu: doc.diperbaruiPada,
        userId: DEMO_USERS.DEKAN.userId,
        aksi: "APPROVE",
        entitas: "Documents",
        entitasId: doc.docId,
        sebelum: "MENUNGGU_VERIFIKASI",
        sesudah: "DISETUJUI",
      });
    } else if (doc.status === "PERLU_REVISI") {
      entries.push({
        logId: `LOG-${doc.docId}-REVISION`,
        waktu: doc.diperbaruiPada,
        userId: DEMO_USERS.DEKAN.userId,
        aksi: "REQUEST_REVISION",
        entitas: "Documents",
        entitasId: doc.docId,
        sebelum: "MENUNGGU_VERIFIKASI",
        sesudah: "PERLU_REVISI",
      });
    } else if (doc.status === "MENUNGGU_VERIFIKASI") {
      entries.push({
        logId: `LOG-${doc.docId}-UPLOAD`,
        waktu: doc.diperbaruiPada,
        userId: DEMO_USERS.OPERATOR_PRODI.userId,
        aksi: "UNGGAH_BERKAS",
        entitas: "Documents",
        entitasId: doc.docId,
        sebelum: "BELUM_DIUNGGAH",
        sesudah: "MENUNGGU_VERIFIKASI",
      });
    }
  }

  return entries.sort((a, b) => b.waktu.localeCompare(a.waktu));
}

function createInitialNotifications(): NotificationItem[] {
  return [
    {
      notifId: "NOTIF-INIT-001",
      userId: DEMO_USERS.OPERATOR_PRODI.userId,
      docId: "DOC-TI-003",
      pesan: "Dokumen DOC-TI-003 (Laporan Evaluasi Pembelajaran) memerlukan revisi dari Dekan.",
      dibaca: false,
      dibuatPada: "2026-11-03T04:00:00.000Z",
    },
    {
      notifId: "NOTIF-INIT-002",
      userId: DEMO_USERS.DEKAN.userId,
      docId: "DOC-TI-001",
      pesan:
        "Dokumen DOC-TI-001 (SK Kurikulum Program Studi Teknologi Informasi 2026) menunggu verifikasi LPM.",
      dibaca: false,
      dibuatPada: "2026-11-05T03:00:00.000Z",
    },
  ];
}

function loadSeedState(): MockMemoryState {
  if (globalForMockState.__simdakMockState) {
    return globalForMockState.__simdakMockState;
  }

  const mode = resolveMockSeedMode();
  if (mode === "empty") {
    globalForMockState.__simdakMockState = {
      docs: [],
      versionsByDocId: new Map(),
      notesByDocId: new Map(),
      prodiList: INITIAL_PRODI_LIST.map((item) => ({ ...item })),
      auditLogs: [],
      notifications: [],
      fileBytesByVersionId: new Map<string, Uint8Array>(),
    };
    return globalForMockState.__simdakMockState;
  }

  const csvPath = path.resolve(process.cwd(), "data/documents.seed.csv");
  const csvContent = fs.readFileSync(csvPath, "utf8");
  const parsed = parseSeedCsv(csvContent);

  globalForMockState.__simdakMockState = {
    ...parsed,
    prodiList: INITIAL_PRODI_LIST.map((item) => ({ ...item })),
    auditLogs: createInitialAuditLogs(parsed.docs),
    notifications: createInitialNotifications(),
    fileBytesByVersionId: new Map<string, Uint8Array>(),
  };

  return globalForMockState.__simdakMockState;
}

/**
 * Mengatur ulang state memori mock ke kondisi awal CSV seed ("demo") atau kosong ("empty").
 */
export function resetMockRepositoryState(mode?: MockSeedMode | "env"): void {
  if (mode === "env") {
    globalForMockState.__simdakMockSeedMode = null;
  } else if (mode === "demo" || mode === "empty") {
    globalForMockState.__simdakMockSeedMode = mode;
  } else {
    globalForMockState.__simdakMockSeedMode = null;
  }
  globalForMockState.__simdakMockState = null;
  resetMockGovernanceStore();
  resetMockMasterStore();
  resetMockSettingsStore();
  resetMockUserStore();
}

export class MockDocumentRepository implements DocumentRepository {
  async getInstrumen(instrumenId?: string): Promise<Instrumen> {
    if (instrumenId && instrumenId !== DEFAULT_INSTRUMEN.instrumenId) {
      return { ...DEFAULT_INSTRUMEN, instrumenId };
    }
    return { ...DEFAULT_INSTRUMEN };
  }

  async listProdi(): Promise<Prodi[]> {
    const items = await listMasterProdi();
    return items.map((item) => ({
      prodiId: item.prodiId,
      kodeProdi: item.kodeProdi,
      nama: item.nama,
      aktif: item.aktif,
      instrumenId: item.instrumenId,
      driveFolderId: item.driveFolderId,
    }));
  }

  async updateProdi(prodiId: string, patch: ProdiUpdateInput, by: UserProfile): Promise<Prodi> {
    const state = loadSeedState();
    const { before, after } = await updateMasterProdi(prodiId, {
      nama: patch.nama,
      instrumenId: patch.instrumenId,
      aktif: patch.aktif,
    });

    const beforeDesc = `${before.nama} (aktif=${before.aktif}, instrumen=${before.instrumenId})`;
    const afterDesc = `${after.nama} (aktif=${after.aktif}, instrumen=${after.instrumenId})`;
    state.auditLogs.unshift({
      logId: `LOG-PRODI-${after.prodiId}-${Date.now()}`,
      waktu: new Date().toISOString(),
      userId: by.userId,
      aksi: "UBAH_PRODI",
      entitas: "Prodi",
      entitasId: after.prodiId,
      sebelum: beforeDesc,
      sesudah: afterDesc,
    });

    return {
      prodiId: after.prodiId,
      kodeProdi: after.kodeProdi,
      nama: after.nama,
      aktif: after.aktif,
      instrumenId: after.instrumenId,
      driveFolderId: after.driveFolderId,
    };
  }

  async listCriteria(prodiId: string): Promise<Kriteria[]> {
    const prodiList = await listMasterProdi();
    const prodi = prodiList.find((item) => item.prodiId.toUpperCase() === prodiId.toUpperCase());
    if (!prodi || !prodi.aktif) {
      return [];
    }
    const criteria = await listMasterCriteria(false);
    return criteria.map((item) => ({
      kriteriaId: item.kriteriaId,
      instrumenId: item.instrumenId,
      nama: item.nama,
      urutan: item.urutan,
      ikon: item.ikon,
    }));
  }

  async listSubcriteria(kriteriaId?: string, prodiId?: string): Promise<Subkriteria[]> {
    return listActiveSubcriteriaForScope(kriteriaId, prodiId);
  }

  async listDocuments(q: DocumentListQuery): Promise<Page<Doc>> {
    const state = loadSeedState();
    const normalizedProdi = q.prodiId.trim().toUpperCase();
    const normalizedKriteria = q.kriteriaId?.trim().toUpperCase();
    const normalizedSubkriteria = q.subkriteriaId?.trim().toUpperCase();
    const normalizedSearch = q.search?.trim().toLowerCase();

    const filtered = state.docs
      .filter((doc) => {
        if (doc.prodiId.toUpperCase() !== normalizedProdi) {
          return false;
        }
        if (normalizedKriteria && doc.kriteriaId.toUpperCase() !== normalizedKriteria) {
          return false;
        }
        if (normalizedSubkriteria && doc.subkriteriaId.toUpperCase() !== normalizedSubkriteria) {
          return false;
        }
        if (q.status && doc.status !== q.status) {
          return false;
        }
        if (normalizedSearch) {
          const matchesId = doc.docId.toLowerCase().includes(normalizedSearch);
          const matchesName = doc.namaDokumen.toLowerCase().includes(normalizedSearch);
          const matchesSub = doc.subkriteriaId.toLowerCase().includes(normalizedSearch);
          const matchesKriteria = doc.kriteriaId.toLowerCase().includes(normalizedSearch);
          if (!matchesId && !matchesName && !matchesSub && !matchesKriteria) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => a.docId.localeCompare(b.docId));

    const pageSize = q.pageSize && q.pageSize > 0 ? q.pageSize : DEFAULT_PAGE_SIZE;
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, q.page ?? 1));
    const startIdx = (page - 1) * pageSize;
    const items = filtered.slice(startIdx, startIdx + pageSize).map((item) => ({ ...item }));

    return {
      items,
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  async createDocument(input: CreateDocumentInput, by: UserProfile): Promise<Doc> {
    const state = loadSeedState();
    const prodiList = await listMasterProdi();
    const prodi = prodiList.find(
      (item) => item.prodiId.toUpperCase() === input.prodiId.trim().toUpperCase(),
    );
    if (!prodi || !prodi.aktif) {
      throw new RepositoryValidationError(
        `Program Studi tidak ditemukan atau belum aktif: ${input.prodiId}`,
      );
    }

    const criteria = await listMasterCriteria(false);
    const kriteria = criteria.find(
      (k) => k.kriteriaId.toUpperCase() === input.kriteriaId.trim().toUpperCase(),
    );
    if (!kriteria) {
      throw new RepositoryValidationError(`Kriteria tidak valid: ${input.kriteriaId}`);
    }

    const activeSubcriteria = await listActiveSubcriteriaForScope(
      kriteria.kriteriaId,
      prodi.prodiId,
    );
    const subkriteria = activeSubcriteria.find(
      (s) =>
        s.subkriteriaId.toUpperCase() === input.subkriteriaId.trim().toUpperCase() &&
        s.kriteriaId.toUpperCase() === kriteria.kriteriaId.toUpperCase(),
    );
    if (!subkriteria) {
      throw new RepositoryValidationError(
        `Subkriteria tidak aktif atau tidak valid untuk kriteria ${kriteria.kriteriaId} pada Prodi ${prodi.prodiId}: ${input.subkriteriaId}`,
      );
    }

    const trimmedName = input.namaDokumen.trim();
    if (trimmedName.length < 3) {
      throw new RepositoryValidationError("Nama dokumen minimal 3 karakter.");
    }

    const docId = buildNextDocumentId(prodi.prodiId, [
      ...state.docs.map((doc) => doc.docId),
      ...state.versionsByDocId.keys(),
      ...state.notesByDocId.keys(),
      ...state.auditLogs.map((log) => log.entitasId),
    ]);
    const nowIso = new Date().toISOString();

    const newDoc: Doc = {
      docId,
      prodiId: prodi.prodiId,
      kriteriaId: kriteria.kriteriaId,
      subkriteriaId: subkriteria.subkriteriaId,
      namaDokumen: trimmedName,
      status: "BELUM_DIUNGGAH",
      versiTerkini: "-",
      currentVersionId: "",
      deskripsi: input.deskripsi?.trim() || `Kebutuhan bukti ${trimmedName}.`,
      diperbaruiPada: "-",
      rowVersion: 1,
    };

    state.docs.push(newDoc);
    state.auditLogs.unshift({
      logId: `LOG-${newDoc.docId}-CREATE-${Date.now()}`,
      waktu: nowIso,
      userId: by.userId,
      aksi: "TAMBAH_DOKUMEN",
      entitas: "Documents",
      entitasId: newDoc.docId,
      sebelum: "BELUM_ADA",
      sesudah: `BELUM_DIUNGGAH (${newDoc.namaDokumen})`,
    });

    return { ...newDoc };
  }

  async getDocument(docId: string): Promise<DocDetail | null> {
    const state = loadSeedState();
    const normalizedId = docId.trim().toUpperCase();
    const doc = state.docs.find((item) => item.docId.toUpperCase() === normalizedId);
    if (!doc) {
      return null;
    }

    const [prodiList, criteriaList, sectionList] = await Promise.all([
      listMasterProdi(),
      listMasterCriteria(true),
      listProdiSections(doc.prodiId, true),
    ]);
    const prodi = prodiList.find(
      (item) => item.prodiId.toUpperCase() === doc.prodiId.toUpperCase(),
    );
    const kriteria = criteriaList.find(
      (item) => item.kriteriaId.toUpperCase() === doc.kriteriaId.toUpperCase(),
    );
    const matchedSection = sectionList.find(
      (item) => item.subkriteriaId.toUpperCase() === doc.subkriteriaId.toUpperCase(),
    );
    const subkriteria: Subkriteria | undefined = matchedSection
      ? {
          subkriteriaId: matchedSection.subkriteriaId,
          kriteriaId: matchedSection.kriteriaId,
          nama: matchedSection.nama,
          urutan: matchedSection.urutan,
        }
      : undefined;

    if (!prodi || !kriteria || !subkriteria) {
      return null;
    }

    const versions = (state.versionsByDocId.get(doc.docId) ?? []).map((v) => ({ ...v }));
    const notes = (state.notesByDocId.get(doc.docId) ?? []).map((n) => ({ ...n }));
    const effectiveVersionId =
      doc.currentVersionId ||
      (versions.length > 0 ? (versions[versions.length - 1]?.versionId ?? "") : "");
    const verifications = effectiveVersionId
      ? await getVotesForVersion(doc.docId, effectiveVersionId)
      : [];

    return {
      doc: { ...doc },
      prodi: { ...prodi },
      kriteria: { ...kriteria },
      subkriteria: { ...subkriteria },
      versions,
      notes,
      verifications,
    };
  }

  createVersion(
    docId: string,
    file: UploadedFile,
    by: UserProfile,
    expectedRowVersion: number,
    replyNote?: string,
  ): Promise<Doc> {
    return withVerificationWrite(docId, () =>
      this.saveUploadedVersion(docId, file, by, expectedRowVersion, replyNote),
    );
  }

  private async saveUploadedVersion(
    docId: string,
    file: UploadedFile,
    by: UserProfile,
    expectedRowVersion: number,
    replyNote?: string,
  ): Promise<Doc> {
    const state = loadSeedState();
    const doc = state.docs.find((item) => item.docId.toUpperCase() === docId.trim().toUpperCase());
    if (!doc) {
      throw new RepositoryValidationError(`Dokumen tidak ditemukan: ${docId}`);
    }
    if (doc.rowVersion !== expectedRowVersion) {
      throw new RepositoryConflictError(doc.docId, expectedRowVersion, doc.rowVersion);
    }

    const transitionCheck = validateUploadTransition(doc.status, by.role);
    if (!transitionCheck.valid || !transitionCheck.nextStatus) {
      throw new RepositoryValidationError(
        transitionCheck.error ?? "Transisi status unggah tidak diizinkan.",
      );
    }

    const fileCheck = validateUploadedFileInput({
      namaBerkas: file.namaBerkas,
      mimeType: file.mimeType,
      ukuranByte: file.ukuranByte,
    });
    if (!fileCheck.valid || !fileCheck.sanitizedFileName || !fileCheck.mimeType) {
      throw new RepositoryValidationError(fileCheck.error ?? "Berkas unggahan tidak valid.");
    }

    const existingVersions = state.versionsByDocId.get(doc.docId) ?? [];
    const nextVersionNumber = existingVersions.length + 1;
    const nextVersionLabel = `v${nextVersionNumber}`;
    const nextVersionId = `${doc.docId}-${nextVersionLabel}`;
    const nowIso = new Date().toISOString();

    const prodi = (await this.listProdi()).find((item) => item.prodiId === doc.prodiId);
    const notifications = await buildUploadNotifications(
      {
        ...doc,
        currentVersionId: nextVersionId,
        versiTerkini: nextVersionLabel,
        rowVersion: doc.rowVersion + 1,
        diperbaruiPada: nowIso,
      },
      prodi?.nama ?? doc.prodiId,
      listDemoModeAccounts(),
    );

    existingVersions.push({
      versionId: nextVersionId,
      docId: doc.docId,
      nomorVersi: nextVersionNumber,
      driveFileId: `mock-drive-${doc.docId.toLowerCase()}-${nextVersionLabel}`,
      namaBerkas: fileCheck.sanitizedFileName,
      mimeType: fileCheck.mimeType,
      ukuranByte: file.ukuranByte,
      diunggahOleh: by.nama,
      diunggahPada: nowIso,
      deskripsi: file.deskripsi.trim() || doc.deskripsi,
      sha256: file.sha256 ?? "0".repeat(64),
    });
    state.versionsByDocId.set(doc.docId, existingVersions);
    if (file.contentBytes && file.contentBytes.byteLength > 0) {
      state.fileBytesByVersionId.set(nextVersionId, new Uint8Array(file.contentBytes));
    }

    if (replyNote && replyNote.trim().length > 0) {
      const notes = state.notesByDocId.get(doc.docId) ?? [];
      notes.push({
        noteId: `NOTE-${doc.docId}-${notes.length + 1}`,
        docId: doc.docId,
        versionId: nextVersionId,
        penulis: by.nama,
        peranPenulis: by.role,
        jenis: "BALASAN_REVISI",
        isi: replyNote.trim(),
        dibuatPada: nowIso,
      });
      state.notesByDocId.set(doc.docId, notes);
    }

    const prevStatus = doc.status;
    doc.status = transitionCheck.nextStatus;
    doc.versiTerkini = nextVersionLabel;
    doc.currentVersionId = nextVersionId;
    if (file.deskripsi.trim().length > 0) {
      doc.deskripsi = file.deskripsi.trim();
    }
    doc.diperbaruiPada = nowIso;
    doc.rowVersion += 1;

    await recordUploadHistory({
      docId: doc.docId,
      prodiId: doc.prodiId,
      kriteriaId: doc.kriteriaId,
      versionId: nextVersionId,
      nomorVersi: nextVersionNumber,
      userId: by.userId,
      userNama: by.nama,
      userRole: by.role,
      namaBerkas: fileCheck.sanitizedFileName,
      ukuranByte: file.ukuranByte,
      mimeType: fileCheck.mimeType,
      driveFileId: `mock-drive-${doc.docId.toLowerCase()}-${nextVersionLabel}`,
      waktu: nowIso,
    });

    state.auditLogs.unshift({
      logId: `LOG-${doc.docId}-V${nextVersionNumber}-${Date.now()}`,
      waktu: nowIso,
      userId: by.userId,
      aksi: "UNGGAH_BERKAS",
      entitas: "Documents",
      entitasId: doc.docId,
      sebelum: prevStatus,
      sesudah: doc.status,
    });

    const existingNotificationIds = new Set(state.notifications.map((item) => item.notifId));
    state.notifications.unshift(
      ...notifications.filter((item) => !existingNotificationIds.has(item.notifId)),
    );

    return { ...doc };
  }

  transition(
    docId: string,
    action: StatusAction,
    by: UserProfile,
    note: string | undefined,
    expectedRowVersion: number,
  ): Promise<Doc> {
    return withVerificationWrite(docId, () =>
      this.saveVerificationDecision(docId, action, by, note, expectedRowVersion),
    );
  }

  private async saveVerificationDecision(
    docId: string,
    action: StatusAction,
    by: UserProfile,
    note: string | undefined,
    expectedRowVersion: number,
  ): Promise<Doc> {
    const state = loadSeedState();
    const doc = state.docs.find((item) => item.docId.toUpperCase() === docId.trim().toUpperCase());
    if (!doc) {
      throw new RepositoryValidationError(`Dokumen tidak ditemukan: ${docId}`);
    }
    if (doc.rowVersion !== expectedRowVersion) {
      throw new RepositoryConflictError(doc.docId, expectedRowVersion, doc.rowVersion);
    }

    const accounts = await listNotificationAccounts(listDemoModeAccounts());
    const nowIso = new Date().toISOString();
    const voteOutcome = await applyTwoSidedVerificationVote({
      doc,
      action,
      by,
      note,
      waktu: nowIso,
    });
    if (!voteOutcome.ok) {
      throw new RepositoryValidationError(voteOutcome.error);
    }

    const { nextStatus, vote } = voteOutcome;
    const prevStatus = doc.status;
    doc.status = nextStatus;
    doc.diperbaruiPada = nowIso;
    doc.rowVersion += 1;
    await recordVoteHistory(doc, vote);

    if (note && note.trim().length > 0) {
      const notes = state.notesByDocId.get(doc.docId) ?? [];
      notes.push({
        noteId: `NOTE-${doc.docId}-${notes.length + 1}`,
        docId: doc.docId,
        versionId: vote.versionId,
        penulis: by.nama,
        peranPenulis: by.role,
        jenis: "VERIFIKASI",
        isi: note.trim(),
        dibuatPada: nowIso,
      });
      state.notesByDocId.set(doc.docId, notes);
    }

    state.auditLogs.unshift({
      logId: `LOG-${doc.docId}-${action}-${Date.now()}`,
      waktu: nowIso,
      userId: by.userId,
      aksi: `${action}_${vote.sisi}`,
      entitas: "Documents",
      entitasId: doc.docId,
      sebelum: prevStatus,
      sesudah: nextStatus,
    });

    state.notifications.unshift(
      ...buildVerificationNotifications({ doc, sisi: vote.sisi, by, note, accounts }),
    );

    return { ...doc };
  }

  resetDocumentVerification(
    docId: string,
    by: UserProfile,
    side?: VerificationSide,
    reason?: string,
  ): Promise<Doc> {
    return withVerificationWrite(docId, () => this.resetVerification(docId, by, side, reason));
  }

  private async resetVerification(
    docId: string,
    by: UserProfile,
    side?: VerificationSide,
    reason?: string,
  ): Promise<Doc> {
    assertAuthorized(by, "DELETE_DOCUMENT_OR_VERIFICATION");
    const noteText = reason?.trim();
    if (!noteText) {
      throw new RepositoryValidationError("Alasan pengaturan ulang verifikasi wajib diisi.");
    }

    const state = loadSeedState();
    const doc = state.docs.find((item) => item.docId.toUpperCase() === docId.trim().toUpperCase());
    if (!doc) {
      throw new RepositoryValidationError(`Dokumen tidak ditemukan: ${docId}`);
    }

    const versions = state.versionsByDocId.get(doc.docId) ?? [];
    const targetVersionId =
      doc.currentVersionId ||
      (versions.length > 0 ? (versions[versions.length - 1]?.versionId ?? "") : "");

    if (!targetVersionId || doc.status === "BELUM_DIUNGGAH") {
      throw new RepositoryValidationError(
        "Dokumen belum memiliki berkas terunggah untuk direset verifikasinya.",
      );
    }

    await clearVotesForVersion(doc.docId, targetVersionId, side);
    const remainingVotes = await getVotesForVersion(doc.docId, targetVersionId);
    const prevStatus = doc.status;
    const nextStatus = computeStatusFromVotes(remainingVotes);
    const nowIso = new Date().toISOString();

    doc.status = nextStatus;
    doc.diperbaruiPada = nowIso;
    doc.rowVersion += 1;

    await recordVerificationHistory({
      docId: doc.docId,
      prodiId: doc.prodiId,
      versionId: targetVersionId,
      sisi: side ?? "SEMUA",
      userId: by.userId,
      userNama: by.nama,
      userRole: by.role,
      keputusan: "RESET_ADMIN",
      catatan: noteText,
      waktu: nowIso,
    });

    state.auditLogs.unshift({
      logId: `LOG-${doc.docId}-RESET_VERIF-${Date.now()}`,
      waktu: nowIso,
      userId: by.userId,
      aksi: "HAPUS_VERIFIKASI",
      entitas: "Verifikasi",
      entitasId: doc.docId,
      sebelum: prevStatus,
      sesudah: nextStatus,
    });

    return { ...doc };
  }

  deleteDocumentOrFile(
    docId: string,
    mode: "file" | "document",
    by: UserProfile,
    reason?: string,
    expectedRowVersion?: number,
  ): Promise<{ deleted: boolean; doc: Doc | null }> {
    return withVerificationWrite(docId, () =>
      this.removeDocumentOrFile(docId, mode, by, reason, expectedRowVersion),
    );
  }

  private async removeDocumentOrFile(
    docId: string,
    mode: "file" | "document",
    by: UserProfile,
    reason?: string,
    expectedRowVersion?: number,
  ): Promise<{ deleted: boolean; doc: Doc | null }> {
    assertAuthorized(by, "DELETE_DOCUMENT_OR_VERIFICATION");

    const state = loadSeedState();
    const docIdx = state.docs.findIndex(
      (item) => item.docId.toUpperCase() === docId.trim().toUpperCase(),
    );
    if (docIdx < 0) {
      throw new RepositoryValidationError(`Dokumen tidak ditemukan: ${docId}`);
    }

    const doc = state.docs[docIdx]!;
    const nowIso = new Date().toISOString();

    if (mode === "document") {
      state.docs.splice(docIdx, 1);
      if (doc.currentVersionId) {
        await clearVotesForVersion(doc.docId, doc.currentVersionId);
      }
      state.auditLogs.unshift({
        logId: `LOG-${doc.docId}-DELETE_DOC-${Date.now()}`,
        waktu: nowIso,
        userId: by.userId,
        aksi: "HAPUS_DOKUMEN",
        entitas: "Documents",
        entitasId: doc.docId,
        sebelum: `${doc.status} (${doc.versiTerkini})`,
        sesudah: reason?.trim() ? `DIHAPUS (${reason.trim()})` : "DIHAPUS",
      });
      return { deleted: true, doc: null };
    }

    if (expectedRowVersion !== undefined && expectedRowVersion !== doc.rowVersion) {
      throw new RepositoryConflictError(doc.docId, expectedRowVersion, doc.rowVersion);
    }
    const versions = state.versionsByDocId.get(doc.docId) ?? [];
    if (versions.length === 0) {
      throw new RepositoryValidationError("Dokumen belum memiliki berkas versi untuk dihapus.");
    }

    const removed = versions.pop()!;
    state.versionsByDocId.set(doc.docId, versions);
    state.fileBytesByVersionId.delete(removed.versionId);
    await clearVotesForVersion(doc.docId, removed.versionId);

    const prevStatus = doc.status;
    const prevVersion = versions[versions.length - 1];
    if (prevVersion) {
      const prevVotes = await getVotesForVersion(doc.docId, prevVersion.versionId);
      doc.status = computeStatusFromVotes(prevVotes);
      doc.versiTerkini = `v${prevVersion.nomorVersi}`;
      doc.currentVersionId = prevVersion.versionId;
      doc.diperbaruiPada = prevVersion.diunggahPada;
    } else {
      doc.status = "BELUM_DIUNGGAH";
      doc.versiTerkini = "-";
      doc.currentVersionId = "";
      doc.diperbaruiPada = "-";
    }
    doc.rowVersion += 1;

    state.auditLogs.unshift({
      logId: `LOG-${doc.docId}-DELETE_FILE-${Date.now()}`,
      waktu: nowIso,
      userId: by.userId,
      aksi: "HAPUS_BERKAS",
      entitas: "Versions",
      entitasId: doc.docId,
      sebelum: `${prevStatus} (${removed.versionId})`,
      sesudah: `${doc.status} (${doc.versiTerkini})`,
    });

    return { deleted: true, doc: { ...doc } };
  }

  async addNote(docId: string, note: NewNote, by: UserProfile): Promise<Note> {
    const state = loadSeedState();
    const doc = state.docs.find((item) => item.docId.toUpperCase() === docId.trim().toUpperCase());
    if (!doc) {
      throw new RepositoryValidationError(`Dokumen tidak ditemukan: ${docId}`);
    }

    const trimmedContent = note.isi.trim();
    if (trimmedContent.length === 0) {
      throw new RepositoryValidationError("Isi catatan tidak boleh kosong.");
    }

    const nowIso = new Date().toISOString();
    const notes = state.notesByDocId.get(doc.docId) ?? [];
    const created: Note = {
      noteId: `NOTE-${doc.docId}-${notes.length + 1}`,
      docId: doc.docId,
      versionId: note.versionId ?? doc.currentVersionId,
      penulis: by.nama,
      peranPenulis: by.role,
      jenis: note.jenis,
      isi: trimmedContent,
      dibuatPada: nowIso,
    };

    notes.push(created);
    state.notesByDocId.set(doc.docId, notes);

    state.auditLogs.unshift({
      logId: `LOG-${doc.docId}-NOTE-${Date.now()}`,
      waktu: nowIso,
      userId: by.userId,
      aksi: "TAMBAH_CATATAN",
      entitas: "Notes",
      entitasId: doc.docId,
      sebelum: doc.status,
      sesudah: `${note.jenis}: ${trimmedContent.slice(0, 60)}`,
    });

    state.notifications.unshift(
      ...buildNoteNotifications({
        doc,
        note: created,
        by,
        accounts: await listNotificationAccounts(listDemoModeAccounts()),
      }),
    );

    return { ...created };
  }

  async stats(scope: { prodiId?: string; kriteriaId?: string }): Promise<Stats> {
    const state = loadSeedState();
    const scopedDocs = filterDocsByScope(state.docs, scope);
    return calculateStats(scopedDocs);
  }

  async listCriteriaStats(prodiId: string): Promise<CriterionStats[]> {
    const state = loadSeedState();
    const criteria = await this.listCriteria(prodiId);
    const prodiDocs = filterDocsByScope(state.docs, { prodiId });
    return calculateCriteriaStats(criteria, prodiDocs);
  }

  async listRecentDocuments(prodiId: string, limit: number = 5): Promise<Doc[]> {
    const state = loadSeedState();
    const prodiDocs = filterDocsByScope(state.docs, { prodiId }).filter(
      (doc) => doc.status !== "BELUM_DIUNGGAH",
    );

    return prodiDocs
      .sort(compareDocsByLatestUpdate)
      .slice(0, limit)
      .map((item) => ({ ...item }));
  }

  async listRecentActivity(_prodiId: string, limit: number = 10): Promise<AuditLogEntry[]> {
    const state = loadSeedState();
    return state.auditLogs.slice(0, limit).map((item) => ({ ...item }));
  }

  async listAuditLogs(limit: number = 50): Promise<AuditLogEntry[]> {
    const state = loadSeedState();
    return state.auditLogs.slice(0, limit).map((item) => ({ ...item }));
  }

  async recordAuditLog(entry: Omit<AuditLogEntry, "logId" | "waktu">): Promise<void> {
    const state = loadSeedState();
    state.auditLogs.unshift({
      logId: `LOG-${entry.entitasId}-${entry.aksi}-${Date.now()}`,
      waktu: new Date().toISOString(),
      ...entry,
    });
  }

  async listNotifications(userId: string): Promise<NotificationItem[]> {
    const state = loadSeedState();
    return state.notifications
      .filter((item) => item.userId === userId)
      .map((item) => ({ ...item }));
  }

  async markNotificationsRead(userId: string): Promise<void> {
    const state = loadSeedState();
    for (const item of state.notifications) {
      if (item.userId === userId) {
        item.dibaca = true;
      }
    }
  }

  async exportBackupData(): Promise<RepositoryBackupData> {
    const state = loadSeedState();
    return structuredClone({
      docs: state.docs,
      versions: [...state.versionsByDocId.values()].flat(),
      notes: [...state.notesByDocId.values()].flat(),
      users: Object.values(DEMO_USERS),
      auditLogs: [...state.auditLogs].reverse(),
      notifications: state.notifications,
    });
  }

  async findUserByEmail(email: string): Promise<UserProfile | null> {
    const normalized = email.trim().toLowerCase();
    const found = Object.values(DEMO_USERS).find((u) => u.email.toLowerCase() === normalized);
    return found ? { ...found } : null;
  }

  async downloadVersionFile(
    docId: string,
    versionNumber?: number,
  ): Promise<{ version: import("@/lib/domain/types").DocVersion; content: Uint8Array } | null> {
    const detail = await this.getDocument(docId);
    if (!detail || detail.versions.length === 0) {
      return null;
    }
    const targetVersion =
      versionNumber !== undefined
        ? detail.versions.find((v) => v.nomorVersi === versionNumber)
        : detail.versions[detail.versions.length - 1];
    if (!targetVersion) {
      return null;
    }
    const state = loadSeedState();
    const storedBytes = state.fileBytesByVersionId.get(targetVersion.versionId);
    if (storedBytes && storedBytes.byteLength > 0) {
      return {
        version: targetVersion,
        content: new Uint8Array(storedBytes),
      };
    }
    const syntheticPdf = Buffer.from(
      `%PDF-1.4\n% SIMDAK FDDBW Pratinjau ${detail.doc.docId} v${targetVersion.nomorVersi} (${targetVersion.namaBerkas})\n`,
      "utf8",
    );
    return {
      version: targetVersion,
      content: new Uint8Array(syntheticPdf),
    };
  }
}
