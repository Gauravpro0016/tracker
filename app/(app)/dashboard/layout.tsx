import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard — Daily Focus Overview",
  description:
    "Your daily focus summary, streak tracker, recent sessions, tasks, and upcoming exam countdowns.",
  alternates: { canonical: "/dashboard" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
