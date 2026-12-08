"use client";

import {
  Building2,
  CheckCircle2,
  DatabaseBackup,
  Download,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { STICKY_TH_CLASS, StickyTableContainer } from "@/components/ui/StickyTableContainer";
import { ApiClientError, apiFetchJson } from "@/lib/api-client";
import type { Prodi } from "@/lib/domain/types";
import { useTransientStatus } from "@/lib/hooks/useTransientStatus";
import { STRINGS_ID } from "@/lib/strings.id";

export interface AdminSystemPanelProps {
  initialProdiList: readonly Prodi[];
}

interface ProdiFormState {
  mode: "create" | "edit";
  prodiId: string;
  kodeProdi: string;
  nama: string;
  instrumenId: string;
}

export function AdminSystemPanel({ initialProdiList }: AdminSystemPanelProps) {
  const router = useRouter();
  const [prodiList, setProdiList] = useState<Prodi[]>([...initialProdiList]);
  const [updatingProdiId, setUpdatingProdiId] = useState<string | null>(null);
  const [verifyingBackup, setVerifyingBackup] = useState(false);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  const [prodiForm, setProdiForm] = useState<ProdiFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Prodi | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Prodi | null>(null);
  const [prodiError, setProdiError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { message: prodiSuccessBanner, showStatus: showProdiSuccess } = useTransientStatus();

  const formDialogRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deactivateDialogRef = useRef<HTMLDialogElement>(null);
  const formIdPrefix = useId();
  const formTitleId = useId();
  const deleteTitleId = useId();
  const deactivateTitleId = useId();
  const prodiLabels = STRINGS_ID.pengaturanPage.prodiCrud;

  useEffect(() => {
    const dialog = formDialogRef.current;
    if (!dialog) {
      return;
    }
    if (prodiForm && !dialog.open) {
      dialog.showModal();
    } else if (!prodiForm && dialog.open) {
      dialog.close();
    }
  }, [prodiForm]);

  useEffect(() => {
    const dialog = formDialogRef.current;
    if (!dialog) {
      return;
    }
    const onClose = () => {
      dialog.returnValue = "";
      setProdiForm(null);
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

  useEffect(() => {
    const dialog = deactivateDialogRef.current;
    if (!dialog) {
      return;
    }
    if (deactivateTarget && !dialog.open) {
      dialog.showModal();
    } else if (!deactivateTarget && dialog.open) {
      dialog.close();
    }
  }, [deactivateTarget]);

  useEffect(() => {
    const dialog = deactivateDialogRef.current;
    if (!dialog) {
      return;
    }
    const onClose = () => {
      dialog.returnValue = "";
      setDeactivateTarget(null);
    };
    dialog.addEventListener("close", onClose);
    return () => dialog.removeEventListener("close", onClose);
  }, []);

  const handleToggleProdi = async (prodi: Prodi) => {
    setUpdatingProdiId(prodi.prodiId);
    setProdiError(null);
    try {
      const data = await apiFetchJson<{ prodiList?: Prodi[] }>("/api/admin/prodi", {
        method: "POST",
        body: JSON.stringify({
          prodiId: prodi.prodiId,
          aktif: !prodi.aktif,
        }),
        fallbackError: `Gagal ${prodi.aktif ? "menonaktifkan" : "mengaktifkan"} Program Studi.`,
      });
      if (Array.isArray(data.prodiList)) {
        setProdiList(data.prodiList);
      }
      showProdiSuccess(
        `Program Studi ${prodi.nama} berhasil ${prodi.aktif ? "dinonaktifkan" : "diaktifkan"}.`,
      );
      router.refresh();
    } catch (err) {
      setProdiError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat memperbarui status Program Studi.",
      );
    } finally {
      setUpdatingProdiId(null);
    }
  };

  const handleSaveProdi = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!prodiForm || submitting) {
      return;
    }

    if (!prodiForm.prodiId.trim()) {
      setDialogError("ID Program Studi wajib diisi.");
      return;
    }
    if (!prodiForm.kodeProdi.trim()) {
      setDialogError("Kode urut Program Studi wajib diisi.");
      return;
    }
    if (!prodiForm.nama.trim()) {
      setDialogError("Nama lengkap Program Studi wajib diisi.");
      return;
    }
    if (!prodiForm.instrumenId.trim()) {
      setDialogError("ID Instrumen LAM wajib diisi.");
      return;
    }

    setSubmitting(true);
    setDialogError(null);

    try {
      const isCreate = prodiForm.mode === "create";
      const data = await apiFetchJson<{ prodiList?: Prodi[] }>(
        isCreate ? "/api/admin/prodi" : `/api/admin/prodi/${prodiForm.prodiId}`,
        {
          method: isCreate ? "POST" : "PATCH",
          body: JSON.stringify(
            isCreate
              ? {
                  mode: "create",
                  prodiId: prodiForm.prodiId,
                  kodeProdi: prodiForm.kodeProdi,
                  nama: prodiForm.nama,
                  instrumenId: prodiForm.instrumenId,
                }
              : {
                  kodeProdi: prodiForm.kodeProdi,
                  nama: prodiForm.nama,
                  instrumenId: prodiForm.instrumenId,
                },
          ),
          fallbackError: "Gagal menyimpan data Program Studi.",
        },
      );
      if (Array.isArray(data.prodiList)) {
        setProdiList(data.prodiList);
      }
      formDialogRef.current?.close();
      showProdiSuccess(
        isCreate
          ? "Program Studi baru berhasil ditambahkan."
          : "Data Program Studi berhasil diperbarui.",
      );
      router.refresh();
    } catch (err) {
      setDialogError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat menyimpan Program Studi.",
      );
      setSubmitting(false);
    }
  };

  const handleDeleteProdi = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!deleteTarget || submitting) {
      return;
    }
    setSubmitting(true);
    setDialogError(null);

    try {
      const data = await apiFetchJson<{ prodiList?: Prodi[] }>(
        `/api/admin/prodi/${deleteTarget.prodiId}`,
        {
          method: "DELETE",
          fallbackError: "Gagal menghapus Program Studi.",
        },
      );
      const deletedName = deleteTarget.nama;
      if (Array.isArray(data.prodiList)) {
        setProdiList(data.prodiList);
      }
      deleteDialogRef.current?.close();
      showProdiSuccess(`Program Studi ${deletedName} berhasil diproses.`);
      router.refresh();
    } catch (err) {
      setDialogError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat menghapus Program Studi.",
      );
      setSubmitting(false);
    }
  };

  const handleVerifyBackupRoundtrip = async () => {
    setVerifyingBackup(true);
    setBackupMessage(null);
    try {
      const snapshot = await apiFetchJson<unknown>("/api/admin/backup", {
        cache: "no-store",
        fallbackError: "Gagal mengambil snapshot cadangan untuk verifikasi.",
      });
      const verifyData = await apiFetchJson<{
        valid?: boolean;
        computedChecksum?: string;
        message?: string;
      }>("/api/admin/backup", {
        method: "POST",
        body: JSON.stringify({ snapshot }),
        fallbackError: "Verifikasi checksum gagal.",
      });
      if (verifyData.valid) {
        setBackupMessage(
          `${verifyData.message ?? "Cadangan terverifikasi."} (SHA-256: ${verifyData.computedChecksum?.slice(0, 16) ?? ""}...)`,
        );
      } else {
        setBackupMessage("Verifikasi checksum gagal.");
      }
    } catch (err) {
      setBackupMessage(
        err instanceof ApiClientError ? err.message : "Gagal melakukan verifikasi cadangan.",
      );
    } finally {
      setVerifyingBackup(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Panel 1: Konfigurasi Program Studi & Instrumen LAM */}
      <Card data-testid="manage-prodi-card">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Building2 aria-hidden="true" className="h-4 w-4 text-[var(--brand-700)]" />
              <span>{STRINGS_ID.pengaturanPage.prodiManagementHeading}</span>
            </CardTitle>
            <CardDescription>
              {STRINGS_ID.pengaturanPage.prodiManagementDescription}
            </CardDescription>
          </div>
          <button
            type="button"
            data-testid="btn-add-prodi"
            onClick={() => {
              setDialogError(null);
              setProdiForm({
                mode: "create",
                prodiId: "",
                kodeProdi: "",
                nama: "",
                instrumenId: "IAPS-LAM-2024-SIM",
              });
            }}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-900)] px-3.5 py-2 text-xs font-bold text-white shadow-2xs hover:bg-[var(--brand-800)]"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            <span>{prodiLabels.addButton}</span>
          </button>
        </CardHeader>
        <CardContent>
          {prodiError ? (
            <p
              role="alert"
              data-testid="prodi-action-error"
              className="mb-3 rounded-xl bg-[var(--status-revision-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--status-revision-fg)]"
            >
              {prodiError}
            </p>
          ) : null}
          {prodiSuccessBanner ? (
            <div
              role="status"
              aria-live="polite"
              data-testid="prodi-success-banner"
              className="mb-3 flex items-center gap-2 rounded-xl border border-[var(--status-approved-dot)]/35 bg-[var(--status-approved-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--status-approved-fg)]"
            >
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{prodiSuccessBanner}</span>
            </div>
          ) : null}
          <StickyTableContainer className="border-0 sm:border">
            <table
              className="w-full border-collapse text-left text-xs"
              data-testid="manage-prodi-table"
            >
              <caption className="visually-hidden">
                {STRINGS_ID.pengaturanPage.prodiManagementHeading}
              </caption>
              <thead className="hidden sm:table-header-group">
                <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                    {STRINGS_ID.pengaturanPage.colKodeProdi}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                    {STRINGS_ID.pengaturanPage.colProdiName}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                    {STRINGS_ID.pengaturanPage.colInstrumen}
                  </th>
                  <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                    {STRINGS_ID.pengaturanPage.colStatusAktif}
                  </th>
                  <th
                    scope="col"
                    className={`${STICKY_TH_CLASS} px-3 py-2.5 text-right font-semibold`}
                  >
                    {STRINGS_ID.pengaturanPage.colProdiAction}
                  </th>
                </tr>
              </thead>
              <tbody className="block divide-y divide-[var(--border)] sm:table-row-group">
                {prodiList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[var(--text-muted)]">
                      Belum ada data Program Studi yang terdaftar.
                    </td>
                  </tr>
                ) : (
                  prodiList.map((p) => (
                    <tr
                      key={p.prodiId}
                      data-testid={`prodi-row-${p.prodiId}`}
                      className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 py-3.5 sm:table-row sm:py-0"
                    >
                      <td className="px-0 py-0 font-mono font-bold text-[var(--text)] sm:table-cell sm:px-3 sm:py-2.5">
                        <span className="mr-1 font-sans text-[11px] font-medium text-[var(--text-muted)] sm:hidden">
                          {STRINGS_ID.pengaturanPage.colKodeProdi}:
                        </span>
                        {p.kodeProdi}
                      </td>
                      <th
                        scope="row"
                        className="col-span-2 px-0 py-0 font-semibold text-[var(--text)] sm:table-cell sm:px-3 sm:py-2.5"
                      >
                        {p.nama}
                      </th>
                      <td className="col-span-2 px-0 py-0 font-mono text-[var(--text-muted)] sm:table-cell sm:px-3 sm:py-2.5">
                        {p.instrumenId}
                      </td>
                      <td className="px-0 pt-1 sm:table-cell sm:px-3 sm:py-2.5 sm:pt-2.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            p.aktif
                              ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                              : "bg-[var(--status-unuploaded-bg)] text-[var(--status-unuploaded-fg)]"
                          }`}
                        >
                          {p.aktif
                            ? STRINGS_ID.pengaturanPage.prodiActiveBadge
                            : STRINGS_ID.pengaturanPage.prodiInactiveBadge}
                        </span>
                      </td>
                      <td className="px-0 pt-1 text-right sm:table-cell sm:px-3 sm:py-2.5 sm:pt-2.5">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={updatingProdiId === p.prodiId || p.prodiId === "TI"}
                            onClick={() => {
                              if (p.aktif) {
                                setDeactivateTarget(p);
                              } else {
                                void handleToggleProdi(p);
                              }
                            }}
                            data-testid={`toggle-prodi-${p.prodiId}`}
                            className="inline-flex min-h-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--brand-700)] disabled:opacity-50"
                          >
                            {p.aktif
                              ? STRINGS_ID.pengaturanPage.deactivateProdiButton
                              : STRINGS_ID.pengaturanPage.activateProdiButton}
                          </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDialogError(null);
                            setProdiForm({
                              mode: "edit",
                              prodiId: p.prodiId,
                              kodeProdi: p.kodeProdi,
                              nama: p.nama,
                              instrumenId: p.instrumenId,
                            });
                          }}
                          data-testid={`edit-prodi-${p.prodiId}`}
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--brand-700)]"
                        >
                          <Pencil aria-hidden="true" className="h-3 w-3" />
                          <span>{prodiLabels.editButton}</span>
                        </button>
                        {p.prodiId !== "TI" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDialogError(null);
                              setDeleteTarget(p);
                            }}
                            data-testid={`delete-prodi-${p.prodiId}`}
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[var(--status-revision-dot)]/40 bg-[var(--surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--status-revision-fg)] hover:bg-[var(--status-revision-bg)]"
                          >
                            <Trash2 aria-hidden="true" className="h-3 w-3" />
                            <span>{prodiLabels.deleteButton}</span>
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </StickyTableContainer>
        </CardContent>
      </Card>

      {/* Dialog Tambah / Ubah Program Studi */}
      <dialog
        ref={formDialogRef}
        aria-labelledby={formTitleId}
        data-testid="prodi-form-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
        className="mx-auto mt-12 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
      >
        {prodiForm ? (
          <form noValidate onSubmit={(e) => void handleSaveProdi(e)} className="flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
              <h2 id={formTitleId} className="text-sm font-bold text-[var(--text)]">
                {prodiForm.mode === "create"
                  ? prodiLabels.dialogAddTitle
                  : prodiLabels.dialogEditTitle}
              </h2>
              <button
                type="button"
                onClick={() => formDialogRef.current?.close()}
                aria-label={STRINGS_ID.a11y.closeDialog}
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`${formIdPrefix}-prodi-id`} className="mb-1 block font-semibold">
                    {prodiLabels.labelProdiId}
                  </label>
                  <input
                    id={`${formIdPrefix}-prodi-id`}
                    type="text"
                    required
                    disabled={prodiForm.mode === "edit"}
                    data-testid="prodi-form-id"
                    value={prodiForm.prodiId}
                    onChange={(e) =>
                      setProdiForm({ ...prodiForm, prodiId: e.target.value.toUpperCase() })
                    }
                    className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 disabled:opacity-60"
                  />
                </div>
                <div>
                  <label htmlFor={`${formIdPrefix}-kode-prodi`} className="mb-1 block font-semibold">
                    {prodiLabels.labelKodeProdi}
                  </label>
                  <input
                    id={`${formIdPrefix}-kode-prodi`}
                    type="text"
                    required
                    data-testid="prodi-form-kode"
                    value={prodiForm.kodeProdi}
                    onChange={(e) => setProdiForm({ ...prodiForm, kodeProdi: e.target.value })}
                    className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                  />
                </div>
              </div>
              <div>
                <label htmlFor={`${formIdPrefix}-nama`} className="mb-1 block font-semibold">
                  {prodiLabels.labelNama}
                </label>
                <input
                  id={`${formIdPrefix}-nama`}
                  type="text"
                  required
                  data-testid="prodi-form-nama"
                  value={prodiForm.nama}
                  onChange={(e) => setProdiForm({ ...prodiForm, nama: e.target.value })}
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                />
              </div>
              <div>
                <label htmlFor={`${formIdPrefix}-instrumen`} className="mb-1 block font-semibold">
                  {prodiLabels.labelInstrumen}
                </label>
                <input
                  id={`${formIdPrefix}-instrumen`}
                  type="text"
                  required
                  data-testid="prodi-form-instrumen"
                  value={prodiForm.instrumenId}
                  onChange={(e) => setProdiForm({ ...prodiForm, instrumenId: e.target.value })}
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                />
              </div>
              {dialogError ? (
                <p role="alert" className="font-semibold text-[var(--status-revision-fg)]">
                  {dialogError}
                </p>
              ) : null}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)]/50 px-5 py-3">
              <button
                type="button"
                onClick={() => formDialogRef.current?.close()}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold"
              >
                {prodiLabels.cancelButton}
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="prodi-form-submit"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--brand-900)] px-4 text-xs font-bold text-white hover:bg-[var(--brand-800)] disabled:opacity-60"
              >
                {prodiLabels.saveButton}
              </button>
            </div>
          </form>
        ) : null}
      </dialog>

      {/* Dialog Konfirmasi Hapus Prodi */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby={deleteTitleId}
        data-testid="prodi-delete-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
        className="mx-auto mt-16 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
      >
        {deleteTarget ? (
          <form onSubmit={(e) => void handleDeleteProdi(e)} className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <h2 id={deleteTitleId} className="text-sm font-bold text-[var(--text)]">
                {prodiLabels.confirmDeleteTitle} — {deleteTarget.nama}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {prodiLabels.confirmDeleteDesc}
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
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold"
              >
                {prodiLabels.cancelButton}
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="prodi-delete-confirm-submit"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--status-revision-dot)] px-4 text-xs font-bold text-white"
              >
                {prodiLabels.confirmDeleteSubmit}
              </button>
            </div>
          </form>
        ) : null}
      </dialog>

      {/* Dialog Konfirmasi Nonaktifkan Prodi */}
      <dialog
        ref={deactivateDialogRef}
        aria-labelledby={deactivateTitleId}
        data-testid="prodi-deactivate-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
        className="mx-auto mt-16 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
      >
        {deactivateTarget ? (
          <div className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <h2 id={deactivateTitleId} className="text-sm font-bold text-[var(--text)]">
                Konfirmasi Nonaktifkan Program Studi — {deactivateTarget.nama}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                Program Studi yang dinonaktifkan sementara tidak tampil dalam pilihan aktif hingga
                Anda mengaktifkannya kembali. Riwayat dokumen tetap tersimpan aman.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-4">
              <button
                type="button"
                onClick={() => deactivateDialogRef.current?.close()}
                className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-semibold"
              >
                {prodiLabels.cancelButton}
              </button>
              <button
                type="button"
                disabled={updatingProdiId === deactivateTarget.prodiId}
                data-testid="prodi-deactivate-confirm-submit"
                onClick={() => {
                  const target = deactivateTarget;
                  deactivateDialogRef.current?.close();
                  void handleToggleProdi(target);
                }}
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--status-revision-dot)] px-4 text-xs font-bold text-white"
              >
                Ya, Nonaktifkan
              </button>
            </div>
          </div>
        ) : null}
      </dialog>

      {/* Panel 2: Cadangan & Pemulihan Spreadsheet (10 Tab) */}
      <Card data-testid="backup-recovery-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DatabaseBackup aria-hidden="true" className="h-4 w-4 text-[var(--brand-700)]" />
            <span>{STRINGS_ID.pengaturanPage.backupHeading}</span>
          </CardTitle>
          <CardDescription>{STRINGS_ID.pengaturanPage.backupDescription}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/api/admin/backup?download=1"
              download
              data-testid="download-backup-btn"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--brand-900)] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-[var(--brand-800)]"
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              <span>{STRINGS_ID.pengaturanPage.downloadBackupButton}</span>
            </a>

            <button
              type="button"
              disabled={verifyingBackup}
              onClick={() => void handleVerifyBackupRoundtrip()}
              data-testid="verify-backup-btn"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--brand-700)] disabled:opacity-60"
            >
              <ShieldCheck aria-hidden="true" className="h-4 w-4 text-[var(--brand-700)]" />
              <span>{STRINGS_ID.pengaturanPage.verifyBackupButton}</span>
            </button>
          </div>

          <div aria-live="polite">
            {backupMessage ? (
              <div
                data-testid="backup-verify-status"
                className="flex items-center gap-2 rounded-xl border border-[var(--status-approved-dot)]/40 bg-[var(--status-approved-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--status-approved-fg)]"
              >
                <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>{backupMessage}</span>
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 text-xs">
            <p className="font-bold text-[var(--text)]">
              {STRINGS_ID.pengaturanPage.recoveryProcedureTitle}
            </p>
            <ol className="mt-1.5 space-y-1 text-[var(--text-muted)]">
              <li>{STRINGS_ID.pengaturanPage.recoveryStep1}</li>
              <li>{STRINGS_ID.pengaturanPage.recoveryStep2}</li>
              <li>{STRINGS_ID.pengaturanPage.recoveryStep3}</li>
            </ol>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
