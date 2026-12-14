import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import RemoteCommand from "@/models/RemoteCommand";
import {
  ensureUserAlexaLinkCode,
  generateAlexaLinkCode,
} from "@/lib/integrations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await connectToDatabase();
    const pending = await RemoteCommand.find({
      userId: user._id,
      status: "pending",
    })
      .sort({ createdAt: 1 })
      .limit(10)
      .lean();

    if (pending.length > 0) {
      const ids = pending.map((c: any) => c._id);
      await RemoteCommand.updateMany(
        { _id: { $in: ids } },
        { $set: { status: "executed" } }
      );
    }

    return NextResponse.json({ commands: pending });
  } catch (error) {
    console.error("GET /api/alexa/commands error:", error);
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

    await connectToDatabase();
    const body = await req.json().catch(() => ({}));

    if (body.action === "regenerate_key") {
      const newCode = generateAlexaLinkCode();
      await User.findByIdAndUpdate(user._id, {
        $set: { "integrations.alexa.linkCode": newCode },
      });
      return NextResponse.json({ linkCode: newCode });
    }

    if (body.action === "toggle_enabled") {
      const nextEnabled = Boolean(body.enabled);
      await User.findByIdAndUpdate(user._id, {
        $set: { "integrations.alexa.enabled": nextEnabled },
      });
      return NextResponse.json({ enabled: nextEnabled });
    }

    if (body.command) {
      await ensureUserAlexaLinkCode(user);
      const created = await RemoteCommand.create({
        userId: user._id,
        command: body.command,
        payload: body.payload || {},
        status: "pending",
        source: body.source || "alexa_voice",
      });
      return NextResponse.json({ command: created });
    }

    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  } catch (error) {
    console.error("POST /api/alexa/commands error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
