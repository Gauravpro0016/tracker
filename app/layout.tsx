import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "katex/dist/katex.min.css";
import AppProviders from "@/components/providers/AppProviders";
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXTAUTH_URL || "https://focusdesk.app"),
  title: {
    default:
      "FocusDesk — Focus Better, Achieve Better | Study Tracker & AI Coach",
    template: "%s | FocusDesk — Focus Better, Achieve Better",
  },
  description:
    "Focus Better, Achieve Better. Free aesthetic study tracker, Pomodoro timer, weekly study reports, AI coach with earned credits, and habit planner.",
  keywords: [
    "study tracker",
    "aesthetic study tracker",
    "online study timer",
    "pomodoro timer with streak",
    "study tracker app free",
    "exam countdown tracker",
    "student productivity tracker",
    "study hours milestone tracker",
  ],
  authors: [{ name: "FocusDesk Team" }],
  openGraph: {
    title: "FocusDesk — Free Aesthetic Study Tracker & Pomodoro Timer",
    description:
      "Track study hours, daily streaks, exam countdowns, and aesthetic ambient sounds without distractions.",
    url: "https://focusdesk.app",
    siteName: "FocusDesk",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "FocusDesk Aesthetic Study Tracker",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "FocusDesk — Minimalist Study Tracker & Timer",
    description:
      "Track study hours, daily streaks, and study achievements with ambient soundscapes.",
    images: ["/og-image.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
  verification: {
    google: "taPuhwoWJwrsm9V2Wg80muNi5FrpxHG2-poPn7Bhy_g", 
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
  return (
    <html
      lang="en"
      className={`${inter.variable} dark`}
      suppressHydrationWarning
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "FocusDesk",
              applicationCategory: "EducationalApplication, Productivity",
              operatingSystem: "All",
              browserRequirements: "Requires JavaScript",
              offers: {
                "@type": "Offer",
                price: "0",
                priceCurrency: "USD",
              },
              description:
                "Minimalist study tracker, Pomodoro timer, habit planner, and study achievement tracker for students.",
              featureList: [
                "Pomodoro & Stopwatch study timer",
                "Step-by-step hour milestone badges (1h to 1000h)",
                "Daily streak tracking with timezone reset",
                "Habit tracker & weekly study heatmaps",
                "Background ambient study sounds (Rain, Cafe, Lofi, White Noise)",
                "Exam countdown and study session scheduler",
              ],
            }),
          }}
        />
      </head>
      <body className="min-h-screen bg-black text-white antialiased font-sans selection:bg-neutral-800 selection:text-white">
        <AppProviders>{children}</AppProviders>
      <Analytics/>
      <SpeedInsights/>
      </body>
    </html>
  );
}
