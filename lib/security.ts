import mongoose from "mongoose";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;
const DISALLOWED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Validates that a value is a strict 24-hex MongoDB ObjectId string.
 */
export function isValidObjectId(value: unknown): value is string {
  return typeof value === "string" && OBJECT_ID_REGEX.test(value);
}

/**
 * Ensures input is a plain string (blocking object/operator payloads) within maxLen.
 */
export function asPlainString(value: unknown, maxLen = 500): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

/**
 * Recursively strips MongoDB operator keys (`$...`), dotted keys, and prototype-pollution keys
 * from untrusted JSON payloads before persisting or merging into documents.
 */
export function stripUnsafeKeys<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUnsafeKeys(item)) as unknown as T;
  }
  if (input && typeof input === "object" && Object.getPrototypeOf(input) === Object.prototype) {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(input as Record<string, unknown>)) {
      if (DISALLOWED_KEYS.has(key) || key.startsWith("$") || key.includes(".")) {
        continue;
      }
      clean[key] = stripUnsafeKeys(val);
    }
    return clean as T;
  }
  return input;
}
