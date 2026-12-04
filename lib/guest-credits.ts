import { getStorageItem, setStorageItem } from "@/lib/storage";
import { calculateStreaks } from "@/lib/streak";
import { calculateAchievementsProgress } from "@/lib/achievements";
import { AI_COSTS, REWARDS } from "@/lib/credit-constants";

export interface GuestCreditTransaction {
  _id: string;
  amount: number;
  type: "starter" | "achievement" | "usage";
  reason: string;
  createdAt: string;
}

const KEYS = {
  CREDITS: "focusdesk-guest-credits",
  CREDITED_BADGES: "focusdesk-guest-credited-badges",
  TRANSACTIONS: "focusdesk-guest-credit-txns",
};

export function syncGuestCredits() {
  if (typeof window === "undefined") {
    return {
      aiCredits: REWARDS.GUEST_STARTER_CREDITS,
      totalCreditsEarned: REWARDS.GUEST_STARTER_CREDITS,
      newlyUnlocked: [] as Array<{ id: string; title: string; creditsReward: number }>,
      transactions: [] as GuestCreditTransaction[],
    };
  }

  let currentCredits = getStorageItem<number | null>(KEYS.CREDITS, null);
  let transactions = getStorageItem<GuestCreditTransaction[]>(KEYS.TRANSACTIONS, []);
  let creditedBadges = getStorageItem<string[]>(KEYS.CREDITED_BADGES, []);

  if (currentCredits === null) {
    currentCredits = REWARDS.GUEST_STARTER_CREDITS;
    transactions = [
      {
        _id: `guest-starter-${Date.now()}`,
        amount: REWARDS.GUEST_STARTER_CREDITS,
        type: "starter",
        reason: "Guest starter AI Credits",
        createdAt: new Date().toISOString(),
      },
      ...transactions,
    ];
    setStorageItem(KEYS.CREDITS, currentCredits);
    setStorageItem(KEYS.TRANSACTIONS, transactions);
  }

  const sessions = getStorageItem<any[]>("focusdesk-guest-sessions", []);
  const totalSeconds = sessions.reduce((sum, s) => sum + (s.durationSeconds || 0), 0);
  const totalHours = Number((totalSeconds / 3600).toFixed(1));
  const streaks = calculateStreaks(sessions);

  const progress = calculateAchievementsProgress({
    totalHours,
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
    totalSessions: sessions.length,
    referralCount: 0,
  });

  const creditedSet = new Set(creditedBadges);
  const newlyUnlocked: Array<{ id: string; title: string; creditsReward: number }> = [];

  for (const ach of progress.achievements) {
    if (ach.unlocked && !creditedSet.has(ach.id)) {
      creditedSet.add(ach.id);
      currentCredits += ach.creditsReward;
      transactions.unshift({
        _id: `guest-ach-${ach.id}-${Date.now()}`,
        amount: ach.creditsReward,
        type: "achievement",
        reason: `Unlocked achievement: ${ach.title}`,
        createdAt: new Date().toISOString(),
      });
      newlyUnlocked.push({
        id: ach.id,
        title: ach.title,
        creditsReward: ach.creditsReward,
      });
    }
  }

  if (newlyUnlocked.length > 0) {
    setStorageItem(KEYS.CREDITS, currentCredits);
    setStorageItem(KEYS.CREDITED_BADGES, Array.from(creditedSet));
    setStorageItem(KEYS.TRANSACTIONS, transactions.slice(0, 30));
  }

  const totalCreditsEarned = transactions
    .filter((t) => t.amount > 0)
    .reduce((sum, t) => sum + t.amount, 0);

  return {
    aiCredits: currentCredits,
    totalCreditsEarned: Math.max(REWARDS.GUEST_STARTER_CREDITS, totalCreditsEarned),
    newlyUnlocked,
    transactions: transactions.slice(0, 25),
    costs: AI_COSTS,
  };
}

export function checkGuestCredits(cost: number): { hasEnough: boolean; currentCredits: number } {
  const synced = syncGuestCredits();
  return {
    hasEnough: synced.aiCredits >= cost,
    currentCredits: synced.aiCredits,
  };
}

export function consumeGuestCredits(cost: number, reason: string): number {
  if (typeof window === "undefined") return REWARDS.GUEST_STARTER_CREDITS;
  const synced = syncGuestCredits();
  const nextCredits = Math.max(0, synced.aiCredits - cost);
  const transactions = getStorageItem<GuestCreditTransaction[]>(KEYS.TRANSACTIONS, []);

  transactions.unshift({
    _id: `guest-use-${Date.now()}`,
    amount: -cost,
    type: "usage",
    reason,
    createdAt: new Date().toISOString(),
  });

  setStorageItem(KEYS.CREDITS, nextCredits);
  setStorageItem(KEYS.TRANSACTIONS, transactions.slice(0, 30));
  return nextCredits;
}
