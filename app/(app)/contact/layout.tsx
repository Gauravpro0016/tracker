import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Support & Feedback",
  description:
    "Reach FocusDesk support for help, bug reports, or feature requests.",
  alternates: { canonical: "/contact" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
