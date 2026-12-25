import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FocusDesk — Focus Better, Achieve Better",
    short_name: "FocusDesk",
    description:
      "Minimalist Study OS with Pomodoro timer, Notion-style active recall notes, flashcards, study planner, handwritten answer grader, and AI Study Coach.",
    start_url: "/timer",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    categories: ["education", "productivity"],
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
