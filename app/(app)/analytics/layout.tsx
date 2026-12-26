import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Study Analytics, Charts & Heatmap",
  description:
    "Analyze daily focus hours, subject breakdowns, peak productivity windows, 365-day study consistency heatmaps, and CSV session exports.",
  alternates: { canonical: "/analytics" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
