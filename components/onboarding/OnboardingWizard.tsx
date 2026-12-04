"use client";

import React, { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Sparkles,
  Target,
  BookOpen,
  Timer,
  Check,
  ArrowRight,
  ArrowLeft,
  X,
  Plus,
  Coins,
  Gift,
  Rocket,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { useTimerStore } from "@/store/timerStore";
import { useThemeStore } from "@/store/themeStore";
import { getStorageItem, setStorageItem } from "@/lib/storage";
import BrandLogo from "@/components/layout/BrandLogo";
import { getPendingReferral, clearPendingReferral } from "@/lib/referral-client";

interface OnboardingWizardProps {
  isOpen: boolean;
  onClose: () => void;
  userProfile?: any;
}

const EDUCATION_LEVELS = [
  "High School",
  "Undergraduate",
  "Graduate / Masters",
  "Med / Law / PhD",
  "Competitive Exam",
  "Self-Learner / Builder",
];

const DAILY_GOALS = [
  { label: "60m / day", minutes: 60, desc: "Light daily habit" },
  { label: "120m / day", minutes: 120, desc: "Recommended target" },
  { label: "180m / day", minutes: 180, desc: "Serious exam prep" },
  { label: "240m+ / day", minutes: 240, desc: "Full deep-work mode" },
];

const SUGGESTED_SUBJECTS = [
  { name: "Deep Work", color: "#ffffff" },
  { name: "Mathematics", color: "#f59e0b" },
  { name: "Coding", color: "#3b82f6" },
  { name: "Physics", color: "#06b6d4" },
  { name: "Biology", color: "#10b981" },
  { name: "Chemistry", color: "#ec4899" },
  { name: "Reading", color: "#8b5cf6" },
  { name: "Writing", color: "#f43f5e" },
];

const POMODORO_PRESETS = [
  {
    id: "classic",
    label: "Classic 25 / 5",
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    desc: "Quick sprints & fast momentum",
  },
  {
    id: "deep",
    label: "Deep Focus 50 / 10",
    focusMinutes: 50,
    shortBreakMinutes: 10,
    longBreakMinutes: 20,
    desc: "Ideal for problem sets & coding",
  },
  {
    id: "ultra",
    label: "Flowtime 90 / 20",
    focusMinutes: 90,
    shortBreakMinutes: 20,
    longBreakMinutes: 30,
    desc: "Maximum uninterrupted immersion",
  },
];

export default function OnboardingWizard({
  isOpen,
  onClose,
  userProfile,
}: OnboardingWizardProps) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const { pomodoroConfig, setPomodoroConfig } = useTimerStore();
  const { theme, setTheme } = useThemeStore();

  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  // Step 1
  const [educationLevel, setEducationLevel] = useState(userProfile?.educationLevel || "Undergraduate");
  const [targetExam, setTargetExam] = useState(userProfile?.targetExam || "");
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(
    userProfile?.dailyGoalMinutes || 120
  );
  const [referralCode, setReferralCode] = useState("");

  // Step 2
  const [selectedSubjects, setSelectedSubjects] = useState<Array<{ name: string; color: string }>>([
    { name: "Deep Work", color: "#ffffff" },
    { name: "Mathematics", color: "#f59e0b" },
    { name: "Coding", color: "#3b82f6" },
  ]);
  const [customSubject, setCustomSubject] = useState("");

  // Step 3
  const [selectedPreset, setSelectedPreset] = useState<string>("classic");
  const [digitStyle, setDigitStyle] = useState<"normal" | "flip">(theme.digitStyle || "normal");

  useEffect(() => {
    const pendingRef = getPendingReferral();
    if (pendingRef && !userProfile?.referredBy) {
      setReferralCode(pendingRef);
    }
  }, [userProfile?.referredBy]);

  if (!isOpen) return null;

  const toggleSubject = (sub: { name: string; color: string }) => {
    setSelectedSubjects((prev) => {
      const exists = prev.some((s) => s.name.toLowerCase() === sub.name.toLowerCase());
      if (exists) {
        return prev.length > 1
          ? prev.filter((s) => s.name.toLowerCase() !== sub.name.toLowerCase())
          : prev;
      }
      return [...prev, sub];
    });
  };

  const handleAddCustomSubject = () => {
    const trimmed = customSubject.trim();
    if (!trimmed) return;
    if (!selectedSubjects.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setSelectedSubjects((prev) => [...prev, { name: trimmed, color: "#a78bfa" }]);
    }
    setCustomSubject("");
  };

  const handleSkip = async () => {
    if (typeof window !== "undefined") {
      localStorage.setItem("focusdesk-guest-onboarded", "true");
    }
    if (session?.user) {
      try {
        await fetch("/api/user", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ onboardingCompleted: true, skipOnboardingBonus: true }),
        });
        queryClient.invalidateQueries({ queryKey: ["userProfile"] });
      } catch {
        // ignore
      }
    }
    onClose();
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      const preset =
        POMODORO_PRESETS.find((p) => p.id === selectedPreset) || POMODORO_PRESETS[0];

      const newPomodoro = {
        ...pomodoroConfig,
        focusMinutes: preset.focusMinutes,
        shortBreakMinutes: preset.shortBreakMinutes,
        longBreakMinutes: preset.longBreakMinutes,
      };
      setPomodoroConfig(newPomodoro);
      setTheme({ digitStyle });

      if (session?.user) {
        // 1. Apply referral if provided and not yet referred
        if (referralCode.trim() && !userProfile?.referredBy) {
          try {
            const refRes = await fetch("/api/referrals", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ referralCode: referralCode.trim() }),
            });
            if (refRes.ok) {
              const refData = await refRes.json();
              toast.success(refData.message || "Referral bonus applied!");
              clearPendingReferral();
            }
          } catch {
            // non-blocking
          }
        }

        // 2. Ensure selected subjects exist
        try {
          const existingRes = await fetch("/api/subjects");
          const existingList = existingRes.ok ? await existingRes.json() : [];
          const existingNames = new Set(
            (existingList || []).map((s: any) => s.name.toLowerCase())
          );

          for (const sub of selectedSubjects) {
            if (!existingNames.has(sub.name.toLowerCase())) {
              await fetch("/api/subjects", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name: sub.name, color: sub.color }),
              });
            }
          }
        } catch {
          // non-blocking
        }

        // 3. Save profile & mark onboarding completed (+50 AI Credits bonus)
        const userRes = await fetch("/api/user", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            educationLevel,
            targetExam,
            dailyGoalMinutes,
            onboardingCompleted: true,
            theme: { digitStyle },
            settings: {
              pomodoro: newPomodoro,
            },
          }),
        });

        const userData = await userRes.json().catch(() => ({}));
        queryClient.invalidateQueries({ queryKey: ["userProfile"] });
        queryClient.invalidateQueries({ queryKey: ["subjects"] });
        queryClient.invalidateQueries({ queryKey: ["credits"] });

        if (userData?.onboardingBonusAwarded > 0) {
          toast.success(
            `Welcome aboard! +${userData.onboardingBonusAwarded} AI Credits added to your account!`
          );
        } else {
          toast.success("Workspace personalized! Focus Better, Achieve Better.");
        }
      } else {
        // Guest mode setup persistence
        const guestSubjects = selectedSubjects.map((s, idx) => ({
          id: `sub-onb-${idx}-${Date.now()}`,
          name: s.name,
          color: s.color,
        }));
        setStorageItem("focusdesk-guest-subjects", guestSubjects);
        const existingGuest = getStorageItem<any>("focusdesk-guest-onboarding", {});
        setStorageItem("focusdesk-guest-onboarding", {
          ...existingGuest,
          educationLevel,
          targetExam,
          dailyGoalMinutes,
        });
        if (typeof window !== "undefined") {
          localStorage.setItem("focusdesk-guest-onboarded", "true");
        }
        toast.success("Workspace configured! Focus Better, Achieve Better.");
      }

      onClose();
    } catch (err) {
      console.error("Onboarding finish error:", err);
      toast.error("Could not save onboarding settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-fade-in">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-3xl bg-neutral-950 border border-neutral-800 shadow-2xl text-white p-5 sm:p-7 space-y-6 relative">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-4 border-b border-neutral-800/80 pb-4">
          <div className="flex items-center gap-2.5">
            <BrandLogo className="w-9 h-9 rounded-xl" />
            <div>
              <h2 className="text-sm sm:text-base font-bold tracking-tight">
                Welcome to FocusDesk
              </h2>
              <p className="text-[11px] text-neutral-400">
                Focus Better, Achieve Better • Step {step} of 4
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSkip}
            className="flex items-center gap-1 text-xs text-neutral-400 hover:text-white px-2.5 py-1.5 rounded-xl hover:bg-neutral-900 transition-colors"
          >
            <span>Skip</span>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="grid grid-cols-4 gap-2">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                n <= step ? "bg-white" : "bg-neutral-800"
              }`}
            />
          ))}
        </div>

        {/* STEP 1: Goals & Academic Profile */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-400 mb-1">
                <Target className="w-3.5 h-3.5" />
                <span>Step 1 • Study Goal</span>
              </div>
              <h3 className="text-lg font-extrabold">What are you focusing on?</h3>
              <p className="text-xs text-neutral-400">
                We tailor your weekly study reports and AI Study Coach around your goal.
              </p>
            </div>

            <div>
              <label className="text-xs text-neutral-300 font-semibold block mb-2">
                Current Focus Level
              </label>
              <div className="flex flex-wrap gap-1.5">
                {EDUCATION_LEVELS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setEducationLevel(lvl)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                      educationLevel === lvl
                        ? "bg-white text-black border-white font-bold"
                        : "bg-neutral-900 border-neutral-800 text-neutral-300 hover:border-neutral-600"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-neutral-300 font-semibold block mb-1.5">
                Target Exam, Course, or Project (Optional)
              </label>
              <input
                type="text"
                value={targetExam}
                onChange={(e) => setTargetExam(e.target.value)}
                placeholder="e.g. Finals, MCAT, JEE, Coding Interview, Thesis..."
                className="w-full px-3.5 py-2.5 bg-neutral-900 border border-neutral-800 focus:border-white rounded-xl text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs text-neutral-300 font-semibold block mb-2">
                Daily Focus Goal
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DAILY_GOALS.map((g) => (
                  <button
                    key={g.minutes}
                    type="button"
                    onClick={() => setDailyGoalMinutes(g.minutes)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      dailyGoalMinutes === g.minutes
                        ? "bg-white text-black border-white"
                        : "bg-neutral-900/70 border-neutral-800 text-white hover:border-neutral-600"
                    }`}
                  >
                    <div className="text-xs font-bold font-mono">{g.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        dailyGoalMinutes === g.minutes
                          ? "text-neutral-700"
                          : "text-neutral-400"
                      }`}
                    >
                      {g.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {session?.user && !userProfile?.referredBy && (
              <div className="p-3 rounded-2xl bg-neutral-900/60 border border-neutral-800 flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="flex items-center gap-2 text-xs text-neutral-300 shrink-0">
                  <Gift className="w-4 h-4 text-violet-400" />
                  <span>Referral Code (optional):</span>
                </div>
                <input
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  placeholder="Enter friend's code for +50 AI Credits"
                  className="flex-1 px-3 py-1.5 bg-neutral-950 border border-neutral-800 rounded-xl text-xs font-mono text-white placeholder-neutral-500 focus:outline-none focus:border-violet-400 uppercase"
                />
              </div>
            )}
          </div>
        )}

        {/* STEP 2: Subjects */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400 mb-1">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Step 2 • Study Subjects</span>
              </div>
              <h3 className="text-lg font-extrabold">Pick your focus subjects</h3>
              <p className="text-xs text-neutral-400">
                Select subjects you want to track across the timer, analytics, and weekly reports.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SUGGESTED_SUBJECTS.map((sub) => {
                const selected = selectedSubjects.some(
                  (s) => s.name.toLowerCase() === sub.name.toLowerCase()
                );
                return (
                  <button
                    key={sub.name}
                    type="button"
                    onClick={() => toggleSubject(sub)}
                    className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 transition-all ${
                      selected
                        ? "bg-neutral-800 border-white text-white"
                        : "bg-neutral-900/50 border-neutral-800 text-neutral-400 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: sub.color }}
                      />
                      <span className="truncate">{sub.name}</span>
                    </div>
                    {selected && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCustomSubject();
                  }
                }}
                placeholder="Add custom subject (e.g. Organic Chemistry)"
                className="flex-1 px-3.5 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-white"
              />
              <button
                type="button"
                onClick={handleAddCustomSubject}
                className="px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-white flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Timer Rhythm */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400 mb-1">
                <Timer className="w-3.5 h-3.5" />
                <span>Step 3 • Timer Rhythm</span>
              </div>
              <h3 className="text-lg font-extrabold">Choose your Pomodoro style</h3>
              <p className="text-xs text-neutral-400">
                You can switch modes or customize timer font sizes and ringtones anytime.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {POMODORO_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPreset(p.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    selectedPreset === p.id
                      ? "bg-white text-black border-white shadow-lg"
                      : "bg-neutral-900/60 border-neutral-800 text-white hover:border-neutral-600"
                  }`}
                >
                  <div className="text-xs font-extrabold">{p.label}</div>
                  <div
                    className={`text-[11px] mt-1 ${
                      selectedPreset === p.id ? "text-neutral-700" : "text-neutral-400"
                    }`}
                  >
                    {p.desc}
                  </div>
                </button>
              ))}
            </div>

            <div>
              <label className="text-xs text-neutral-300 font-semibold block mb-2">
                Clock Aesthetic
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setDigitStyle("normal")}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    digitStyle === "normal"
                      ? "bg-neutral-800 border-white text-white"
                      : "bg-neutral-900/50 border-neutral-800 text-neutral-400"
                  }`}
                >
                  <div className="font-mono text-lg font-bold">25:00</div>
                  <div className="text-[11px] text-neutral-400">Clean Minimalist</div>
                </button>
                <button
                  type="button"
                  onClick={() => setDigitStyle("flip")}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    digitStyle === "flip"
                      ? "bg-neutral-800 border-white text-white"
                      : "bg-neutral-900/50 border-neutral-800 text-neutral-400"
                  }`}
                >
                  <div className="font-mono text-lg font-bold flex items-center gap-1">
                    <span className="px-1.5 py-0.5 rounded bg-black border border-neutral-700">25</span>
                    <span>:</span>
                    <span className="px-1.5 py-0.5 rounded bg-black border border-neutral-700">00</span>
                  </div>
                  <div className="text-[11px] text-neutral-400 mt-0.5">Retro Flip Clock</div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Ready + AI Credits Reward */}
        {step === 4 && (
          <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-gradient-to-br from-violet-950/40 via-neutral-900 to-neutral-950 border border-violet-500/30 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-violet-500/20 border border-violet-500/40 text-violet-300 flex items-center justify-center mx-auto">
                <Rocket className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-extrabold">You&apos;re ready to Focus Better!</h3>
              <p className="text-xs text-neutral-300 max-w-md mx-auto">
                {session?.user
                  ? "Finish setup to unlock your +50 Onboarding AI Credits bonus. Earn even more credits by hitting study achievements and inviting friends!"
                  : "Your subjects and timer rhythm are ready. Sign in anytime to sync streaks and earn AI Credits!"}
              </p>
              {session?.user && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-bold mt-1">
                  <Coins className="w-3.5 h-3.5" />
                  <span>+50 AI Credits Onboarding Bonus</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-2xl bg-neutral-900/60 border border-neutral-800">
                <span className="text-[10px] uppercase text-neutral-500 block">Daily Target</span>
                <span className="font-bold text-white font-mono">{dailyGoalMinutes} mins/day</span>
              </div>
              <div className="p-3 rounded-2xl bg-neutral-900/60 border border-neutral-800">
                <span className="text-[10px] uppercase text-neutral-500 block">Subjects Ready</span>
                <span className="font-bold text-white">{selectedSubjects.length} subjects</span>
              </div>
            </div>
          </div>
        )}

        {/* Footer Controls */}
        <div className="flex items-center justify-between pt-3 border-t border-neutral-800/80">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs font-semibold text-neutral-300 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold transition-colors"
            >
              <span>Continue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleFinish}
              disabled={saving}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-extrabold transition-colors disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-violet-600" />
              )}
              <span>Finish Setup &amp; Start Focusing</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
