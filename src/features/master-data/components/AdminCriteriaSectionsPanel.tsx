"use client";

import { FolderTree, Layers, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { STICKY_TH_CLASS, StickyTableContainer } from "@/components/ui/StickyTableContainer";
import type { ManagedCriterion } from "@/features/master-data/master-store";
import { ApiClientError, apiFetchJson } from "@/lib/api-client";
import type { Prodi, ProdiSectionConfig } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

export interface AdminCriteriaSectionsPanelProps {
  initialCriteria: readonly ManagedCriterion[];
  prodiList: readonly Prodi[];
  initialSectionsProdiId: string;
  initialSections: readonly ProdiSectionConfig[];
}

interface CriterionFormState {
  mode: "create" | "edit";
  kriteriaId: string;
  nama: string;
  urutan: number;
}

interface SectionFormState {
  mode: "create" | "edit";
  bagianId?: string;
  prodiId: string;
  kriteriaId: string;
  subkriteriaId: string;
  nama: string;
  urutan: number;
}

type ConfirmDeleteTarget =
  { kind: "criterion"; item: ManagedCriterion } | { kind: "section"; item: ProdiSectionConfig };

export function AdminCriteriaSectionsPanel({
  initialCriteria,
  prodiList,
  initialSectionsProdiId,
  initialSections,
}: AdminCriteriaSectionsPanelProps) {
  const router = useRouter();
  const labels = STRINGS_ID.pengaturanPage.criteriaSectionsPanel;

  const [activeTab, setActiveTab] = useState<"criteria" | "sections">("criteria");
  const [criteria, setCriteria] = useState<ManagedCriterion[]>([...initialCriteria]);
  const [selectedProdiId, setSelectedProdiId] = useState(initialSectionsProdiId);
  const [sections, setSections] = useState<ProdiSectionConfig[]>([...initialSections]);
  const [loadingSections, setLoadingSections] = useState(false);

  const [critForm, setCritForm] = useState<CriterionFormState | null>(null);
  const [secForm, setSecForm] = useState<SectionFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ConfirmDeleteTarget | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const critDialogRef = useRef<HTMLDialogElement>(null);
  const secDialogRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const formIdPrefix = useId();
  const critTitleId = useId();
  const secTitleId = useId();
  const deleteTitleId = useId();

  useEffect(() => {
    const dialog = critDialogRef.current;
    if (!dialog) {
      return;
    }
    if (critForm && !dialog.open) {
      dialog.showModal();
    } else if (!critForm && dialog.open) {
      dialog.close();
    }
  }, [critForm]);

  useEffect(() => {
    const dialog = critDialogRef.current;
    if (!dialog) {
      return;
    }
    const onClose = () => {
      dialog.returnValue = "";
      setCritForm(null);
      setDialogError(null);
      setSubmitting(false);
    };
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  useEffect(() => {
    const dialog = secDialogRef.current;
    if (!dialog) {
      return;
    }
    if (secForm && !dialog.open) {
      dialog.showModal();
    } else if (!secForm && dialog.open) {
      dialog.close();
    }
  }, [secForm]);

  useEffect(() => {
    const dialog = secDialogRef.current;
    if (!dialog) {
      return;
    }
    const onClose = () => {
      dialog.returnValue = "";
      setSecForm(null);
      setDialogError(null);
      setSubmitting(false);
    };
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) {
      return;
    }
    if (deleteTarget && !dialog.open) {
      dialog.showModal();
    } else if (!deleteTarget && dialog.open) {
      dialog.close();
    }
  }, [deleteTarget]);

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) {
      return;
    }
    const onClose = () => {
      dialog.returnValue = "";
      setDeleteTarget(null);
      setDialogError(null);
      setSubmitting(false);
    };
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  const fetchSectionsForProdi = async (prodiId: string) => {
    setLoadingSections(true);
    setPanelError(null);
    try {
      const data = await apiFetchJson<{ sections?: ProdiSectionConfig[] }>(
        `/api/admin/prodi-sections?prodiId=${encodeURIComponent(prodiId)}&includeInactive=1`,
        {
          cache: "no-store",
          fallbackError: "Gagal memuat daftar bagian Program Studi.",
        },
      );
      if (Array.isArray(data.sections)) {
        setSections(data.sections);
      }
    } catch (err) {
      setPanelError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat memuat bagian Program Studi.",
      );
    } finally {
      setLoadingSections(false);
    }
  };

  const handleProdiChange = (nextProdiId: string) => {
    setSelectedProdiId(nextProdiId);
    void fetchSectionsForProdi(nextProdiId);
  };

  const handleSaveCriterion = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!critForm || submitting) {
      return;
    }

    if (!critForm.kriteriaId.trim()) {
      setDialogError("Kode kriteria wajib diisi.");
      return;
    }
    if (!critForm.nama.trim()) {
      setDialogError("Nama kriteria wajib diisi.");
      return;
    }
    if (!Number.isFinite(critForm.urutan) || critForm.urutan < 1) {
      setDialogError("Urutan tampil kriteria minimal bernilai 1.");
      return;
    }

    setSubmitting(true);
    setDialogError(null);

    try {
      const isCreate = critForm.mode === "create";
      const data = await apiFetchJson<{ criteria?: ManagedCriterion[] }>(
        isCreate ? "/api/admin/criteria" : `/api/admin/criteria/${critForm.kriteriaId}`,
        {
          method: isCreate ? "POST" : "PATCH",
          body: JSON.stringify(
            isCreate
              ? {
                  kriteriaId: critForm.kriteriaId,
                  nama: critForm.nama,
                  urutan: critForm.urutan,
                }
              : {
                  nama: critForm.nama,
                  urutan: critForm.urutan,
                },
          ),
          fallbackError: "Gagal menyimpan kriteria.",
        },
      );
      if (Array.isArray(data.criteria)) {
        setCriteria(data.criteria);
      }
      setFeedback(
        isCreate
          ? `Kriteria ${critForm.kriteriaId} berhasil ditambahkan.`
          : `Kriteria ${critForm.kriteriaId} berhasil diperbarui.`,
      );
      critDialogRef.current?.close();
      router.refresh();
    } catch (err) {
      setDialogError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat menyimpan kriteria.",
      );
      setSubmitting(false);
    }
  };

  const handleSaveSection = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!secForm || submitting) {
      return;
    }

    if (!secForm.subkriteriaId.trim()) {
      setDialogError("Kode bagian wajib diisi.");
      return;
    }
    if (!secForm.nama.trim()) {
      setDialogError("Nama bagian dokumen wajib diisi.");
      return;
    }
    if (!Number.isFinite(secForm.urutan) || secForm.urutan < 1) {
      setDialogError("Urutan tampil bagian minimal bernilai 1.");
      return;
    }

    setSubmitting(true);
    setDialogError(null);

    try {
      const isCreate = secForm.mode === "create";
      const data = await apiFetchJson<{ sections?: ProdiSectionConfig[] }>(
        isCreate
          ? "/api/admin/prodi-sections"
          : `/api/admin/prodi-sections/${encodeURIComponent(secForm.bagianId ?? "")}`,
        {
          method: isCreate ? "POST" : "PATCH",
          body: JSON.stringify(
            isCreate
              ? {
                  prodiId: secForm.prodiId,
                  kriteriaId: secForm.kriteriaId,
                  subkriteriaId: secForm.subkriteriaId,
                  nama: secForm.nama,
                  urutan: secForm.urutan,
                }
              : {
                  nama: secForm.nama,
                  urutan: secForm.urutan,
                },
          ),
          fallbackError: "Gagal menyimpan bagian Program Studi.",
        },
      );
      if (Array.isArray(data.sections)) {
        setSections(data.sections);
      }
      setFeedback(`Bagian ${secForm.subkriteriaId} untuk ${secForm.prodiId} berhasil disimpan.`);
      secDialogRef.current?.close();
      router.refresh();
    } catch (err) {
      setDialogError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat menyimpan bagian Program Studi.",
      );
      setSubmitting(false);
    }
  };

  const handleRestoreCriterion = async (item: ManagedCriterion) => {
    setPanelError(null);
    try {
      const data = await apiFetchJson<{ criteria?: ManagedCriterion[] }>(
        `/api/admin/criteria/${item.kriteriaId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ aktif: true }),
          fallbackError: `Gagal mengaktifkan kembali kriteria ${item.kriteriaId}.`,
        },
      );
      if (Array.isArray(data.criteria)) {
        setCriteria(data.criteria);
      }
      setFeedback(`Kriteria ${item.kriteriaId} diaktifkan kembali.`);
      router.refresh();
    } catch (err) {
      setPanelError(
        err instanceof ApiClientError
          ? err.message
          : `Terjadi kendala jaringan saat mengaktifkan kembali kriteria ${item.kriteriaId}.`,
      );
    }
  };

  const handleRestoreSection = async (item: ProdiSectionConfig) => {
    setPanelError(null);
    try {
      const data = await apiFetchJson<{ sections?: ProdiSectionConfig[] }>(
        `/api/admin/prodi-sections/${encodeURIComponent(item.bagianId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ aktif: true }),
          fallbackError: `Gagal mengaktifkan kembali bagian ${item.subkriteriaId}.`,
        },
      );
      if (Array.isArray(data.sections)) {
        setSections(data.sections);
      }
      setFeedback(`Bagian ${item.subkriteriaId} pada ${item.prodiId} diaktifkan kembali.`);
      router.refresh();
    } catch (err) {
      setPanelError(
        err instanceof ApiClientError
          ? err.message
          : `Terjadi kendala jaringan saat mengaktifkan kembali bagian ${item.subkriteriaId}.`,
      );
    }
  };

  const handleConfirmDelete = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!deleteTarget || submitting) {
      return;
    }
    setSubmitting(true);
    setDialogError(null);

    try {
      if (deleteTarget.kind === "criterion") {
        const data = await apiFetchJson<{ criteria?: ManagedCriterion[] }>(
          `/api/admin/criteria/${deleteTarget.item.kriteriaId}`,
          {
            method: "DELETE",
            fallbackError: "Gagal menghapus kriteria.",
          },
        );
        if (Array.isArray(data.criteria)) {
          setCriteria(data.criteria);
        }
        setFeedback(`Kriteria ${deleteTarget.item.kriteriaId} diperbarui.`);
      } else {
        const data = await apiFetchJson<{ sections?: ProdiSectionConfig[] }>(
          `/api/admin/prodi-sections/${encodeURIComponent(deleteTarget.item.bagianId)}`,
          {
            method: "DELETE",
            fallbackError: "Gagal menghapus bagian Program Studi.",
          },
        );
        if (Array.isArray(data.sections)) {
          setSections(data.sections);
        }
        setFeedback(
          `Bagian ${deleteTarget.item.subkriteriaId} dinonaktifkan dari ${deleteTarget.item.prodiId}.`,
        );
      }
      deleteDialogRef.current?.close();
      router.refresh();
    } catch (err) {
      setDialogError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat memproses penghapusan.",
      );
      setSubmitting(false);
    }
  };

  return (
    <Card data-testid="manage-criteria-sections-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FolderTree aria-hidden="true" className="h-4 w-4 text-[var(--brand-700)]" />
          <span>{labels.heading}</span>
        </CardTitle>
        <CardDescription>{labels.description}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label={labels.heading} className="flex items-center gap-2">
            <button
              id={`${formIdPrefix}-tab-criteria`}
              type="button"
              role="tab"
              aria-selected={activeTab === "criteria"}
              aria-controls={`${formIdPrefix}-panel-criteria`}
              data-testid="tab-manage-criteria"
              onClick={() => setActiveTab("criteria")}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold ${
                activeTab === "criteria"
                  ? "bg-[var(--brand-900)] text-white"
                  : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
              }`}
            >
              <Layers aria-hidden="true" className="h-3.5 w-3.5" />
              <span>
                {labels.tabCriteria} ({criteria.length})
              </span>
            </button>
            <button
              id={`${formIdPrefix}-tab-sections`}
              type="button"
              role="tab"
              aria-selected={activeTab === "sections"}
              aria-controls={`${formIdPrefix}-panel-sections`}
              data-testid="tab-manage-sections"
              onClick={() => setActiveTab("sections")}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold ${
                activeTab === "sections"
                  ? "bg-[var(--brand-900)] text-white"
                  : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
              }`}
            >
              <FolderTree aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{labels.tabSections}</span>
            </button>
          </div>

          {activeTab === "criteria" ? (
            <button
              type="button"
              data-testid="btn-add-criterion"
              onClick={() => {
                setDialogError(null);
                setCritForm({
                  mode: "create",
                  kriteriaId: "",
                  nama: "",
                  urutan: criteria.length + 1,
                });
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--brand-900)] px-3.5 text-xs font-bold text-white hover:bg-[var(--brand-800)]"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>{labels.addCriterionBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              data-testid="btn-add-section"
              onClick={() => {
                setDialogError(null);
                setSecForm({
                  mode: "create",
                  prodiId: selectedProdiId,
                  kriteriaId: criteria[0]?.kriteriaId ?? "K1",
                  subkriteriaId: "",
                  nama: "",
                  urutan: 1,
                });
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--brand-900)] px-3.5 text-xs font-bold text-white hover:bg-[var(--brand-800)]"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>{labels.addSectionBtn}</span>
            </button>
          )}
        </div>

        {panelError ? (
          <p
            role="alert"
            data-testid="criteria-sections-error"
            className="rounded-xl bg-[var(--status-revision-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--status-revision-fg)]"
          >
            {panelError}
          </p>
        ) : null}

        {feedback ? (
          <p
            role="status"
            data-testid="criteria-sections-feedback"
            className="rounded-xl bg-[var(--status-approved-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--status-approved-fg)]"
          >
            {feedback}
          </p>
        ) : null}

        {activeTab === "criteria" ? (
          <div
            role="tabpanel"
            id={`${formIdPrefix}-panel-criteria`}
            aria-labelledby={`${formIdPrefix}-tab-criteria`}
          >
            <StickyTableContainer>
            <table
              className="w-full border-collapse text-left text-xs"
              data-testid="criteria-crud-table"
            >
              <thead>
                <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                    {labels.colCritId}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                    {labels.colCritName}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                    {labels.colCritOrder}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                    {labels.colStatus}
                  </th>
                  <th
                    scope="col"
                    className={`${STICKY_TH_CLASS} px-3 py-2 text-right font-semibold`}
                  >
                    {labels.colAction}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {criteria.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[var(--text-muted)]">
                      Belum ada kriteria akreditasi yang terdaftar.
                    </td>
                  </tr>
                ) : (
                  criteria.map((c) => (
                  <tr key={c.kriteriaId} data-testid={`criterion-row-${c.kriteriaId}`}>
                    <th scope="row" className="px-3 py-2 font-mono font-bold text-[var(--text)]">
                      {c.kriteriaId}
                    </th>
                    <td className="px-3 py-2 font-semibold text-[var(--text)]">{c.nama}</td>
                    <td className="px-3 py-2 tabular-nums text-[var(--text-muted)]">{c.urutan}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          c.aktif
                            ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                            : "bg-[var(--status-unuploaded-bg)] text-[var(--status-unuploaded-fg)]"
                        }`}
                      >
                        {c.aktif ? labels.activeBadge : labels.inactiveBadge}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDialogError(null);
                            setCritForm({
                              mode: "edit",
                              kriteriaId: c.kriteriaId,
                              nama: c.nama,
                              urutan: c.urutan,
                            });
                          }}
                          data-testid={`btn-edit-criterion-${c.kriteriaId}`}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 text-[11px] font-semibold"
                        >
                          <Pencil aria-hidden="true" className="h-3 w-3" />
                          <span>{labels.editBtn}</span>
                        </button>
                        {c.aktif ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDialogError(null);
                              setDeleteTarget({ kind: "criterion", item: c });
                            }}
                            data-testid={`btn-delete-criterion-${c.kriteriaId}`}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--status-revision-dot)]/40 bg-[var(--surface)] px-2.5 text-[11px] font-semibold text-[var(--status-revision-fg)]"
                          >
                            <Trash2 aria-hidden="true" className="h-3 w-3" />
                            <span>{labels.deleteBtn}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleRestoreCriterion(c)}
                            data-testid={`btn-restore-criterion-${c.kriteriaId}`}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--brand-700)] px-2.5 text-[11px] font-semibold text-[var(--brand-700)]"
                          >
                            <RotateCcw aria-hidden="true" className="h-3 w-3" />
                            <span>{labels.restoreBtn}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </StickyTableContainer>
          </div>
        ) : (
          <div
            role="tabpanel"
            id={`${formIdPrefix}-panel-sections`}
            aria-labelledby={`${formIdPrefix}-tab-sections`}
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor={`${formIdPrefix}-section-prodi`}
                className="text-xs font-semibold text-[var(--text)]"
              >
                {labels.selectProdiLabel}:
              </label>
              <select
                id={`${formIdPrefix}-section-prodi`}
                data-testid="section-prodi-select"
                value={selectedProdiId}
                onChange={(e) => handleProdiChange(e.target.value)}
                className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text)]"
              >
                {prodiList.map((p) => (
                  <option key={p.prodiId} value={p.prodiId}>
                    {p.nama}
                  </option>
                ))}
              </select>
            </div>

            <StickyTableContainer>
              <table
                className="w-full border-collapse text-left text-xs"
                data-testid="prodi-sections-table"
              >
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                      {labels.colSectionCode}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                      {labels.colSectionCrit}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                      {labels.colSectionName}
                    </th>
                    <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2 font-semibold`}>
                      {labels.colStatus}
                    </th>
                    <th
                      scope="col"
                      className={`${STICKY_TH_CLASS} px-3 py-2 text-right font-semibold`}
                    >
                      {labels.colAction}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {loadingSections ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-4 text-center text-[var(--text-muted)]">
                        Memuat bagian Program Studi...
                      </td>
                    </tr>
                  ) : sections.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-[var(--text-muted)]">
                        Belum ada bagian dokumen untuk Program Studi ini.
                      </td>
                    </tr>
                  ) : (
                    sections.map((s) => (
                      <tr key={s.bagianId} data-testid={`section-row-${s.subkriteriaId}`}>
                        <th
                          scope="row"
                          className="px-3 py-2 font-mono font-bold text-[var(--text)]"
                        >
                          {s.subkriteriaId}
                        </th>
                        <td className="px-3 py-2 font-mono text-[var(--text-muted)]">
                          {s.kriteriaId}
                        </td>
                        <td className="px-3 py-2 font-semibold text-[var(--text)]">{s.nama}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              s.aktif
                                ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                                : "bg-[var(--status-unuploaded-bg)] text-[var(--status-unuploaded-fg)]"
                            }`}
                          >
                            {s.aktif ? labels.activeBadge : labels.inactiveBadge}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setDialogError(null);
                                setSecForm({
                                  mode: "edit",
                                  bagianId: s.bagianId,
                                  prodiId: s.prodiId,
                                  kriteriaId: s.kriteriaId,
                                  subkriteriaId: s.subkriteriaId,
                                  nama: s.nama,
                                  urutan: s.urutan,
                                });
                              }}
                              data-testid={`btn-edit-section-${s.subkriteriaId}`}
                              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 text-[11px] font-semibold"
                            >
                              <Pencil aria-hidden="true" className="h-3 w-3" />
                              <span>{labels.editBtn}</span>
                            </button>
                            {s.aktif ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setDialogError(null);
                                  setDeleteTarget({ kind: "section", item: s });
                                }}
                                data-testid={`btn-delete-section-${s.subkriteriaId}`}
                                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--status-revision-dot)]/40 bg-[var(--surface)] px-2.5 text-[11px] font-semibold text-[var(--status-revision-fg)]"
                              >
                                <Trash2 aria-hidden="true" className="h-3 w-3" />
                                <span>{labels.deleteBtn}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleRestoreSection(s)}
                                data-testid={`btn-restore-section-${s.subkriteriaId}`}
                                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--brand-700)] px-2.5 text-[11px] font-semibold text-[var(--brand-700)]"
                              >
                                <RotateCcw aria-hidden="true" className="h-3 w-3" />
                                <span>{labels.restoreBtn}</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </StickyTableContainer>
          </div>
        )}
      </CardContent>

      {/* Dialog Kriteria */}
      <dialog
        ref={critDialogRef}
        aria-labelledby={critTitleId}
        data-testid="criterion-form-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
        className="mx-auto mt-12 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
      >
        {critForm ? (
          <form noValidate onSubmit={(e) => void handleSaveCriterion(e)} className="flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
              <h2 id={critTitleId} className="text-sm font-bold">
                {critForm.mode === "create"
                  ? labels.critDialogAddTitle
                  : labels.critDialogEditTitle}
              </h2>
              <button
                type="button"
                onClick={() => critDialogRef.current?.close()}
                aria-label={STRINGS_ID.a11y.closeDialog}
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[var(--text-muted)]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <div>
                <label htmlFor={`${formIdPrefix}-crit-id`} className="mb-1 block font-semibold">
                  {labels.labelCritId}
                </label>
                <input
                  id={`${formIdPrefix}-crit-id`}
                  type="text"
                  required
                  disabled={critForm.mode === "edit"}
                  data-testid="criterion-form-id"
                  value={critForm.kriteriaId}
                  onChange={(e) =>
                    setCritForm({ ...critForm, kriteriaId: e.target.value.toUpperCase() })
                  }
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor={`${formIdPrefix}-crit-name`} className="mb-1 block font-semibold">
                  {labels.labelCritName}
                </label>
                <input
                  id={`${formIdPrefix}-crit-name`}
                  type="text"
                  required
                  data-testid="criterion-form-nama"
                  value={critForm.nama}
                  onChange={(e) => setCritForm({ ...critForm, nama: e.target.value })}
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                />
              </div>
              <div>
                <label htmlFor={`${formIdPrefix}-crit-order`} className="mb-1 block font-semibold">
                  {labels.labelCritOrder}
                </label>
                <input
                  id={`${formIdPrefix}-crit-order`}
                  type="number"
                  min={1}
                  required
                  data-testid="criterion-form-urutan"
                  value={critForm.urutan}
                  onChange={(e) =>
                    setCritForm({
                      ...critForm,
                      urutan: Number.parseInt(e.target.value || "1", 10) || 1,
                    })
                  }
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                />
              </div>
              {dialogError ? (
                <p role="alert" className="font-semibold text-[var(--status-revision-fg)]">
                  {dialogError}
                </p>
              ) : null}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
              <button
                type="button"
                onClick={() => critDialogRef.current?.close()}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border)] px-4 text-xs font-semibold"
              >
                {labels.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="criterion-form-submit"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--brand-900)] px-4 text-xs font-bold text-white"
              >
                {labels.saveBtn}
              </button>
            </div>
          </form>
        ) : null}
      </dialog>

      {/* Dialog Bagian Prodi */}
      <dialog
        ref={secDialogRef}
        aria-labelledby={secTitleId}
        data-testid="section-form-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
        className="mx-auto mt-12 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
      >
        {secForm ? (
          <form noValidate onSubmit={(e) => void handleSaveSection(e)} className="flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
              <h2 id={secTitleId} className="text-sm font-bold">
                {secForm.mode === "create" ? labels.secDialogAddTitle : labels.secDialogEditTitle}
              </h2>
              <button
                type="button"
                onClick={() => secDialogRef.current?.close()}
                aria-label={STRINGS_ID.a11y.closeDialog}
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[var(--text-muted)]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <div>
                <label htmlFor={`${formIdPrefix}-sec-crit`} className="mb-1 block font-semibold">
                  {labels.labelSecCrit}
                </label>
                <select
                  id={`${formIdPrefix}-sec-crit`}
                  disabled={secForm.mode === "edit"}
                  data-testid="section-form-kriteria"
                  value={secForm.kriteriaId}
                  onChange={(e) => setSecForm({ ...secForm, kriteriaId: e.target.value })}
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 disabled:opacity-60"
                >
                  {criteria.map((c) => (
                    <option key={c.kriteriaId} value={c.kriteriaId}>
                      {c.kriteriaId} — {c.nama}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`${formIdPrefix}-sec-code`} className="mb-1 block font-semibold">
                  {labels.labelSecCode}
                </label>
                <input
                  id={`${formIdPrefix}-sec-code`}
                  type="text"
                  required
                  disabled={secForm.mode === "edit"}
                  data-testid="section-form-subkriteria"
                  value={secForm.subkriteriaId}
                  onChange={(e) =>
                    setSecForm({ ...secForm, subkriteriaId: e.target.value.toUpperCase() })
                  }
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor={`${formIdPrefix}-sec-name`} className="mb-1 block font-semibold">
                  {labels.labelSecName}
                </label>
                <input
                  id={`${formIdPrefix}-sec-name`}
                  type="text"
                  required
                  data-testid="section-form-nama"
                  value={secForm.nama}
                  onChange={(e) => setSecForm({ ...secForm, nama: e.target.value })}
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                />
              </div>
              <div>
                <label htmlFor={`${formIdPrefix}-sec-order`} className="mb-1 block font-semibold">
                  {labels.labelSecOrder}
                </label>
                <input
                  id={`${formIdPrefix}-sec-order`}
                  type="number"
                  min={1}
                  required
                  data-testid="section-form-urutan"
                  value={secForm.urutan}
                  onChange={(e) =>
                    setSecForm({
                      ...secForm,
                      urutan: Number.parseInt(e.target.value || "1", 10) || 1,
                    })
                  }
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                />
              </div>
              {dialogError ? (
                <p role="alert" className="font-semibold text-[var(--status-revision-fg)]">
                  {dialogError}
                </p>
              ) : null}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
              <button
                type="button"
                onClick={() => secDialogRef.current?.close()}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border)] px-4 text-xs font-semibold"
              >
                {labels.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="section-form-submit"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--brand-900)] px-4 text-xs font-bold text-white"
              >
                {labels.saveBtn}
              </button>
            </div>
          </form>
        ) : null}
      </dialog>

      {/* Dialog Konfirmasi Hapus */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby={deleteTitleId}
        data-testid="master-delete-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
        className="mx-auto mt-16 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
      >
        {deleteTarget ? (
          <form onSubmit={(e) => void handleConfirmDelete(e)} className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <h2 id={deleteTitleId} className="text-sm font-bold">
                {labels.confirmDeleteTitle} —{" "}
                {deleteTarget.kind === "criterion"
                  ? deleteTarget.item.kriteriaId
                  : deleteTarget.item.subkriteriaId}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {deleteTarget.kind === "criterion"
                  ? labels.confirmDeleteCritDesc
                  : labels.confirmDeleteSecDesc}
              </p>
            </div>
            {dialogError ? (
              <p
                role="alert"
                className="px-5 pt-3 text-xs font-semibold text-[var(--status-revision-fg)]"
              >
                {dialogError}
              </p>
            ) : null}
            <div className="flex items-center justify-end gap-2 px-5 py-4">
              <button
                type="button"
                onClick={() => deleteDialogRef.current?.close()}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border)] px-4 text-xs font-semibold"
              >
                {labels.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="master-delete-confirm-submit"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--status-revision-dot)] px-4 text-xs font-bold text-white"
              >
                {labels.confirmDeleteSubmit}
              </button>
            </div>
          </form>
        ) : null}
      </dialog>
    </Card>
  );
}
