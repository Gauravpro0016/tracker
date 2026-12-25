import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Study Notes & Spaced-Repetition Flashcards",
  description:
    "Notion-style slash-command study notes with Q&A toggles, checklists, Markdown export, and SM-2 spaced-repetition flashcards.",
  alternates: { canonical: "/notes" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
