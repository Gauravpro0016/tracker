import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import StudyNote from "@/models/StudyNote";
import { isValidObjectId, stripUnsafeKeys } from "@/lib/security";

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
      return NextResponse.json({ error: "Invalid note ID" }, { status: 400 });
    }
    const body = await req.json().catch(() => ({}));

    const updates: Record<string, any> = {};
    if (typeof body.title === "string") updates.title = body.title.slice(0, 160);
    if (typeof body.icon === "string") updates.icon = body.icon.slice(0, 16);
    if (typeof body.subject === "string") updates.subject = body.subject.slice(0, 60);
    if (typeof body.pinned === "boolean") updates.pinned = body.pinned;
    if (Array.isArray(body.blocks)) {
      updates.blocks = stripUnsafeKeys(body.blocks);
    }

    await connectToDatabase();
    const note = await StudyNote.findOneAndUpdate(
      { _id: id, userId: user._id.toString() },
      { $set: updates },
      { new: true }
    );

    if (!note) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    return NextResponse.json(note);
  } catch (error) {
    console.error("PATCH /api/notes/[id] error:", error);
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
      return NextResponse.json({ error: "Invalid note ID" }, { status: 400 });
    }
    await connectToDatabase();

    const deleted = await StudyNote.findOneAndDelete({
      _id: id,
      userId: user._id.toString(),
    });

    if (!deleted) {
      return NextResponse.json({ error: "Note not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/notes/[id] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
