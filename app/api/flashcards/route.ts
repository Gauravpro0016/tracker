import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import Flashcard from "@/models/Flashcard";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const cards = await Flashcard.find({ userId: user._id.toString() })
      .sort({ nextReviewAt: 1, createdAt: -1 })
      .lean();

    return NextResponse.json(cards);
  } catch (error) {
    console.error("GET /api/flashcards error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    await connectToDatabase();

    // Batch creation (e.g. generated from a Study Note)
    if (Array.isArray(body.cards) && body.cards.length > 0) {
      const docs = body.cards
        .filter(
          (c: any) =>
            typeof c?.front === "string" &&
            c.front.trim().length > 0 &&
            typeof c?.back === "string" &&
            c.back.trim().length > 0
        )
        .slice(0, 50)
        .map((c: any) => ({
          userId: user._id.toString(),
          deck: (typeof c.deck === "string" && c.deck.trim() ? c.deck : "General")
            .trim()
            .slice(0, 60),
          front: c.front.trim().slice(0, 500),
          back: c.back.trim().slice(0, 1200),
          intervalDays: 0,
          easeFactor: 2.5,
          reviews: 0,
          nextReviewAt: new Date(),
        }));

      if (docs.length === 0) {
        return NextResponse.json({ error: "No valid flashcards provided" }, { status: 400 });
      }

      const created = await Flashcard.insertMany(docs);
      return NextResponse.json({ cards: created, count: created.length }, { status: 201 });
    }

    // Single flashcard creation
    const front = typeof body.front === "string" ? body.front.trim() : "";
    const back = typeof body.back === "string" ? body.back.trim() : "";
    const deck =
      typeof body.deck === "string" && body.deck.trim()
        ? body.deck.trim().slice(0, 60)
        : "General";

    if (!front || !back) {
      return NextResponse.json(
        { error: "Both front question and back answer are required" },
        { status: 400 }
      );
    }

    const card = await Flashcard.create({
      userId: user._id.toString(),
      deck,
      front: front.slice(0, 500),
      back: back.slice(0, 1200),
    });

    return NextResponse.json(card, { status: 201 });
  } catch (error) {
    console.error("POST /api/flashcards error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
