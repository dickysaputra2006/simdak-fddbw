import type { RowDataPacket } from "mysql2/promise";
import { MOCK_KRITERIA_LIST, MOCK_SUBKRITERIA_LIST } from "@/lib/repository/mock/criteria-catalog";
import { getMysqlPool, isMysqlConfigured } from "@/lib/db/mysql";
import {
  DEFAULT_ACTIVE_PRODI_ID,
  DEFAULT_INSTRUMEN,
  INITIAL_PRODI_LIST,
} from "@/features/master-data/prodi-catalog";
import type {
  CriteriaIconName,
  Kriteria,
  Prodi,
  ProdiSectionConfig,
  Subkriteria,
} from "@/lib/domain/types";

const VALID_CRITERIA_ICONS: readonly CriteriaIconName[] = [
  "target",
  "network",
  "users",
  "user-check",
  "database",
  "book-open",
  "flask-conical",
  "hand-heart",
  "trophy",
];

function normalizeCriteriaIcon(raw: string | undefined): CriteriaIconName {
  const candidate = raw?.trim() as CriteriaIconName | undefined;
  return candidate && VALID_CRITERIA_ICONS.includes(candidate) ? candidate : "book-open";
}

export interface ManagedCriterion extends Kriteria {
  aktif: boolean;
}

export interface ManagedProdi extends Prodi {
  urutan: number;
}

export interface CreateProdiInput {
  prodiId: string;
  kodeProdi: string;
  nama: string;
  instrumenId?: string;
  aktif?: boolean;
}

export interface UpdateProdiMasterInput {
  kodeProdi?: string;
  nama?: string;
  urutan?: number;
  instrumenId?: string;
  aktif?: boolean;
}

export interface CreateCriterionInput {
  kriteriaId: string;
  nama: string;
  urutan?: number;
  ikon?: string;
}

export interface UpdateCriterionInput {
  nama?: string;
  urutan?: number;
  ikon?: string;
  aktif?: boolean;
}

export interface CreateProdiSectionInput {
  prodiId: string;
  kriteriaId: string;
  subkriteriaId: string;
  nama: string;
  urutan?: number;
}

export interface UpdateProdiSectionInput {
  nama?: string;
  urutan?: number;
  aktif?: boolean;
}

interface ProdiDbRow extends RowDataPacket {
  prodi_id: string;
  kode_prodi: string;
  nama: string;
  urutan: number;
  aktif: number | boolean;
  instrumen_id: string;
}

interface KriteriaDbRow extends RowDataPacket {
  kriteria_id: string;
  instrumen_id: string;
  nama: string;
  urutan: number;
  ikon: string;
  aktif: number | boolean;
}

interface BagianDbRow extends RowDataPacket {
  bagian_id: string;
  prodi_id: string;
  kriteria_id: string;
  subkriteria_id: string;
  nama: string;
  urutan: number;
  aktif: number | boolean;
}

interface MockMasterState {
  prodiList: ManagedProdi[];
  criteriaList: ManagedCriterion[];
  sections: ProdiSectionConfig[];
}

const globalForMaster = globalThis as unknown as {
  __simdakMockMasterState?: MockMasterState;
};

function buildInitialSectionsForProdi(prodiId: string): ProdiSectionConfig[] {
  return MOCK_SUBKRITERIA_LIST.map((sub) => ({
    bagianId: `${prodiId.toUpperCase()}::${sub.subkriteriaId.toUpperCase()}`,
    prodiId: prodiId.toUpperCase(),
    kriteriaId: sub.kriteriaId.toUpperCase(),
    subkriteriaId: sub.subkriteriaId.toUpperCase(),
    nama: sub.nama,
    urutan: sub.urutan,
    aktif: true,
  }));
}

