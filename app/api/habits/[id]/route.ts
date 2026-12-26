import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import Habit from "@/models/Habit";
import HabitLog from "@/models/HabitLog";
import { isValidObjectId } from "@/lib/security";
import { invalidateCachePrefixAsync } from "@/lib/server-cache";

export const dynamic = "force-dynamic";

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
      return NextResponse.json({ error: "Invalid habit ID" }, { status: 400 });
    }

    await connectToDatabase();
    await Promise.all([
      Habit.findOneAndDelete({ _id: params.id, userId: user._id.toString() }),
      HabitLog.deleteMany({ habitId: params.id, userId: user._id.toString() }),
      invalidateCachePrefixAsync(`weeklyReport:${user._id.toString()}:`),
    ]);

    return NextResponse.json({ message: "Habit deleted" });
  } catch (error: any) {
    console.error("DELETE /api/habits/[id] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
