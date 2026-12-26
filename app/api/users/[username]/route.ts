import { NextRequest, NextResponse } from "next/server";
import {
  getPublicProfileData,
  isValidPublicUsername,
  normalizePublicUsername,
} from "@/lib/public-profile";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { username: string } }
) {
  try {
    const rawUsername =
      typeof params.username === "string" ? normalizePublicUsername(params.username) : "";
    if (!rawUsername || !isValidPublicUsername(rawUsername)) {
      return NextResponse.json({ error: "Valid username is required" }, { status: 400 });
    }

    const { data: payload, cacheHit } = await getPublicProfileData(rawUsername);

    if (!payload) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json(payload, {
      headers: {
        "X-Cache": cacheHit,
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch (error: any) {
    console.error("GET /api/users/[username] error:", error);
    return NextResponse.json({ error: "Failed to load public profile" }, { status: 500 });
  }
}
