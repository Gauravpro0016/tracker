import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Scholar Leaderboard & Rankings",
  description:
    "Compare study hours, active streaks, and milestone tiers with deep workers worldwide on FocusDesk.",
  alternates: { canonical: "/leaderboard" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
