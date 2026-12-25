import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Handwritten Answer Sheet Checker & PDF Grader",
  description:
    "Upload a question paper and handwritten answer sheet PDFs or photos to receive marks, strong vs. weak topic diagnostics, and printable PDF reports.",
  alternates: { canonical: "/grader" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
