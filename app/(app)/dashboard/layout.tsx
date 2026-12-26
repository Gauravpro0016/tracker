import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard — Daily Focus Overview",
  description:
    "View your daily study overview, active streak tracker, recent focus sessions, priority study tasks, AI credits, and upcoming exam countdowns.",
  alternates: { canonical: "/dashboard" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
