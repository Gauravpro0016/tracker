export type NoteBlockType =
  | "h1"
  | "h2"
  | "p"
  | "todo"
  | "bullet"
  | "callout"
  | "code"
  | "quote"
  | "divider";

export interface NoteBlock {
  id: string;
  type: NoteBlockType;
  content: string;
  checked?: boolean;
}

export interface StudyNoteData {
  _id: string;
  title: string;
  icon: string;
  subject: string;
  pinned: boolean;
  blocks: NoteBlock[];
  updatedAt?: string;
}

export interface FlashcardData {
  _id: string;
  deck: string;
  front: string;
  back: string;
  intervalDays: number;
  easeFactor: number;
  reviews: number;
  nextReviewAt: string;
}

export type ReviewRating = "again" | "hard" | "good" | "easy";

export function makeBlockId(): string {
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface NoteTemplate {
  id: string;
  name: string;
  icon: string;
  subject: string;
  description: string;
  blocks: () => NoteBlock[];
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: "blank",
    name: "Blank Page",
    icon: "📝",
    subject: "General",
    description: "Clean canvas with slash commands",
    blocks: () => [{ id: makeBlockId(), type: "p", content: "" }],
  },
  {
    id: "cornell",
    name: "Cornell Notes",
    icon: "📘",
    subject: "Lecture",
    description: "Cues, key concepts, and summary",
    blocks: () => [
      { id: makeBlockId(), type: "h1", content: "Topic & Learning Objectives" },
      { id: makeBlockId(), type: "callout", content: "Core Question: What problem does this concept solve?" },
      { id: makeBlockId(), type: "h2", content: "Key Concepts & Cues" },
      { id: makeBlockId(), type: "bullet", content: "Definition: Core principle in one clear sentence" },
      { id: makeBlockId(), type: "bullet", content: "Mechanism: How it works step-by-step" },
      { id: makeBlockId(), type: "h2", content: "Summary & Takeaways" },
      { id: makeBlockId(), type: "quote", content: "In my own words: ..." },
    ],
  },
  {
    id: "formulas",
    name: "Formula & Code Sheet",
    icon: "📐",
    subject: "Mathematics",
    description: "Equations, edge cases, and examples",
    blocks: () => [
      { id: makeBlockId(), type: "h1", content: "Formula & Cheat Sheet" },
      { id: makeBlockId(), type: "callout", content: "Watch out: Check units and boundary conditions before substituting." },
      { id: makeBlockId(), type: "code", content: "E = mc^2  |  F = ma  |  O(n log n)" },
      { id: makeBlockId(), type: "h2", content: "Practice Checklist" },
      { id: makeBlockId(), type: "todo", content: "Solve 5 timed past-paper problems", checked: false },
      { id: makeBlockId(), type: "todo", content: "Review common mistakes", checked: false },
    ],
  },
  {
    id: "exam-prep",
    name: "Exam Revision Plan",
    icon: "🎯",
    subject: "Exam Prep",
    description: "Syllabus checklist + weak topics",
    blocks: () => [
      { id: makeBlockId(), type: "h1", content: "Exam Revision Tracker" },
      { id: makeBlockId(), type: "h2", content: "High-Yield Topics" },
      { id: makeBlockId(), type: "todo", content: "Chapter 1 — Core fundamentals", checked: false },
      { id: makeBlockId(), type: "todo", content: "Chapter 2 — Problem solving drills", checked: false },
      { id: makeBlockId(), type: "divider", content: "" },
      { id: makeBlockId(), type: "h2", content: "Mistakes Log" },
      { id: makeBlockId(), type: "bullet", content: "Topic X: Forgot negative sign when integrating" },
    ],
  },
];

export function blocksToMarkdown(note: Pick<StudyNoteData, "title" | "subject" | "blocks">): string {
  const lines: string[] = [`# ${note.title || "Untitled Note"}`, `*Subject: ${note.subject || "General"}*`, ""];
  for (const b of note.blocks) {
    switch (b.type) {
      case "h1":
        lines.push(`# ${b.content}`);
        break;
      case "h2":
        lines.push(`## ${b.content}`);
        break;
      case "todo":
        lines.push(`- [${b.checked ? "x" : " "}] ${b.content}`);
        break;
      case "bullet":
        lines.push(`- ${b.content}`);
        break;
      case "callout":
        lines.push(`> **Note:** ${b.content}`);
        break;
      case "quote":
        lines.push(`> ${b.content}`);
        break;
      case "code":
        lines.push("```", b.content, "```");
        break;
      case "divider":
        lines.push("---");
        break;
      default:
        lines.push(b.content);
    }
  }
  return lines.join("\n");
}

