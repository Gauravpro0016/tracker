import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Focus Timer — Pomodoro, Countdown & Stopwatch",
  description:
    "Distraction-free Pomodoro timer, custom countdown, and stopwatch with fullscreen mode, Focus Garden tree, 20-20-20 eye care, and study task checklist.",
  alternates: { canonical: "/timer" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
