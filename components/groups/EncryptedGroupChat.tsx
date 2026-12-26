"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ShieldCheck,
  Send,
  Trash2,
  Reply,
  X,
  Copy,
  Loader2,
  Lock,
  ImagePlus,
  Paperclip,
  FileText,
  Download,
  CloudUpload,
} from "lucide-react";
import { toast } from "sonner";

interface ChatAttachment {
  id: string;
  kind: "image" | "file";
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

interface ChatMessage {
  id: string;
  senderId: string;
  sender: { name: string; username: string; avatar?: string };
  text: string;
  replyToId?: string | null;
  attachment?: ChatAttachment | null;
  deleted?: boolean;
  decryptFailed?: boolean;
  legacyLocked?: boolean;
  createdAt: string;
}

interface EncryptedGroupChatProps {
  groupId?: string;
  currentUserId: string | null;
  myRole?: "owner" | "admin" | "member" | null;
  apiBaseUrl?: string;
  scopeLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  placeholder?: string;
}

const MAX_BYTES = 3 * 1024 * 1024;
const ACCEPT_FILES =
  ".pdf,.txt,.csv,.md,.json,.zip,.doc,.docx,.xls,.xlsx,.ppt,.pptx,application/pdf,text/plain,text/csv";
const ACCEPT_IMAGES = "image/jpeg,image/png,image/webp,image/gif";

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function compressImageIfNeeded(file: File): Promise<File> {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size <= 1.2 * 1024 * 1024
  ) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const maxDim = 1600;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const renamed = file.name.replace(/\.[^.]+$/, "") + ".jpg";
          resolve(new File([blob], renamed, { type: "image/jpeg" }));
        },
        "image/jpeg",
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(file);
    };
    img.src = objUrl;
  });
}

