import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Weekly Study Report & Consistency Score",
  description:
    "Review your 7-day study velocity, completed tasks, consistency grade, and printable or emailable weekly study summary.",
  alternates: { canonical: "/report" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
