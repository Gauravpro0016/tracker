import { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getSiteUrl();
  const privateRoutes = [
    "/api/",
    "/profile",
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
  ];

  const publicAllows = [
    "/",
    "/llms.txt",
    "/llms-full.txt",
    "/llms-small.txt",
    "/.well-known/ai.txt",
  ];

  return {
    rules: [
      {
        userAgent: "*",
        allow: publicAllows,
        disallow: privateRoutes,
      },
      {
        userAgent: [
          "Googlebot",
          "Bingbot",
          "OAI-SearchBot",
          "ChatGPT-User",
          "GPTBot",
          "PerplexityBot",
          "ClaudeBot",
        ],
        allow: publicAllows,
        disallow: privateRoutes,
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}
