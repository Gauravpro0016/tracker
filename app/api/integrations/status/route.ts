import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getAuthenticatedUser } from "@/lib/auth-user";
import { isSpotifyConfigured } from "@/lib/integrations";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    const user = session?.user ? await getAuthenticatedUser(session) : null;

    if (!user) {
      return NextResponse.json({
        authenticated: false,
        spotifyConfigured: isSpotifyConfigured(),
        spotify: { connected: false },
      });
    }

    return NextResponse.json({
      authenticated: true,
      spotifyConfigured: isSpotifyConfigured(),
      spotify: {
        connected: Boolean(user.integrations?.spotify?.connected),
        displayName: user.integrations?.spotify?.displayName || "",
        email: user.integrations?.spotify?.email || "",
        avatar: user.integrations?.spotify?.avatar || "",
        product: user.integrations?.spotify?.product || "free",
      },
    });
  } catch (error) {
    console.error("GET /api/integrations/status error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
