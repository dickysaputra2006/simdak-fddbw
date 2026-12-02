"use client";

import { CloudCog, KeyRound, PlugZap, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import type { GoogleConnectionTestResult } from "@/lib/google/connection-test";
import type { ManagedSettingKey, MaskedSettingView } from "@/features/settings/settings-store";
import { STRINGS_ID } from "@/lib/strings.id";

export interface AdminGoogleSettingsPanelProps {
  initialSettings: readonly MaskedSettingView[];
}

function buildInitialDraft(
  settings: readonly MaskedSettingView[],
): Record<ManagedSettingKey, string> {
  const draft: Record<string, string> = {};
  for (const item of settings) {
    draft[item.key] = item.isSecret ? "" : item.displayValue;
  }
  return draft as Record<ManagedSettingKey, string>;
}

export function AdminGoogleSettingsPanel({ initialSettings }: AdminGoogleSettingsPanelProps) {
  const router = useRouter();
  const labels = STRINGS_ID.pengaturanPage.googleSettingsPanel;

  const [settings, setSettings] = useState<MaskedSettingView[]>([...initialSettings]);
  const [draft, setDraft] = useState<Record<ManagedSettingKey, string>>(() =>
    buildInitialDraft(initialSettings),
  );
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [testResult, setTestResult] = useState<GoogleConnectionTestResult | null>(null);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) {
      return;
    }
    setSaving(true);
    setSaveFeedback(null);

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: draft }),
      });
      const data = (await res.json()) as {
        changedKeys?: string[];
        settings?: MaskedSettingView[];
        error?: string;
      };
      if (!res.ok) {
        setSaveFeedback({ ok: false, text: data.error ?? "Gagal menyimpan pengaturan." });
        return;
      }
      if (Array.isArray(data.settings)) {
        setSettings(data.settings);
        setDraft(buildInitialDraft(data.settings));
      }
      const changedCount = data.changedKeys?.length ?? 0;
      setSaveFeedback({
        ok: true,
        text:
          changedCount > 0
            ? `Pengaturan berhasil disimpan dan diterapkan langsung (${changedCount} kunci diperbarui).`
            : "Tidak ada perubahan nilai pengaturan baru untuk disimpan.",
      });
      router.refresh();
    } catch {
      setSaveFeedback({
        ok: false,
        text: "Terjadi kendala jaringan saat menyimpan pengaturan.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (testing) {
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/settings/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft }),
      });
      const result = (await res.json()) as GoogleConnectionTestResult;
      setTestResult(result);
    } catch {
      setTestResult({
        ok: false,
        checkedAt: new Date().toISOString(),
        driveAuthMode: draft.GOOGLE_DRIVE_AUTH_MODE,
        dataSource: draft.DATA_SOURCE,
        missingKeys: [],
        message: "Gagal menghubungi endpoint pengujian koneksi Google.",
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card data-testid="google-settings-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CloudCog aria-hidden="true" className="h-4 w-4 text-[var(--brand-700)]" />
          <span>{labels.heading}</span>
        </CardTitle>
        <CardDescription>{labels.description}</CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs text-[var(--text-muted)]">
            {labels.secretKeepHint}
          </p>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {settings.map((item) => {
              const sourceLabel =
                item.source === "database"
                  ? labels.sourceBadgeDb
                  : item.source === "env"
                    ? labels.sourceBadgeEnv
                    : labels.sourceBadgeUnset;

              return (
                <div
                  key={item.key}
                  className="flex flex-col gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <label
                      htmlFor={`setting-field-${item.key}`}
                      className="flex items-center gap-1.5 font-bold text-[var(--text)]"
                    >
                      {item.isSecret ? (
                        <KeyRound
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-[var(--accent-500)]"
                        />
                      ) : null}
                      <span>{item.label}</span>
                    </label>
                    <span className="rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                      {sourceLabel}
                    </span>
                  </div>

                  {item.key === "DATA_SOURCE" ? (
                    <select
                      id={`setting-field-${item.key}`}
                      data-testid={`setting-input-${item.key}`}
                      value={draft.DATA_SOURCE || "mock"}
                      onChange={(e) => setDraft({ ...draft, DATA_SOURCE: e.target.value })}
                      className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)]"
                    >
                      <option value="mock">Mock (Simulasi Lokal / Uji)</option>
                      <option value="google">Google Drive & Google Sheets</option>
                    </select>
                  ) : item.key === "GOOGLE_DRIVE_AUTH_MODE" ? (
                    <select
                      id={`setting-field-${item.key}`}
                      data-testid={`setting-input-${item.key}`}
                      value={draft.GOOGLE_DRIVE_AUTH_MODE || "oauth"}
                      onChange={(e) =>
                        setDraft({ ...draft, GOOGLE_DRIVE_AUTH_MODE: e.target.value })
                      }
                      className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs text-[var(--text)]"
                    >
                      <option value="oauth">OAuth 2.0 (Drive Pribadi / Kampus)</option>
                      <option value="service_account">Service Account (Shared Drive)</option>
                    </select>
                  ) : (
                    <input
                      id={`setting-field-${item.key}`}
                      type={item.isSecret ? "password" : "text"}
                      data-testid={`setting-input-${item.key}`}
                      value={draft[item.key] ?? ""}
                      onChange={(e) => setDraft({ ...draft, [item.key]: e.target.value })}
                      placeholder={
                        item.isSecret
                          ? item.hasValue
                            ? `Tersimpan (${item.displayValue}) — isi untuk mengganti`
                            : "Belum diisi — masukkan nilai rahasia"
                          : `Masukkan ${item.key}`
                      }
                      autoComplete="off"
                      className="min-h-10 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs text-[var(--text)]"
                    />
                  )}

                  {item.isSecret ? (
                    <p
                      data-testid={`setting-mask-${item.key}`}
                      className="font-mono text-[11px] text-[var(--text-muted)]"
                    >
                      {item.hasValue
                        ? `Tersimpan terenkripsi: ${item.displayValue}`
                        : "Belum diatur"}
                    </p>
                  ) : (
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">{item.key}</p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              data-testid="btn-save-google-settings"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--brand-900)] px-4 py-2 text-xs font-bold text-white shadow-2xs hover:bg-[var(--brand-800)] disabled:opacity-60"
            >
              <Save aria-hidden="true" className="h-4 w-4" />
              <span>{saving ? labels.savingButton : labels.saveButton}</span>
            </button>

            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTestConnection()}
              data-testid="btn-test-google-connection"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2 text-xs font-bold text-[var(--text)] hover:border-[var(--brand-700)] disabled:opacity-60"
            >
              <PlugZap aria-hidden="true" className="h-4 w-4 text-[var(--brand-700)]" />
              <span>{testing ? labels.testingButton : labels.testButton}</span>
            </button>
          </div>

          {saveFeedback ? (
            <div
              role="status"
              data-testid="google-settings-feedback"
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                saveFeedback.ok
                  ? "bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                  : "bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
              }`}
            >
              {saveFeedback.text}
            </div>
          ) : null}

          {testResult ? (
            <div
              role="status"
              data-testid="google-connection-test-result"
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                testResult.ok
                  ? "border-[var(--status-approved-dot)]/40 bg-[var(--status-approved-bg)] text-[var(--status-approved-fg)]"
                  : "border-[var(--status-revision-dot)]/40 bg-[var(--status-revision-bg)] text-[var(--status-revision-fg)]"
              }`}
            >
              {testResult.message}
            </div>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}
