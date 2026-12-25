// app/sitemap.ts
import { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXTAUTH_URL || "https://focusdesk.app";
  const routes = [
    "",
    "/timer",
    "/notes",
    "/ai",
    "/music",
    "/dashboard",
    "/report",
    "/analytics",
    "/leaderboard",
    "/habits",
    "/goals",
    "/planner",
    "/appearance",
    "/login",
    "/register",
    "/contact",
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "" || route === "/timer" || route === "/leaderboard" ? "daily" : "weekly",
    priority: route === "" ? 1.0 : route === "/timer" ? 0.95 : 0.8,
  }));
}