function getMockMasterState(): MockMasterState {
  if (!globalForMaster.__simdakMockMasterState) {
    const prodiList: ManagedProdi[] = INITIAL_PRODI_LIST.map((p, idx) => ({
      ...p,
      urutan: idx + 1,
    }));
    const criteriaList: ManagedCriterion[] = MOCK_KRITERIA_LIST.map((k) => ({
      ...k,
      aktif: true,
    }));
    const sections: ProdiSectionConfig[] = [];
    for (const prodi of prodiList) {
      sections.push(...buildInitialSectionsForProdi(prodi.prodiId));
    }

    globalForMaster.__simdakMockMasterState = {
      prodiList,
      criteriaList,
      sections,
    };
  }
  return globalForMaster.__simdakMockMasterState;
}

export function resetMockMasterStore(): void {
  globalForMaster.__simdakMockMasterState = undefined;
}

export class MasterValidationError extends Error {
  readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = "MasterValidationError";
  }
}

export async function listMasterProdi(): Promise<ManagedProdi[]> {
  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      const [rows] = await pool.query<ProdiDbRow[]>(
        `SELECT prodi_id, kode_prodi, nama, urutan, aktif, instrumen_id
         FROM prodi
         ORDER BY urutan ASC, kode_prodi ASC`,
      );
      if (rows.length > 0) {
        return rows.map((r) => ({
          prodiId: r.prodi_id,
          kodeProdi: r.kode_prodi,
          nama: r.nama,
          urutan: Number(r.urutan) || 1,
          aktif: Boolean(r.aktif),
          instrumenId: r.instrumen_id,
        }));
      }
    }
  }

  return getMockMasterState()
    .prodiList.slice()
    .sort((a, b) => a.urutan - b.urutan || a.kodeProdi.localeCompare(b.kodeProdi))
    .map((p) => ({ ...p }));
}

export async function createMasterProdi(input: CreateProdiInput): Promise<ManagedProdi> {
  const prodiId = input.prodiId.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,24}$/.test(prodiId)) {
    throw new MasterValidationError(
      "ID Program Studi hanya boleh berisi huruf kapital, angka, tanda hubung (-), atau garis bawah (_) (2–24 karakter).",
    );
  }
  const kodeProdi = input.kodeProdi.trim();
  if (!/^[A-Za-z0-9]{1,8}$/.test(kodeProdi)) {
    throw new MasterValidationError("Kode angka Prodi wajib diisi (1–8 karakter alfanumerik).");
  }
  const nama = input.nama.trim();
  if (nama.length < 3) {
    throw new MasterValidationError("Nama Program Studi minimal 3 karakter.");
  }

  const instrumenId = input.instrumenId?.trim() || DEFAULT_INSTRUMEN.instrumenId;
  const aktif = input.aktif !== false;
  const nowIso = new Date().toISOString();

  const existing = await listMasterProdi();
  if (existing.some((p) => p.prodiId.toUpperCase() === prodiId)) {
    throw new MasterValidationError(`ID Program Studi "${prodiId}" sudah terdaftar.`);
  }
  const nextUrutan = existing.length > 0 ? Math.max(...existing.map((p) => p.urutan)) + 1 : 1;

  const created: ManagedProdi = {
    prodiId,
    kodeProdi,
    nama,
    urutan: nextUrutan,
    aktif,
    instrumenId,
  };

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(
        `INSERT INTO prodi (prodi_id, kode_prodi, nama, urutan, aktif, instrumen_id, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          created.prodiId,
          created.kodeProdi,
          created.nama,
          created.urutan,
          created.aktif ? 1 : 0,
          created.instrumenId,
          nowIso,
        ],
      );

      for (const sec of buildInitialSectionsForProdi(created.prodiId)) {
        await pool.execute(
          `INSERT IGNORE INTO prodi_bagian
             (bagian_id, prodi_id, kriteria_id, subkriteria_id, nama, urutan, aktif, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
          [
            sec.bagianId,
            sec.prodiId,
            sec.kriteriaId,
            sec.subkriteriaId,
            sec.nama,
            sec.urutan,
            nowIso,
          ],
        );
      }
      return created;
    }
  }

  const state = getMockMasterState();
  state.prodiList.push(created);
  state.sections.push(...buildInitialSectionsForProdi(created.prodiId));
  return { ...created };
}

