import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import connectToDatabase from "@/lib/mongodb";
import User from "@/models/User";
import { enforceRateLimit, rateLimitResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(req: NextRequest) {
  try {
    const rate = enforceRateLimit(req, {
      keyPrefix: "dm:users",
      limit: 40,
      windowMs: 60 * 1000,
    });
    if (!rate.allowed) return rateLimitResponse(rate);

    const session = await auth();
    const user = await getAuthenticatedUser(session);
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const rawQ = (searchParams.get("q") || "").trim().replace(/^@+/, "").slice(0, 60);

    await connectToDatabase();

    const filter: Record<string, any> = {
      _id: { $ne: user._id },
      username: { $exists: true, $ne: "" },
    };

    if (rawQ) {
      const safeRegex = new RegExp(escapeRegex(rawQ), "i");
      filter.$or = [{ username: safeRegex }, { name: safeRegex }];
    }

    // Only expose public display fields (never email, password, or private settings)
    const users = await User.find(filter, { name: 1, username: 1, avatar: 1 })
      .sort(rawQ ? { username: 1 } : { updatedAt: -1 })
      .limit(12)
      .lean();

    return NextResponse.json(
      {
        users: users.map((u: any) => ({
          id: u._id.toString(),
          name: u.name || "Focus Scholar",
          username: u.username || "scholar",
          avatar: u.avatar || "",
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error: any) {
    console.error("GET /api/messages/users error:", error);
    return NextResponse.json({ error: "Failed to search users" }, { status: 500 });
  }
}
