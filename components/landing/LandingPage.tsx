"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Timer,
  Flame,
  BarChart3,
  Award,
  Share2,
  ArrowRight,
  Play,
  Pause,
  RotateCcw,
  Brain,
  Gift,
  Headphones,
  Calendar,
  TrendingUp,
  Coins,
  FileText,
  Layers,
  CheckCircle2,
  Circle,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { gsapFadeIn, gsapStagger } from "@/lib/gsap-animations";
import BrandLogo from "@/components/layout/BrandLogo";
import WinterChristmasOverlay from "@/components/effects/WinterChristmasOverlay";
import WinterThemeControl from "@/components/effects/WinterThemeControl";
import { savePendingReferral, getPendingReferral } from "@/lib/referral-client";

const LANDING_FAQS = [
  {
    q: "What is FocusDesk and is it free?",
    a: "FocusDesk is a free, ad-free Study OS combining a Pomodoro and deep-work timer, Notion-style active recall notes, spaced-repetition flashcards, a study planner, handwritten answer sheet grading, and an AI Study Coach.",
  },
  {
    q: "Can I use FocusDesk without creating an account?",
    a: "Yes. Guest Mode runs immediately in your browser with local storage for timers, notes, tasks, and plans, and automatically syncs your study sessions if you sign up later.",
  },
  {
    q: "How does the Handwritten Answer Sheet Checker work?",
    a: "Upload a question paper (PDF, image, or text) and photos or PDFs of handwritten answers on the Answer Grader page. FocusDesk evaluates step-by-step marks, flags strong and weak topics, and generates a printable PDF report.",
  },
  {
    q: "How do AI Credits work?",
    a: "New accounts receive +50 starter AI Credits and +50 onboarding credits. You automatically earn +25 to +600 more credits by unlocking study hour/streak milestones and +100 credits for each friend who joins with your referral link.",
  },
];

