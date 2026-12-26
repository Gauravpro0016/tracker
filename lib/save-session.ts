import { getStorageItem, setStorageItem } from "@/lib/storage";
import { formatDurationHuman } from "@/lib/utils";
import { toast } from "sonner";

export interface StudySessionPayload {
  subjectId?: string | null;
  task: string;
  mode: "stopwatch" | "countdown" | "pomodoro";
  durationSeconds: number;
  startedAt: string;
  endedAt: string;
  notes?: string;
}

export function invalidateStudyCaches(queryClient?: any): void {
  if (!queryClient) return;
  const keys = [
    "sessions",
    "analytics",
    "streak",
    "goals",
    "credits",
    "userProfile",
    "weeklyReport",
    "leaderboard",
    "publicProfile",
  ];
  for (const key of keys) {
    queryClient.invalidateQueries({ queryKey: [key] });
  }
  queryClient.refetchQueries({ queryKey: ["analytics"] });
  queryClient.refetchQueries({ queryKey: ["weeklyReport"] });
  queryClient.refetchQueries({ queryKey: ["leaderboard"] });
  queryClient.refetchQueries({ queryKey: ["credits"] });
  queryClient.refetchQueries({ queryKey: ["goals"] });
}

export async function saveStudySession(
  sessionData: StudySessionPayload,
  queryClient?: any
): Promise<void> {
  let savedToServer = false;
  let serverErrorMessage: string | null = null;
  let newlyUnlocked: Array<{ id: string; title: string; creditsReward: number }> = [];

  try {
    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sessionData),
    });

    if (res.ok) {
      savedToServer = true;
      const data = await res.json().catch(() => null);
      if (data?.newlyUnlocked && Array.isArray(data.newlyUnlocked)) {
        newlyUnlocked = data.newlyUnlocked;
      }
    } else if (res.status !== 401) {
      const errData = await res.json().catch(() => null);
      serverErrorMessage = errData?.error || `Server returned HTTP ${res.status}`;
    }
  } catch {
    // Offline or network error -> fall back to local guest storage
  }

  if (!savedToServer) {
    const existing = getStorageItem<any[]>("focusdesk-guest-sessions", []);
    existing.unshift({
      ...sessionData,
      id: `local-session-${Date.now()}`,
      createdAt: new Date().toISOString(),
    });
    setStorageItem("focusdesk-guest-sessions", existing);
  }

  invalidateStudyCaches(queryClient);

  const durationStr = formatDurationHuman(sessionData.durationSeconds);
  if (serverErrorMessage) {
    toast.warning(
      `Saved locally (+${durationStr}), cloud sync failed: ${serverErrorMessage}`
    );
  } else {
    toast.success(`Study session saved! (+${durationStr} added to studied)`);
  }

  if (newlyUnlocked.length > 0) {
    const totalBonus = newlyUnlocked.reduce((sum, a) => sum + (a.creditsReward || 0), 0);
    const names = newlyUnlocked.map((a) => a.title).join(", ");
    toast.success(`🏆 Achievement Unlocked: ${names} (+${totalBonus} AI Credits!)`, {
      duration: 6000,
    });
  }
}

/**
 * Uploads any offline/guest sessions to MongoDB Atlas once the user is authenticated.
 */
export async function syncGuestSessionsToServer(queryClient?: any): Promise<number> {
  if (typeof window === "undefined") return 0;
  const guestSessions = getStorageItem<any[]>("focusdesk-guest-sessions", []);
  if (!guestSessions || guestSessions.length === 0) return 0;

  let syncedCount = 0;
  const remaining: any[] = [];

  for (const session of guestSessions) {
    try {
      const res = await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectId: session.subjectId || null,
          task: session.task || "Study Session",
          mode: session.mode || "stopwatch",
          durationSeconds: session.durationSeconds || 60,
          startedAt: session.startedAt || new Date().toISOString(),
          endedAt: session.endedAt || new Date().toISOString(),
          notes: session.notes || "",
        }),
      });

      if (res.ok) {
        syncedCount++;
      } else {
        remaining.push(session);
      }
    } catch {
      remaining.push(session);
    }
  }

  setStorageItem("focusdesk-guest-sessions", remaining);

  if (syncedCount > 0) {
    invalidateStudyCaches(queryClient);
  }

  return syncedCount;
}
