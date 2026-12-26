"use client";

import React, { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CloudUpload,
  CloudDownload,
  HardDriveDownload,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Unlink,
  ShieldCheck,
  RefreshCw,
  Copy,
  Check,
  ChevronDown,
  CalendarClock,
} from "lucide-react";
import { toast } from "sonner";

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function GoogleBackupPanel() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [restoreMode, setRestoreMode] = useState<"merge" | "replace">("merge");
  const [restoringFileId, setRestoringFileId] = useState<string | null>(null);
  const [importingLocal, setImportingLocal] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [showSetupNote, setShowSetupNote] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["googleDriveBackupStatus", "files"],
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const res = await fetch("/api/backup/google/status?includeFiles=1", {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to check Google Drive backup status");
      return res.json();
    },
  });

  const syncMutation = useMutation({
    mutationFn: async (newSnapshot: boolean) => {
      const res = await fetch("/api/backup/google/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newSnapshot }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Backup upload failed");
      return json;
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["googleDriveBackupStatus"] });
      const total = Object.values(res.counts || {}).reduce(
        (sum: number, n: any) => sum + (Number(n) || 0),
        0
      );
      toast.success(`Saved ${total} items to Google Drive (${res.file?.name || "backup"})!`);
    },
    onError: (err: any) => toast.error(err.message || "Google Drive backup failed"),
  });

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/backup/google/disconnect", { method: "POST" });
      if (!res.ok) throw new Error("Failed to disconnect Google Drive");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["googleDriveBackupStatus"] });
      toast.success("Google Drive disconnected");
    },
    onError: (err: any) => toast.error(err.message || "Could not disconnect"),
  });

  const invalidateAppData = () => {
    for (const key of [
      "sessions",
      "analytics",
      "streak",
      "goals",
      "habits",
      "notes",
      "flashcards",
      "planner",
      "tasks",
      "subjects",
      "exams",
      "userProfile",
      "weeklyReport",
      "leaderboard",
    ]) {
      queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  const handleRestoreFromDrive = async (fileId?: string) => {
    if (
      restoreMode === "replace" &&
      !confirm(
        "Replace mode will overwrite your existing FocusDesk study items with the Google Drive backup. Continue?"
      )
    ) {
      return;
    }

    setRestoringFileId(fileId || "latest");
    try {
      const res = await fetch("/api/backup/google/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId, mode: restoreMode }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Restore failed");
      const total = Object.values(json.restored || {}).reduce(
        (sum: number, n: any) => sum + (Number(n) || 0),
        0
      );
      invalidateAppData();
      toast.success(`Restored ${total} records from Google Drive (${restoreMode})!`);
    } catch (err: any) {
      toast.error(err.message || "Could not restore from Google Drive");
    } finally {
      setRestoringFileId(null);
    }
  };

  const handleLocalImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    if (
      restoreMode === "replace" &&
      !confirm(
        "Replace mode will overwrite your existing FocusDesk study items with this backup file. Continue?"
      )
    ) {
      return;
    }

    setImportingLocal(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: parsed, mode: restoreMode }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Restore failed");
      const total = Object.values(json.restored || {}).reduce(
        (sum: number, n: any) => sum + (Number(n) || 0),
        0
      );
      invalidateAppData();
      toast.success(`Restored ${total} records from ${file.name}!`);
    } catch (err: any) {
      toast.error(err.message || "Invalid or unreadable backup JSON file");
    } finally {
      setImportingLocal(false);
    }
  };

  const copyRedirectUri = async () => {
    if (!data?.redirectUri) return;
    await navigator.clipboard.writeText(data.redirectUri).catch(() => {});
    setCopiedUri(true);
    toast.success("Redirect URI copied!");
    setTimeout(() => setCopiedUri(false), 2000);
  };

  const handleScheduleChange = async (
    schedule: "manual" | "daily" | "weekly" | "monthly"
  ) => {
    if (!connected && schedule !== "manual") {
      toast.info("Connect Google Drive first to enable automatic backups.");
      return;
    }
    setSavingSchedule(true);
    try {
      const res = await fetch("/api/backup/google/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ schedule }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not update schedule");
      queryClient.invalidateQueries({ queryKey: ["googleDriveBackupStatus"] });
      toast.success(
        schedule === "manual"
          ? "Backup schedule set to manual only"
          : `Automatic ${schedule} Google Drive backup enabled!`
      );
    } catch (err: any) {
      toast.error(err.message || "Failed to update schedule");
    } finally {
      setSavingSchedule(false);
    }
  };

  const connected = Boolean(data?.connected);
  const configured = Boolean(data?.configured);
  const currentSchedule: "manual" | "daily" | "weekly" | "monthly" =
    data?.schedule || "manual";
  const files: Array<{ id: string; name: string; modifiedTime: string; sizeBytes: number }> =
    data?.files || [];

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Google Drive Backup Card */}
      <div className="p-6 rounded-3xl bg-neutral-950/75 border border-white/[0.1] backdrop-blur-md shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <CloudUpload className="w-5 h-5 text-sky-400" />
              <h3 className="text-base font-bold text-white">Google Drive Backup</h3>
            </div>
            <p className="text-xs text-neutral-400 max-w-lg leading-relaxed">
              Save a full copy of your study sessions, notes, flashcards, habits, goals,
              planner, tasks, exams, and appearance preferences directly to your own Google Drive.
            </p>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 self-start ${
              connected
                ? "bg-emerald-500/15 border border-emerald-500/35 text-emerald-300"
                : "bg-neutral-900 border border-neutral-800 text-neutral-400"
            }`}
          >
            {isLoading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : connected ? (
              <CheckCircle2 className="w-3 h-3" />
            ) : (
              <AlertCircle className="w-3 h-3" />
            )}
            <span>{connected ? "Connected" : "Not Connected"}</span>
          </span>
        </div>

        {/* Security Note */}
        <div className="px-3.5 py-2.5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 flex items-start gap-2.5 text-[11px] text-emerald-200/90">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Uses minimal <code className="font-mono text-emerald-300">drive.file</code> scope —
            FocusDesk can <strong>only</strong> access the backup &amp; chat files it creates and
            never reads your other Google Drive files. Connecting Google Drive also unlocks sending
            images and files in Study Groups and Direct Chats (saved directly to your Drive).
          </span>
        </div>

        {isError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-2 text-xs text-rose-200">
            <span>Could not check Google Drive backup status. Please try again.</span>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-2.5 py-1 rounded-lg bg-white text-black font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {data?.tokenIssue && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            {data.tokenIssue}
          </div>
        )}

        {!configured && !isLoading ? (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-200 space-y-1">
            <p className="font-semibold">Google OAuth credentials not configured</p>
            <p className="text-amber-200/80">
              Set <code className="font-mono">GOOGLE_CLIENT_ID</code> and{" "}
              <code className="font-mono">GOOGLE_CLIENT_SECRET</code> in your environment to enable
              direct Google Drive sync. Local JSON export/restore below works right now.
            </p>
          </div>
        ) : connected ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-neutral-900/70 border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <span className="text-neutral-400 block">Connected Google Account</span>
                <span className="font-semibold text-white">
                  {data?.email || "Google Drive linked"}
                </span>
              </div>
              <div className="sm:text-right space-y-0.5">
                <span className="text-neutral-400 block">Last Backup</span>
                <span className="font-mono text-neutral-200">
                  {data?.lastBackupAt
                    ? `${new Date(data.lastBackupAt).toLocaleString()} (${formatBytes(
                        data.lastBackupSizeBytes
                      )})`
                    : "No backup uploaded yet"}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={syncMutation.isPending}
                onClick={() => syncMutation.mutate(false)}
                className="px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold inline-flex items-center gap-2 disabled:opacity-50"
              >
                {syncMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                <span>Save Backup to Drive</span>
              </button>

              <button
                type="button"
                disabled={syncMutation.isPending}
                onClick={() => syncMutation.mutate(true)}
                className="px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/[0.12] text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
              >
                <CloudUpload className="w-3.5 h-3.5 text-sky-400" />
                <span>Save New Snapshot</span>
              </button>

              <button
                type="button"
                disabled={isFetching}
                onClick={() => refetch()}
                className="px-3 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 text-xs inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                disabled={disconnectMutation.isPending}
                onClick={() => {
                  if (confirm("Disconnect Google Drive from FocusDesk?")) {
                    disconnectMutation.mutate();
                  }
                }}
                className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 ml-auto"
              >
                <Unlink className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            </div>

            {/* Automatic Backup Schedule Selector (Enabled Only When Connected) */}
            <div className="p-4 rounded-2xl bg-neutral-900/60 border border-white/[0.08] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <CalendarClock className="w-4 h-4 text-sky-400" />
                  <span>Automatic Backup Frequency</span>
                </div>
                {data?.nextBackupAt && currentSchedule !== "manual" && (
                  <span className="text-[11px] font-mono text-sky-300">
                    Next: {new Date(data.nextBackupAt).toLocaleString()}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: "manual", label: "Manual", desc: "Only when clicked" },
                    { id: "daily", label: "Daily", desc: "Every 24 hours" },
                    { id: "weekly", label: "Weekly", desc: "Every 7 days" },
                    { id: "monthly", label: "Monthly", desc: "Every 30 days" },
                  ] as const
                ).map((opt) => {
                  const active = currentSchedule === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={savingSchedule}
                      onClick={() => handleScheduleChange(opt.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all duration-200 active:scale-95 disabled:opacity-50 ${
                        active
                          ? "bg-white text-black border-white shadow-md"
                          : "bg-black/40 border-neutral-800 text-neutral-300 hover:border-white/25 hover:text-white"
                      }`}
                    >
                      <span className="text-xs font-bold block">{opt.label}</span>
                      <span
                        className={`text-[10px] block mt-0.5 ${
                          active ? "text-black/70" : "text-neutral-500"
                        }`}
                      >
                        {opt.desc}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-neutral-500 leading-relaxed">
                Scheduled backups run automatically when due whenever you open FocusDesk (and also
                support optional headless server cron via{" "}
                <code className="font-mono text-neutral-400">/api/backup/google/cron</code>).
              </p>
            </div>

            {/* Restore Mode Selector */}
            <div className="pt-3 border-t border-white/[0.08] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-300">
                  Saved Backups in Your Google Drive
                </span>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-900 border border-neutral-800 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setRestoreMode("merge")}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                      restoreMode === "merge"
                        ? "bg-white text-black font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    Merge (Safe)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestoreMode("replace")}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                      restoreMode === "replace"
                        ? "bg-amber-400 text-black font-semibold"
                        : "text-neutral-400 hover:text-white"
                    }`}
                  >
                    Replace All
                  </button>
                </div>
              </div>

              {files.length === 0 ? (
                <p className="text-xs text-neutral-500 py-2">
                  Click &ldquo;Save Backup to Drive&rdquo; above to create your first backup file.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06] rounded-2xl border border-white/[0.08] bg-black/30 overflow-hidden">
                  {files.map((f) => (
                    <div
                      key={f.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-white block truncate">{f.name}</span>
                        <span className="text-[10px] text-neutral-500">
                          {new Date(f.modifiedTime).toLocaleString()} • {formatBytes(f.sizeBytes)}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={restoringFileId !== null}
                        onClick={() => handleRestoreFromDrive(f.id)}
                        className="px-3.5 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/[0.12] text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {restoringFileId === f.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CloudDownload className="w-3.5 h-3.5 text-sky-400" />
                        )}
                        <span>Restore</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/api/backup/google/connect"
              className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold inline-flex items-center gap-2 transition-colors shadow"
            >
              <CloudUpload className="w-4 h-4" />
              <span>Connect Google Drive</span>
            </a>
            <span className="text-[11px] text-neutral-500">
              One-click OAuth authorization with revocable access.
            </span>
          </div>
        )}

        {/* Collapsible Google Cloud Redirect URI Hint */}
        {data?.redirectUri && (
          <div className="pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={() => setShowSetupNote((v) => !v)}
              className="text-[11px] text-neutral-500 hover:text-neutral-300 inline-flex items-center gap-1 transition-colors"
            >
              <span>OAuth Redirect URI &amp; Google Cloud setup</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showSetupNote ? "rotate-180" : ""}`}
              />
            </button>
            {showSetupNote && (
              <div className="mt-2.5 p-3.5 rounded-2xl bg-neutral-900/70 border border-neutral-800 space-y-2 text-[11px] text-neutral-400">
                <p>
                  In Google Cloud Console, enable the <strong className="text-neutral-200">Google Drive API</strong> and add this URL under <strong className="text-neutral-200">Authorized redirect URIs</strong>:
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-black border border-neutral-800 font-mono text-[10px] text-neutral-200 truncate">
                    {data.redirectUri}
                  </code>
                  <button
                    type="button"
                    onClick={copyRedirectUri}
                    className="px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white inline-flex items-center gap-1 shrink-0"
                  >
                    {copiedUri ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>Copy</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Local JSON Export / Import Card */}
      <div className="p-6 rounded-3xl bg-neutral-950/70 border border-neutral-800 backdrop-blur-md shadow-xl space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <HardDriveDownload className="w-4 h-4 text-neutral-400" />
            <span>Local Backup File (JSON)</span>
          </h3>
          <p className="text-xs text-neutral-400 mt-1">
            Download a portable backup directly to your device or restore from a saved{" "}
            <code className="font-mono text-neutral-300">.json</code> file. Password hashes,
            tokens, and chat keys are never included.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/api/backup/export"
            className="px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/[0.12] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <HardDriveDownload className="w-3.5 h-3.5" />
            <span>Download JSON Backup</span>
          </a>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleLocalImport}
            className="hidden"
          />
          <button
            type="button"
            disabled={importingLocal}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
          >
            {importingLocal ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>Restore from JSON File</span>
          </button>
        </div>
      </div>
    </div>
  );
}
