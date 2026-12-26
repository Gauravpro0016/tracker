/**
 * Returns the canonical public site URL without a trailing slash.
 * Prefers NEXTAUTH_URL, then Vercel's production URL env, then focusdesks.vercel.app.
 */
export function getSiteUrl(): string {
  const configured = (process.env.NEXTAUTH_URL || "").trim();
  if (configured && !configured.includes("localhost")) {
    return configured.replace(/\/+$/, "");
  }

  const vercelProd = (process.env.VERCEL_PROJECT_PRODUCTION_URL || "").trim();
  if (vercelProd) {
    const withScheme = vercelProd.startsWith("http") ? vercelProd : `https://${vercelProd}`;
    return withScheme.replace(/\/+$/, "");
  }

  const vercelUrl = (process.env.VERCEL_URL || "").trim();
  if (vercelUrl) {
    const withScheme = vercelUrl.startsWith("http") ? vercelUrl : `https://${vercelUrl}`;
    return withScheme.replace(/\/+$/, "");
  }

  return (configured || "https://focusdesks.vercel.app").replace(/\/+$/, "");
}
