import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Study Coach — Voice Tutor, Quizzes & Exam Plans",
  description:
    "Ask complex study questions by text, voice, or photo with KaTeX math steps, generate adaptive quizzes, and create personalized exam study schedules.",
  alternates: { canonical: "/ai" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