export async function updateMasterProdi(
  prodiId: string,
  patch: UpdateProdiMasterInput,
): Promise<{ before: ManagedProdi; after: ManagedProdi }> {
  const normalizedId = prodiId.trim().toUpperCase();
  const existing = await listMasterProdi();
  const target = existing.find((p) => p.prodiId.toUpperCase() === normalizedId);
  if (!target) {
    throw new MasterValidationError(`Program Studi tidak ditemukan: ${prodiId}`);
  }

  const nextNama = patch.nama !== undefined ? patch.nama.trim() : target.nama;
  if (nextNama.length < 3) {
    throw new MasterValidationError("Nama Program Studi minimal 3 karakter.");
  }
  const nextKode = patch.kodeProdi !== undefined ? patch.kodeProdi.trim() : target.kodeProdi;
  if (!nextKode) {
    throw new MasterValidationError("Kode Prodi tidak boleh kosong.");
  }

  const updated: ManagedProdi = {
    ...target,
    kodeProdi: nextKode,
    nama: nextNama,
    urutan: patch.urutan !== undefined ? patch.urutan : target.urutan,
    instrumenId:
      patch.instrumenId !== undefined && patch.instrumenId.trim().length > 0
        ? patch.instrumenId.trim()
        : target.instrumenId,
    aktif: patch.aktif !== undefined ? patch.aktif : target.aktif,
  };

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(
        `UPDATE prodi
         SET kode_prodi = ?, nama = ?, urutan = ?, aktif = ?, instrumen_id = ?, updated_at = ?
         WHERE UPPER(prodi_id) = ?`,
        [
          updated.kodeProdi,
          updated.nama,
          updated.urutan,
          updated.aktif ? 1 : 0,
          updated.instrumenId,
          new Date().toISOString(),
          normalizedId,
        ],
      );
      return { before: target, after: updated };
    }
  }

  const state = getMockMasterState();
  const idx = state.prodiList.findIndex((p) => p.prodiId.toUpperCase() === normalizedId);
  if (idx >= 0) {
    state.prodiList[idx] = { ...updated };
  }
  return { before: target, after: updated };
}

export async function deleteMasterProdi(
  prodiId: string,
  hasDocuments: boolean,
): Promise<{ softDeleted: boolean; prodi: ManagedProdi }> {
  const normalizedId = prodiId.trim().toUpperCase();
  if (normalizedId === DEFAULT_ACTIVE_PRODI_ID) {
    throw new MasterValidationError(
      "Program Studi Teknologi Informasi (TI) merupakan prodi utama sehingga tidak dapat dihapus.",
    );
  }

  const existing = await listMasterProdi();
  const target = existing.find((p) => p.prodiId.toUpperCase() === normalizedId);
  if (!target) {
    throw new MasterValidationError(`Program Studi tidak ditemukan: ${prodiId}`);
  }

  if (hasDocuments) {
    const { after } = await updateMasterProdi(normalizedId, { aktif: false });
    return { softDeleted: true, prodi: after };
  }

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(`DELETE FROM prodi_bagian WHERE UPPER(prodi_id) = ?`, [normalizedId]);
      await pool.execute(`DELETE FROM prodi WHERE UPPER(prodi_id) = ?`, [normalizedId]);
      return { softDeleted: false, prodi: target };
    }
  }

  const state = getMockMasterState();
  state.prodiList = state.prodiList.filter((p) => p.prodiId.toUpperCase() !== normalizedId);
  state.sections = state.sections.filter((s) => s.prodiId.toUpperCase() !== normalizedId);
  return { softDeleted: false, prodi: target };
}

