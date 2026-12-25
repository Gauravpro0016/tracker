import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Paste your Bing Webmaster verification code here OR set BING_SITE_AUTH in your environment variables
const DEFAULT_BING_USER_CODE = "C18BD0D5E4A08DEE24FA9626E29D0358";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  const code = (process.env.BING_SITE_AUTH || DEFAULT_BING_USER_CODE).trim();
  const xml = `<?xml version="1.0"?>\n<users>\n\t<user>${escapeXml(code)}</user>\n</users>\n`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
