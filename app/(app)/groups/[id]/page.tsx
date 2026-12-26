"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Users,
  Lock,
  Globe,
  Copy,
  Check,
  Play,
  Pause,
  Coffee,
  Trophy,
  Flame,
  MessageSquareLock,
  Settings,
  LogOut,
  Trash2,
  RefreshCw,
  Loader2,
  Save,
  ShieldCheck,
  Pin,
  UserMinus,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import EncryptedGroupChat from "@/components/groups/EncryptedGroupChat";
import MessageUserButton from "@/components/messages/MessageUserButton";
import { saveStudySession } from "@/lib/save-session";
import { formatTime } from "@/lib/utils";

const SUBJECT_CHOICES = [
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

function formatElapsedSince(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return "00:00";
  const start = new Date(iso).getTime();
  if (Number.isNaN(start)) return "00:00";
  const secs = Math.max(0, Math.floor((nowMs - start) / 1000));
  return formatTime(secs, false);
}

export default function GroupRoomPage() {
  const params = useParams();
  const groupId = typeof params?.id === "string" ? params.id : "";
  const router = useRouter();
  const { data: session, status: authStatus } = useSession();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<"room" | "chat" | "leaderboard" | "settings">("room");
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [nowTick, setNowTick] = useState(Date.now());

  // Local group focus state
  const [myStatus, setMyStatus] = useState<"studying" | "break" | "idle">("idle");
  const [myTask, setMyTask] = useState("");
  const [myFocusStartedAt, setMyFocusStartedAt] = useState<string | null>(null);
  const [loggingSession, setLoggingSession] = useState(false);
  const hydratedPresenceRef = React.useRef<string | null>(null);
  const myTaskRef = React.useRef("");
  const myStatusRef = React.useRef<"studying" | "break" | "idle">("idle");
  const myFocusStartedAtRef = React.useRef<string | null>(null);

  useEffect(() => {
    myTaskRef.current = myTask;
  }, [myTask]);
  useEffect(() => {
    myStatusRef.current = myStatus;
  }, [myStatus]);
  useEffect(() => {
    myFocusStartedAtRef.current = myFocusStartedAt;
  }, [myFocusStartedAt]);

  // Settings form state
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editSubject, setEditSubject] = useState("General");
  const [editVisibility, setEditVisibility] = useState<"public" | "private">("public");
  const [editNotice, setEditNotice] = useState("");
  const [editGoal, setEditGoal] = useState(10);

  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["groupRoom", groupId, session?.user?.email || "guest"],
    enabled: Boolean(groupId) && authStatus !== "loading",
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: 15000,
    queryFn: async () => {
      const res = await fetch(`/api/groups/${encodeURIComponent(groupId)}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to load group");
      return json;
    },
  });

  const group = data?.group;
  const members: any[] = data?.members || [];
  const leaderboard: any[] = data?.leaderboard || [];

  useEffect(() => {
    if (!group) return;
    setEditName(group.name || "");
    setEditDesc(group.description || "");
    setEditSubject(group.subject || "General");
    setEditVisibility(group.visibility || "public");
    setEditNotice(group.pinnedNotice || "");
    setEditGoal(group.goalHoursPerWeek || 10);
  }, [group?.id, group?.name, group?.description, group?.subject, group?.visibility, group?.pinnedNotice, group?.goalHoursPerWeek]);

  // Hydrate my own live presence once from server before heartbeats start (prevents wiping active status on reload)
  useEffect(() => {
    if (!group?.isMember || !group?.currentUserId || hydratedPresenceRef.current === groupId) {
      return;
    }
    const me = members.find((m) => m.userId === group.currentUserId);
    if (!me) return;
    hydratedPresenceRef.current = groupId;
    if (me.focusStatus === "studying" || me.focusStatus === "break") {
      setMyStatus(me.focusStatus);
      setMyTask(me.activeTask || "");
      setMyFocusStartedAt(me.activeStartedAt || null);
      myStatusRef.current = me.focusStatus;
      myTaskRef.current = me.activeTask || "";
      myFocusStartedAtRef.current = me.activeStartedAt || null;
    }
  }, [group?.isMember, group?.currentUserId, groupId, members]);

  // Keep presence heartbeat alive without POSTing on every keystroke
  useEffect(() => {
    if (!group?.isMember || !session?.user || hydratedPresenceRef.current !== groupId) return;

    const sendHeartbeat = () => {
      if (document.visibilityState !== "visible") return;
      void fetch(`/api/groups/${encodeURIComponent(groupId)}/presence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          focusStatus: myStatusRef.current,
          activeTask: myTaskRef.current,
          startedAt: myStatusRef.current === "studying" ? myFocusStartedAtRef.current : null,
        }),
      }).catch(() => {});
    };

    const hb = setInterval(sendHeartbeat, 30000);
    return () => clearInterval(hb);
  }, [group?.isMember, session?.user, groupId, myStatus]);

  const updatePresence = async (nextStatus: "studying" | "break" | "idle") => {
    const startIso =
      nextStatus === "studying" ? myFocusStartedAt || new Date().toISOString() : null;
    setMyStatus(nextStatus);
    setMyFocusStartedAt(startIso);

    try {
      const res = await fetch(`/api/groups/${groupId}/presence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          focusStatus: nextStatus,
          activeTask: myTask,
          startedAt: startIso,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || "Could not update status");
        return;
      }
      void refetch();
    } catch {
      toast.error("Network error updating focus status");
    }
  };

  const handleFinishAndLogSession = async () => {
    if (!myFocusStartedAt || loggingSession) return;
    const elapsedSecs = Math.floor((Date.now() - new Date(myFocusStartedAt).getTime()) / 1000);
    if (elapsedSecs < 10) {
      toast.info("Focus for at least 10 seconds before logging a session.");
      return;
    }

    setLoggingSession(true);
    try {
      await saveStudySession(
        {
          task: myTask.trim() || `Group Study: ${group?.name || "Room"}`,
          mode: "stopwatch",
          durationSeconds: Math.min(86400, elapsedSecs),
          startedAt: myFocusStartedAt,
          endedAt: new Date().toISOString(),
          notes: `Studied together in ${group?.name || "FocusDesk group"}`,
        },
        queryClient
      );
      await updatePresence("idle");
    } finally {
      setLoggingSession(false);
    }
  };

  const joinPublicMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/groups/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupId }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not join group");
      return json;
    },
    onSuccess: () => {
      toast.success("Joined study group!");
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      void refetch();
    },
    onError: (err: any) => toast.error(err.message),
  });

  const updateSettingsMutation = useMutation({
    mutationFn: async (payload: Record<string, any>) => {
      const res = await fetch(`/api/groups/${groupId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not update settings");
      return json;
    },
    onSuccess: (updated, vars) => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      void refetch();
      toast.success(
        vars.regenerateInviteCode
          ? `New invite code: ${updated.inviteCode}`
          : "Group settings updated!"
      );
    },
    onError: (err: any) => toast.error(err.message),
  });

  const leaveMutation = useMutation({
    mutationFn: async (kickUserId?: string) => {
      const url = kickUserId
        ? `/api/groups/${groupId}/leave?memberId=${encodeURIComponent(kickUserId)}`
        : `/api/groups/${groupId}/leave`;
      const res = await fetch(url, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Request failed");
      return { ...json, kicked: Boolean(kickUserId) };
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      if (res.kicked) {
        toast.success("Member removed");
        void refetch();
      } else {
        toast.success(res.groupDeleted ? "Group closed" : "Left study group");
        router.push("/groups");
      }
    },
    onError: (err: any) => toast.error(err.message),
  });

  const deleteGroupMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/groups/${groupId}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Failed to delete group");
      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["groups"] });
      toast.success("Study group deleted");
      router.push("/groups");
    },
    onError: (err: any) => toast.error(err.message),
  });

  const copyInviteLink = async () => {
    if (!group?.inviteCode) return;
    const link = `${window.location.origin}/groups?code=${group.inviteCode}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedInvite(true);
      toast.success("Invite link copied!");
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      toast.error("Could not copy link");
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-[55vh] flex items-center justify-center gap-2 text-sm text-neutral-400">
        <Loader2 className="w-5 h-5 animate-spin" />
        <span>Loading study room...</span>
      </div>
    );
  }

  if (isError || !group) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto text-neutral-400">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-white">Cannot Open Study Group</h2>
        <p className="text-xs text-neutral-400">
          {(error as Error)?.message || "This group does not exist or requires an invite code."}
        </p>
        <Link
          href="/groups"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Study Groups</span>
        </Link>
      </div>
    );
  }

  const isOwnerOrAdmin = group.myRole === "owner" || group.myRole === "admin";
  const isOwner = group.myRole === "owner";

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-20 animate-fade-in text-white">
      {/* Top Group Header */}
      <div className="p-5 sm:p-6 rounded-3xl bg-neutral-950/80 border border-white/[0.1] backdrop-blur-md shadow-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <Link
              href="/groups"
              className="inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Study Groups</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight truncate">
                {group.name}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-white/[0.07] border border-white/[0.1] text-[11px] font-semibold text-neutral-200">
                {group.subject}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-semibold text-emerald-300">
                <ShieldCheck className="w-3 h-3" />
                {group.encryption}
              </span>
            </div>

            {group.description && (
              <p className="text-xs sm:text-sm text-neutral-400 max-w-2xl">
                {group.description}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="px-3.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  group.studyingNow > 0 ? "bg-emerald-400 animate-pulse" : "bg-neutral-600"
                }`}
              />
              <span className="font-mono font-bold text-white">{group.studyingNow}</span>
              <span className="text-neutral-400">studying</span>
            </div>

            <div className="px-3.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-neutral-400" />
              <span className="font-mono font-bold text-white">
                {group.memberCount}/{group.maxMembers}
              </span>
            </div>

            {group.isMember && group.inviteCode && (
              <button
                type="button"
                onClick={copyInviteLink}
                className="px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
              >
                {copiedInvite ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span>Invite ({group.inviteCode})</span>
              </button>
            )}

            {!group.isMember && (
              <button
                type="button"
                onClick={() => {
                  if (!session?.user) {
                    toast.info("Sign in to join this group.");
                    router.push("/login");
                    return;
                  }
                  joinPublicMutation.mutate();
                }}
                className="px-5 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold"
              >
                Join Study Group
              </button>
            )}
          </div>
        </div>

        {/* Pinned Study Notice */}
        {group.pinnedNotice && (
          <div className="px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center gap-2 text-xs text-amber-200">
            <Pin className="w-3.5 h-3.5 shrink-0 text-amber-400" />
            <span>{group.pinnedNotice}</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {(
          [
            { id: "room", label: "Study Room", icon: Play },
            { id: "chat", label: "Encrypted Chat", icon: MessageSquareLock },
            { id: "leaderboard", label: "Group Rankings", icon: Trophy },
            { id: "settings", label: "Members & Settings", icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-all ${
                activeTab === tab.id
                  ? "bg-white text-black shadow"
                  : "bg-neutral-900/70 border border-neutral-800 text-neutral-400 hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Live Study Room */}
      {activeTab === "room" && (
        <div className="space-y-5">
          {/* Your Focus Control Bar */}
          {group.isMember && (
            <div className="p-5 rounded-3xl bg-neutral-950/80 border border-white/[0.1] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      myStatus === "studying"
                        ? "bg-emerald-400 animate-pulse"
                        : myStatus === "break"
                        ? "bg-amber-400"
                        : "bg-neutral-600"
                    }`}
                  />
                  <span className="text-xs font-bold uppercase tracking-wider text-neutral-300">
                    {myStatus === "studying"
                      ? `Studying together • ${formatElapsedSince(myFocusStartedAt, nowTick)}`
                      : myStatus === "break"
                      ? "On a short break"
                      : "Ready to focus with group"}
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={120}
                  value={myTask}
                  onChange={(e) => setMyTask(e.target.value)}
                  placeholder="What are you working on? (shared with group)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-white/30"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {myStatus !== "studying" ? (
                  <button
                    type="button"
                    onClick={() => updatePresence("studying")}
                    className="px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-black text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-black" />
                    <span>Start Focusing</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => updatePresence("break")}
                      className="px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Coffee className="w-3.5 h-3.5" />
                      <span>Break</span>
                    </button>
                    <button
                      type="button"
                      disabled={loggingSession}
                      onClick={handleFinishAndLogSession}
                      className="px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {loggingSession ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>Finish &amp; Log</span>
                    </button>
                  </>
                )}

                {myStatus !== "idle" && (
                  <button
                    type="button"
                    onClick={() => updatePresence("idle")}
                    className="px-3.5 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs text-neutral-300 inline-flex items-center gap-1.5"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    <span>Stop</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Member Presence Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {members.map((m) => (
              <div
                key={m.memberId}
                className={`p-4 rounded-2xl border flex flex-col gap-3 ${
                  m.focusStatus === "studying"
                    ? "bg-emerald-950/20 border-emerald-500/30"
                    : m.focusStatus === "break"
                    ? "bg-amber-950/15 border-amber-500/25"
                    : "bg-neutral-950/60 border-white/[0.08]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-2xl bg-neutral-800 border border-neutral-700 overflow-hidden flex items-center justify-center font-bold text-sm">
                      {m.avatar ? (
                        <img src={m.avatar} alt={m.name} className="w-full h-full object-cover" />
                      ) : (
                        (m.name || "S")[0].toUpperCase()
                      )}
                    </div>
                    <span
                      className={`w-3 h-3 rounded-full border-2 border-black absolute -bottom-0.5 -right-0.5 ${
                        m.focusStatus === "studying"
                          ? "bg-emerald-400"
                          : m.focusStatus === "break"
                          ? "bg-amber-400"
                          : m.isOnline
                          ? "bg-sky-400"
                          : "bg-neutral-600"
                      }`}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/u/${encodeURIComponent(m.username)}`}
                        className="font-bold text-sm text-white hover:underline truncate"
                      >
                        {m.name}
                      </Link>
                      {m.role !== "member" && (
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] uppercase font-semibold text-neutral-300">
                          {m.role}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-neutral-400 flex items-center gap-2 mt-0.5">
                      <span className="capitalize">
                        {m.focusStatus === "studying"
                          ? "Studying"
                          : m.focusStatus === "break"
                          ? "On Break"
                          : m.isOnline
                          ? "Online"
                          : "Away"}
                      </span>
                      {m.streak > 0 && (
                        <span className="text-amber-400 inline-flex items-center gap-0.5 font-mono">
                          <Flame className="w-3 h-3 fill-amber-500" />
                          {m.streak}d
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.06]">
                  <span className="text-neutral-400 truncate max-w-[65%]">
                    {m.activeTask || `${m.weekHours}h this week`}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {m.focusStatus === "studying" && m.activeStartedAt ? (
                      <span className="font-mono font-bold text-emerald-300">
                        {formatElapsedSince(m.activeStartedAt, nowTick)}
                      </span>
                    ) : (
                      <span className="font-mono text-neutral-500">{m.weekHours}h</span>
                    )}
                    {m.userId !== group.currentUserId && (
                      <MessageUserButton
                        userId={m.userId}
                        username={m.username}
                        compact
                      />
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Encrypted Chat */}
      {activeTab === "chat" && (
        group.isMember ? (
          <EncryptedGroupChat
            groupId={group.id}
            currentUserId={group.currentUserId}
            myRole={group.myRole}
          />
        ) : (
          <div className="p-12 rounded-3xl bg-neutral-950/70 border border-white/[0.08] text-center space-y-3">
            <Lock className="w-8 h-8 text-emerald-400 mx-auto" />
            <h3 className="text-base font-bold text-white">Encrypted Group Chat</h3>
            <p className="text-xs text-neutral-400 max-w-sm mx-auto">
              Only verified group members can decrypt and send messages in this study room.
            </p>
            <button
              type="button"
              onClick={() => {
                if (!session?.user) {
                  router.push("/login");
                  return;
                }
                joinPublicMutation.mutate();
              }}
              className="px-5 py-2.5 rounded-xl bg-white text-black text-xs font-bold"
            >
              Join to Unlock Chat
            </button>
          </div>
        )
      )}

      {/* Tab 3: Group Leaderboard */}
      {activeTab === "leaderboard" && (
        <div className="p-5 sm:p-6 rounded-3xl bg-neutral-950/80 border border-white/[0.1] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Weekly Group Leaderboard</span>
              </h3>
              <p className="text-xs text-neutral-400">
                Combined this week: <strong className="text-white font-mono">{group.totalGroupWeekHours}h</strong> across {group.memberCount} scholars
              </p>
            </div>
            <span className="text-xs text-neutral-400 font-mono">
              Goal: {group.goalHoursPerWeek}h/member
            </span>
          </div>

          <div className="divide-y divide-white/[0.06]">
            {leaderboard.map((m) => (
              <div
                key={m.userId}
                className="py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 text-center font-mono font-bold text-neutral-400">
                    #{m.rank}
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-neutral-800 border border-neutral-700 overflow-hidden flex items-center justify-center font-bold shrink-0">
                    {m.avatar ? (
                      <img src={m.avatar} alt={m.name} className="w-full h-full object-cover" />
                    ) : (
                      (m.name || "S")[0].toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/u/${encodeURIComponent(m.username)}`}
                      className="font-bold text-white hover:underline truncate block"
                    >
                      {m.name}
                    </Link>
                    <span className="text-[11px] text-neutral-500 font-mono">@{m.username}</span>
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  {m.streak > 0 && (
                    <span className="text-amber-400 font-mono font-semibold inline-flex items-center gap-0.5">
                      <Flame className="w-3.5 h-3.5 fill-amber-500" />
                      {m.streak}d
                    </span>
                  )}
                  <span className="font-mono font-bold text-white text-sm">
                    {m.weekHours}h
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Members & Settings */}
      {activeTab === "settings" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Members List */}
          <div className="p-5 sm:p-6 rounded-3xl bg-neutral-950/80 border border-white/[0.1] space-y-4">
            <h3 className="text-sm font-bold text-white">Members ({members.length})</h3>
            <div className="divide-y divide-white/[0.06]">
              {members.map((m) => (
                <div
                  key={m.memberId}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-neutral-800 border border-neutral-700 overflow-hidden flex items-center justify-center font-bold shrink-0">
                      {m.avatar ? (
                        <img src={m.avatar} alt={m.name} className="w-full h-full object-cover" />
                      ) : (
                        (m.name || "S")[0].toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="font-semibold text-white truncate block">{m.name}</span>
                      <span className="text-[10px] text-neutral-500 capitalize">
                        @{m.username} • {m.role}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {m.userId !== group.currentUserId && (
                      <MessageUserButton
                        userId={m.userId}
                        username={m.username}
                        compact
                      />
                    )}
                    {isOwnerOrAdmin &&
                      m.userId !== group.ownerId &&
                      m.userId !== group.currentUserId && (
                        <button
                          type="button"
                          onClick={() => leaveMutation.mutate(m.userId)}
                          className="p-1.5 rounded-lg text-neutral-500 hover:text-rose-400 hover:bg-rose-500/10"
                          title="Remove member"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>

            {group.isMember && (
              <div className="pt-3 border-t border-white/[0.08] flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("Leave this study group?")) leaveMutation.mutate(undefined);
                  }}
                  className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-200 inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave Group</span>
                </button>

                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        confirm(
                          "Permanently delete this study group and wipe all encrypted chat messages?"
                        )
                      ) {
                        deleteGroupMutation.mutate();
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Group</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Owner / Admin Settings */}
          <div className="p-5 sm:p-6 rounded-3xl bg-neutral-950/80 border border-white/[0.1] space-y-4">
            <h3 className="text-sm font-bold text-white">Group Settings</h3>

            {isOwnerOrAdmin ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateSettingsMutation.mutate({
                    name: editName,
                    description: editDesc,
                    subject: editSubject,
                    visibility: editVisibility,
                    pinnedNotice: editNotice,
                    goalHoursPerWeek: Number(editGoal),
                  });
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="block text-neutral-400 mb-1">Group Name</label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-white"
                  />
                </div>
                <div>
                  <label className="block text-neutral-400 mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={editDesc}
                    onChange={(e) => setEditDesc(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-white resize-none"
                  />
                </div>
                <div>
                  <label className="block text-neutral-400 mb-1">Pinned Study Notice</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={editNotice}
                    onChange={(e) => setEditNotice(e.target.value)}
                    placeholder="e.g. Mock exam Sunday 10am!"
                    className="w-full px-3.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-white"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={editSubject}
                    onChange={(e) => setEditSubject(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-white"
                  >
                    {SUBJECT_CHOICES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editVisibility}
                    onChange={(e) => setEditVisibility(e.target.value as "public" | "private")}
                    className="px-2.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-white"
                  >
                    <option value="public">Public</option>
                    <option value="private">Private</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editGoal}
                    onChange={(e) => setEditGoal(Number(e.target.value))}
                    className="px-2.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-white"
                    title="Weekly hours goal"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => updateSettingsMutation.mutate({ regenerateInviteCode: true })}
                    className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>New Invite Code</span>
                  </button>

                  <button
                    type="submit"
                    disabled={updateSettingsMutation.isPending}
                    className="px-5 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-3 text-xs text-neutral-400">
                <p>
                  Only the group owner or admins can edit group details or rotate the invite code.
                </p>
                {group.inviteCode && (
                  <button
                    type="button"
                    onClick={copyInviteLink}
                    className="px-4 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-white font-semibold inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Invite Link ({group.inviteCode})</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
