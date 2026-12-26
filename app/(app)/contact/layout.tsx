import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact FocusDesk Support & Feedback",
  description:
    "Contact FocusDesk support for account help, bug reports, SMTP reset assistance, or new study feature requests with fast 24–48 hour replies.",
  alternates: { canonical: "/contact" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
