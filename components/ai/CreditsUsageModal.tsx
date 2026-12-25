"use client";

import React from "react";
import Link from "next/link";
import {
  X,
  Coins,
  Sparkles,
  Award,
  Gift,
  MessageSquare,
  Calendar,
  HelpCircle,
  BarChart3,
  Mic,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRight,
  FileCheck2,
} from "lucide-react";
import { AI_COSTS } from "@/lib/credit-constants";

interface CreditTransactionItem {
  _id: string;
  amount: number;
  type: string;
  reason: string;
  createdAt: string;
}

interface CreditsUsageModalProps {
  isOpen: boolean;
  onClose: () => void;
  aiCredits: number;
  totalCreditsEarned?: number;
  transactions?: CreditTransactionItem[];
  isGuest?: boolean;
}

export default function CreditsUsageModal({
  isOpen,
  onClose,
  aiCredits,
  totalCreditsEarned,
  transactions = [],
  isGuest = false,
}: CreditsUsageModalProps) {
  if (!isOpen) return null;

  const featureCosts = [
    { label: "AI Study Coach Chat", cost: AI_COSTS.COACH_TEXT, icon: MessageSquare },
    { label: "Voice / Photo Problem Solver", cost: AI_COSTS.COACH_MULTIMODAL, icon: Mic },
    { label: "Weekly AI Coach Breakdown", cost: AI_COSTS.WEEKLY_INSIGHT, icon: Sparkles },
    { label: "AI Performance Insights", cost: AI_COSTS.ANALYTICS, icon: BarChart3 },
    { label: "Practice Quiz Generator", cost: AI_COSTS.QUIZ, icon: HelpCircle },
    { label: "Exam Study Plan Generator", cost: AI_COSTS.PLANNER, icon: Calendar },
    { label: "Handwritten Answer Grader (PDF)", cost: AI_COSTS.ANSWER_GRADER, icon: FileCheck2 },
  ];

  const spentTotal = transactions
    .filter((t) => t.amount < 0)
    .reduce((sum, t) => sum + Math.abs(t.amount), 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Credits and Usage"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-neutral-950 border border-neutral-800 shadow-2xl text-white p-5 sm:p-6 space-y-5 relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-neutral-800/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">AI Credits &amp; Usage</h3>
              <p className="text-[11px] text-neutral-400">
                Earn credits by studying &amp; referring friends, spend them on AI tools
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Credits modal"
            className="p-1.5 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Balance Strip */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30">
            <span className="text-2xl font-black font-mono text-amber-300 block">
              {aiCredits}
            </span>
            <span className="text-[10px] uppercase font-bold text-amber-200/80">
              Available
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-neutral-900/70 border border-neutral-800">
            <span className="text-2xl font-black font-mono text-emerald-400 block">
              +{totalCreditsEarned ?? aiCredits}
            </span>
            <span className="text-[10px] uppercase font-bold text-neutral-500">
              Total Earned
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-neutral-900/70 border border-neutral-800">
            <span className="text-2xl font-black font-mono text-violet-300 block">
              {spentTotal}
            </span>
            <span className="text-[10px] uppercase font-bold text-neutral-500">
              Used on AI
            </span>
          </div>
        </div>

        {/* Credit Cost Per AI Action */}
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
            AI Tool Usage Costs
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {featureCosts.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-900/60 border border-neutral-800 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                    <span className="text-neutral-200 truncate">{item.label}</span>
                  </div>
                  <span className="font-mono font-bold text-amber-300 shrink-0 ml-2">
                    {item.cost} ⚡
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Earn More Shortcuts */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Link
            href="/profile?tab=achievements"
            onClick={onClose}
            className="p-3 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 flex items-center justify-between text-xs transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <Award className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <div className="font-bold text-white">Study Achievements</div>
                <div className="text-[10px] text-neutral-400">Up to +600 credits/badge</div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-neutral-500" />
          </Link>

          <Link
            href={isGuest ? "/register" : "/profile?tab=referrals"}
            onClick={onClose}
            className="p-3 rounded-2xl bg-neutral-900/80 hover:bg-neutral-800 border border-neutral-800 flex items-center justify-between text-xs transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <Gift className="w-4 h-4 text-violet-400 shrink-0" />
              <div>
                <div className="font-bold text-white">
                  {isGuest ? "Create Free Account" : "Invite Friends"}
                </div>
                <div className="text-[10px] text-neutral-400">
                  {isGuest ? "+50 Starter & +50 Onboarding" : "+100 Credits per referral"}
                </div>
              </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-neutral-500" />
          </Link>
        </div>

        {/* Recent Activity Ledger */}
        <div className="space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-400">
            Recent Credit Activity
          </h4>
          {transactions.length === 0 ? (
            <p className="text-xs text-neutral-500 py-4 text-center bg-neutral-900/40 rounded-2xl border border-neutral-800">
              No credit activity logged yet. Send an AI query or unlock a study badge!
            </p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {transactions.map((txn) => {
                const isEarned = txn.amount > 0;
                return (
                  <div
                    key={txn._id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-neutral-900/50 border border-neutral-800/80 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isEarned
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-violet-500/15 text-violet-300"
                        }`}
                      >
                        {isEarned ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-neutral-200 truncate font-medium">{txn.reason}</p>
                        <p className="text-[10px] text-neutral-500">
                          {new Date(txn.createdAt).toLocaleDateString()} • {txn.type}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`font-mono font-bold shrink-0 ml-2 ${
                        isEarned ? "text-emerald-400" : "text-neutral-300"
                      }`}
                    >
                      {isEarned ? `+${txn.amount}` : txn.amount}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
