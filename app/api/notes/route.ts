import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import StudyNote from "@/models/StudyNote";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const notes = await StudyNote.find({ userId: user._id.toString() })
      .sort({ pinned: -1, updatedAt: -1 })
      .lean();

    return NextResponse.json(notes);
  } catch (error) {
    console.error("GET /api/notes error:", error);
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

    const note = await StudyNote.create({
      userId: user._id.toString(),
      title: typeof body.title === "string" && body.title.trim() ? body.title.trim() : "Untitled Note",
      icon: typeof body.icon === "string" && body.icon ? body.icon : "📝",
      subject: typeof body.subject === "string" && body.subject.trim() ? body.subject.trim() : "General",
      pinned: Boolean(body.pinned),
      blocks: Array.isArray(body.blocks) ? body.blocks : [],
    });

    return NextResponse.json(note, { status: 201 });
  } catch (error) {
    console.error("POST /api/notes error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
