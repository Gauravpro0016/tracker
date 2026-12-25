const STORAGE_KEY = "focusdesk_pending_ref";
const COOKIE_NAME = "focusdesk_ref";

function sanitizeReferralCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32);
}

function getCookieSecurityFlags(): string {
  if (typeof window !== "undefined" && window.location.protocol === "https:") {
    return "; SameSite=Lax; Secure";
  }
  return "; SameSite=Lax";
}

export function savePendingReferral(rawCode: string): string {
  const clean = sanitizeReferralCode(rawCode);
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

  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(clean)}; path=/; max-age=86400${getCookieSecurityFlags()}`;
  return clean;
}

export function getPendingReferral(): string {
  if (typeof window === "undefined") return "";

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return sanitizeReferralCode(stored);
  } catch {
    // ignore
  }

  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${COOKIE_NAME}=`));
  if (match) {
    return sanitizeReferralCode(decodeURIComponent(match.split("=")[1] || ""));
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

  document.cookie = `${COOKIE_NAME}=; path=/; max-age=0${getCookieSecurityFlags()}`;
}
