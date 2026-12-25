"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import {
  ArrowLeft,
  Lock,
  Mail,
  User as UserIcon,
  AtSign,
  Loader2,
  Sparkles,
  Gift,
} from "lucide-react";
import { toast } from "sonner";
import BrandLogo from "@/components/layout/BrandLogo";
import {
  savePendingReferral,
  getPendingReferral,
  clearPendingReferral,
} from "@/lib/referral-client";

function RegisterForm() {
  const searchParams = useSearchParams();

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [websiteTrap, setWebsiteTrap] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const queryRef = searchParams.get("ref");
    if (queryRef) {
      setReferralCode(savePendingReferral(queryRef));
    } else {
      const saved = getPendingReferral();
      if (saved) setReferralCode(saved);
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !username || !email || !password) {
      toast.error("Please fill in all fields");
      return;
    }

    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          username: username.trim().toLowerCase(),
          email: email.trim().toLowerCase(),
          password,
          referralCode: referralCode.trim().toUpperCase() || undefined,
          website: websiteTrap,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Registration failed");
      }

      if (data.referralApplied) {
        clearPendingReferral();
        toast.success("Account created! +50 Starter & +50 Referral AI Credits added!");
      } else if (data.referralError) {
        toast.success("Account created! +50 Starter AI Credits added!");
        toast.info(`Referral note: ${data.referralError}`);
      } else {
        clearPendingReferral();
        toast.success("Account created! +50 Starter AI Credits added!");
      }

      // Automatically sign in
      const loginRes = await signIn("credentials", {
        email: email.trim().toLowerCase(),
        password,
        redirect: false,
      });

      if (!loginRes || loginRes.error) {
        window.location.href = "/login";
      } else {
        window.location.href = "/timer";
      }
    } catch (err: any) {
      toast.error(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center p-4 py-16 sm:py-20 relative overflow-y-auto">
      {/* Back to home link */}
      <Link
        href="/"
        className="absolute top-4 left-4 sm:top-8 sm:left-8 flex items-center gap-2 text-xs text-neutral-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Home
      </Link>

      <div className="w-full max-w-sm bg-neutral-950 border border-neutral-800 rounded-3xl p-5 sm:p-8 shadow-2xl relative">
        <div className="flex flex-col items-center text-center mb-6">
          <BrandLogo className="w-12 h-12 rounded-2xl mb-3 shadow-lg" />
          <h1 className="text-xl font-bold tracking-tight">Create your account</h1>
          <p className="text-xs text-neutral-400 mt-1">
            Focus Better, Achieve Better — Start with 50 free AI Credits
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={websiteTrap}
            onChange={(e) => setWebsiteTrap(e.target.value)}
            className="hidden"
          />
          <div>
            <label className="text-xs text-neutral-400 block mb-1 font-medium">
              Full Name
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-neutral-500 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Turing"
                className="w-full pl-10 pr-3 py-2.5 bg-neutral-900 border border-neutral-800 focus:border-white rounded-xl text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-neutral-400 block mb-1 font-medium">
              Username
            </label>
            <div className="relative">
              <AtSign className="w-4 h-4 text-neutral-500 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                placeholder="alexturing"
                className="w-full pl-10 pr-3 py-2.5 bg-neutral-900 border border-neutral-800 focus:border-white rounded-xl text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-neutral-400 block mb-1 font-medium">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-neutral-500 absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-10 pr-3 py-2.5 bg-neutral-900 border border-neutral-800 focus:border-white rounded-xl text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-neutral-400 block mb-1 font-medium">
              Password (min. 6 chars)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-neutral-500 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-3 py-2.5 bg-neutral-900 border border-neutral-800 focus:border-white rounded-xl text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="text-xs text-neutral-400 flex items-center justify-between mb-1 font-medium">
              <span>Referral Code (Optional)</span>
              <span className="text-[10px] text-amber-400 font-semibold">+50 AI Credits</span>
            </label>
            <div className="relative">
              <Gift className="w-4 h-4 text-neutral-500 absolute left-3.5 top-3" />
              <input
                type="text"
                value={referralCode}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setReferralCode(val);
                  savePendingReferral(val);
                }}
                placeholder="e.g. ALEX-A1B2"
                className="w-full pl-10 pr-3 py-2.5 bg-neutral-900 border border-neutral-800 focus:border-violet-400 rounded-xl text-xs sm:text-sm text-white placeholder-neutral-500 focus:outline-none transition-colors font-mono uppercase"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-white text-black font-bold text-xs sm:text-sm rounded-xl hover:bg-neutral-200 transition-all flex items-center justify-center gap-2 disabled:opacity-50 mt-4"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Create Account</span>
          </button>
        </form>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-neutral-800/80" />
          </div>
          <div className="relative flex justify-center text-[10px] uppercase">
            <span className="bg-neutral-950 px-2 text-neutral-500 font-medium">Or</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (referralCode.trim()) savePendingReferral(referralCode);
            signIn("google", { callbackUrl: "/timer" });
          }}
          className="w-full py-2.5 rounded-xl bg-neutral-900/60 hover:bg-neutral-800/80 border border-neutral-800 text-xs font-semibold text-white transition-colors flex items-center justify-center gap-2.5 shadow-sm"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
            <path
              fill="#EA4335"
              d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"
            />
            <path
              fill="#4285F4"
              d="M23.5 12.3c0-.8-.1-1.7-.2-2.3H12v4.6h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.9z"
            />
            <path
              fill="#FBBC05"
              d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.8s.2-2.1.4-2.8L1.9 6.3C.7 8.7 0 10.3 0 12s.7 3.3 1.9 5.7l3.7-2.9z"
            />
            <path
              fill="#34A853"
              d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16c1.8 3.7 5.6 7 10.1 7z"
            />
          </svg>
          <span>Continue with Google</span>
        </button>

        <div className="mt-5 pt-4 border-t border-neutral-800 text-center text-xs text-neutral-400">
          <span>Already have an account? </span>
          <Link
            href="/login"
            className="text-white font-semibold underline underline-offset-4 hover:text-neutral-200"
          >
            Sign In
          </Link>
        </div>

        <div className="mt-3 text-center">
          <Link
            href="/timer"
            className="text-[11px] text-neutral-500 hover:text-neutral-300 flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3 h-3 text-amber-400" />
            <span>Continue in offline guest mode</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <RegisterForm />
    </Suspense>
  );
}
