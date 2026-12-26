import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import PlannerItem from "@/models/PlannerItem";
import Exam from "@/models/Exam";
import Subject from "@/models/Subject";
import { plannerItemSchema, examSchema } from "@/lib/validators";
import { isValidObjectId } from "@/lib/security";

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
      return NextResponse.json({ error: "Invalid item ID" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    await connectToDatabase();

    const isExam = body?.isExam === true;
    if (isExam) {
      const parsed = examSchema.partial().safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid exam update" }, { status: 400 });
      }
      const updates: Record<string, any> = { ...parsed.data };
      if (updates.examDate !== undefined) {
        const parsedDate = new Date(updates.examDate);
        if (Number.isNaN(parsedDate.getTime())) {
          return NextResponse.json({ error: "Invalid exam date" }, { status: 400 });
        }
        updates.examDate = parsedDate;
      }
      if (updates.subjectId && !isValidObjectId(updates.subjectId)) {
        updates.subjectId = null;
      }
      const exam = await Exam.findOneAndUpdate(
        { _id: params.id, userId: user._id.toString() },
        { $set: updates },
        { new: true }
      ).populate("subjectId", "name color icon");
      if (!exam) return NextResponse.json({ error: "Exam not found" }, { status: 404 });
      return NextResponse.json(exam);
    } else {
      const parsed = plannerItemSchema.partial().safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid planner update" }, { status: 400 });
      }
      const updates: Record<string, any> = { ...parsed.data };
      if (updates.subjectId && !isValidObjectId(updates.subjectId)) {
        updates.subjectId = null;
      }
      const item = await PlannerItem.findOneAndUpdate(
        { _id: params.id, userId: user._id.toString() },
        { $set: updates },
        { new: true }
      ).populate("subjectId", "name color icon");
      if (!item) return NextResponse.json({ error: "Plan item not found" }, { status: 404 });
      return NextResponse.json(item);
    }
  } catch (error: any) {
    console.error("PATCH /api/planner/[id] error:", error);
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
      return NextResponse.json({ error: "Invalid item ID" }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const isExam = searchParams.get("type") === "exam";

    await connectToDatabase();

    if (isExam) {
      await Exam.findOneAndDelete({ _id: params.id, userId: user._id.toString() });
    } else {
      await PlannerItem.findOneAndDelete({ _id: params.id, userId: user._id.toString() });
    }

    return NextResponse.json({ message: "Item deleted" });
  } catch (error: any) {
    console.error("DELETE /api/planner/[id] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
