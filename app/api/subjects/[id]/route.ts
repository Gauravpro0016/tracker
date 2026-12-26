import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import Subject from "@/models/Subject";
import { subjectSchema } from "@/lib/validators";
import { isValidObjectId } from "@/lib/security";
import { invalidateCacheKeysAsync, invalidateCachePrefixAsync } from "@/lib/server-cache";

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
      return NextResponse.json({ error: "Invalid subject ID" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = subjectSchema.partial().safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Validation error" }, { status: 400 });
    }

    await connectToDatabase();
    const subject = await Subject.findOneAndUpdate(
      { _id: params.id, userId: user._id.toString() },
      { $set: parsed.data },
      { new: true }
    );

    if (!subject) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 });
    }

    const uid = user._id.toString();
    await Promise.all([
      invalidateCachePrefixAsync(`analytics:${uid}:`),
      invalidateCachePrefixAsync(`weeklyReport:${uid}:`),
      user.username ? invalidateCacheKeysAsync([`publicProfile:${user.username}`]) : Promise.resolve(),
    ]);

    return NextResponse.json(subject);
  } catch (error: any) {
    console.error("PATCH /api/subjects/[id] error:", error);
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
      return NextResponse.json({ error: "Invalid subject ID" }, { status: 400 });
    }

    await connectToDatabase();
    const subject = await Subject.findOneAndDelete({
      _id: params.id,
      userId: user._id.toString(),
    });

    if (!subject) {
      return NextResponse.json({ error: "Subject not found" }, { status: 404 });
    }

    const uid = user._id.toString();
    await Promise.all([
      invalidateCachePrefixAsync(`analytics:${uid}:`),
      invalidateCachePrefixAsync(`weeklyReport:${uid}:`),
      user.username ? invalidateCacheKeysAsync([`publicProfile:${user.username}`]) : Promise.resolve(),
    ]);

    return NextResponse.json({ message: "Subject deleted" });
  } catch (error: any) {
    console.error("DELETE /api/subjects/[id] error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
