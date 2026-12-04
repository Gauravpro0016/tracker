"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Share2,
  Copy,
  Check,
  Gift,
  Users,
  Coins,
  Sparkles,
  Loader2,
  ArrowRight,
  Award,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { toast } from "sonner";

export default function ReferralPanel() {
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [claimCodeInput, setClaimCodeInput] = useState("");

  const { data: referralData, isLoading } = useQuery({
    queryKey: ["referrals", session?.user?.email],
    enabled: !!session?.user,
    queryFn: async () => {
      const res = await fetch("/api/referrals");
      if (!res.ok) throw new Error("Failed to load referral info");
      return res.json();
    },
  });

  const { data: creditsData } = useQuery({
    queryKey: ["credits", session?.user?.email],
    enabled: !!session?.user,
    queryFn: async () => {
      const res = await fetch("/api/credits");
      if (!res.ok) return null;
      return res.json();
    },
  });

  const claimMutation = useMutation({
    mutationFn: async (code: string) => {
      const res = await fetch("/api/referrals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referralCode: code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not apply referral code");
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message || "Referral bonus claimed!");
      setClaimCodeInput("");
      queryClient.invalidateQueries({ queryKey: ["referrals"] });
      queryClient.invalidateQueries({ queryKey: ["credits"] });
      queryClient.invalidateQueries({ queryKey: ["userProfile"] });
    },
    onError: (err: any) => {
      toast.error(err.message || "Failed to apply code");
    },
  });

  if (!session?.user) {
    return (
      <div className="p-6 rounded-3xl bg-neutral-950/70 border border-neutral-800 text-white space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400">
            <Share2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold">Referral Sharing &amp; AI Credits</h3>
            <p className="text-xs text-neutral-400">
              Sign in or create a free account to unlock your personal referral link and earn +100 AI Credits per friend!
            </p>
          </div>
        </div>
        <Link
          href="/register"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black font-bold text-xs hover:bg-neutral-200 transition-colors"
        >
          <span>Create Free Account</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="p-8 rounded-3xl bg-neutral-950/70 border border-neutral-800 flex items-center justify-center text-neutral-400 text-xs gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading referral rewards...</span>
      </div>
    );
  }

  const referralCode = referralData?.referralCode || "FOCUS-NEW";
  const referralLink =
    referralData?.referralLink ||
    (typeof window !== "undefined"
      ? `${window.location.origin}/register?ref=${referralCode}`
      : `https://focusdesk.app/register?ref=${referralCode}`);
  const referralCount = referralData?.referralCount || 0;
  const creditsEarned = referralData?.creditsEarnedFromReferrals || 0;
  const referredUsers = referralData?.referredUsers || [];

  const shareText = `Join me on FocusDesk ("Focus Better, Achieve Better")! Use my invite link to get +50 bonus AI Credits for the AI Study Coach:`;

  const copyValue = async (value: string, type: "link" | "code") => {
    try {
      await navigator.clipboard.writeText(value);
      if (type === "link") {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2200);
        toast.success("Referral invite link copied!");
      } else {
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2200);
        toast.success("Referral code copied!");
      }
    } catch {
      toast.error("Failed to copy");
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "Join me on FocusDesk — Focus Better, Achieve Better",
          text: shareText,
          url: referralLink,
        });
      } catch (err: any) {
        if (err.name !== "AbortError") {
          copyValue(referralLink, "link");
        }
      }
    } else {
      copyValue(referralLink, "link");
    }
  };

  const socialChannels = [
    {
      name: "WhatsApp",
      href: `https://api.whatsapp.com/send?text=${encodeURIComponent(`${shareText} ${referralLink}`)}`,
      className: "hover:bg-emerald-500/15 hover:text-emerald-300 hover:border-emerald-500/40",
    },
    {
      name: "X (Twitter)",
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(referralLink)}`,
      className: "hover:bg-sky-500/15 hover:text-sky-300 hover:border-sky-500/40",
    },
    {
      name: "Telegram",
      href: `https://t.me/share/url?url=${encodeURIComponent(referralLink)}&text=${encodeURIComponent(shareText)}`,
      className: "hover:bg-cyan-500/15 hover:text-cyan-300 hover:border-cyan-500/40",
    },
    {
      name: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(referralLink)}`,
      className: "hover:bg-blue-500/15 hover:text-blue-300 hover:border-blue-500/40",
    },
  ];

  return (
    <div className="space-y-6 text-white">
      {/* Top Hero Card */}
      <div className="p-5 sm:p-6 rounded-3xl bg-neutral-950/80 border border-neutral-800 backdrop-blur-md shadow-xl space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-400">
              <Gift className="w-3.5 h-3.5" />
              <span>Referral Sharing</span>
            </div>
            <h3 className="text-xl font-extrabold">Invite Friends, Earn AI Credits</h3>
            <p className="text-xs text-neutral-400 max-w-xl">
              Share your personal referral link. You earn{" "}
              <strong className="text-amber-400">+100 AI Credits</strong> when a friend joins, and your friend gets{" "}
              <strong className="text-emerald-400">+50 bonus AI Credits</strong>!
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-4 py-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 text-center">
              <span className="text-lg font-extrabold font-mono text-white block">
                {referralCount}
              </span>
              <span className="text-[10px] uppercase text-neutral-500 font-semibold">
                Invited
              </span>
            </div>
            <div className="px-4 py-2.5 rounded-2xl bg-neutral-900 border border-neutral-800 text-center">
              <span className="text-lg font-extrabold font-mono text-amber-400 block">
                +{creditsEarned}
              </span>
              <span className="text-[10px] uppercase text-neutral-500 font-semibold">
                Credits Earned
              </span>
            </div>
          </div>
        </div>

        {/* Referral Code & Link Box */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-3 rounded-2xl bg-neutral-900/70 border border-neutral-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                Your Code
              </span>
              <span className="font-mono font-bold text-sm text-white truncate block">
                {referralCode}
              </span>
            </div>
            <button
              type="button"
              onClick={() => copyValue(referralCode, "code")}
              className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-200 transition-colors shrink-0"
              title="Copy referral code"
            >
              {copiedCode ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="md:col-span-2 p-3 rounded-2xl bg-neutral-900/70 border border-neutral-800 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <span className="text-[10px] uppercase font-bold text-neutral-500 block">
                Invite Link
              </span>
              <span className="font-mono text-xs text-neutral-300 truncate block">
                {referralLink}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => copyValue(referralLink, "link")}
                className="px-3 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleNativeShare}
                className="p-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white border border-neutral-700 transition-colors"
                title="Share via device"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Social Share Buttons */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-[11px] text-neutral-500 mr-1">Share directly:</span>
          {socialChannels.map((ch) => (
            <a
              key={ch.name}
              href={ch.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`px-3 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-medium text-neutral-300 transition-colors ${ch.className}`}
            >
              {ch.name}
            </a>
          ))}
        </div>
      </div>

      {/* Claim Referral Code Box (if user hasn't claimed one yet) */}
      {!referralData?.alreadyReferred && (
        <div className="p-4 sm:p-5 rounded-3xl bg-neutral-950/70 border border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span>Have a friend&apos;s referral code?</span>
            </h4>
            <p className="text-xs text-neutral-400">
              Redeem it once to get +50 bonus AI Credits immediately.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (claimCodeInput.trim()) claimMutation.mutate(claimCodeInput.trim());
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={claimCodeInput}
              onChange={(e) => setClaimCodeInput(e.target.value.toUpperCase())}
              placeholder="ENTER CODE"
              className="px-3 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs font-mono text-white placeholder-neutral-500 focus:outline-none focus:border-white uppercase w-36"
            />
            <button
              type="submit"
              disabled={!claimCodeInput.trim() || claimMutation.isPending}
              className="px-4 py-2 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs disabled:opacity-50"
            >
              {claimMutation.isPending ? "Applying..." : "Claim"}
            </button>
          </form>
        </div>
      )}

      {/* Referred Friends List */}
      <div className="p-5 rounded-3xl bg-neutral-950/70 border border-neutral-800 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold flex items-center gap-2">
            <Users className="w-4 h-4 text-neutral-400" />
            <span>Referred Scholars ({referredUsers.length})</span>
          </h4>
          <Link
            href="/profile?tab=achievements"
            className="text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1"
          >
            <Award className="w-3.5 h-3.5" />
            <span>View Referral Badges</span>
          </Link>
        </div>

        {referredUsers.length === 0 ? (
          <p className="text-xs text-neutral-500 py-4 text-center">
            No friends have signed up with your link yet. Share it above to start earning +100 AI Credits per referral!
          </p>
        ) : (
          <div className="space-y-2">
            {referredUsers.map((friend: any) => (
              <div
                key={friend.id}
                className="flex items-center justify-between p-3 rounded-2xl bg-neutral-900/60 border border-neutral-800 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-neutral-800 flex items-center justify-center font-bold text-white shrink-0 overflow-hidden">
                    {friend.avatar ? (
                      <img src={friend.avatar} alt={friend.name} className="w-full h-full object-cover" />
                    ) : (
                      (friend.name || "S")[0].toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{friend.name}</p>
                    <p className="text-[11px] text-neutral-400 font-mono truncate">
                      @{friend.username}
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono font-bold text-[11px] shrink-0">
                  +100 Credits
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* AI Credits History & Spending Ledger */}
      <div className="p-5 rounded-3xl bg-neutral-950/70 border border-neutral-800 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold flex items-center gap-2">
            <Coins className="w-4 h-4 text-amber-400" />
            <span>AI Credits Activity Ledger</span>
          </h4>
          <Link
            href="/ai"
            className="text-xs font-semibold text-violet-400 hover:text-violet-300 flex items-center gap-1"
          >
            <span>Use Credits in AI Hub</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {!creditsData?.transactions || creditsData.transactions.length === 0 ? (
          <p className="text-xs text-neutral-500 py-4 text-center">
            No AI credit transactions recorded yet.
          </p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {creditsData.transactions.map((txn: any) => {
              const isEarned = txn.amount > 0;
              return (
                <div
                  key={txn._id}
                  className="flex items-center justify-between p-3 rounded-2xl bg-neutral-900/60 border border-neutral-800 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 ${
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
                      <p className="font-semibold text-white truncate">{txn.reason}</p>
                      <p className="text-[10px] text-neutral-400">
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
  );
}