export async function listMasterCriteria(includeInactive = false): Promise<ManagedCriterion[]> {
  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      const [rows] = await pool.query<KriteriaDbRow[]>(
        `SELECT kriteria_id, instrumen_id, nama, urutan, ikon, aktif
         FROM kriteria
         ${includeInactive ? "" : "WHERE aktif = 1"}
         ORDER BY urutan ASC, kriteria_id ASC`,
      );
      if (rows.length > 0 || includeInactive) {
        return rows.map((r) => ({
          kriteriaId: r.kriteria_id,
          instrumenId: r.instrumen_id,
          nama: r.nama,
          urutan: Number(r.urutan) || 1,
          ikon: normalizeCriteriaIcon(r.ikon),
          aktif: Boolean(r.aktif),
        }));
      }
    }
  }

  const items = getMockMasterState().criteriaList.filter((k) => includeInactive || k.aktif);
  return items
    .slice()
    .sort((a, b) => a.urutan - b.urutan || a.kriteriaId.localeCompare(b.kriteriaId))
    .map((k) => ({ ...k }));
}

export async function createMasterCriterion(
  input: CreateCriterionInput,
): Promise<ManagedCriterion> {
  const kriteriaId = input.kriteriaId.trim().toUpperCase();
  if (!/^K[0-9A-Z_-]{1,15}$/.test(kriteriaId)) {
    throw new MasterValidationError(
      "Kode Kriteria wajib diawali 'K' dan berisi huruf kapital/angka (misal: K10).",
    );
  }
  const nama = input.nama.trim();
  if (nama.length < 3) {
    throw new MasterValidationError("Nama Kriteria minimal 3 karakter.");
  }

  const all = await listMasterCriteria(true);
  const existing = all.find((k) => k.kriteriaId.toUpperCase() === kriteriaId);
  if (existing && existing.aktif) {
    throw new MasterValidationError(`Kriteria "${kriteriaId}" sudah ada.`);
  }

  const urutan =
    input.urutan && input.urutan > 0
      ? input.urutan
      : all.length > 0
        ? Math.max(...all.map((k) => k.urutan)) + 1
        : 1;
  const ikon = normalizeCriteriaIcon(input.ikon);
  const nowIso = new Date().toISOString();

  const criterion: ManagedCriterion = {
    kriteriaId,
    instrumenId: DEFAULT_INSTRUMEN.instrumenId,
    nama,
    urutan,
    ikon,
    aktif: true,
  };

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(
        `INSERT INTO kriteria (kriteria_id, instrumen_id, nama, urutan, ikon, aktif, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?)
         ON DUPLICATE KEY UPDATE
           nama = VALUES(nama),
           urutan = VALUES(urutan),
           ikon = VALUES(ikon),
           aktif = 1,
           updated_at = VALUES(updated_at)`,
        [
          criterion.kriteriaId,
          criterion.instrumenId,
          criterion.nama,
          criterion.urutan,
          criterion.ikon,
          nowIso,
        ],
      );
      return criterion;
    }
  }

  const state = getMockMasterState();
  const idx = state.criteriaList.findIndex((k) => k.kriteriaId.toUpperCase() === kriteriaId);
  if (idx >= 0) {
    state.criteriaList[idx] = { ...criterion };
  } else {
    state.criteriaList.push(criterion);
  }
  return { ...criterion };
}

