import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Study Goals & Subject Targets",
  description:
    "Set daily, weekly, and monthly focus hour targets linked directly to your study subjects and monitor real-time completion progress.",
  alternates: { canonical: "/goals" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