export default function EncryptedGroupChat({
  groupId = "",
  currentUserId,
  myRole = null,
  apiBaseUrl,
  scopeLabel = "group",
  emptyTitle = "Start an encrypted study discussion",
  emptyDescription = "Every message is automatically encrypted with AES-256-GCM before storage. Connect Google Drive to share images and files.",
  placeholder,
}: EncryptedGroupChatProps) {
  const endpoint = apiBaseUrl || `/api/groups/${groupId}/messages`;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);

  // Attachment state (enabled only when Google Drive is connected)
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreviewUrl, setPendingPreviewUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<ChatAttachment | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastTimestampRef = useRef<string | null>(null);
  const scrollStickRef = useRef(true);
  const containerRef = useRef<HTMLDivElement>(null);

  // Check if current user has Google Drive connected (gates file & image uploads)
  const { data: driveStatus } = useQuery({
    queryKey: ["googleDriveBackupStatus", "summary"],
    enabled: Boolean(currentUserId),
    staleTime: 60 * 1000,
    queryFn: async () => {
      const res = await fetch("/api/backup/google/status", { cache: "no-store" });
      if (!res.ok) return { connected: false };
      return res.json();
    },
  });
  const driveConnected = Boolean(driveStatus?.connected);

  useEffect(() => {
    return () => {
      if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    };
  }, [pendingPreviewUrl]);

  const clearPendingFile = () => {
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingFile(null);
    setPendingPreviewUrl(null);
  };

  const attachSelectedFile = async (raw: File) => {
    if (!driveConnected) {
      toast.info("Connect Google Drive in Profile → Google Backup to send files and images.");
      return;
    }
    const processed = await compressImageIfNeeded(raw);
    if (processed.size > MAX_BYTES) {
      toast.error("File exceeds the 3 MB limit (after image optimization).");
      return;
    }
    if (pendingPreviewUrl) URL.revokeObjectURL(pendingPreviewUrl);
    setPendingFile(processed);
    if (processed.type.startsWith("image/") && processed.type !== "image/svg+xml") {
      setPendingPreviewUrl(URL.createObjectURL(processed));
    } else {
      setPendingPreviewUrl(null);
    }
  };

  const loadMessages = useCallback(
    async (incremental = false) => {
      try {
        const qs =
          incremental && lastTimestampRef.current
            ? `?after=${encodeURIComponent(lastTimestampRef.current)}`
            : "?limit=80";
        const res = await fetch(`${endpoint}${qs}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const incoming: ChatMessage[] = Array.isArray(data.messages) ? data.messages : [];

        if (incoming.length > 0) {
          lastTimestampRef.current = incoming[incoming.length - 1].createdAt;
        }

        if (incremental && incoming.length > 0) {
          setMessages((prev) => {
            const existingIds = new Set(prev.map((p) => p.id));
            const uniqueNew = incoming.filter((m) => !existingIds.has(m.id));
            return uniqueNew.length > 0 ? [...prev, ...uniqueNew] : prev;
          });
        } else if (!incremental) {
          setMessages(incoming);
        }
      } catch {
        // transient network hiccup
      } finally {
        setLoading(false);
      }
    },
    [endpoint]
  );

  useEffect(() => {
    setLoading(true);
    setReplyTo(null);
    lastTimestampRef.current = null;
    void loadMessages(false);

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void loadMessages(true);
      }
    }, 3500);

    return () => clearInterval(interval);
  }, [loadMessages]);

  useEffect(() => {
    if (scrollStickRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    scrollStickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && !pendingFile) || sending) return;

    setSending(true);
    try {
      let res: Response;
      if (pendingFile) {
        const formData = new FormData();
        formData.set("file", pendingFile);
        if (trimmed) formData.set("text", trimmed);
        if (replyTo?.id) formData.set("replyToId", replyTo.id);
        res = await fetch(endpoint, { method: "POST", body: formData });
      } else {
        res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: trimmed,
            replyToId: replyTo?.id || null,
          }),
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to send message");
      }

      const savedMsg: ChatMessage = data.message;
      setMessages((prev) =>
        prev.some((m) => m.id === savedMsg.id) ? prev : [...prev, savedMsg]
      );
      lastTimestampRef.current = savedMsg.createdAt;
      setInput("");
      setReplyTo(null);
      clearPendingFile();
      scrollStickRef.current = true;
    } catch (err: any) {
      toast.error(err.message || "Could not send message");
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (messageId: string) => {
    try {
      const res = await fetch(
        `${endpoint}?messageId=${encodeURIComponent(messageId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || "Could not delete message");
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === messageId
            ? { ...m, deleted: true, text: "", attachment: null }
            : m
        )
      );
      toast.success("Message deleted");
    } catch (err: any) {
      toast.error(err.message || "Delete failed");
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await attachSelectedFile(file);
          break;
        }
      }
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) await attachSelectedFile(file);
  };

  const msgById = new Map(messages.map((m) => [m.id, m]));

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (driveConnected) setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`rounded-3xl bg-neutral-950/80 border backdrop-blur-md flex flex-col h-[540px] sm:h-[600px] overflow-hidden shadow-2xl relative transition-colors ${
        isDragging ? "border-sky-400/70" : "border-white/[0.1]"
      }`}
    >
      {/* Drag overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-30 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center gap-2 text-sky-300 pointer-events-none">
          <CloudUpload className="w-10 h-10" />
          <p className="text-sm font-bold">Drop image or file to save to Google Drive</p>
        </div>
      )}

      {/* Encryption & Drive Status Bar */}
      <div className="px-4 py-3 border-b border-white/[0.08] bg-black/40 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 text-emerald-300">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            <strong>Automatically Encrypted (AES-256-GCM)</strong> — Zero plaintext stored in our database
          </span>
        </div>
        {driveConnected ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/10 border border-sky-500/25 text-[10px] font-medium text-sky-300">
            <CloudUpload className="w-2.5 h-2.5" />
            Drive media enabled
          </span>
        ) : (
          <Link
            href="/profile?tab=backup"
            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 text-[10px] font-medium text-amber-300 transition-colors"
          >
            <CloudUpload className="w-2.5 h-2.5" />
            Connect Drive to share files
          </Link>
        )}
      </div>

      {/* Messages Feed */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
      >
        {loading ? (
          <div className="h-full flex items-center justify-center gap-2 text-xs text-neutral-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading encrypted messages...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-neutral-500">
            <div className="w-12 h-12 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center">
              <Lock className="w-5 h-5 text-emerald-400" />
            </div>
            <p className="text-xs font-semibold text-neutral-300">{emptyTitle}</p>
            <p className="text-[11px] max-w-xs">{emptyDescription}</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = currentUserId && msg.senderId === currentUserId;
            const canDelete =
              !msg.deleted && (isMine || myRole === "owner" || myRole === "admin");
            const displayText = msg.deleted
              ? "This message was deleted."
              : msg.text || "";
            const replied = msg.replyToId ? msgById.get(msg.replyToId) : null;
            const timeStr = new Date(msg.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <div
                key={msg.id}
                className={`flex gap-2.5 group ${isMine ? "justify-end" : "justify-start"}`}
              >
                {!isMine && (
                  <div className="w-7 h-7 rounded-full bg-neutral-800 border border-neutral-700 overflow-hidden flex items-center justify-center text-[11px] font-bold shrink-0 mt-1">
                    {msg.sender?.avatar ? (
                      <img
                        src={msg.sender.avatar}
                        alt={msg.sender.name || "Scholar"}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (msg.sender?.name || "S")[0].toUpperCase()
                    )}
                  </div>
                )}

                <div
                  className={`max-w-[82%] sm:max-w-[70%] space-y-1 ${
                    isMine ? "items-end flex flex-col" : ""
                  }`}
                >
                  <div className="flex items-center gap-2 text-[10px] text-neutral-500 px-1">
                    {!isMine && (
                      <span className="font-semibold text-neutral-300">
                        {msg.sender.name}
                      </span>
                    )}
                    <span>{timeStr}</span>
                  </div>

                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed border space-y-2 ${
                      msg.deleted || msg.legacyLocked
                        ? "bg-neutral-900/40 border-neutral-800/60 text-neutral-500 italic"
                        : isMine
                        ? "bg-white text-black border-white/80"
                        : "bg-neutral-900/90 text-neutral-100 border-white/[0.08]"
                    }`}
                  >
                    {replied && !replied.deleted && (
                      <div
                        className={`pl-2 border-l-2 text-[10px] truncate ${
                          isMine
                            ? "border-black/30 text-black/65"
                            : "border-white/25 text-neutral-400"
                        }`}
                      >
                        <span className="font-semibold">{replied.sender.name}: </span>
                        {replied.text || replied.attachment?.originalName || "Attachment"}
                      </div>
                    )}

                    {/* Attachment Rendering */}
                    {!msg.deleted && msg.attachment && (
                      msg.attachment.kind === "image" ? (
                        <button
                          type="button"
                          onClick={() => setLightboxImage(msg.attachment!)}
                          className="block rounded-xl overflow-hidden border border-black/10 max-w-full focus:outline-none"
                        >
                          <img
                            src={msg.attachment.url}
                            alt={msg.attachment.originalName}
                            loading="lazy"
                            className="max-h-64 max-w-full object-cover rounded-xl hover:opacity-95 transition-opacity"
                          />
                        </button>
                      ) : (
                        <a
                          href={`${msg.attachment.url}${msg.attachment.url.includes("?") ? "&" : "?"}download=1`}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border transition-colors ${
                            isMine
                              ? "bg-black/5 hover:bg-black/10 border-black/15 text-black"
                              : "bg-black/35 hover:bg-black/50 border-white/10 text-white"
                          }`}
                        >
                          <FileText className="w-4 h-4 shrink-0 text-sky-400" />
                          <div className="min-w-0 flex-1 text-left">
                            <span className="text-[11px] font-semibold truncate block">
                              {msg.attachment.originalName}
                            </span>
                            <span
                              className={`text-[10px] block ${
                                isMine ? "text-black/60" : "text-neutral-400"
                              }`}
                            >
                              {formatFileSize(msg.attachment.sizeBytes)} • Google Drive
                            </span>
                          </div>
                          <Download className="w-3.5 h-3.5 shrink-0 opacity-75" />
                        </a>
                      )
                    )}

                    {displayText && (
                      <p className="whitespace-pre-wrap break-words">{displayText}</p>
                    )}
                  </div>

                  {!msg.deleted && (
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity px-1">
                      <button
                        type="button"
                        onClick={() => setReplyTo(msg)}
                        className="p-1 text-neutral-500 hover:text-white"
                        title="Reply"
                      >
                        <Reply className="w-3 h-3" />
                      </button>
                      {!msg.legacyLocked && displayText && (
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(displayText).catch(() => {});
                            toast.success("Copied");
                          }}
                          className="p-1 text-neutral-500 hover:text-white"
                          title="Copy"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(msg.id)}
                          className="p-1 text-neutral-500 hover:text-rose-400"
                          title="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Pending Attachment Preview */}
      {pendingFile && (
        <div className="px-4 py-2.5 border-t border-white/[0.06] bg-neutral-900/75 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {pendingPreviewUrl ? (
              <img
                src={pendingPreviewUrl}
                alt="Preview"
                className="w-10 h-10 rounded-lg object-cover border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-neutral-800 border border-white/10 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-sky-400" />
              </div>
            )}
            <div className="min-w-0 text-xs">
              <p className="font-semibold text-white truncate">{pendingFile.name}</p>
              <p className="text-[10px] text-neutral-400">
                {formatFileSize(pendingFile.size)} • Will save to your Google Drive
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={clearPendingFile}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 shrink-0"
            title="Remove attachment"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Reply Preview */}
      {replyTo && (
        <div className="px-4 py-2 border-t border-white/[0.06] bg-neutral-900/60 flex items-center justify-between gap-2 text-[11px] text-neutral-300">
          <div className="truncate">
            Replying to <strong>{replyTo.sender.name}</strong>:{" "}
            <span className="text-neutral-400">
              {replyTo.text || replyTo.attachment?.originalName || "Attachment"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            className="text-neutral-500 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSend}
        className="p-3 border-t border-white/[0.08] bg-black/50 flex items-center gap-1.5 sm:gap-2"
      >
        <input
          ref={imageInputRef}
          type="file"
          accept={ACCEPT_IMAGES}
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) await attachSelectedFile(f);
          }}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT_FILES}
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) await attachSelectedFile(f);
          }}
        />

        <button
          type="button"
          onClick={() => {
            if (!driveConnected) {
              toast.info("Connect Google Drive in Profile → Google Backup to send images.");
              return;
            }
            imageInputRef.current?.click();
          }}
          disabled={sending}
          aria-disabled={!driveConnected}
          title={
            driveConnected
              ? "Send image (saved on your Google Drive)"
              : "Connect Google Drive to send images"
          }
          className={`p-2.5 rounded-xl border transition-colors shrink-0 ${
            driveConnected
              ? "bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-neutral-300 hover:text-sky-300"
              : "bg-neutral-950 border-neutral-900 text-neutral-600 cursor-not-allowed"
          }`}
        >
          <ImagePlus className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (!driveConnected) {
              toast.info("Connect Google Drive in Profile → Google Backup to send files.");
              return;
            }
            fileInputRef.current?.click();
          }}
          disabled={sending}
          aria-disabled={!driveConnected}
          title={
            driveConnected
              ? "Send file (saved on your Google Drive)"
              : "Connect Google Drive to send files"
          }
          className={`p-2.5 rounded-xl border transition-colors shrink-0 ${
            driveConnected
              ? "bg-neutral-900 hover:bg-neutral-800 border-neutral-800 text-neutral-300 hover:text-sky-300"
              : "bg-neutral-950 border-neutral-900 text-neutral-600 cursor-not-allowed"
          }`}
        >
          <Paperclip className="w-4 h-4" />
        </button>

        <input
          type="text"
          value={input}
          maxLength={2000}
          onPaste={handlePaste}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            pendingFile
              ? "Add an optional caption..."
              : placeholder || `Write an encrypted ${scopeLabel} message...`
          }
          className="flex-1 min-w-0 px-3.5 sm:px-4 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-white/30"
        />

        <button
          type="submit"
          disabled={sending || (!input.trim() && !pendingFile)}
          className="px-3.5 sm:px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-40 shrink-0"
        >
          {sending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>

      {/* Image Lightbox Modal */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4 gap-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl flex items-center justify-between text-xs text-neutral-200"
          >
            <span className="truncate font-medium">{lightboxImage.originalName}</span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={`${lightboxImage.url}${lightboxImage.url.includes("?") ? "&" : "?"}download=1`}
                className="px-3 py-1.5 rounded-xl bg-white text-black font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </a>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-2 rounded-xl bg-neutral-900 border border-white/15 text-white hover:bg-neutral-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <img
            src={lightboxImage.url}
            alt={lightboxImage.originalName}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