export async function updateMasterCriterion(
  kriteriaId: string,
  patch: UpdateCriterionInput,
): Promise<{ before: ManagedCriterion; after: ManagedCriterion }> {
  const normalizedId = kriteriaId.trim().toUpperCase();
  const all = await listMasterCriteria(true);
  const target = all.find((k) => k.kriteriaId.toUpperCase() === normalizedId);
  if (!target) {
    throw new MasterValidationError(`Kriteria tidak ditemukan: ${kriteriaId}`);
  }

  const nextNama = patch.nama !== undefined ? patch.nama.trim() : target.nama;
  if (nextNama.length < 3) {
    throw new MasterValidationError("Nama Kriteria minimal 3 karakter.");
  }

  const updated: ManagedCriterion = {
    ...target,
    nama: nextNama,
    urutan: patch.urutan !== undefined && patch.urutan > 0 ? patch.urutan : target.urutan,
    ikon:
      patch.ikon !== undefined && patch.ikon.trim()
        ? normalizeCriteriaIcon(patch.ikon)
        : target.ikon,
    aktif: patch.aktif !== undefined ? patch.aktif : target.aktif,
  };

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(
        `UPDATE kriteria
         SET nama = ?, urutan = ?, ikon = ?, aktif = ?, updated_at = ?
         WHERE UPPER(kriteria_id) = ?`,
        [
          updated.nama,
          updated.urutan,
          updated.ikon,
          updated.aktif ? 1 : 0,
          new Date().toISOString(),
          normalizedId,
        ],
      );
      return { before: target, after: updated };
    }
  }

  const state = getMockMasterState();
  const idx = state.criteriaList.findIndex((k) => k.kriteriaId.toUpperCase() === normalizedId);
  if (idx >= 0) {
    state.criteriaList[idx] = { ...updated };
  }
  return { before: target, after: updated };
}

export async function deleteMasterCriterion(
  kriteriaId: string,
  hasDocuments: boolean,
): Promise<{ softDeleted: boolean; criterion: ManagedCriterion }> {
  const normalizedId = kriteriaId.trim().toUpperCase();
  const all = await listMasterCriteria(true);
  const target = all.find((k) => k.kriteriaId.toUpperCase() === normalizedId);
  if (!target) {
    throw new MasterValidationError(`Kriteria tidak ditemukan: ${kriteriaId}`);
  }

  if (hasDocuments) {
    const { after } = await updateMasterCriterion(normalizedId, { aktif: false });
    return { softDeleted: true, criterion: after };
  }

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(`DELETE FROM prodi_bagian WHERE UPPER(kriteria_id) = ?`, [normalizedId]);
      await pool.execute(`DELETE FROM kriteria WHERE UPPER(kriteria_id) = ?`, [normalizedId]);
      return { softDeleted: false, criterion: target };
    }
  }

  const state = getMockMasterState();
  state.criteriaList = state.criteriaList.filter(
    (k) => k.kriteriaId.toUpperCase() !== normalizedId,
  );
  state.sections = state.sections.filter((s) => s.kriteriaId.toUpperCase() !== normalizedId);
  return { softDeleted: false, criterion: target };
}

/**
 * Mengambil daftar bagian/subkriteria aktif (atau semua) milik sebuah Program Studi.
 */
