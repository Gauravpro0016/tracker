import { Metadata } from "next";
import PublicProfileView from "./PublicProfileView";
import { getSiteUrl } from "@/lib/site-url";

interface Props {
  params: { username: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const username = params.username.toLowerCase();
  const baseUrl = getSiteUrl();

  try {
    const res = await fetch(`${baseUrl}/api/users/${encodeURIComponent(username)}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) {
      return {
        title: "Scholar Profile",
        description:
          "Explore verified study hours, daily focus streaks, subject distribution, and Bronze-to-Diamond milestone achievements on FocusDesk.",
      };
    }
    const data = await res.json();
    const { user, stats, achievements } = data;

    const title = `${user.name} (@${user.username}) — Study Profile`;
    const description = `${user.name} has logged ${stats.totalHours} hours of deep work with a ${stats.currentStreak}-day streak and unlocked ${achievements?.totalUnlocked || 0} milestone badges on FocusDesk.`;

    return {
      title,
      description,
      openGraph: {
        title,
        description,
        url: `${baseUrl}/u/${user.username}`,
        siteName: "FocusDesk",
        images: user.avatar ? [{ url: user.avatar }] : [{ url: `${baseUrl}/opengraph-image` }],
        type: "profile",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: user.avatar ? [user.avatar] : [`${baseUrl}/twitter-image`],
      },
    };
  } catch {
    return {
      title: `@${username} — Study Profile`,
      description:
        "Explore verified study hours, daily focus streaks, subject distribution, and milestone achievements on FocusDesk.",
    };
  }
}

export default function PublicProfilePage({ params }: Props) {
  return <PublicProfileView username={params.username} />;
}
