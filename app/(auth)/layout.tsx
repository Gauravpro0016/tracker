import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign In or Create Your Account",
  description:
    "Sign in or create a free FocusDesk account to sync your Pomodoro study logs, active streaks, Notion-style notes, and +50 starter AI Credits.",
  robots: { index: false, follow: true },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