/**
 * Extracts study flashcards automatically from structured Notion blocks:
 * - "Term: Definition" / "Term -> Definition" / "Q: ... A: ..."
 * - Or pairs a Heading (h1/h2) with its following paragraph/bullet/code block.
 */
export function extractFlashcardsFromBlocks(
  blocks: NoteBlock[],
  deckName: string
): Array<{ deck: string; front: string; back: string }> {
  const cards: Array<{ deck: string; front: string; back: string }> = [];
  const deck = (deckName || "General").trim();

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const text = (b.content || "").trim();
    if (!text) continue;

    // 1. Q: ... A: ... pattern
    const qaMatch = text.match(/^(?:q|question)\s*[:\-]\s*(.+?)\s+(?:a|answer)\s*[:\-]\s*(.+)$/i);
    if (qaMatch) {
      cards.push({ deck, front: qaMatch[1].trim(), back: qaMatch[2].trim() });
      continue;
    }

    // 2. "Concept: Explanation" or "Concept -> Explanation" in bullets/paragraphs/todos
    if (b.type === "bullet" || b.type === "p" || b.type === "todo" || b.type === "callout") {
      const splitArrow = text.split(/\s*->\s*|\s*=>\s*/);
      if (splitArrow.length === 2 && splitArrow[0].length >= 2 && splitArrow[1].length >= 2) {
        cards.push({ deck, front: splitArrow[0].trim(), back: splitArrow[1].trim() });
        continue;
      }
      const colonIdx = text.indexOf(":");
      if (colonIdx > 1 && colonIdx < 60 && colonIdx < text.length - 3) {
        const front = text.slice(0, colonIdx).trim();
        const back = text.slice(colonIdx + 1).trim();
        if (front && back && !front.startsWith("http")) {
          cards.push({ deck, front, back });
          continue;
        }
      }
    }

    // 3. Heading followed by content block
    if ((b.type === "h1" || b.type === "h2") && i + 1 < blocks.length) {
      const next = blocks[i + 1];
      const nextText = (next.content || "").trim();
      if (
        nextText &&
        next.type !== "h1" &&
        next.type !== "h2" &&
        next.type !== "divider" &&
        !nextText.includes(":")
      ) {
        cards.push({ deck, front: text, back: nextText });
      }
    }
  }

  // Deduplicate by front prompt
  const seen = new Set<string>();
  return cards.filter((c) => {
    const key = c.front.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function calculateNextReview(
  current: { intervalDays: number; easeFactor: number; reviews: number },
  rating: ReviewRating
): { intervalDays: number; easeFactor: number; reviews: number; nextReviewAt: Date } {
  let intervalDays = current.intervalDays || 0;
  let easeFactor = current.easeFactor || 2.5;
  const reviews = (current.reviews || 0) + 1;

  if (rating === "again") {
    intervalDays = 0;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
    return {
      intervalDays,
      easeFactor,
      reviews,
      nextReviewAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes
    };
  }

  if (rating === "hard") {
    intervalDays = intervalDays <= 0 ? 1 : Math.max(1, Math.round(intervalDays * 1.2));
    easeFactor = Math.max(1.3, easeFactor - 0.12);
  } else if (rating === "good") {
    intervalDays =
      intervalDays <= 0 ? 1 : intervalDays === 1 ? 3 : Math.round(intervalDays * easeFactor);
  } else {
    // easy
    intervalDays =
      intervalDays <= 0 ? 4 : Math.round(intervalDays * easeFactor * 1.3);
    easeFactor = Math.min(3.0, easeFactor + 0.15);
  }

  return {
    intervalDays,
    easeFactor,
    reviews,
    nextReviewAt: new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000),
  };
}
