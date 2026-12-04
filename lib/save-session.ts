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

export async function saveStudySession(
  sessionData: StudySessionPayload,
  queryClient?: any
): Promise<void> {
  let savedToServer = false;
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
    }
  } catch (err) {
    // Guest mode, offline, or network error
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

  if (queryClient) {
    queryClient.invalidateQueries({ queryKey: ["sessions"] });
    queryClient.invalidateQueries({ queryKey: ["analytics"] });
    queryClient.invalidateQueries({ queryKey: ["streak"] });
    queryClient.invalidateQueries({ queryKey: ["goals"] });
    queryClient.invalidateQueries({ queryKey: ["credits"] });
    queryClient.invalidateQueries({ queryKey: ["userProfile"] });
    queryClient.invalidateQueries({ queryKey: ["weeklyReport"] });
    queryClient.refetchQueries({ queryKey: ["streak"] });
    queryClient.refetchQueries({ queryKey: ["analytics"] });
    queryClient.refetchQueries({ queryKey: ["goals"] });
  }

  const durationStr = formatDurationHuman(sessionData.durationSeconds);
  toast.success(`Study session saved! (+${durationStr} added to studied)`);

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

  if (syncedCount > 0 && queryClient) {
    queryClient.invalidateQueries({ queryKey: ["sessions"] });
    queryClient.invalidateQueries({ queryKey: ["analytics"] });
    queryClient.invalidateQueries({ queryKey: ["streak"] });
    queryClient.invalidateQueries({ queryKey: ["goals"] });
    queryClient.invalidateQueries({ queryKey: ["credits"] });
    queryClient.refetchQueries({ queryKey: ["streak"] });
    queryClient.refetchQueries({ queryKey: ["analytics"] });
    queryClient.refetchQueries({ queryKey: ["goals"] });
  }

  return syncedCount;
}
