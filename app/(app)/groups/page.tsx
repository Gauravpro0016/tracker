"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Users,
  Plus,
  Lock,
  Globe,
  KeyRound,
  Search,
  ArrowRight,
  Copy,
  Check,
  ShieldCheck,
  Flame,
  Loader2,
  X,
  Target,
  MessageSquareLock,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

const SUBJECT_FILTERS = [
  "All",
  "General",
  "Deep Work",
  "Exams",
  "Coding",
  "Mathematics",
  "Science",
  "Reading",
  "Languages",
  "Design",
];

function GroupsHubContent() {
  const { data: session, status: authStatus } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [subject, setSubject] = useState("All");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Tabs: Study Groups vs Direct 1-on-1 Encrypted Messages
  const [hubTab, setHubTab] = useState<"groups" | "direct">(
    searchParams.get("tab") === "direct" ? "direct" : "groups"
  );
  const [dmSearchOpen, setDmSearchOpen] = useState(false);
  const [userSearchInput, setUserSearchInput] = useState("");
  const [debouncedUserSearch, setDebouncedUserSearch] = useState("");

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [joinCodeOpen, setJoinCodeOpen] = useState(false);
  const [inviteCodeInput, setInviteCodeInput] = useState("");

  // Create form
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [groupSubject, setGroupSubject] = useState("Deep Work");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [goalHoursPerWeek, setGoalHoursPerWeek] = useState(10);
  const [maxMembers, setMaxMembers] = useState(50);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedUserSearch(userSearchInput.trim()), 220);
    return () => clearTimeout(t);
  }, [userSearchInput]);

  useEffect(() => {
    if (searchParams.get("tab") === "direct") {
      setHubTab("direct");
    }
  }, [searchParams]);

  useEffect(() => {
    const codeParam = searchParams.get("code");
    if (codeParam) {
      setInviteCodeInput(codeParam.toUpperCase());
      setJoinCodeOpen(true);
    }
  }, [searchParams]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["groups", debouncedSearch, subject, session?.user?.email || "guest"],
    enabled: authStatus !== "loading",
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const qs = new URLSearchParams();
      if (debouncedSearch) qs.set("q", debouncedSearch);
      if (subject !== "All") qs.set("subject", subject);
      const res = await fetch(`/api/groups?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed to load study groups");
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/groups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          subject: groupSubject,
          visibility,
          goalHoursPerWeek: Number(goalHoursPerWeek),
          maxMembers: Number(maxMembers),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to create study group");
      return json;
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      toast.success(`Study group "${created.name}" created!`);
      setCreateOpen(false);
      setName("");
      setDescription("");
      router.push(`/groups/${created.id}`);
    },
    onError: (err: any) => toast.error(err.message || "Could not create group"),
  });

  const joinMutation = useMutation({
    mutationFn: async (payload: { groupId?: string; inviteCode?: string }) => {
      const res = await fetch("/api/groups/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to join study group");
      return json;
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      toast.success(
        res.alreadyMember
          ? `Opened "${res.name}"`
          : `Joined "${res.name}"!`
      );
      setJoinCodeOpen(false);
      setInviteCodeInput("");
      router.push(`/groups/${res.groupId}`);
    },
    onError: (err: any) => toast.error(err.message || "Could not join group"),
  });

  const {
    data: dmData,
    isLoading: dmLoading,
    refetch: refetchDms,
  } = useQuery({
    queryKey: ["dmConversations", session?.user?.email || "guest"],
    enabled: Boolean(session?.user) && hubTab === "direct",
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const res = await fetch("/api/messages", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load direct conversations");
      return res.json();
    },
  });

  const { data: userSearchData, isLoading: searchingUsers } = useQuery({
    queryKey: ["dmUserSearch", debouncedUserSearch],
    enabled: Boolean(session?.user) && dmSearchOpen,
    staleTime: 10 * 1000,
    queryFn: async () => {
      const res = await fetch(
        `/api/messages/users?q=${encodeURIComponent(debouncedUserSearch)}`,
        { cache: "no-store" }
      );
      if (!res.ok) throw new Error("Search failed");
      return res.json();
    },
  });

  const startDmMutation = useMutation({
    mutationFn: async (payload: { userId?: string; username?: string }) => {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not start direct chat");
      return json;
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["dmConversations"] });
      setDmSearchOpen(false);
      setUserSearchInput("");
      router.push(`/groups/dm/${res.conversation.id}`);
    },
    onError: (err: any) => toast.error(err.message || "Could not start chat"),
  });

  const dmConversations: any[] = dmData?.conversations || [];
  const foundUsers: any[] = userSearchData?.users || [];

  const copyInviteCode = async (code: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success(`Invite code ${code} copied!`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      toast.error("Could not copy code");
    }
  };

  const myGroups: any[] = data?.myGroups || [];
  const publicGroups: any[] = data?.publicGroups || [];

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-20 animate-fade-in text-white">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-emerald-400 mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Live Study Rooms • AES-256-GCM Encrypted Chat</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2.5">
            <Users className="w-6 h-6 text-white" />
            <span>Study Groups</span>
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Study together with live focus timers, shared weekly rankings, and encrypted group chat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (!session?.user) {
                toast.info("Sign in first to join a group with an invite code.");
                router.push("/login");
                return;
              }
              setJoinCodeOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/[0.12] text-xs font-semibold text-white transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
            <span>Join by Code</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!session?.user) {
                toast.info("Sign in first to start an encrypted direct chat.");
                router.push("/login");
                return;
              }
              setDmSearchOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-semibold text-emerald-200 transition-colors"
          >
            <MessageSquareLock className="w-3.5 h-3.5 text-emerald-400" />
            <span>Message User</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!session?.user) {
                toast.info("Sign in first to create a study group.");
                router.push("/login");
                return;
              }
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold transition-colors shadow-lg"
          >
            <Plus className="w-4 h-4" />
            <span>Create Group</span>
          </button>
        </div>
      </div>

      {/* Hub Mode Tabs: Groups vs 1-on-1 Direct Messages */}
      <div className="flex items-center gap-2 border-b border-white/[0.08] pb-3">
        <button
          type="button"
          onClick={() => setHubTab("groups")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all ${
            hubTab === "groups"
              ? "bg-white text-black shadow"
              : "bg-neutral-900/70 border border-neutral-800 text-neutral-400 hover:text-white"
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Study Groups</span>
        </button>
        <button
          type="button"
          onClick={() => setHubTab("direct")}
          className={`px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all ${
            hubTab === "direct"
              ? "bg-emerald-400 text-black shadow"
              : "bg-neutral-900/70 border border-neutral-800 text-neutral-400 hover:text-white"
          }`}
        >
          <MessageSquareLock className="w-3.5 h-3.5" />
          <span>Direct Messages</span>
          {dmConversations.length > 0 && (
            <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
              hubTab === "direct" ? "bg-black/15 text-black" : "bg-white/10 text-neutral-300"
            }`}>
              {dmConversations.length}
            </span>
          )}
        </button>
      </div>

      {/* Guest Notice */}
      {authStatus !== "loading" && !session?.user && (
        <div className="p-5 rounded-3xl bg-neutral-950/80 border border-white/[0.1] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Sign in to Join &amp; Chat Securely</h3>
              <p className="text-xs text-neutral-400">
                Browse public study groups below, or sign in to create groups, study live, and use encrypted chat.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/login"
              className="px-4 py-2 rounded-xl border border-neutral-800 hover:border-neutral-600 text-xs font-semibold text-white transition-colors"
            >
              Sign In
            </Link>
            <Link
              href="/register"
              className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold transition-colors"
            >
              Create Account
            </Link>
          </div>
        </div>
      )}

      {/* Direct Messages Tab */}
      {hubTab === "direct" && (
        <section className="space-y-4">
          {!session?.user ? (
            <div className="p-10 rounded-3xl bg-neutral-950/70 border border-white/[0.08] text-center space-y-3">
              <MessageSquareLock className="w-8 h-8 text-emerald-400 mx-auto" />
              <h2 className="text-base font-bold text-white">Private Encrypted Direct Messages</h2>
              <p className="text-xs text-neutral-400 max-w-md mx-auto">
                Sign in to message any FocusDesk scholar privately with automatic AES-256-GCM encryption handled by our server.
              </p>
              <Link
                href="/login"
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200"
              >
                Sign In to Chat
              </Link>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-300">
                    Your Encrypted Direct Chats ({dmConversations.length})
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    1-on-1 conversations with a unique AES-256-GCM key per user pair.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => refetchDms()}
                    className="px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs text-neutral-300"
                  >
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => setDmSearchOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-black text-xs font-bold"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>New Encrypted DM</span>
                  </button>
                </div>
              </div>

              {dmLoading ? (
                <div className="p-12 rounded-3xl bg-neutral-950/60 border border-neutral-800 flex items-center justify-center gap-2 text-xs text-neutral-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading encrypted conversations...</span>
                </div>
              ) : dmConversations.length === 0 ? (
                <div className="p-10 rounded-3xl bg-neutral-950/60 border border-dashed border-neutral-800 text-center space-y-3">
                  <MessageSquareLock className="w-8 h-8 text-emerald-400/80 mx-auto" />
                  <p className="text-sm font-semibold text-neutral-200">
                    No direct messages yet
                  </p>
                  <p className="text-xs text-neutral-500 max-w-md mx-auto">
                    Find any scholar by name or @username to start a private, encrypted 1-on-1 study chat.
                  </p>
                  <button
                    type="button"
                    onClick={() => setDmSearchOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-black text-xs font-bold"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>Find a Scholar</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {dmConversations.map((c) => (
                    <Link
                      key={c.id}
                      href={`/groups/dm/${c.id}`}
                      className="group p-5 rounded-3xl bg-neutral-950/80 border border-white/[0.1] hover:border-emerald-500/40 transition-all flex items-center justify-between gap-3 shadow-xl"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-neutral-800 border border-neutral-700 overflow-hidden flex items-center justify-center font-bold text-sm shrink-0">
                          {c.peer.avatar ? (
                            <img
                              src={c.peer.avatar}
                              alt={c.peer.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            (c.peer.name || "S")[0].toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-white truncate">
                            {c.peer.name}
                          </h3>
                          <p className="text-[11px] text-neutral-400 font-mono truncate">
                            @{c.peer.username}
                          </p>
                          <div className="flex items-center gap-1.5 text-[10px] text-emerald-400 mt-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>
                              {c.lastMessageAt
                                ? `Active ${new Date(c.lastMessageAt).toLocaleDateString()}`
                                : "AES-256-GCM encrypted"}
                            </span>
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-neutral-500 group-hover:text-emerald-300 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Error Banner */}
      {hubTab === "groups" && isError && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3 text-xs text-rose-200">
          <span>Could not load study groups. Please try again.</span>
          <button
            type="button"
            onClick={() => refetch()}
            className="px-3 py-1.5 rounded-lg bg-white text-black font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      {/* My Groups */}
      {hubTab === "groups" && session?.user && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-300">
              My Study Groups ({myGroups.length})
            </h2>
          </div>

          {myGroups.length === 0 && !isLoading ? (
            <div className="p-8 rounded-3xl bg-neutral-950/60 border border-dashed border-neutral-800 text-center space-y-3">
              <p className="text-sm font-semibold text-neutral-200">
                You haven&apos;t joined any study groups yet
              </p>
              <p className="text-xs text-neutral-500 max-w-md mx-auto">
                Create a private room for your friends with an encrypted invite code, or join any public group below.
              </p>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Your First Group</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {myGroups.map((g) => (
                <Link
                  key={g.id}
                  href={`/groups/${g.id}`}
                  className="group p-5 rounded-3xl bg-neutral-950/80 border border-white/[0.1] hover:border-white/25 transition-all flex flex-col justify-between gap-4 shadow-xl"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] text-[10px] font-semibold text-neutral-300">
                        {g.subject}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {g.visibility === "private" ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-amber-300 font-medium">
                            <Lock className="w-3 h-3" /> Private
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-neutral-400">
                            <Globe className="w-3 h-3" /> Public
                          </span>
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-white group-hover:text-neutral-100 truncate">
                        {g.name}
                      </h3>
                      <p className="text-xs text-neutral-400 line-clamp-2 mt-1">
                        {g.description || "Encrypted study room for focused sessions."}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-white/[0.07]">
                    <div className="flex items-center justify-between text-[11px] text-neutral-400">
                      <span className="flex items-center gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            g.studyingNow > 0 ? "bg-emerald-400 animate-pulse" : "bg-neutral-600"
                          }`}
                        />
                        <span className={g.studyingNow > 0 ? "text-emerald-300 font-medium" : ""}>
                          {g.studyingNow} studying now
                        </span>
                      </span>
                      <span className="font-mono">
                        {g.memberCount}/{g.maxMembers} members
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={(e) => copyInviteCode(g.inviteCode, e)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-[11px] font-mono text-neutral-300 transition-colors"
                        title="Copy invite code"
                      >
                        {copiedCode === g.inviteCode ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{g.inviteCode}</span>
                      </button>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-white group-hover:translate-x-0.5 transition-transform">
                        Enter Room <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Discover Public Groups */}
      {hubTab === "groups" && (
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-300">
            Discover Public Groups
          </h2>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search groups or topics..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-neutral-950 border border-white/[0.1] text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white/30"
            />
          </div>
        </div>

        {/* Subject Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {SUBJECT_FILTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSubject(s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-colors ${
                subject === s
                  ? "bg-white text-black font-semibold"
                  : "bg-neutral-900/70 border border-neutral-800 text-neutral-400 hover:text-white"
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="p-12 rounded-3xl bg-neutral-950/60 border border-neutral-800 flex items-center justify-center gap-2 text-xs text-neutral-400">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading study groups...</span>
          </div>
        ) : publicGroups.length === 0 ? (
          <div className="p-10 rounded-3xl bg-neutral-950/60 border border-neutral-800 text-center space-y-2">
            <p className="text-sm font-semibold text-neutral-300">No public groups found</p>
            <p className="text-xs text-neutral-500">
              Try a different search filter or create a new study group for this subject.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {publicGroups.map((g) => (
              <div
                key={g.id}
                className="p-5 rounded-3xl bg-neutral-950/60 border border-white/[0.08] hover:border-white/[0.18] transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-[10px] font-semibold text-neutral-300">
                      {g.subject}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10px] text-neutral-400 font-mono">
                      <Target className="w-3 h-3 text-neutral-500" />
                      {g.goalHoursPerWeek}h/wk
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-white truncate">{g.name}</h3>
                    <p className="text-xs text-neutral-400 line-clamp-2 mt-1">
                      {g.description || "Join fellow learners for calm, focused study blocks."}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
                  <div className="text-[11px] text-neutral-400 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          g.studyingNow > 0 ? "bg-emerald-400 animate-pulse" : "bg-neutral-600"
                        }`}
                      />
                      <span>{g.studyingNow} studying</span>
                    </div>
                    <div className="font-mono text-[10px] text-neutral-500">
                      {g.memberCount}/{g.maxMembers} members
                    </div>
                  </div>

                  {g.isMember ? (
                    <Link
                      href={`/groups/${g.id}`}
                      className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                    >
                      <span>Open</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={joinMutation.isPending || g.memberCount >= g.maxMembers}
                      onClick={() => {
                        if (!session?.user) {
                          toast.info("Sign in to join this study group.");
                          router.push("/login");
                          return;
                        }
                        joinMutation.mutate({ groupId: g.id });
                      }}
                      className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold transition-colors disabled:opacity-40"
                    >
                      {g.memberCount >= g.maxMembers ? "Full" : "Join"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* Create Group Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#0a0a0f] border border-white/[0.12] p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Create Study Group</h2>
                <p className="text-xs text-neutral-400">
                  Generates a unique AES-256-GCM encryption key for your chat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="block text-neutral-400 mb-1 font-medium">Group Name</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Late Night Physics Squad"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-white placeholder-neutral-500 focus:outline-none focus:border-white/40"
                />
              </div>

              <div>
                <label className="block text-neutral-400 mb-1 font-medium">Description</label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What are you studying together?"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-white placeholder-neutral-500 focus:outline-none focus:border-white/40 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-400 mb-1 font-medium">Subject</label>
                  <select
                    value={groupSubject}
                    onChange={(e) => setGroupSubject(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-white focus:outline-none focus:border-white/40"
                  >
                    {SUBJECT_FILTERS.filter((s) => s !== "All").map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-400 mb-1 font-medium">Visibility</label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as "public" | "private")}
                    className="w-full px-3 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-white focus:outline-none focus:border-white/40"
                  >
                    <option value="public">Public (Discoverable)</option>
                    <option value="private">Private (Invite Only)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-400 mb-1 font-medium">
                    Weekly Goal (hrs)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={goalHoursPerWeek}
                    onChange={(e) => setGoalHoursPerWeek(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-white focus:outline-none focus:border-white/40"
                  />
                </div>
                <div>
                  <label className="block text-neutral-400 mb-1 font-medium">Max Members</label>
                  <input
                    type="number"
                    min={2}
                    max={100}
                    value={maxMembers}
                    onChange={(e) => setMaxMembers(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-white focus:outline-none focus:border-white/40"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-neutral-800 text-neutral-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="px-5 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  {createMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Create Room</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join by Invite Code Modal */}
      {joinCodeOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#0a0a0f] border border-white/[0.12] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-400" />
                <span>Join by Invite Code</span>
              </h2>
              <button
                type="button"
                onClick={() => setJoinCodeOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!inviteCodeInput.trim()) return;
                joinMutation.mutate({ inviteCode: inviteCodeInput.trim().toUpperCase() });
              }}
              className="space-y-4"
            >
              <input
                type="text"
                required
                value={inviteCodeInput}
                onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                placeholder="FD-8A3C92"
                className="w-full px-4 py-3 rounded-xl bg-neutral-900 border border-neutral-800 text-center font-mono text-sm tracking-widest text-white placeholder-neutral-600 focus:outline-none focus:border-white/40 uppercase"
              />

              <button
                type="submit"
                disabled={joinMutation.isPending}
                className="w-full py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {joinMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Join Study Group</span>
              </button>
            </form>
          </div>
        </div>
      )}
      {/* New Encrypted Direct Message Modal */}
      {dmSearchOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#0a0a0f] border border-white/[0.12] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <MessageSquareLock className="w-4 h-4 text-emerald-400" />
                  <span>Start Encrypted Direct Chat</span>
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Search any scholar by name or @username.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDmSearchOpen(false)}
                className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/[0.08]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={userSearchInput}
                onChange={(e) => setUserSearchInput(e.target.value)}
                placeholder="Type a name or @username..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-400/50"
              />
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-white/[0.06] rounded-2xl border border-white/[0.06] bg-neutral-950/60">
              {searchingUsers ? (
                <div className="p-6 flex items-center justify-center gap-2 text-xs text-neutral-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Searching scholars...</span>
                </div>
              ) : foundUsers.length === 0 ? (
                <div className="p-6 text-center text-xs text-neutral-500">
                  No matching scholars found.
                </div>
              ) : (
                foundUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    disabled={startDmMutation.isPending}
                    onClick={() => startDmMutation.mutate({ userId: u.id })}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.05] text-left transition-colors disabled:opacity-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-neutral-800 border border-neutral-700 overflow-hidden flex items-center justify-center font-bold text-xs shrink-0">
                        {u.avatar ? (
                          <img
                            src={u.avatar}
                            alt={u.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          (u.name || "S")[0].toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-white truncate block">
                          {u.name}
                        </span>
                        <span className="text-[11px] font-mono text-neutral-400 truncate block">
                          @{u.username}
                        </span>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300 shrink-0">
                      Chat
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GroupsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center text-neutral-400 text-sm">
          Loading study groups...
        </div>
      }
    >
      <GroupsHubContent />
    </Suspense>
  );
}
