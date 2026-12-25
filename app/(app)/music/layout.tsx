import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Music Hub & Ambient Study Soundscapes",
  description:
    "Stream YouTube playlists, Spotify focus mixes, and layered ambient rain, wind, and noise acoustics without leaving your desk.",
  alternates: { canonical: "/music" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
