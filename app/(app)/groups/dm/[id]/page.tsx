"use client";

import React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ShieldCheck,
  Trash2,
  Loader2,
  Lock,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import EncryptedGroupChat from "@/components/groups/EncryptedGroupChat";

export default function DirectMessageRoomPage() {
  const params = useParams();
  const conversationId = String(params?.id || "");
  const router = useRouter();
  const { data: session, status: authStatus } = useSession();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["dmConversation", conversationId, session?.user?.email || "guest"],
    enabled: Boolean(conversationId) && authStatus === "authenticated",
    staleTime: 0,
    queryFn: async () => {
      const res = await fetch(`/api/messages/${conversationId}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Could not load encrypted conversation");
      }
      return json;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/messages/${conversationId}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to delete conversation");
      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dmConversations"] });
      toast.success("Encrypted conversation permanently deleted");
      router.push("/groups?tab=direct");
    },
    onError: (err: any) => toast.error(err.message || "Delete failed"),
  });

  if (authStatus === "loading" || (authStatus === "authenticated" && isLoading)) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center gap-2 text-neutral-400 text-sm">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Opening encrypted direct chat...</span>
      </div>
    );
  }

  if (authStatus !== "authenticated") {
    return (
      <div className="max-w-md mx-auto mt-16 p-8 rounded-3xl bg-neutral-950/80 border border-white/[0.1] text-center space-y-4">
        <Lock className="w-8 h-8 text-emerald-400 mx-auto" />
        <h1 className="text-lg font-bold text-white">Sign In Required</h1>
        <p className="text-xs text-neutral-400">
          Direct encrypted conversations are private to the two participants.
        </p>
        <Link
          href="/login"
          className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (isError || !data?.conversation) {
    return (
      <div className="max-w-md mx-auto mt-16 p-8 rounded-3xl bg-neutral-950/80 border border-white/[0.1] text-center space-y-4">
        <Lock className="w-8 h-8 text-rose-400 mx-auto" />
        <h1 className="text-lg font-bold text-white">Chat Unavailable</h1>
        <p className="text-xs text-neutral-400">
          {(error as Error)?.message || "This encrypted conversation could not be opened."}
        </p>
        <Link
          href="/groups?tab=direct"
          className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Direct Messages</span>
        </Link>
      </div>
    );
  }

  const convo = data.conversation;
  const peer = convo.peer;

  return (
    <div className="space-y-5 max-w-5xl mx-auto pb-20 animate-fade-in text-white">
      {/* Header */}
      <div className="p-4 sm:p-5 rounded-3xl bg-neutral-950/80 border border-white/[0.1] backdrop-blur-md flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/groups?tab=direct"
            className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 hover:text-white shrink-0"
            title="Back to Direct Messages"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>

          <div className="w-11 h-11 rounded-2xl bg-neutral-800 border border-neutral-700 overflow-hidden flex items-center justify-center font-bold text-sm shrink-0">
            {peer.avatar ? (
              <img
                src={peer.avatar}
                alt={peer.name}
                className="w-full h-full object-cover"
              />
            ) : (
              (peer.name || "S")[0].toUpperCase()
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-lg font-extrabold text-white truncate">
                {peer.name}
              </h1>
              <span className="text-[11px] font-mono text-neutral-400">
                @{peer.username}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Private 1-on-1 • AES-256-GCM Encrypted</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {peer.username && (
            <Link
              href={`/u/${encodeURIComponent(peer.username)}`}
              className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-200 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Profile</span>
            </Link>
          )}
          <button
            type="button"
            disabled={deleteMutation.isPending}
            onClick={() => {
              if (
                confirm(
                  `Permanently delete this encrypted conversation with ${peer.name} and wipe all messages?`
                )
              ) {
                deleteMutation.mutate();
              }
            }}
            className="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 disabled:opacity-50"
            title="Delete conversation"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Delete Chat</span>
          </button>
        </div>
      </div>

      {/* Shared Encrypted Chat Engine */}
      <EncryptedGroupChat
        currentUserId={convo.currentUserId}
        myRole={null}
        apiBaseUrl={`/api/messages/${conversationId}/messages`}
        scopeLabel="direct chat"
        emptyTitle={`Start an encrypted chat with ${peer.name}`}
        emptyDescription="Only you and this scholar can read these messages. Every message is automatically encrypted with AES-256-GCM by FocusDesk."
        placeholder={`Write an encrypted message to ${peer.name}...`}
      />
    </div>
  );
}
