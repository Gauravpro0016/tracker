import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import AppProviders from "@/components/providers/AppProviders";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { getSiteUrl } from "@/lib/site-url";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const SITE_URL = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "FocusDesk",
  category: "education",
  title: {
    default: "FocusDesk — Study Tracker, Pomodoro Timer & AI Coach",
    template: "%s | FocusDesk",
  },
  description:
    "Free aesthetic study tracker with Pomodoro timer, active-recall notes, SM-2 flashcards, PDF grading, and AI Coach. Focus Better, Achieve Better.",
  keywords: [
    "study tracker",
    "aesthetic study tracker",
    "online study timer",
    "pomodoro timer with streak",
    "study tracker app free",
    "exam countdown tracker",
    "student productivity tracker",
    "ai study coach",
    "handwritten answer sheet checker",
    "spaced repetition flashcards",
    "study hours milestone tracker",
  ],
  authors: [{ name: "Gaurav" }, { name: "FocusDesk Team" }],
  creator: "Gaurav",
  publisher: "FocusDesk",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "FocusDesk — Focus Better, Achieve Better | Study Tracker & AI Coach",
    description:
      "Track study hours, daily streaks, exam countdowns, Notion-style active recall notes, handwritten answer grading, and ambient focus audio without distractions.",
    url: SITE_URL,
    siteName: "FocusDesk",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "FocusDesk — Study Tracker, Pomodoro Timer & AI Coach",
    description:
      "Free aesthetic study tracker with Pomodoro timer, active-recall notes, SM-2 flashcards, PDF grading, and AI Coach. Focus Better, Achieve Better.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
  verification: {
    google: "y1JpyW50u1lM1EUTJhdVxRlO8DG2vrB3IxdmWKlV7HY",
    other: {
      "msvalidate.01": (
        process.env.BING_SITE_AUTH || "C18BD0D5E4A08DEE24FA9626E29D0358"
      ).trim(),
    },
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/favicon.ico",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: "FocusDesk",
        url: SITE_URL,
        logo: `${SITE_URL}/favicon.ico`,
        founder: {
          "@type": "Person",
          name: "Gaurav",
        },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: "FocusDesk",
        description:
          "Calm, distraction-free Study OS for students featuring Pomodoro timers, Notion-style notes, flashcards, study planner, handwritten answer checker, and AI Study Coach.",
        publisher: {
          "@id": `${SITE_URL}/#organization`,
        },
        inLanguage: "en-US",
      },
      {
        "@type": "WebApplication",
        "@id": `${SITE_URL}/#app`,
        name: "FocusDesk",
        url: SITE_URL,
        applicationCategory: "EducationalApplication",
        applicationSubCategory: "Study Tracker & Pomodoro Timer",
        operatingSystem: "All",
        browserRequirements: "Requires JavaScript",
        isAccessibleForFree: true,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        creator: {
          "@id": `${SITE_URL}/#organization`,
        },
        description:
          "Minimalist study tracker, Pomodoro timer, Notion-style notes, SM-2 flashcards, study planner, handwritten answer sheet PDF grader, and AI Study Coach for students.",
        featureList: [
          "Pomodoro, Countdown, and Stopwatch study timer with fullscreen mode",
          "Notion-style slash-command study notes and SM-2 spaced-repetition flashcards",
          "Study planner with weekly calendar, Kanban board, .ics export, and exam countdowns",
          "Handwritten answer sheet checker and PDF evaluation reports",
          "AI Study Coach with real-time voice speech-to-text and KaTeX math steps",
          "Step-by-step hour milestone badges (1h to 1000h) and daily streaks",
          "Multi-layer ambient study sounds, YouTube playlists, and Spotify focus mixes",
        ],
      },
    ],
  };

  return (
    <html
      lang="en"
      className={`${inter.variable} dark`}
      suppressHydrationWarning
    >
      <head>
        <link rel="alternate" type="text/plain" href="/llms.txt" title="LLM Context" />
        <link rel="alternate" type="text/plain" href="/llms-full.txt" title="Full LLM Context" />
        <link rel="alternate" type="text/plain" href="/llms-small.txt" title="Compact LLM Context" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData),
          }}
        />
      </head>
      <body className="min-h-screen bg-black text-white antialiased font-sans selection:bg-neutral-800 selection:text-white">
        <AppProviders>{children}</AppProviders>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
