"use client";

import React, { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import AppSidebar from "@/components/layout/AppSidebar";
import AppHeader from "@/components/layout/AppHeader";
import WallpaperBackground from "@/components/layout/WallpaperBackground";
import UnifiedMediaController from "@/components/music/UnifiedMediaController";
import WinterChristmasOverlay from "@/components/effects/WinterChristmasOverlay";
import CommandPalette from "@/components/tools/CommandPalette";
import QuickScratchpad from "@/components/tools/QuickScratchpad";
import BoxBreathingModal from "@/components/tools/BoxBreathingModal";
import OnboardingWizard from "@/components/onboarding/OnboardingWizard";
import { useTimerStore } from "@/store/timerStore";
import { useThemeStore } from "@/store/themeStore";
import { saveStudySession, syncGuestSessionsToServer } from "@/lib/save-session";
import { getPendingReferral, clearPendingReferral } from "@/lib/referral-client";
import { toast } from "sonner";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [scratchpadOpen, setScratchpadOpen] = useState(false);
  const [breathingOpen, setBreathingOpen] = useState(false);
  const onboardingCheckedRef = React.useRef<string | null>(null);
  const {
    isRunning,
    start,
    pause,
    reset,
    isFullscreen,
    setIsFullscreen,
    setOnSessionSave,
    setPomodoroConfig,
    setSoundConfig,
    resetUserContext,
    sidebarCollapsed,
  } = useTimerStore();

  const previousUserRef = React.useRef<string | null>(null);
  const hasHydratedUserRef = React.useRef<string | null>(null);

  // Isolate user data when switching accounts or logging out
  useEffect(() => {
    const currentUserId = (session?.user as any)?.id || session?.user?.email || null;
    if (previousUserRef.current && previousUserRef.current !== currentUserId) {
      resetUserContext();
      useThemeStore.getState().resetTheme();
      hasHydratedUserRef.current = null;
      queryClient.clear();
    }
    previousUserRef.current = currentUserId;
  }, [session?.user, resetUserContext, queryClient]);

  // Automatically save study session when timer is reset or completed
  useEffect(() => {
    setOnSessionSave((sessionData) => {
      saveStudySession(sessionData, queryClient);
    });
    return () => {
      setOnSessionSave(undefined);
    };
  }, [setOnSessionSave, queryClient]);

  // Upload any guest sessions accumulated offline once user is logged in
  useEffect(() => {
    if (session?.user) {
      syncGuestSessionsToServer(queryClient);
    }
  }, [session?.user, queryClient]);

  // Quietly trigger due daily/weekly/monthly Google Drive backups once per hour per user when active
  useEffect(() => {
    const uid = (session?.user as any)?.id || session?.user?.email;
    if (!uid) return;
    const throttleKey = `fd_autobackup_check:${uid}`;
    try {
      const lastCheck = Number(localStorage.getItem(throttleKey) || "0");
      if (Date.now() - lastCheck < 60 * 60 * 1000) return;
    } catch {
      return;
    }
    fetch("/api/backup/google/auto-run", { method: "POST" })
      .then((res) => {
        if (!res.ok) return null;
        try {
          localStorage.setItem(throttleKey, String(Date.now()));
        } catch {}
        return res.json();
      })
      .then((data) => {
        if (data?.ran) {
          queryClient.invalidateQueries({ queryKey: ["googleDriveBackupStatus"] });
        }
      })
      .catch(() => {});
  }, [session?.user, queryClient]);

  // Sync saved user Pomodoro, Sound, Theme & Wallpaper settings from MongoDB when logged in
  const { data: userProfile } = useQuery({
    queryKey: ["userProfile", session?.user?.email],
    queryFn: async () => {
      const res = await fetch("/api/user");
      if (!res.ok) return null;
      return res.json();
    },
    enabled: !!session?.user,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (!userProfile) return;
    const userIdentifier = session?.user?.email || (session?.user as any)?.id || "";

    // Hydrate wallpaper and theme from user account in MongoDB
    if (userIdentifier && hasHydratedUserRef.current !== userIdentifier) {
      if (userProfile.wallpaper || userProfile.theme) {
        useThemeStore.getState().hydrateFromUser(userProfile.theme, userProfile.wallpaper);
      }
      hasHydratedUserRef.current = userIdentifier;
    }

    if (userProfile?.settings) {
      if (userProfile.settings.pomodoro) {
        setPomodoroConfig(userProfile.settings.pomodoro);
      }
      if (userProfile.settings.sound) {
        setSoundConfig(userProfile.settings.sound);
      }
    }

    // Trigger improved onboarding for new accounts, auto-claim pending referral, and sync achievement credits
    if (userIdentifier && onboardingCheckedRef.current !== userIdentifier) {
      onboardingCheckedRef.current = userIdentifier;

      if (userProfile.referredBy) {
        clearPendingReferral();
      } else {
        const pendingRef = getPendingReferral();
        if (pendingRef) {
          fetch("/api/referrals", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ referralCode: pendingRef }),
          })
            .then(async (r) => {
              const d = await r.json().catch(() => ({}));
              if (r.ok && d?.success) {
                clearPendingReferral();
                toast.success(d.message || "🎁 Referral bonus applied! +50 AI Credits!");
                queryClient.invalidateQueries({ queryKey: ["userProfile"] });
                queryClient.invalidateQueries({ queryKey: ["credits"] });
                queryClient.invalidateQueries({ queryKey: ["referrals"] });
              } else if (r.status === 400) {
                // Invalid, self-referral, or already claimed -> clear stale pending code
                clearPendingReferral();
              }
            })
            .catch(() => {});
        }
      }

      // Sync any achievement/referral AI credits earned while offline
      fetch("/api/credits")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.newlyUnlocked && data.newlyUnlocked.length > 0) {
            const totalBonus = data.newlyUnlocked.reduce(
              (sum: number, a: any) => sum + (a.creditsReward || 0),
              0
            );
            const names = data.newlyUnlocked.map((a: any) => a.title).join(", ");
            toast.success(`🏆 Unlocked: ${names} (+${totalBonus} AI Credits!)`, {
              duration: 5000,
            });
            queryClient.invalidateQueries({ queryKey: ["credits"] });
            queryClient.invalidateQueries({ queryKey: ["userProfile"] });
          }
        })
        .catch(() => {});

      if (userProfile.onboardingCompleted === false) {
        setOnboardingOpen(true);
      }
    }
  }, [userProfile, session?.user, setPomodoroConfig, setSoundConfig, queryClient]);

  useEffect(() => {
    const handleOpenOnboarding = () => setOnboardingOpen(true);
    window.addEventListener("focusdesk:open-onboarding", handleOpenOnboarding);
    return () => window.removeEventListener("focusdesk:open-onboarding", handleOpenOnboarding);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().then(() => {
          setIsFullscreen(true);
        }).catch((e) => {
          console.warn("Fullscreen request error:", e);
          setIsFullscreen(true);
        });
      } else {
        setIsFullscreen(true);
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().then(() => {
          setIsFullscreen(false);
        }).catch((e) => {
          console.warn("Exit fullscreen error:", e);
          setIsFullscreen(false);
        });
      } else {
        setIsFullscreen(false);
      }
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, [setIsFullscreen]);

  // Global keyboard shortcuts (Space = Start/Pause, F = Fullscreen, R = Reset)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setScratchpadOpen((prev) => !prev);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }

      // Don't hijack keys already handled or focused interactive form/button controls
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (
        !target ||
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.tagName === "BUTTON" ||
        target.tagName === "A" ||
        target.getAttribute?.("role") === "button" ||
        target.isContentEditable
      ) {
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        if (isRunning) {
          pause();
        } else {
          start();
        }
      } else if (e.code === "KeyF") {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.code === "KeyR") {
        e.preventDefault();
        reset();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isRunning, start, pause, reset]);

  return (
    <div className="min-h-screen flex flex-col relative text-white w-full max-w-full overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-white focus:text-black focus:text-xs focus:font-bold"
      >
        Skip to main content
      </a>
      {/* Dynamic Wallpaper & Overlay */}
      <WallpaperBackground />

      {/* Seasonal Winter Snowfall & Christmas Holiday Lights */}
      <WinterChristmasOverlay />

      {/* Main Layout Grid */}
      <div className="flex-1 flex w-full max-w-full min-w-0 overflow-x-clip">
        {!isFullscreen && (
          <AppSidebar mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
        )}

        {/* Content wrapper (margins adapt dynamically to sidebar collapsed state) */}
        <div
          className={`flex-1 flex flex-col min-w-0 w-full max-w-full overflow-x-clip print:pl-0 transition-all duration-300 ${
            isFullscreen ? "pl-0" : sidebarCollapsed ? "lg:pl-20" : "lg:pl-64"
          }`}
        >
          {!isFullscreen && (
            <AppHeader
              setMobileOpen={setMobileOpen}
              toggleFullscreen={toggleFullscreen}
            />
          )}
          <main
            id="main-content"
            className={
              isFullscreen
                ? "flex-1 w-full h-full p-0 flex flex-col min-w-0"
                : "flex-1 px-3 py-3 sm:p-5 md:p-6 lg:p-8 max-w-7xl w-full mx-auto flex flex-col min-h-0 min-w-0 overflow-x-clip print:p-0 print:max-w-none"
            }
          >
            {children}
          </main>
        </div>
      </div>

      {/* Unified Music Controller (Spotify & Audio Player) */}
      <UnifiedMediaController />

      {/* Guided Onboarding Wizard */}
      <OnboardingWizard
        isOpen={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
        userProfile={userProfile}
      />

      {/* Quick Command Palette (Ctrl/Cmd + K) & Focus Tools */}
      <CommandPalette
        onToggleFullscreen={toggleFullscreen}
        onOpenScratchpad={() => setScratchpadOpen(true)}
        onOpenBreathing={() => setBreathingOpen(true)}
      />
      <QuickScratchpad
        open={scratchpadOpen}
        onClose={() => setScratchpadOpen(false)}
      />
      <BoxBreathingModal
        open={breathingOpen}
        onClose={() => setBreathingOpen(false)}
      />
    </div>
  );
}