export async function listProdiSections(
  prodiId: string,
  includeInactive = false,
  kriteriaId?: string,
): Promise<ProdiSectionConfig[]> {
  const normalizedProdi = prodiId.trim().toUpperCase();
  const normalizedKriteria = kriteriaId?.trim().toUpperCase();

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      const conditions = ["UPPER(prodi_id) = ?"];
      const params: Array<string | number> = [normalizedProdi];
      if (!includeInactive) {
        conditions.push("aktif = 1");
      }
      if (normalizedKriteria) {
        conditions.push("UPPER(kriteria_id) = ?");
        params.push(normalizedKriteria);
      }

      const [rows] = await pool.query<BagianDbRow[]>(
        `SELECT bagian_id, prodi_id, kriteria_id, subkriteria_id, nama, urutan, aktif
         FROM prodi_bagian
         WHERE ${conditions.join(" AND ")}
         ORDER BY kriteria_id ASC, urutan ASC, subkriteria_id ASC`,
        params,
      );
      return rows.map((r) => ({
        bagianId: r.bagian_id,
        prodiId: r.prodi_id,
        kriteriaId: r.kriteria_id,
        subkriteriaId: r.subkriteria_id,
        nama: r.nama,
        urutan: Number(r.urutan) || 1,
        aktif: Boolean(r.aktif),
      }));
    }
  }

  return getMockMasterState()
    .sections.filter((s) => {
      if (s.prodiId.toUpperCase() !== normalizedProdi) {
        return false;
      }
      if (!includeInactive && !s.aktif) {
        return false;
      }
      if (normalizedKriteria && s.kriteriaId.toUpperCase() !== normalizedKriteria) {
        return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => a.kriteriaId.localeCompare(b.kriteriaId) || a.urutan - b.urutan)
    .map((s) => ({ ...s }));
}

export async function listActiveSubcriteriaForScope(
  kriteriaId?: string,
  prodiId?: string,
): Promise<Subkriteria[]> {
  if (prodiId && prodiId.trim().length > 0) {
    const sections = await listProdiSections(prodiId, false, kriteriaId);
    return sections.map((s) => ({
      subkriteriaId: s.subkriteriaId,
      kriteriaId: s.kriteriaId,
      nama: s.nama,
      urutan: s.urutan,
    }));
  }

  const normalizedKriteria = kriteriaId?.trim().toUpperCase();
  const filtered = normalizedKriteria
    ? MOCK_SUBKRITERIA_LIST.filter((s) => s.kriteriaId.toUpperCase() === normalizedKriteria)
    : MOCK_SUBKRITERIA_LIST;

  return filtered.map((s) => ({ ...s }));
}

export async function createProdiSection(
  input: CreateProdiSectionInput,
): Promise<ProdiSectionConfig> {
  const prodiId = input.prodiId.trim().toUpperCase();
  const kriteriaId = input.kriteriaId.trim().toUpperCase();
  const subkriteriaId = input.subkriteriaId.trim().toUpperCase();
  const nama = input.nama.trim();

  if (!prodiId || !kriteriaId || !subkriteriaId) {
    throw new MasterValidationError("Program Studi, Kriteria, dan Kode Bagian wajib diisi.");
  }
  if (!/^[A-Z0-9._-]{2,32}$/.test(subkriteriaId)) {
    throw new MasterValidationError(
      "Kode Bagian hanya boleh berisi huruf kapital, angka, titik, atau tanda hubung (misal: K1.1).",
    );
  }
  if (nama.length < 2) {
    throw new MasterValidationError("Nama Bagian minimal 2 karakter.");
  }

  const allProdi = await listMasterProdi();
  if (!allProdi.some((p) => p.prodiId.toUpperCase() === prodiId)) {
    throw new MasterValidationError(`Program Studi tidak ditemukan: ${prodiId}`);
  }
  const allCriteria = await listMasterCriteria(true);
  if (!allCriteria.some((k) => k.kriteriaId.toUpperCase() === kriteriaId)) {
    throw new MasterValidationError(`Kriteria tidak ditemukan: ${kriteriaId}`);
  }

  const existingAll = await listProdiSections(prodiId, true);
  const sameCrit = existingAll.filter((s) => s.kriteriaId.toUpperCase() === kriteriaId);
  const existingTarget = existingAll.find((s) => s.subkriteriaId.toUpperCase() === subkriteriaId);
  if (existingTarget && existingTarget.aktif) {
    throw new MasterValidationError(
      `Bagian "${subkriteriaId}" sudah aktif pada Program Studi ${prodiId}.`,
    );
  }

  const bagianId = `${prodiId}::${subkriteriaId}`;
  const urutan =
    input.urutan && input.urutan > 0
      ? input.urutan
      : sameCrit.length > 0
        ? Math.max(...sameCrit.map((s) => s.urutan)) + 1
        : 1;
  const nowIso = new Date().toISOString();

  const saved: ProdiSectionConfig = {
    bagianId,
    prodiId,
    kriteriaId,
    subkriteriaId,
    nama,
    urutan,
    aktif: true,
  };

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      await pool.execute(
        `INSERT INTO prodi_bagian
           (bagian_id, prodi_id, kriteria_id, subkriteria_id, nama, urutan, aktif, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)
         ON DUPLICATE KEY UPDATE
           kriteria_id = VALUES(kriteria_id),
           nama = VALUES(nama),
           urutan = VALUES(urutan),
           aktif = 1,
           updated_at = VALUES(updated_at)`,
        [
          saved.bagianId,
          saved.prodiId,
          saved.kriteriaId,
          saved.subkriteriaId,
          saved.nama,
          saved.urutan,
          nowIso,
        ],
      );
      return saved;
    }
  }

  const state = getMockMasterState();
  const idx = state.sections.findIndex((s) => s.bagianId.toUpperCase() === bagianId);
  if (idx >= 0) {
    state.sections[idx] = { ...saved };
  } else {
    state.sections.push(saved);
  }
  return { ...saved };
}

