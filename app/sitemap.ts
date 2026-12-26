import { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteUrl();
  const now = new Date();

  const entries: Array<{
    path: string;
    changeFrequency: "daily" | "weekly" | "monthly";
    priority: number;
  }> = [
    { path: "", changeFrequency: "daily", priority: 1.0 },
    { path: "/timer", changeFrequency: "daily", priority: 0.95 },
    { path: "/ai", changeFrequency: "daily", priority: 0.9 },
    { path: "/grader", changeFrequency: "weekly", priority: 0.9 },
    { path: "/notes", changeFrequency: "weekly", priority: 0.9 },
    { path: "/planner", changeFrequency: "weekly", priority: 0.85 },
    { path: "/tools", changeFrequency: "weekly", priority: 0.85 },
    { path: "/dashboard", changeFrequency: "weekly", priority: 0.8 },
    { path: "/analytics", changeFrequency: "weekly", priority: 0.8 },
    { path: "/report", changeFrequency: "weekly", priority: 0.8 },
    { path: "/leaderboard", changeFrequency: "daily", priority: 0.8 },
    { path: "/groups", changeFrequency: "daily", priority: 0.85 },
    { path: "/habits", changeFrequency: "weekly", priority: 0.75 },
    { path: "/goals", changeFrequency: "weekly", priority: 0.75 },
    { path: "/music", changeFrequency: "weekly", priority: 0.75 },
    { path: "/appearance", changeFrequency: "monthly", priority: 0.7 },
    { path: "/contact", changeFrequency: "monthly", priority: 0.65 },
  ];

  return entries.map((item) => ({
    url: item.path === "" ? `${baseUrl}/` : `${baseUrl}${item.path}`,
    lastModified: now,
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }));
}
