const STORAGE_KEY = "focusdesk_pending_ref";
const COOKIE_NAME = "focusdesk_ref";

export function savePendingReferral(rawCode: string): string {
  const clean = rawCode.trim().toUpperCase();
  if (typeof window === "undefined") return clean;

  if (!clean) {
    clearPendingReferral();
    return "";
  }

  try {
    localStorage.setItem(STORAGE_KEY, clean);
  } catch {
    // ignore storage errors
  }

  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(clean)}; path=/; max-age=86400; SameSite=Lax`;
  return clean;
}

export function getPendingReferral(): string {
  if (typeof window === "undefined") return "";

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return stored.trim().toUpperCase();
  } catch {
    // ignore
  }

  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${COOKIE_NAME}=`));
  if (match) {
    return decodeURIComponent(match.split("=")[1] || "").trim().toUpperCase();
  }

  return "";
}

export function clearPendingReferral(): void {
  if (typeof window === "undefined") return;

  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }

  document.cookie = `${COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
}