export async function updateProdiSection(
  bagianId: string,
  patch: UpdateProdiSectionInput,
): Promise<{ before: ProdiSectionConfig; after: ProdiSectionConfig }> {
  const decodedId = decodeURIComponent(bagianId).trim().toUpperCase();

  if (isMysqlConfigured()) {
    const pool = getMysqlPool();
    if (pool) {
      const [rows] = await pool.query<BagianDbRow[]>(
        `SELECT bagian_id, prodi_id, kriteria_id, subkriteria_id, nama, urutan, aktif
         FROM prodi_bagian
         WHERE UPPER(bagian_id) = ?
         LIMIT 1`,
        [decodedId],
      );
      const row = rows[0];
      if (!row) {
        throw new MasterValidationError(`Bagian Prodi tidak ditemukan: ${bagianId}`);
      }
      const before: ProdiSectionConfig = {
        bagianId: row.bagian_id,
        prodiId: row.prodi_id,
        kriteriaId: row.kriteria_id,
        subkriteriaId: row.subkriteria_id,
        nama: row.nama,
        urutan: Number(row.urutan) || 1,
        aktif: Boolean(row.aktif),
      };
      const nextNama = patch.nama !== undefined ? patch.nama.trim() : before.nama;
      if (nextNama.length < 2) {
        throw new MasterValidationError("Nama Bagian minimal 2 karakter.");
      }
      const after: ProdiSectionConfig = {
        ...before,
        nama: nextNama,
        urutan: patch.urutan !== undefined && patch.urutan > 0 ? patch.urutan : before.urutan,
        aktif: patch.aktif !== undefined ? patch.aktif : before.aktif,
      };
      await pool.execute(
        `UPDATE prodi_bagian
         SET nama = ?, urutan = ?, aktif = ?, updated_at = ?
         WHERE UPPER(bagian_id) = ?`,
        [after.nama, after.urutan, after.aktif ? 1 : 0, new Date().toISOString(), decodedId],
      );
      return { before, after };
    }
  }

  const state = getMockMasterState();
  const idx = state.sections.findIndex((s) => s.bagianId.toUpperCase() === decodedId);
  if (idx < 0) {
    throw new MasterValidationError(`Bagian Prodi tidak ditemukan: ${bagianId}`);
  }
  const before = state.sections[idx]!;
  const nextNama = patch.nama !== undefined ? patch.nama.trim() : before.nama;
  if (nextNama.length < 2) {
    throw new MasterValidationError("Nama Bagian minimal 2 karakter.");
  }
  const after: ProdiSectionConfig = {
    ...before,
    nama: nextNama,
    urutan: patch.urutan !== undefined && patch.urutan > 0 ? patch.urutan : before.urutan,
    aktif: patch.aktif !== undefined ? patch.aktif : before.aktif,
  };
  state.sections[idx] = after;
  return { before: { ...before }, after: { ...after } };
}

export async function deleteProdiSection(
  bagianId: string,
): Promise<{ before: ProdiSectionConfig; after: ProdiSectionConfig }> {
  // Soft delete (aktif = false) agar dapat ditambahkan/diaktifkan kembali dan tidak memutus riwayat dokumen.
  return updateProdiSection(bagianId, { aktif: false });
}
