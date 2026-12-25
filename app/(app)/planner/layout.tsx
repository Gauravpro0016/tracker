import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Study Planner & Exam Countdown",
  description:
    "Organize weekly study blocks, Kanban tasks, recurring schedules, exam countdowns, and .ics calendar exports in FocusDesk.",
  alternates: { canonical: "/planner" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
