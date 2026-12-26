"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { MessageSquareLock, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface MessageUserButtonProps {
  userId?: string;
  username?: string;
  label?: string;
  compact?: boolean;
  className?: string;
}

export default function MessageUserButton({
  userId,
  username,
  label = "Message",
  compact = false,
  className = "",
}: MessageUserButtonProps) {
  const { data: session } = useSession();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleOpenDM = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!session?.user) {
      toast.info("Sign in to send an encrypted direct message.");
      router.push("/login");
      return;
    }

    if (!userId && !username) return;

    setLoading(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(userId ? { userId } : { username }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Could not open direct chat");
      }
      router.push(`/groups/dm/${json.conversation.id}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to open encrypted chat");
    } finally {
      setLoading(false);
    }
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={handleOpenDM}
        disabled={loading}
        title={`Send encrypted message${username ? ` to @${username}` : ""}`}
        aria-label={`Send encrypted message${username ? ` to @${username}` : ""}`}
        className={`p-1.5 rounded-lg bg-neutral-900 hover:bg-emerald-500/15 border border-neutral-800 hover:border-emerald-500/35 text-neutral-400 hover:text-emerald-300 transition-colors disabled:opacity-50 ${className}`}
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <MessageSquareLock className="w-3.5 h-3.5" />
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleOpenDM}
      disabled={loading}
      className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-black text-xs font-bold transition-all active:scale-95 disabled:opacity-50 ${className}`}
    >
      {loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <MessageSquareLock className="w-3.5 h-3.5" />
      )}
      <span>{label}</span>
    </button>
  );
}
