import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import Task from "@/models/Task";
import { isValidObjectId, asPlainString } from "@/lib/security";
import { invalidateCachePrefixAsync } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isValidObjectId(params.id)) {
      return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const updates: Record<string, any> = {};
    const textVal = asPlainString(body.text, 300);
    if (textVal !== null && textVal.length > 0) updates.text = textVal;
    if (typeof body.completed === "boolean") updates.completed = body.completed;
    if (body.subjectId === null) {
      updates.subjectId = null;
    } else if (isValidObjectId(body.subjectId)) {
      updates.subjectId = body.subjectId;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No valid task updates provided" }, { status: 400 });
    }

    await connectToDatabase();

    const task = await Task.findOneAndUpdate(
      { _id: params.id, userId: user._id.toString() },
      { $set: updates },
      { new: true }
    );

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    if (typeof updates.completed === "boolean") {
      await invalidateCachePrefixAsync(`weeklyReport:${user._id.toString()}:`);
    }

    return NextResponse.json(task);
  } catch (error: any) {
    console.error("PATCH /api/tasks/[id] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isValidObjectId(params.id)) {
      return NextResponse.json({ error: "Invalid task ID" }, { status: 400 });
    }

    await connectToDatabase();
    const task = await Task.findOneAndDelete({
      _id: params.id,
      userId: user._id.toString(),
    });

    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    if (task.completed) {
      await invalidateCachePrefixAsync(`weeklyReport:${user._id.toString()}:`);
    }

    return NextResponse.json({ message: "Task deleted" });
  } catch (error: any) {
    console.error("DELETE /api/tasks/[id] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
