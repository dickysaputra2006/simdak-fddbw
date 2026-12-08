"use client";

import { Pencil, Plus, Search, Trash2, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { STICKY_TH_CLASS, StickyTableContainer } from "@/components/ui/StickyTableContainer";
import { ApiClientError, apiFetchJson } from "@/lib/api-client";
import { ROLES, type Prodi, type Role, type UserProfile } from "@/lib/domain/types";
import { STRINGS_ID } from "@/lib/strings.id";

export interface AdminUsersPanelProps {
  initialUsers: readonly UserProfile[];
  prodiList: readonly Prodi[];
  currentUserId: string;
}

interface UserFormState {
  mode: "create" | "edit";
  userId?: string;
  nama: string;
  username: string;
  email: string;
  role: Role;
  prodiId: string;
  password: string;
  aktif: boolean;
}

export function AdminUsersPanel({ initialUsers, prodiList, currentUserId }: AdminUsersPanelProps) {
  const router = useRouter();
  const [users, setUsers] = useState<UserProfile[]>([...initialUsers]);
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [formState, setFormState] = useState<UserFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const formDialogRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const formTitleId = useId();
  const deleteTitleId = useId();
  const formIdPrefix = useId();

  const labels = STRINGS_ID.pengaturanPage.userManagement;
  const prodiNameMap = useMemo(
    () => new Map(prodiList.map((p) => [p.prodiId, p.nama])),
    [prodiList],
  );

  useEffect(() => {
    const dialog = formDialogRef.current;
    if (!dialog) {
      return;
    }
    if (formState && !dialog.open) {
      dialog.showModal();
    } else if (!formState && dialog.open) {
      dialog.close();
    }
  }, [formState]);

  useEffect(() => {
    const dialog = formDialogRef.current;
    if (!dialog) {
      return;
    }
    const onClose = () => {
      dialog.returnValue = "";
      setFormState(null);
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

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        u.nama.toLowerCase().includes(q) ||
        (u.username ?? "").toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, searchQuery]);

  const openCreateDialog = () => {
    setDialogError(null);
    setFormState({
      mode: "create",
      nama: "",
      username: "",
      email: "",
      role: "OPERATOR_PRODI",
      prodiId: prodiList[0]?.prodiId ?? "TI",
      password: "",
      aktif: true,
    });
  };

  const openEditDialog = (u: UserProfile) => {
    setDialogError(null);
    setFormState({
      mode: "edit",
      userId: u.userId,
      nama: u.nama,
      username: u.username ?? "",
      email: u.email,
      role: u.role,
      prodiId: u.prodiId ?? prodiList[0]?.prodiId ?? "TI",
      password: "",
      aktif: u.aktif,
    });
  };

  const handleSubmitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!formState || submitting) {
      return;
    }

    if (!formState.nama.trim()) {
      setDialogError("Nama lengkap pengguna wajib diisi.");
      return;
    }
    if (!formState.username.trim()) {
      setDialogError("Username pengguna wajib diisi.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formState.email.trim())) {
      setDialogError("Masukkan alamat email yang valid.");
      return;
    }
    if (formState.mode === "create" && formState.password.trim().length < 8) {
      setDialogError("Kata sandi awal wajib diisi minimal 8 karakter.");
      return;
    }

    setSubmitting(true);
    setDialogError(null);

    try {
      const payload = {
        nama: formState.nama,
        username: formState.username,
        email: formState.email,
        role: formState.role,
        prodiId: formState.role === "OPERATOR_PRODI" ? formState.prodiId : null,
        aktif: formState.aktif,
        ...(formState.password.trim() ? { password: formState.password } : {}),
      };

      const isCreate = formState.mode === "create";
      const data = await apiFetchJson<{ users?: UserProfile[] }>(
        isCreate ? "/api/admin/users" : `/api/admin/users/${formState.userId}`,
        {
          method: isCreate ? "POST" : "PATCH",
          body: JSON.stringify(payload),
          fallbackError: "Gagal menyimpan data akun.",
        },
      );
      if (Array.isArray(data.users)) {
        setUsers(data.users);
      }
      setFeedback({
        ok: true,
        text: isCreate ? "Akun baru berhasil dibuat." : "Data akun berhasil diperbarui.",
      });
      formDialogRef.current?.close();
      router.refresh();
    } catch (err) {
      setDialogError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat menyimpan akun.",
      );
      setSubmitting(false);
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
      const data = await apiFetchJson<{ users?: UserProfile[] }>(
        `/api/admin/users/${deleteTarget.userId}`,
        {
          method: "DELETE",
          fallbackError: "Gagal menghapus akun.",
        },
      );
      if (Array.isArray(data.users)) {
        setUsers(data.users);
      }
      setFeedback({ ok: true, text: `Akun ${deleteTarget.nama} telah dihapus.` });
      deleteDialogRef.current?.close();
      router.refresh();
    } catch (err) {
      setDialogError(
        err instanceof ApiClientError
          ? err.message
          : "Terjadi kendala jaringan saat menghapus akun.",
      );
      setSubmitting(false);
    }
  };

  return (
    <Card data-testid="manage-users-card">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Users aria-hidden="true" className="h-4 w-4 text-[var(--brand-700)]" />
            <span>{STRINGS_ID.pengaturanPage.roleMatrixHeading}</span>
          </CardTitle>
          <CardDescription>{labels.description}</CardDescription>
        </div>
        <button
          type="button"
          data-testid="btn-add-user"
          onClick={openCreateDialog}
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-900)] px-3.5 py-2 text-xs font-bold text-white shadow-2xs hover:bg-[var(--brand-800)]"
        >
          <Plus aria-hidden="true" className="h-4 w-4" />
          <span>{labels.addButton}</span>
        </button>
      </CardHeader>

      <CardContent className="space-y-3">
        {feedback ? (
          <p
            role="status"
            data-testid="user-management-feedback"
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
              feedback.ok
                ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                : "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
            }`}
          >
            {feedback.text}
          </p>
        ) : null}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              type="search"
              aria-label={labels.searchPlaceholder}
              placeholder={labels.searchPlaceholder}
              data-testid="user-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pr-3 pl-8 text-xs text-[var(--text)]"
            />
          </div>
          <select
            aria-label={labels.filterRoleAll}
            data-testid="user-role-filter"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="min-h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs text-[var(--text)]"
          >
            <option value="ALL">{labels.filterRoleAll}</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {STRINGS_ID.roles[role]}
              </option>
            ))}
          </select>
        </div>

        <StickyTableContainer>
          <table
            className="w-full border-collapse text-left text-xs"
            data-testid="manage-users-table"
          >
            <caption className="visually-hidden">
              {STRINGS_ID.pengaturanPage.roleMatrixHeading}
            </caption>
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--text-muted)]">
                <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                  {STRINGS_ID.pengaturanPage.colUser}
                </th>
                <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                  {labels.labelUsername}
                </th>
                <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                  {labels.labelEmail}
                </th>
                <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                  {labels.labelRole}
                </th>
                <th scope="col" className={`${STICKY_TH_CLASS} px-3 py-2.5 font-semibold`}>
                  {STRINGS_ID.rekapPage.prodiSelectLabel}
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
            <tbody className="divide-y divide-[var(--border)]">
              {filteredUsers.length === 0 ? (
                <tr data-testid="users-empty-row">
                  <td colSpan={7} className="px-3 py-6 text-center text-[var(--text-muted)]">
                    Belum ada akun pengguna yang sesuai dengan filter atau pencarian Anda.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.userId === currentUserId;
                  return (
                    <tr key={u.userId} data-testid={`user-account-row-${u.userId}`}>
                      <th scope="row" className="px-3 py-2.5 font-semibold text-[var(--text)]">
                        {u.nama}
                      </th>
                      <td className="px-3 py-2.5 font-mono text-[var(--text-muted)]">
                        {u.username ?? "-"}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--text-muted)]">{u.email}</td>
                      <td className="px-3 py-2.5 font-semibold text-[var(--brand-700)]">
                        {STRINGS_ID.roles[u.role]}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--text)]">
                        {u.prodiId ? (prodiNameMap.get(u.prodiId) ?? u.prodiId) : "Lintas Prodi"}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            u.aktif
                              ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                              : "bg-[var(--status-unuploaded-bg)] text-[var(--status-unuploaded-fg)]"
                          }`}
                        >
                          {u.aktif ? labels.statusActive : labels.statusInactive}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditDialog(u)}
                            data-testid={`btn-edit-user-${u.userId}`}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 text-[11px] font-semibold text-[var(--text)] hover:border-[var(--brand-700)]"
                          >
                            <Pencil aria-hidden="true" className="h-3 w-3" />
                            <span>{labels.editButton}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => {
                              setDialogError(null);
                              setDeleteTarget(u);
                            }}
                            data-testid={`btn-delete-user-${u.userId}`}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--status-revision-dot)]/40 bg-[var(--surface)] px-2.5 text-[11px] font-semibold text-[var(--status-revision-fg)] hover:bg-[var(--status-revision-bg)] disabled:opacity-40"
                          >
                            <Trash2 aria-hidden="true" className="h-3 w-3" />
                            <span>{labels.deleteButton}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </StickyTableContainer>
      </CardContent>

      {/* Dialog Tambah / Ubah Akun */}
      <dialog
        ref={formDialogRef}
        aria-labelledby={formTitleId}
        data-testid="user-form-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
        className="mx-auto mt-10 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
      >
        {formState ? (
          <form noValidate onSubmit={(e) => void handleSubmitForm(e)} className="flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
              <h2 id={formTitleId} className="text-sm font-bold text-[var(--text)]">
                {formState.mode === "create" ? labels.dialogAddTitle : labels.dialogEditTitle}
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
              <div>
                <label htmlFor={`${formIdPrefix}-nama`} className="mb-1 block font-semibold">
                  {labels.labelNama}
                </label>
                <input
                  id={`${formIdPrefix}-nama`}
                  type="text"
                  required
                  data-testid="user-form-nama"
                  value={formState.nama}
                  onChange={(e) => setFormState({ ...formState, nama: e.target.value })}
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`${formIdPrefix}-username`} className="mb-1 block font-semibold">
                    {labels.labelUsername}
                  </label>
                  <input
                    id={`${formIdPrefix}-username`}
                    type="text"
                    required
                    data-testid="user-form-username"
                    value={formState.username}
                    onChange={(e) => setFormState({ ...formState, username: e.target.value })}
                    className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                  />
                </div>
                <div>
                  <label htmlFor={`${formIdPrefix}-email`} className="mb-1 block font-semibold">
                    {labels.labelEmail}
                  </label>
                  <input
                    id={`${formIdPrefix}-email`}
                    type="email"
                    required
                    data-testid="user-form-email"
                    value={formState.email}
                    onChange={(e) => setFormState({ ...formState, email: e.target.value })}
                    className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor={`${formIdPrefix}-role`} className="mb-1 block font-semibold">
                    {labels.labelRole}
                  </label>
                  <select
                    id={`${formIdPrefix}-role`}
                    data-testid="user-form-role"
                    value={formState.role}
                    onChange={(e) => setFormState({ ...formState, role: e.target.value as Role })}
                    className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                  >
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {STRINGS_ID.roles[role]}
                      </option>
                    ))}
                  </select>
                </div>

                {formState.role === "OPERATOR_PRODI" ? (
                  <div>
                    <label htmlFor={`${formIdPrefix}-prodi`} className="mb-1 block font-semibold">
                      {labels.labelProdi}
                    </label>
                    <select
                      id={`${formIdPrefix}-prodi`}
                      data-testid="user-form-prodi"
                      value={formState.prodiId}
                      onChange={(e) => setFormState({ ...formState, prodiId: e.target.value })}
                      className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                    >
                      {prodiList.map((p) => (
                        <option key={p.prodiId} value={p.prodiId}>
                          {p.nama}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>

              <div>
                <label htmlFor={`${formIdPrefix}-password`} className="mb-1 block font-semibold">
                  {formState.mode === "create" ? labels.labelPasswordAdd : labels.labelPasswordEdit}
                </label>
                <input
                  id={`${formIdPrefix}-password`}
                  type="password"
                  required={formState.mode === "create"}
                  minLength={formState.mode === "create" ? 8 : undefined}
                  data-testid="user-form-password"
                  value={formState.password}
                  onChange={(e) => setFormState({ ...formState, password: e.target.value })}
                  className="min-h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3"
                />
              </div>

              <label htmlFor={`${formIdPrefix}-aktif`} className="flex items-center gap-2 font-semibold">
                <input
                  id={`${formIdPrefix}-aktif`}
                  type="checkbox"
                  checked={formState.aktif}
                  data-testid="user-form-aktif"
                  onChange={(e) => setFormState({ ...formState, aktif: e.target.checked })}
                  className="h-4 w-4 rounded border-[var(--border)]"
                />
                <span>{labels.labelAktif}</span>
              </label>

              {dialogError ? (
                <p
                  role="alert"
                  data-testid="user-form-error"
                  className="font-semibold text-[var(--status-revision-fg)]"
                >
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
                {labels.cancelButton}
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="user-form-submit"
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[var(--brand-900)] px-4 text-xs font-bold text-white hover:bg-[var(--brand-800)] disabled:opacity-60"
              >
                {labels.saveButton}
              </button>
            </div>
          </form>
        ) : null}
      </dialog>

      {/* Dialog Konfirmasi Hapus Akun */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby={deleteTitleId}
        data-testid="user-delete-dialog"
        {...({ closedby: "any" } as Record<string, string>)}
        className="mx-auto mt-16 w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-xl"
      >
        {deleteTarget ? (
          <form onSubmit={(e) => void handleConfirmDelete(e)} className="flex flex-col">
            <div className="border-b border-[var(--border)] px-5 py-4">
              <h2 id={deleteTitleId} className="text-sm font-bold text-[var(--text)]">
                {labels.confirmDeleteTitle} — {deleteTarget.nama}
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{labels.confirmDeleteDesc}</p>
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
                {labels.cancelButton}
              </button>
              <button
                type="submit"
                disabled={submitting}
                data-testid="user-delete-confirm-submit"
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
