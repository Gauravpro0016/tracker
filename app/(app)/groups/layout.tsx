import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Study Groups & Encrypted Chat",
  description:
    "Create or join public and private FocusDesk study groups, co-study with live focus presence, compete on group weekly leaderboards, and chat securely with automatic AES-256-GCM encryption.",
  alternates: { canonical: "/groups" },
};

export default function GroupsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
