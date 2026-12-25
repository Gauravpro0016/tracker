import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Study Analytics & Heatmap",
  description:
    "Track daily focus hours, subject breakdowns, peak productivity windows, 365-day heatmaps, and CSV study exports.",
  alternates: { canonical: "/analytics" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
