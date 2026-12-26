import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Appearance, Wallpapers & Themes",
  description:
    "Customize FocusDesk timer font size, flip-clock digits, custom wallpapers, background blur, and subtle seasonal themes for calm focus.",
  alternates: { canonical: "/appearance" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
