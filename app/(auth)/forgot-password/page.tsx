"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Mail,
  Loader2,
  CheckCircle2,
  ArrowRight,
  KeyRound,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [websiteTrap, setWebsiteTrap] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [emailSent, setEmailSent] = useState(true);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);

  useEffect(() => {
    const prefill = searchParams.get("email");
    if (prefill && !email) {
      setEmail(prefill);
    }
  }, [searchParams, email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
      toast.error("Please enter your email address");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), website: websiteTrap }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to send reset link");
      }

      setSubmitted(true);
      setEmailSent(Boolean(data.emailSent));
      setDevResetUrl(data.devResetUrl || null);
      if (data.emailSent) {
        toast.success("Reset link sent to your email!");
      } else {
        toast.info("SMTP is not configured locally — see notice below.");
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 py-16 sm:py-20 bg-black text-white relative overflow-y-auto">
      <Link
        href="/login"
        className="absolute top-4 left-4 sm:top-6 sm:left-6 flex items-center gap-2 text-xs font-medium text-neutral-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Sign In
      </Link>

      <div className="w-full max-w-sm p-5 sm:p-8 rounded-3xl bg-neutral-950/80 border border-neutral-800 backdrop-blur-xl shadow-2xl">
        <div className="text-center mb-6">
          <div className="w-10 h-10 rounded-2xl bg-neutral-900 border border-neutral-800 text-white flex items-center justify-center mx-auto mb-3">
            <KeyRound className="w-5 h-5 text-neutral-300" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">Forgot password?</h1>
          <p className="text-xs text-neutral-400 mt-1">
            Enter your email and we&apos;ll send a secure password reset link to your inbox.
          </p>
        </div>

        {!submitted ? (
          <form onSubmit={handleSubmit} className="space-y-4">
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
              <label className="text-xs font-medium text-neutral-300 block mb-1.5">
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
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-neutral-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs transition-colors flex items-center justify-center gap-2 mt-2 disabled:opacity-50"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Send Reset Link via Email
            </button>
          </form>
        ) : (
          <div className="space-y-4 text-center">
            {emailSent ? (
              <div className="p-4 rounded-2xl bg-emerald-950/20 border border-emerald-800/40 text-left">
                <div className="flex items-center gap-2 text-xs font-semibold text-white mb-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Check your inbox</span>
                </div>
                <p className="text-[11px] text-neutral-300 leading-relaxed">
                  If an account exists for <strong className="text-white">{email}</strong>, we have emailed a password reset link (valid for 1 hour). Please check your spam folder if you don&apos;t see it within a minute.
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-amber-950/20 border border-amber-800/40 text-left space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>SMTP not configured in dev</span>
                </div>
                <p className="text-[11px] text-neutral-300 leading-relaxed">
                  Add <code className="text-amber-300">SMTP_HOST</code>, <code className="text-amber-300">SMTP_PORT</code>, <code className="text-amber-300">SMTP_USER</code>, and <code className="text-amber-300">SMTP_PASS</code> in <code className="text-amber-300">.env.local</code> to deliver real emails.
                </p>
                {devResetUrl && (
                  <Link
                    href={devResetUrl}
                    className="w-full mt-2 py-2.5 rounded-xl bg-white hover:bg-neutral-200 text-black font-bold text-xs transition-colors flex items-center justify-center gap-2"
                  >
                    <span>Open Dev Reset Link</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setDevResetUrl(null);
              }}
              className="text-xs text-neutral-400 hover:text-white transition-colors"
            >
              Try another email or resend
            </button>
          </div>
        )}

        <div className="mt-6 pt-4 border-t border-neutral-900 text-center text-xs text-neutral-400">
          Remember your password?{" "}
          <Link href="/login" className="text-white font-medium hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black" />}>
      <ForgotPasswordForm />
    </Suspense>
  );
}
