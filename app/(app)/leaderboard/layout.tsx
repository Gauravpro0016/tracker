import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Scholar Leaderboard & Rankings",
  description:
    "Compare daily, weekly, and all-time study hours, active focus streaks, and Bronze-to-Diamond milestone ranks with scholars worldwide.",
  alternates: { canonical: "/leaderboard" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