export default function LandingPage() {
  const { data: session } = useSession();
  const heroRef = useRef<HTMLDivElement>(null);
  const featuresRef = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLDivElement>(null);

  const [previewTab, setPreviewTab] = useState<"timer" | "notes" | "planner">("timer");

  // Interactive Timer preview state
  const [demoSeconds, setDemoSeconds] = useState(25 * 60);
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoMode, setDemoMode] = useState<"pomodoro" | "deep">("pomodoro");

  // Interactive Notes preview state
  const [demoToggleOpen, setDemoToggleOpen] = useState(true);
  const [demoTodoDone, setDemoTodoDone] = useState(true);

  // Interactive Planner preview state
  const [demoPlans, setDemoPlans] = useState([
    { id: "1", title: "Organic Chemistry Ch. 4", time: "09:00 · 90m", priority: "high", done: true },
    { id: "2", title: "Active Recall Flashcard Sprint", time: "11:00 · 25m", priority: "medium", done: false },
    { id: "3", title: "Calculus Problem Set #6", time: "15:30 · 45m", priority: "high", done: false },
  ]);

  const [pendingRefCode, setPendingRefCode] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get("ref");
      if (ref) {
        setPendingRefCode(savePendingReferral(ref));
      } else {
        const stored = getPendingReferral();
        if (stored) setPendingRefCode(stored);
      }
    }
  }, []);

  useEffect(() => {
    // Keep hero immediately painted at opacity: 1 for fast LCP; animate cards & steps smoothly
    if (featuresRef.current) {
      const cards = featuresRef.current.querySelectorAll(".landing-feature-card");
      if (cards.length > 0) {
        gsapStagger(cards, { y: 12, duration: 0.4, stagger: 0.05 });
      }
    }
    if (stepsRef.current) {
      const items = stepsRef.current.querySelectorAll(".landing-step-card");
      if (items.length > 0) {
        gsapStagger(items, { y: 10, duration: 0.4, stagger: 0.06 });
      }
    }
  }, []);

  useEffect(() => {
    if (!demoRunning) return;
    const id = setInterval(() => {
      setDemoSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [demoRunning]);

  const mins = Math.floor(demoSeconds / 60)
    .toString()
    .padStart(2, "0");
  const secs = (demoSeconds % 60).toString().padStart(2, "0");

  const switchDemoMode = (m: "pomodoro" | "deep") => {
    setDemoMode(m);
    setDemoRunning(false);
    setDemoSeconds(m === "pomodoro" ? 25 * 60 : 50 * 60);
  };

  const toggleDemoPlan = (id: string) => {
    setDemoPlans((prev) => prev.map((p) => (p.id === id ? { ...p, done: !p.done } : p)));
  };

  const features = [
    {
      icon: Timer,
      title: "Calm Focus Timer",
      desc: "Pomodoro, countdown, and stopwatch intervals with flip-clock typography and fullscreen immersion.",
      tag: "Core",
    },
    {
      icon: FileText,
      title: "Notion-Style Study Notes",
      desc: "Slash-command block editor with collapsible Q&A toggles, checklists, Markdown export, and SM-2 Flashcards.",
      tag: "New Tools",
    },
    {
      icon: Calendar,
      title: "Study Planner & Kanban",
      desc: "Weekly calendar grid, Kanban board, exam countdowns, .ICS calendar export, and 1-click timer launch.",
      tag: "Upgraded",
    },
    {
      icon: Brain,
      title: "AI Study Coach",
      desc: "Voice questions, photo problem-solving with formatted math steps, and adaptive quiz plans.",
      tag: "Gemini AI",
    },
    {
      icon: BarChart3,
      title: "Weekly Study Reports",
      desc: "Track focus velocity, peak study hours, and consistency grades with printable & email summaries.",
      tag: "Analytics",
    },
    {
      icon: Headphones,
      title: "YouTube, Spotify & Ambient",
      desc: "Stream YouTube study playlists, Spotify focus mixes, or built-in rain and white noise inside one desk.",
      tag: "Audio",
    },
    {
      icon: Award,
      title: "Milestones & AI Credits",
      desc: "Protect streaks and reach focus milestones to unlock credits for AI tutoring and flashcard prep.",
      tag: "Rewards",
    },
    {
      icon: Share2,
      title: "Partner Referrals",
      desc: "Invite classmates — earn +100 AI Credits per referral while friends start with +50 bonus credits.",
      tag: "Community",
    },
  ];

  return (
    <div className="min-h-screen bg-[#050507] text-white antialiased overflow-x-hidden relative">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-white focus:text-black focus:text-xs focus:font-bold"
      >
        Skip to main content
      </a>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: LANDING_FAQS.map((item) => ({
              "@type": "Question",
              name: item.q,
              acceptedAnswer: {
                "@type": "Answer",
                text: item.a,
              },
            })),
          }),
        }}
      />

      {/* Architectural dot grid & ambient atmospheric glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute inset-0 bg-dot-grid opacity-55 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_78%)]" />
        <div className="absolute -top-44 left-1/2 -translate-x-1/2 w-[820px] h-[380px] bg-gradient-to-r from-cyan-500/10 via-white/[0.06] to-violet-500/10 blur-3xl rounded-full" />
      </div>

      {/* Floating Frosted Glass Navigation Bar */}
      <header className="sticky top-3 z-40 px-3 sm:px-6 pt-3">
        <div className="max-w-6xl mx-auto h-14 px-3.5 sm:px-5 rounded-2xl bg-[#0a0a0f]/80 backdrop-blur-2xl border border-white/[0.1] shadow-[0_16px_48px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <BrandLogo className="w-8 h-8 rounded-xl ring-1 ring-white/15 group-hover:ring-white/30 transition-all" />
            <div className="flex items-center gap-2">
              <span className="font-semibold tracking-tight text-sm sm:text-base text-white">
                FocusDesk
              </span>
              <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded-md bg-white/[0.06] border border-white/[0.08] text-[9px] uppercase tracking-widest text-neutral-400 font-medium">
                Study OS
              </span>
            </div>
          </Link>

          <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-1 p-1 rounded-xl bg-white/[0.03] border border-white/[0.06] text-xs font-medium text-neutral-300">
            <a
              href="#workspace-preview"
              className="px-3 py-1.5 rounded-lg hover:text-white hover:bg-white/[0.06] transition-all"
            >
              Workspace
            </a>
            <a
              href="#features"
              className="px-3 py-1.5 rounded-lg hover:text-white hover:bg-white/[0.06] transition-all"
            >
              Tools
            </a>
            <a
              href="#weekly-report"
              className="px-3 py-1.5 rounded-lg hover:text-white hover:bg-white/[0.06] transition-all"
            >
              Reports
            </a>
            <a
              href="#how-it-works"
              className="px-3 py-1.5 rounded-lg hover:text-white hover:bg-white/[0.06] transition-all"
            >
              Workflow
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <WinterThemeControl />
            {session?.user ? (
              <>
                <Link
                  href="/dashboard"
                  className="hidden sm:inline-flex px-3.5 py-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.09] text-xs font-medium text-neutral-200 transition-colors"
                >
                  Dashboard
                </Link>
                <Link
                  href="/timer"
                  className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-[11px] sm:text-xs font-semibold transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                >
                  <span className="sm:hidden">Open</span>
                  <span className="hidden sm:inline">Open Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-2 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-medium text-neutral-300 hover:text-white hover:bg-white/[0.05] transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-[11px] sm:text-xs font-semibold transition-all shadow-[0_0_20px_rgba(255,255,255,0.2)]"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="relative z-10">
        <WinterChristmasOverlay />

        {/* Referral Invite Banner */}
        {pendingRefCode && !session?.user && (
          <div className="max-w-3xl mx-auto px-4 pt-6">
            <div className="px-4 py-3 rounded-2xl bg-[#0b0b0f]/90 backdrop-blur-xl border border-white/[0.12] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-neutral-300">
                <Gift className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Invite applied (<strong className="font-mono text-white">{pendingRefCode}</strong>) — Sign up for{" "}
                  <strong className="text-white">+50 bonus AI Credits</strong>.
                </span>
              </div>
              <Link
                href={`/register?ref=${pendingRefCode}`}
                className="px-3.5 py-1.5 rounded-lg bg-white text-black font-semibold text-xs hover:bg-neutral-200 shrink-0"
              >
                Claim Bonus
              </Link>
            </div>
          </div>
        )}

        {/* HERO */}
        <section
          id="workspace-preview"
          ref={heroRef}
          className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-20 sm:pt-20 sm:pb-28"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-6 min-w-0 space-y-5 sm:space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.1] text-[11px] font-medium text-neutral-200 tracking-wide">
                <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                <span>Focus Better, Achieve Better</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.06] text-white">
                Deep focus,
                <span className="block bg-gradient-to-r from-neutral-200 via-neutral-400 to-neutral-500 bg-clip-text text-transparent mt-1">
                  notes &amp; study plans in one calm desk.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-neutral-400 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Combine an aesthetic Pomodoro &amp; Deep Work timer, Notion-style active recall notes, time-blocked study planning, and an AI coach powered by credits you earn.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
                <Link
                  href={session?.user ? "/timer" : "/register"}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-sm transition-all shadow-[0_0_28px_rgba(255,255,255,0.18)]"
                >
                  <span>{session?.user ? "Open Focus Timer" : "Start Free Workspace"}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  href="/notes"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] text-neutral-200 font-medium text-sm transition-colors"
                >
                  <FileText className="w-4 h-4 text-neutral-400" />
                  <span>Try Notes &amp; Planner</span>
                </Link>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 pt-2 text-xs text-neutral-500">
                <span className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Zero ads
                </span>
                <span>•</span>
                <span>Instant Guest Mode &amp; Cloud Sync</span>
                <span>•</span>
                <span>Built for Students</span>
              </div>
            </div>

            {/* Interactive Multi-Tab Workspace Preview Card */}
            <div className="lg:col-span-6 min-w-0 w-full max-w-lg mx-auto lg:max-w-none">
              <div className="glass-panel rounded-3xl p-5 sm:p-6 shadow-[0_28px_80px_rgba(0,0,0,0.65)] relative overflow-hidden">
                {/* Preview Workspace Tab Switcher */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/[0.07]">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                    <span className="w-2.5 h-2.5 rounded-full bg-white/15" />
                  </div>

                  <div className="flex items-center gap-1 p-1 rounded-xl bg-black/50 border border-white/[0.07]">
                    {(
                      [
                        { id: "timer", label: "Timer", icon: Timer },
                        { id: "notes", label: "Notes", icon: FileText },
                        { id: "planner", label: "Planner", icon: Calendar },
                      ] as const
                    ).map((t) => {
                      const Icon = t.icon;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setPreviewTab(t.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 transition-all ${
                            previewTab === t.id
                              ? "bg-white text-black font-semibold shadow-sm"
                              : "text-neutral-400 hover:text-white"
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tab 1: Live Timer Preview */}
                {previewTab === "timer" && (
                  <div className="pt-5 space-y-5 animate-fade-in">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-widest text-neutral-400">
                        Live Timer Preview
                      </span>
                      <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.04] border border-white/[0.07]">
                        <button
                          type="button"
                          onClick={() => switchDemoMode("pomodoro")}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                            demoMode === "pomodoro"
                              ? "bg-white text-black"
                              : "text-neutral-400 hover:text-white"
                          }`}
                        >
                          25m
                        </button>
                        <button
                          type="button"
                          onClick={() => switchDemoMode("deep")}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                            demoMode === "deep"
                              ? "bg-white text-black"
                              : "text-neutral-400 hover:text-white"
                          }`}
                        >
                          50m
                        </button>
                      </div>
                    </div>

                    <div className="py-7 rounded-2xl bg-black/55 border border-white/[0.06] text-center">
                      <span className="font-mono text-5xl sm:text-6xl font-bold tracking-tight text-white tabular-nums">
                        {mins}:{secs}
                      </span>
                      <p className="text-[11px] text-neutral-500 mt-2">
                        {demoRunning ? "Deep work in progress..." : "Press play to test timer"}
                      </p>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setDemoRunning((r) => !r)}
                        className="flex-1 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
                      >
                        {demoRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{demoRunning ? "Pause" : "Start Focus"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDemoRunning(false);
                          setDemoSeconds(demoMode === "pomodoro" ? 25 * 60 : 50 * 60);
                        }}
                        className="p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-neutral-300 transition-colors"
                        title="Reset preview"
                        aria-label="Reset timer preview"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Tab 2: Interactive Notes & Active Recall Preview */}
                {previewTab === "notes" && (
                  <div className="pt-5 space-y-4 animate-fade-in">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">🧠</span>
                        <span className="text-sm font-bold text-white">Biology — Cellular Respiration</span>
                      </div>
                      <Link
                        href="/notes"
                        className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-medium flex items-center gap-1 hover:bg-amber-500/25"
                      >
                        <Layers className="w-3 h-3" />
                        <span>Flashcards</span>
                      </Link>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-black/50 border border-white/[0.07] space-y-2.5 text-left">
                      {/* Toggle Q&A block */}
                      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setDemoToggleOpen((o) => !o)}
                          className="w-full px-3 py-2 flex items-center gap-2 text-xs font-medium text-white hover:bg-white/[0.04]"
                        >
                          <ChevronRight
                            className={`w-3.5 h-3.5 text-neutral-400 transition-transform ${
                              demoToggleOpen ? "rotate-90" : ""
                            }`}
                          />
                          <span>Q: Where does the Krebs cycle occur?</span>
                        </button>
                        {demoToggleOpen && (
                          <div className="px-8 pb-2.5 text-[11px] text-emerald-300/90 border-t border-white/[0.05] pt-2">
                            In the mitochondrial matrix (yields 2 ATP, 6 NADH, 2 FADH₂ per glucose).
                          </div>
                        )}
                      </div>

                      {/* Todo block */}
                      <button
                        type="button"
                        onClick={() => setDemoTodoDone((d) => !d)}
                        className="w-full px-2 py-1.5 rounded-lg flex items-center gap-2 text-xs hover:bg-white/[0.04] transition-colors"
                      >
                        {demoTodoDone ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-neutral-500 shrink-0" />
                        )}
                        <span className={demoTodoDone ? "line-through text-neutral-500" : "text-neutral-200"}>
                          Review ETC &amp; oxidative phosphorylation diagram
                        </span>
                      </button>

                      <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/20 text-[11px] text-amber-200/90">
                        💡 Type <code className="font-mono font-bold">/toggle</code> or{" "}
                        <code className="font-mono font-bold">/code</code> in Notes to structure study guides fast.
                      </div>
                    </div>

                    <Link
                      href="/notes"
                      className="w-full py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>Open Full Study Notes</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}

                {/* Tab 3: Interactive Study Planner Preview */}
                {previewTab === "planner" && (
                  <div className="pt-5 space-y-4 animate-fade-in">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-mono uppercase tracking-widest text-neutral-400">
                        Today&apos;s Study Blocks
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[10px] font-mono">
                        {demoPlans.filter((p) => p.done).length}/{demoPlans.length} Done
                      </span>
                    </div>

                    <div className="space-y-2">
                      {demoPlans.map((plan) => (
                        <div
                          key={plan.id}
                          className="p-3 rounded-xl bg-black/50 border border-white/[0.07] flex items-center justify-between gap-2"
                        >
                          <button
                            type="button"
                            onClick={() => toggleDemoPlan(plan.id)}
                            className="flex items-center gap-2.5 text-left min-w-0"
                          >
                            {plan.done ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <Circle className="w-4 h-4 text-neutral-500 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div
                                className={`text-xs font-medium truncate ${
                                  plan.done ? "line-through text-neutral-500" : "text-white"
                                }`}
                              >
                                {plan.title}
                              </div>
                              <div className="text-[10px] font-mono text-neutral-500">{plan.time}</div>
                            </div>
                          </button>

                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] uppercase font-bold ${
                              plan.priority === "high"
                                ? "bg-red-500/15 text-red-300"
                                : "bg-amber-500/15 text-amber-300"
                            }`}
                          >
                            {plan.priority}
                          </span>
                        </div>
                      ))}
                    </div>

                    <Link
                      href="/planner"
                      className="w-full py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <span>Open Full Study Planner</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}

                {/* Live Snapshot Metrics Footer */}
                <div className="grid grid-cols-3 gap-2 pt-4 mt-4 border-t border-white/[0.07]">
                  <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.05] text-center">
                    <div className="flex items-center justify-center gap-1 text-xs font-mono font-semibold text-white">
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      <span>7d</span>
                    </div>
                    <span className="text-[10px] text-neutral-500 block mt-0.5">Focus Streak</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.05] text-center">
                    <div className="flex items-center justify-center gap-1 text-xs font-mono font-semibold text-white">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                      <span>92%</span>
                    </div>
                    <span className="text-[10px] text-neutral-500 block mt-0.5">Consistency</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/40 border border-white/[0.05] text-center">
                    <div className="flex items-center justify-center gap-1 text-xs font-mono font-semibold text-white">
                      <Coins className="w-3.5 h-3.5 text-amber-400" />
                      <span>+150</span>
                    </div>
                    <span className="text-[10px] text-neutral-500 block mt-0.5">AI Credits</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CORE CAPABILITIES BENTO GRID */}
        <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 border-t border-white/[0.06]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
            <div className="max-w-xl">
              <span className="text-xs font-medium uppercase tracking-widest text-cyan-400/90">
                Complete Student Toolkit
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 text-white">
                Everything required for deep work &amp; active recall
              </h2>
            </div>
            <Link
              href="/notes"
              className="text-xs font-medium text-neutral-400 hover:text-white inline-flex items-center gap-1.5 transition-colors w-fit"
            >
              <span>Explore Notes &amp; Planner</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div ref={featuresRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {features.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="landing-feature-card glass-panel p-5 rounded-2xl hover:border-white/[0.18] transition-all duration-300 space-y-3 group"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-white/[0.05] border border-white/[0.1] flex items-center justify-center text-neutral-200 group-hover:scale-105 transition-transform">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/[0.05] text-neutral-400 border border-white/[0.06]">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="text-xs text-neutral-400 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* WEEKLY STUDY REPORT & REWARDS */}
        <section id="weekly-report" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 border-t border-white/[0.06]">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-panel p-6 sm:p-8 rounded-2xl flex flex-col justify-between gap-6">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-400 uppercase tracking-wider">
                  <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Weekly Study Report</span>
                </div>
                <h3 className="text-xl font-bold tracking-tight text-white">
                  Measure momentum every week
                </h3>
                <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                  Review your 7-day study velocity, completed tasks, peak focus window, and consistency score — printable or delivered via email.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/[0.06] text-center">
                <div>
                  <span className="text-lg sm:text-xl font-bold font-mono text-white block">28.5h</span>
                  <span className="text-[10px] text-neutral-500 uppercase">This Week</span>
                </div>
                <div>
                  <span className="text-lg sm:text-xl font-bold font-mono text-emerald-400 block">+32%</span>
                  <span className="text-[10px] text-neutral-500 uppercase">Delta</span>
                </div>
                <div>
                  <span className="text-lg sm:text-xl font-bold font-mono text-white block">92/100</span>
                  <span className="text-[10px] text-neutral-500 uppercase">Consistency</span>
                </div>
              </div>

              <Link
                href="/report"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white transition-colors w-fit"
              >
                <span>Open Weekly Report</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div id="rewards" className="glass-panel p-6 sm:p-8 rounded-2xl flex flex-col justify-between gap-6">
              <div className="space-y-2.5">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-400 uppercase tracking-wider">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  <span>AI Credits &amp; Referrals</span>
                </div>
                <h3 className="text-xl font-bold tracking-tight text-white">
                  Consistency powers your AI Coach
                </h3>
                <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                  Earn credits automatically from onboarding, milestone badges, and study partner invites to spend across AI coaching and quiz generation.
                </p>
              </div>

              <div className="divide-y divide-white/[0.06] border-t border-white/[0.06] text-xs">
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-neutral-300">Account Onboarding</span>
                  <span className="font-mono font-semibold text-white">+50 Credits</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-neutral-300">Milestone Badges (Bronze – Diamond)</span>
                  <span className="font-mono font-semibold text-emerald-400">+25 to +600</span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-neutral-300">Partner Referral</span>
                  <span className="font-mono font-semibold text-amber-400">+100 Each</span>
                </div>
              </div>

              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300 hover:text-white transition-colors w-fit"
              >
                <span>Create Account &amp; Claim 50 Credits</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 border-t border-white/[0.06]">
          <div className="max-w-xl mb-12">
            <span className="text-xs font-medium uppercase tracking-widest text-neutral-400">
              Workflow
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 text-white">
              Plan, focus, and recall in 3 steps
            </h2>
          </div>

          <div ref={stepsRef} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="landing-step-card glass-panel p-6 rounded-2xl space-y-2.5">
              <span className="text-xs font-mono text-cyan-400">01</span>
              <h3 className="text-sm font-semibold text-white">Plan blocks &amp; exams</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Map out your week on the Study Planner, set exam countdowns, and export to your calendar in one click.
              </p>
            </div>
            <div className="landing-step-card glass-panel p-6 rounded-2xl space-y-2.5">
              <span className="text-xs font-mono text-violet-400">02</span>
              <h3 className="text-sm font-semibold text-white">Focus &amp; take toggle notes</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Launch Focus Timer directly from any task, capture Notion-style notes with Q&amp;A toggles, and consult AI Coach.
              </p>
            </div>
            <div className="landing-step-card glass-panel p-6 rounded-2xl space-y-2.5">
              <span className="text-xs font-mono text-emerald-400">03</span>
              <h3 className="text-sm font-semibold text-white">Review flashcards &amp; reports</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Convert notes into spaced-repetition flashcards automatically and review your weekly consistency score.
              </p>
            </div>
          </div>
        </section>

        {/* AEO / GEO FREQUENTLY ASKED QUESTIONS */}
        <section id="faq" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 border-t border-white/[0.06]">
          <div className="max-w-xl mb-10">
            <span className="text-xs font-medium uppercase tracking-widest text-neutral-400">
              FAQ
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 text-white">
              Frequently asked questions
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {LANDING_FAQS.map((item) => (
              <article key={item.q} className="glass-panel p-5 sm:p-6 rounded-2xl space-y-2">
                <h3 className="text-sm font-semibold text-white">{item.q}</h3>
                <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">{item.a}</p>
              </article>
            ))}
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
          <div className="glass-panel p-8 sm:p-12 rounded-3xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-lg">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Ready for calm, focused sessions?
              </h2>
              <p className="text-xs sm:text-sm text-neutral-400">
                Start immediately in Guest Mode or create a free account to sync notes, study plans, streaks, and AI Credits.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0 w-full md:w-auto">
              <Link
                href={session?.user ? "/timer" : "/register"}
                className="px-6 py-3 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-sm transition-colors text-center"
              >
                {session?.user ? "Open Timer" : "Create Free Account"}
              </Link>
              <Link
                href="/timer"
                className="px-5 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-neutral-200 font-medium text-sm transition-colors text-center"
              >
                Guest Timer
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-white/[0.06] bg-[#050507] relative z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-neutral-400">
          <div className="flex items-center gap-2">
            <BrandLogo className="w-6 h-6 rounded-md" />
            <span className="text-neutral-400">FocusDesk</span>
          </div>

          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.03] border border-white/[0.08] hover:border-white/20 transition-all duration-300 group">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-400" />
            </span>
            <span className="text-neutral-400">Made by</span>
            <span className="creator-shimmer font-semibold tracking-wide group-hover:scale-105 transition-transform duration-300 inline-block">
              its Gaurav
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5">
            <Link href="/timer" className="hover:text-white transition-colors">
              Timer
            </Link>
            <Link href="/notes" className="hover:text-white transition-colors">
              Notes
            </Link>
            <Link href="/planner" className="hover:text-white transition-colors">
              Planner
            </Link>
            <Link href="/ai" className="hover:text-white transition-colors">
              AI Coach
            </Link>
            <Link href="/report" className="hover:text-white transition-colors">
              Weekly Report
            </Link>
            <Link href="/contact" className="hover:text-white transition-colors">
              Support
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
