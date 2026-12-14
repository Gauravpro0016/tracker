"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Timer,
  Sparkles,
  Flame,
  BarChart3,
  Award,
  Share2,
  ArrowRight,
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Brain,
  Zap,
  Gift,
  Headphones,
  Calendar,
  TrendingUp,
  ShieldCheck,
  Coins,
} from "lucide-react";
import { gsapFadeIn, gsapStagger, gsapMagnetic, gsapResetMagnetic } from "@/lib/gsap-animations";
import BrandLogo from "@/components/layout/BrandLogo";
import WinterChristmasOverlay from "@/components/effects/WinterChristmasOverlay";
import WinterThemeControl from "@/components/effects/WinterThemeControl";
import { savePendingReferral, getPendingReferral } from "@/lib/referral-client";

export default function LandingPage() {
  const { data: session } = useSession();
  const heroRef = useRef<HTMLDivElement>(null);
  const featuresRef = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLDivElement>(null);

  // Interactive hero timer preview state
  const [demoSeconds, setDemoSeconds] = useState(25 * 60);
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoMode, setDemoMode] = useState<"pomodoro" | "deep">("pomodoro");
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
    if (heroRef.current) {
      gsapFadeIn(heroRef.current, { y: 18, duration: 0.65 });
    }
    if (featuresRef.current) {
      const cards = featuresRef.current.querySelectorAll(".landing-feature-card");
      if (cards.length > 0) {
        gsapStagger(cards, { y: 18, duration: 0.55, stagger: 0.08 });
      }
    }
    if (stepsRef.current) {
      const items = stepsRef.current.querySelectorAll(".landing-step-card");
      if (items.length > 0) {
        gsapStagger(items, { y: 16, duration: 0.5, stagger: 0.1 });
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

  return (
    <div className="min-h-screen bg-black text-white selection:bg-violet-500/30 selection:text-white overflow-x-hidden relative">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[780px] h-[420px] bg-gradient-to-b from-violet-600/15 via-indigo-500/5 to-transparent blur-3xl rounded-full" />
        <div className="absolute bottom-0 right-0 w-[420px] h-[420px] bg-amber-500/5 blur-3xl rounded-full" />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-neutral-800/80 bg-black/75 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <BrandLogo className="w-9 h-9 rounded-xl shadow" />
            <div className="flex flex-col">
              <span className="font-bold tracking-tight text-sm sm:text-base leading-none">
                FocusDesk
              </span>
              <span className="text-[10px] text-neutral-400 tracking-wide mt-0.5 hidden sm:block">
                Focus Better, Achieve Better
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-neutral-400">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#weekly-report" className="hover:text-white transition-colors">
              Weekly Report
            </a>
            <a href="#rewards" className="hover:text-white transition-colors">
              AI Credits &amp; Referrals
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <WinterThemeControl />
            {session?.user ? (
              <>
                <Link
                  href="/dashboard"
                  className="hidden sm:inline-flex px-3.5 py-2 rounded-xl border border-neutral-800 bg-neutral-900/70 hover:bg-neutral-800 text-xs font-semibold text-neutral-200 transition-colors"
                >
                  Dashboard
                </Link>
                <Link
                  href="/timer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold transition-colors shadow"
                >
                  <span>Open Timer</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/timer"
                  className="hidden sm:inline-flex px-3.5 py-2 rounded-xl border border-neutral-800 bg-neutral-950 hover:bg-neutral-900 text-xs font-semibold text-neutral-300 hover:text-white transition-colors"
                >
                  Try Timer
                </Link>
                <Link
                  href="/login"
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-neutral-300 hover:text-white transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-bold transition-colors shadow"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10">
        <WinterChristmasOverlay />
        {/* Invite Banner if ?ref= is active */}
        {pendingRefCode && !session?.user && (
          <div className="max-w-4xl mx-auto px-4 pt-5">
            <div className="p-3 sm:px-5 rounded-2xl bg-violet-950/35 border border-violet-500/40 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-violet-200">
                <Gift className="w-4 h-4 text-violet-400 shrink-0" />
                <span>
                  Referral invite applied (<strong className="font-mono text-white">{pendingRefCode}</strong>) — Create your free account to claim{" "}
                  <strong className="text-amber-300">+50 bonus AI Credits</strong>!
                </span>
              </div>
              <Link
                href={`/register?ref=${pendingRefCode}`}
                className="px-3.5 py-1.5 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 shrink-0"
              >
                Claim Bonus
              </Link>
            </div>
          </div>
        )}

        {/* HERO SECTION */}
        <section
          ref={heroRef}
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-20 sm:pb-24"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-neutral-900/90 border border-neutral-800 text-xs font-semibold text-neutral-200">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Focus Better, Achieve Better</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.06] text-white">
                Focus Better.
                <span className="block bg-gradient-to-r from-white via-neutral-200 to-violet-300 bg-clip-text text-transparent mt-1">
                  Achieve Better.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-neutral-400 max-w-2xl mx-auto lg:mx-0 leading-relaxed">
                A minimalist, distraction-free study workspace built for deep concentration. Combine an aesthetic Pomodoro timer, automated weekly study reports, multimodal AI tutoring, and gamified AI credit rewards in one unified desk.
              </p>

              {/* Hero CTAs */}
              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-2">
                <Link
                  href={session?.user ? "/timer" : "/register"}
                  onMouseMove={(e) => gsapMagnetic(e, 0.2)}
                  onMouseLeave={gsapResetMagnetic}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-white hover:bg-neutral-200 text-black font-extrabold text-sm transition-all shadow-xl"
                >
                  <span>{session?.user ? "Open Focus Timer" : "Start Free Workspace"}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  href="/timer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 text-white font-semibold text-sm transition-all"
                >
                  <Timer className="w-4 h-4 text-violet-400" />
                  <span>Try Timer Without Sign Up</span>
                </Link>
              </div>

              {/* Trust Highlights */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 pt-3 text-xs text-neutral-400">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Free Guest &amp; Cloud Sync
                </span>
                <span className="flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  Earn AI Credits via Milestones
                </span>
                <span className="flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5 text-violet-400" />
                  Weekly Study Report
                </span>
              </div>
            </div>

            {/* Interactive Live FocusDesk Preview Card */}
            <div className="lg:col-span-5">
              <div className="p-5 sm:p-6 rounded-3xl bg-neutral-950/90 border border-neutral-800 shadow-2xl backdrop-blur-xl space-y-5 relative overflow-hidden">
                <div className="flex items-center justify-between border-b border-neutral-800/80 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
                    <span className="ml-2 text-[11px] font-mono text-neutral-400">
                      Interactive Preview
                    </span>
                  </div>
                  <div className="flex items-center gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800 text-[11px]">
                    <button
                      type="button"
                      onClick={() => switchDemoMode("pomodoro")}
                      className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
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
                      className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                        demoMode === "deep"
                          ? "bg-white text-black"
                          : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      50m
                    </button>
                  </div>
                </div>

                {/* Live Ticking Timer Preview */}
                <div className="text-center py-4">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-neutral-900 border border-neutral-800 text-[11px] text-neutral-300 mb-3">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                    <span>{demoMode === "pomodoro" ? "Focus Session" : "Deep Work 50/10"}</span>
                  </div>
                  <div className="font-mono font-black text-5xl sm:text-6xl tracking-tight text-white tabular-nums">
                    {mins}:{secs}
                  </div>
                  <div className="flex items-center justify-center gap-2.5 mt-4">
                    <button
                      type="button"
                      onClick={() => setDemoRunning((r) => !r)}
                      className="px-5 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs flex items-center gap-1.5 transition-colors"
                    >
                      {demoRunning ? (
                        <>
                          <Pause className="w-3.5 h-3.5 fill-black" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-black" />
                          <span>Test Timer</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchDemoMode(demoMode)}
                      className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-300 transition-colors"
                      title="Reset preview"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Live Bento Stats Strip */}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-neutral-800/80 text-center">
                  <div className="p-2.5 rounded-2xl bg-neutral-900/70 border border-neutral-800/80">
                    <div className="flex items-center justify-center gap-1 text-amber-400 text-xs font-bold font-mono">
                      <Flame className="w-3.5 h-3.5 fill-amber-500" />
                      <span>14d</span>
                    </div>
                    <span className="text-[10px] text-neutral-500 block mt-0.5">Streak</span>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-neutral-900/70 border border-neutral-800/80">
                    <div className="flex items-center justify-center gap-1 text-emerald-400 text-xs font-bold font-mono">
                      <TrendingUp className="w-3.5 h-3.5" />
                      <span>Grade A+</span>
                    </div>
                    <span className="text-[10px] text-neutral-500 block mt-0.5">Weekly Report</span>
                  </div>
                  <div className="p-2.5 rounded-2xl bg-neutral-900/70 border border-neutral-800/80">
                    <div className="flex items-center justify-center gap-1 text-violet-300 text-xs font-bold font-mono">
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

        {/* CORE FEATURES BENTO GRID */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 border-t border-neutral-900">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-widest text-violet-400">
              Built for Peak Performance
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight mt-2">
              Everything you need to lock in
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400 mt-2">
              Zero clutter, zero ads. Engineered for students, engineers, researchers, and exam takers.
            </p>
          </div>

          <div ref={featuresRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            <div className="landing-feature-card p-6 rounded-3xl bg-neutral-950/80 border border-neutral-800 hover:border-neutral-700 transition-colors space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-white">
                <Timer className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold">Aesthetic Focus Timer</h3>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                Pomodoro, Countdown, and Stopwatch modes with Flip Clock styling, custom font scaling, custom audio ringtones, and fullscreen immersion.
              </p>
            </div>

            <div className="landing-feature-card p-6 rounded-3xl bg-neutral-950/80 border border-neutral-800 hover:border-neutral-700 transition-colors space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-violet-500/10 border border-violet-500/30 flex items-center justify-center text-violet-400">
                <Brain className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold">Multimodal AI Study Coach</h3>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                Ask questions with voice speech-to-text, upload textbook or math photos for step-by-step LaTeX solutions, and generate adaptive quizzes &amp; exam plans.
              </p>
            </div>

            <div className="landing-feature-card p-6 rounded-3xl bg-neutral-950/80 border border-neutral-800 hover:border-neutral-700 transition-colors space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <BarChart3 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold">Weekly Study Reports</h3>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                Automated consistency grade, week-over-week progress delta, peak focus hours, subject split, and one-click email summaries sent straight to your inbox.
              </p>
            </div>

            <div className="landing-feature-card p-6 rounded-3xl bg-neutral-950/80 border border-neutral-800 hover:border-neutral-700 transition-colors space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                <Award className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold">Milestones &amp; AI Credits</h3>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                Every unlocked badge — from 1h First Step to 1,000h Legendary Scholar and 100-day streaks — automatically rewards your account with AI Credits.
              </p>
            </div>

            <div className="landing-feature-card p-6 rounded-3xl bg-neutral-950/80 border border-neutral-800 hover:border-neutral-700 transition-colors space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-sky-500/10 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <Share2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold">Referral Sharing Rewards</h3>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                Share your invite link with study partners. Earn +100 AI Credits for every friend who joins, while they receive +50 bonus credits to start.
              </p>
            </div>

            <div className="landing-feature-card p-6 rounded-3xl bg-neutral-950/80 border border-neutral-800 hover:border-neutral-700 transition-colors space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
                <Headphones className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold">Ambient Soundscapes &amp; Music</h3>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                Built-in rain, cafe, and white noise generators plus a floating Spotify Music controller so your study audio stays synced in one window.
              </p>
            </div>
          </div>
        </section>

        {/* WEEKLY STUDY REPORT & REWARDS SPOTLIGHT */}
        <section id="weekly-report" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Weekly Report Card */}
            <div className="p-6 sm:p-8 rounded-3xl bg-neutral-950/80 border border-neutral-800 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 uppercase tracking-wider">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Weekly Study Report</span>
                </div>
                <h3 className="text-2xl font-extrabold tracking-tight">
                  Measure your momentum every Sunday
                </h3>
                <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                  Stop guessing where your study hours went. FocusDesk compiles your 7-day focus velocity, task completion rate, peak energy window, and consistency grade — ready to view, print, or email via SMTP.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 p-3.5 rounded-2xl bg-neutral-900/70 border border-neutral-800/80 text-center">
                <div>
                  <span className="text-lg sm:text-xl font-extrabold font-mono text-white block">28.5h</span>
                  <span className="text-[10px] text-neutral-500 uppercase">This Week</span>
                </div>
                <div>
                  <span className="text-lg sm:text-xl font-extrabold font-mono text-emerald-400 block">+32%</span>
                  <span className="text-[10px] text-neutral-500 uppercase">vs Last Week</span>
                </div>
                <div>
                  <span className="text-lg sm:text-xl font-extrabold font-mono text-violet-300 block">92/100</span>
                  <span className="text-[10px] text-neutral-500 uppercase">Consistency</span>
                </div>
              </div>

              <Link
                href="/report"
                className="inline-flex items-center gap-2 text-xs font-bold text-white hover:text-violet-300 transition-colors w-fit"
              >
                <span>Preview Weekly Study Report</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* AI Credits & Referral Sharing Card */}
            <div id="rewards" className="p-6 sm:p-8 rounded-3xl bg-neutral-950/80 border border-neutral-800 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-400 uppercase tracking-wider">
                  <Coins className="w-3.5 h-3.5" />
                  <span>AI Credits &amp; Referral Sharing</span>
                </div>
                <h3 className="text-2xl font-extrabold tracking-tight">
                  Hard work literally powers your AI Tutor
                </h3>
                <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                  Every hour logged, streak protected, and friend invited earns AI Credits you can spend in the AI Study Coach, Study Planner, and Practice Quiz Generator.
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
                  <span className="text-neutral-300">Complete Account Onboarding</span>
                  <span className="font-mono font-bold text-amber-400">+50 Credits</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
                  <span className="text-neutral-300">Unlock Milestone Badges (Bronze → Diamond)</span>
                  <span className="font-mono font-bold text-emerald-400">+25 to +600 Credits</span>
                </div>
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-900/70 border border-neutral-800">
                  <span className="text-neutral-300">Refer a Study Partner</span>
                  <span className="font-mono font-bold text-violet-300">+100 Credits Each</span>
                </div>
              </div>

              <Link
                href="/register"
                className="inline-flex items-center gap-2 text-xs font-bold text-white hover:text-amber-300 transition-colors w-fit"
              >
                <span>Create Account &amp; Claim 50 Starter Credits</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS (ONBOARDING PREVIEW) */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 border-t border-neutral-900">
          <div className="text-center max-w-xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-widest text-neutral-400">
              Guided 30-Second Onboarding
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-2">
              Start focusing in 3 simple steps
            </h2>
          </div>

          <div ref={stepsRef} className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="landing-step-card p-6 rounded-3xl bg-neutral-950/70 border border-neutral-800 space-y-2.5">
              <span className="w-8 h-8 rounded-xl bg-white text-black font-black text-sm flex items-center justify-center">
                1
              </span>
              <h3 className="text-base font-bold pt-1">Set Your Goal &amp; Subjects</h3>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                Pick your target exam, daily focus target, and subjects during guided onboarding to earn your first +50 AI Credits.
              </p>
            </div>
            <div className="landing-step-card p-6 rounded-3xl bg-neutral-950/70 border border-neutral-800 space-y-2.5">
              <span className="w-8 h-8 rounded-xl bg-white text-black font-black text-sm flex items-center justify-center">
                2
              </span>
              <h3 className="text-base font-bold pt-1">Run Deep Work Sessions</h3>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                Use Pomodoro or Stopwatch intervals, track focus tasks, ask the AI Coach whenever you get stuck, and protect your daily streak.
              </p>
            </div>
            <div className="landing-step-card p-6 rounded-3xl bg-neutral-950/70 border border-neutral-800 space-y-2.5">
              <span className="w-8 h-8 rounded-xl bg-white text-black font-black text-sm flex items-center justify-center">
                3
              </span>
              <h3 className="text-base font-bold pt-1">Unlock Credits &amp; Weekly Reports</h3>
              <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                Review your automated Weekly Study Report, collect achievement AI credits, and climb the global scholar rankings.
              </p>
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
          <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-br from-neutral-900/90 via-neutral-950 to-neutral-900/70 border border-neutral-800 text-center space-y-5 shadow-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-neutral-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Focus Better, Achieve Better</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight">
              Ready to build your strongest study streak?
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400 max-w-lg mx-auto">
              Join FocusDesk for free today. Sync sessions across devices, unlock AI Coach credits, and track every milestone.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href={session?.user ? "/timer" : "/register"}
                className="w-full sm:w-auto px-7 py-3.5 rounded-2xl bg-white hover:bg-neutral-200 text-black font-extrabold text-sm transition-colors flex items-center justify-center gap-2"
              >
                <span>{session?.user ? "Go to Study Timer" : "Create Free Account"}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/timer"
                className="w-full sm:w-auto px-6 py-3.5 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-semibold text-sm transition-colors"
              >
                Open Guest Timer
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-neutral-900 bg-black/80 relative z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <div className="flex items-center gap-2.5">
            <BrandLogo className="w-7 h-7 rounded-lg" />
            <span>
              <strong className="text-neutral-200">FocusDesk</strong> — Focus Better, Achieve Better
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
            <Link href="/timer" className="hover:text-white transition-colors">
              Timer
            </Link>
            <Link href="/ai" className="hover:text-white transition-colors">
              AI Coach
            </Link>
            <Link href="/report" className="hover:text-white transition-colors">
              Weekly Report
            </Link>
            <Link href="/leaderboard" className="hover:text-white transition-colors">
              Rankings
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
