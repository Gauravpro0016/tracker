import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import Flashcard from "@/models/Flashcard";
import { calculateNextReview, ReviewRating } from "@/lib/study-notes";
import { isValidObjectId } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid flashcard ID" }, { status: 400 });
    }
    const body = await req.json().catch(() => ({}));

    await connectToDatabase();
    const card = await Flashcard.findOne({ _id: id, userId: user._id.toString() });
    if (!card) {
      return NextResponse.json({ error: "Flashcard not found" }, { status: 404 });
    }

    if (
      body.rating === "again" ||
      body.rating === "hard" ||
      body.rating === "good" ||
      body.rating === "easy"
    ) {
      const next = calculateNextReview(
        {
          intervalDays: card.intervalDays,
          easeFactor: card.easeFactor,
          reviews: card.reviews,
        },
        body.rating as ReviewRating
      );
      card.intervalDays = next.intervalDays;
      card.easeFactor = next.easeFactor;
      card.reviews = next.reviews;
      card.nextReviewAt = next.nextReviewAt;
    }

    if (typeof body.front === "string" && body.front.trim()) {
      card.front = body.front.trim().slice(0, 500);
    }
    if (typeof body.back === "string" && body.back.trim()) {
      card.back = body.back.trim().slice(0, 1200);
    }
    if (typeof body.deck === "string" && body.deck.trim()) {
      card.deck = body.deck.trim().slice(0, 60);
    }

    await card.save();
    return NextResponse.json(card);
  } catch (error) {
    console.error("PATCH /api/flashcards/[id] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid flashcard ID" }, { status: 400 });
    }
    await connectToDatabase();

    const deleted = await Flashcard.findOneAndDelete({
      _id: id,
      userId: user._id.toString(),
    });

    if (!deleted) {
      return NextResponse.json({ error: "Flashcard not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/flashcards/[id] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
