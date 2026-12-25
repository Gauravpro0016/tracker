import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Study Lab — Matrix, Feynman, Cloze & GPA Tools",
  description:
    "Interactive student productivity lab with Eisenhower Priority Matrix, Cloze recall trainer, Feynman Technique worksheet, reading pacer, and GPA calculator.",
  alternates: { canonical: "/tools" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
