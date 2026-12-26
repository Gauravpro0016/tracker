import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Habit Tracker — Daily Study Routines",
  description:
    "Build consistent weekly study habits with 7-day completion tracking, custom color tags, target streaks, and instant Guest or Cloud sync.",
  alternates: { canonical: "/habits" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
