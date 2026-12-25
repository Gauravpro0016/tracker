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
} from "lucide-react";
import { gsapFadeIn, gsapStagger } from "@/lib/gsap-animations";
import BrandLogo from "@/components/layout/BrandLogo";
import WinterChristmasOverlay from "@/components/effects/WinterChristmasOverlay";
import WinterThemeControl from "@/components/effects/WinterThemeControl";
import { savePendingReferral, getPendingReferral } from "@/lib/referral-client";

export default function LandingPage() {
  const { data: session } = useSession();
  const heroRef = useRef<HTMLDivElement>(null);
  const featuresRef = useRef<HTMLDivElement>(null);
  const stepsRef = useRef<HTMLDivElement>(null);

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
      gsapFadeIn(heroRef.current, { y: 14, duration: 0.55 });
    }
    if (featuresRef.current) {
      const cards = featuresRef.current.querySelectorAll(".landing-feature-card");
      if (cards.length > 0) {
        gsapStagger(cards, { y: 14, duration: 0.45, stagger: 0.06 });
      }
    }
    if (stepsRef.current) {
      const items = stepsRef.current.querySelectorAll(".landing-step-card");
      if (items.length > 0) {
        gsapStagger(items, { y: 12, duration: 0.45, stagger: 0.08 });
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

  const features = [
    {
      icon: Timer,
      title: "Calm Focus Timer",
      desc: "Pomodoro, countdown, and stopwatch intervals with flip-clock typography and fullscreen immersion.",
    },
    {
      icon: Brain,
      title: "AI Study Coach",
      desc: "Voice questions, photo problem-solving with formatted math steps, and adaptive quiz plans.",
    },
    {
      icon: BarChart3,
      title: "Weekly Study Reports",
      desc: "Track focus velocity, peak study hours, and consistency grades with optional email summaries.",
    },
    {
      icon: Award,
      title: "Milestones & AI Credits",
      desc: "Protect streaks and reach focus milestones to unlock credits for AI tutoring and planning.",
    },
    {
      icon: Share2,
      title: "Partner Referrals",
      desc: "Invite classmates — you earn +100 AI Credits per referral and they start with +50 bonus credits.",
    },
    {
      icon: Headphones,
      title: "YouTube, Spotify & Ambient Audio",
      desc: "Stream YouTube playlists, Spotify focus mixes, or built-in rain and white noise inside one desk.",
    },
  ];

  return (
    <div className="min-h-screen bg-[#050507] text-white antialiased overflow-x-hidden relative">
      {/* Subtle monochrome atmospheric wash */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute -top-48 left-1/2 -translate-x-1/2 w-[720px] h-[360px] bg-white/[0.035] blur-3xl rounded-full" />
      </div>

      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#050507]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <BrandLogo className="w-8 h-8 rounded-xl" />
            <span className="font-semibold tracking-tight text-sm sm:text-base text-white">
              FocusDesk
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-neutral-400">
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <a href="#weekly-report" className="hover:text-white transition-colors">
              Weekly Report
            </a>
            <a href="#how-it-works" className="hover:text-white transition-colors">
              How It Works
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <WinterThemeControl />
            {session?.user ? (
              <>
                <Link
                  href="/dashboard"
                  className="hidden sm:inline-flex px-3.5 py-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.07] text-xs font-medium text-neutral-200 transition-colors"
                >
                  Dashboard
                </Link>
                <Link
                  href="/timer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-semibold transition-colors"
                >
                  <span>Open Timer</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-400 hover:text-white transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black text-xs font-semibold transition-colors"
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

        {/* Referral Invite Banner */}
        {pendingRefCode && !session?.user && (
          <div className="max-w-3xl mx-auto px-4 pt-6">
            <div className="px-4 py-3 rounded-2xl bg-[#0b0b0f] border border-white/[0.1] flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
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
          ref={heroRef}
          className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-20 sm:pt-24 sm:pb-28"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-7 space-y-6 text-center lg:text-left">
              <p className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-[11px] font-medium text-neutral-300 tracking-wide">
                Focus Better, Achieve Better
              </p>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.08] text-white">
                Deep focus,
                <span className="block text-neutral-400 mt-1">
                  without the clutter.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-neutral-400 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                A quiet, minimalist study workspace combining an aesthetic focus timer, automated weekly reports, and an AI study coach powered by milestones you earn.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
                <Link
                  href={session?.user ? "/timer" : "/register"}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-sm transition-colors"
                >
                  <span>{session?.user ? "Open Focus Timer" : "Start Free Workspace"}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>

                <Link
                  href="/timer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-neutral-200 font-medium text-sm transition-colors"
                >
                  <span>Try Guest Timer</span>
                </Link>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-6 gap-y-2 pt-2 text-xs text-neutral-500">
                <span>No ads</span>
                <span>•</span>
                <span>Guest mode &amp; cloud sync</span>
                <span>•</span>
                <span>Earned AI Credits</span>
              </div>
            </div>

            {/* Clean Interactive Timer Card */}
            <div className="lg:col-span-5">
              <div className="p-6 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] shadow-2xl space-y-6">
                <div className="flex items-center justify-between border-b border-white/[0.06] pb-3.5">
                  <span className="text-[11px] font-medium text-neutral-400">
                    Live Preview
                  </span>
                  <div className="flex items-center gap-1 bg-black/50 p-0.5 rounded-lg border border-white/[0.08] text-[11px]">
                    <button
                      type="button"
                      onClick={() => switchDemoMode("pomodoro")}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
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
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        demoMode === "deep"
                          ? "bg-white text-black"
                          : "text-neutral-400 hover:text-white"
                      }`}
                    >
                      50m
                    </button>
                  </div>
                </div>

                <div className="text-center py-3">
                  <span className="text-[11px] uppercase tracking-widest text-neutral-500 font-medium block mb-2">
                    {demoMode === "pomodoro" ? "Pomodoro" : "Deep Work"}
                  </span>
                  <div className="font-mono font-bold text-5xl sm:text-6xl tracking-tight text-white tabular-nums">
                    {mins}:{secs}
                  </div>
                  <div className="flex items-center justify-center gap-2 mt-5">
                    <button
                      type="button"
                      onClick={() => setDemoRunning((r) => !r)}
                      className="px-5 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-semibold text-xs flex items-center gap-1.5 transition-colors"
                    >
                      {demoRunning ? (
                        <>
                          <Pause className="w-3.5 h-3.5 fill-black" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-black" />
                          <span>Start</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchDemoMode(demoMode)}
                      className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-neutral-400 hover:text-white transition-colors"
                      title="Reset preview"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/[0.06] text-center">
                  <div className="p-2.5 rounded-xl bg-white/[0.02]">
                    <div className="flex items-center justify-center gap-1 text-white text-xs font-semibold font-mono">
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      <span>14d</span>
                    </div>
                    <span className="text-[10px] text-neutral-500 block mt-0.5">Streak</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.02]">
                    <div className="flex items-center justify-center gap-1 text-white text-xs font-semibold font-mono">
                      <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                      <span>A+</span>
                    </div>
                    <span className="text-[10px] text-neutral-500 block mt-0.5">Weekly Grade</span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-white/[0.02]">
                    <div className="flex items-center justify-center gap-1 text-white text-xs font-semibold font-mono">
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

        {/* CORE CAPABILITIES */}
        <section id="features" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 border-t border-white/[0.06]">
          <div className="max-w-xl mb-12">
            <span className="text-xs font-medium uppercase tracking-widest text-neutral-500">
              Capabilities
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 text-white">
              Everything required for deep work
            </h2>
          </div>

          <div ref={featuresRef} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="landing-feature-card p-6 rounded-2xl bg-[#0a0a0d] border border-white/[0.07] hover:border-white/[0.15] transition-colors space-y-3"
                >
                  <div className="w-9 h-9 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-neutral-200">
                    <Icon className="w-4 h-4" />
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
            <div className="p-6 sm:p-8 rounded-2xl bg-[#0a0a0d] border border-white/[0.07] flex flex-col justify-between gap-6">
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

            <div id="rewards" className="p-6 sm:p-8 rounded-2xl bg-[#0a0a0d] border border-white/[0.07] flex flex-col justify-between gap-6">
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
            <span className="text-xs font-medium uppercase tracking-widest text-neutral-500">
              Workflow
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight mt-2 text-white">
              Start focusing in 3 steps
            </h2>
          </div>

          <div ref={stepsRef} className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="landing-step-card p-6 rounded-2xl bg-[#0a0a0d] border border-white/[0.07] space-y-2.5">
              <span className="text-xs font-mono text-neutral-500">01</span>
              <h3 className="text-sm font-semibold text-white">Set goals &amp; subjects</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Pick your target exam, daily focus target, and subjects in under 30 seconds.
              </p>
            </div>
            <div className="landing-step-card p-6 rounded-2xl bg-[#0a0a0d] border border-white/[0.07] space-y-2.5">
              <span className="text-xs font-mono text-neutral-500">02</span>
              <h3 className="text-sm font-semibold text-white">Run focus intervals</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Use Pomodoro or Stopwatch sessions, manage tasks, and consult the AI Coach anytime.
              </p>
            </div>
            <div className="landing-step-card p-6 rounded-2xl bg-[#0a0a0d] border border-white/[0.07] space-y-2.5">
              <span className="text-xs font-mono text-neutral-500">03</span>
              <h3 className="text-sm font-semibold text-white">Review weekly reports</h3>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Track weekly focus trends, collect achievement credits, and build lasting streaks.
              </p>
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
          <div className="p-8 sm:p-12 rounded-3xl bg-[#0a0a0d] border border-white/[0.08] flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-lg">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Ready for calm, focused sessions?
              </h2>
              <p className="text-xs sm:text-sm text-neutral-400">
                Start immediately in Guest Mode or create a free account to sync history, streaks, and AI Credits.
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
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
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
