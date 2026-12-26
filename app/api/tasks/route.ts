import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import Task from "@/models/Task";
import { taskSchema } from "@/lib/validators";
import { isValidObjectId } from "@/lib/security";
import Subject from "@/models/Subject";
import { invalidateCachePrefixAsync } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const tasks = await Task.find({ userId: user._id.toString() })
      .sort({ completed: 1, createdAt: -1 })
      .limit(50);

    return NextResponse.json(tasks);
  } catch (error: any) {
    console.error("GET /api/tasks error:", error);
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
    const parsed = taskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation error", details: parsed.error.format() },
        { status: 400 }
      );
    }

    await connectToDatabase();

    let validSubjectId: string | null = null;
    if (parsed.data.subjectId) {
      if (!isValidObjectId(parsed.data.subjectId)) {
        return NextResponse.json({ error: "Invalid subject ID" }, { status: 400 });
      }
      const owned = await Subject.exists({
        _id: parsed.data.subjectId,
        userId: user._id,
      });
      if (owned) validSubjectId = parsed.data.subjectId;
    }

    let safeDueDate: Date | null = null;
    if (parsed.data.dueDate) {
      const parsedDate = new Date(parsed.data.dueDate);
      if (Number.isNaN(parsedDate.getTime())) {
        return NextResponse.json({ error: "Invalid due date" }, { status: 400 });
      }
      safeDueDate = parsedDate;
    }

    const task = await Task.create({
      userId: user._id.toString(),
      text: parsed.data.text,
      completed: parsed.data.completed || false,
      subjectId: validSubjectId,
      dueDate: safeDueDate,
    });

    if (task.completed) {
      await invalidateCachePrefixAsync(`weeklyReport:${user._id.toString()}:`);
    }

    return NextResponse.json(task, { status: 201 });
  } catch (error: any) {
    console.error("POST /api/tasks error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

