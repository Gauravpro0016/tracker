import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;

let cachedMasterKey: Buffer | null = null;
let cachedSecretFingerprint = "";

function getMasterKey(): Buffer {
  const rawSecret = (
    process.env.GROUPS_ENCRYPTION_KEY ||
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    ""
  ).trim();

  if (!rawSecret) {
    throw new Error(
      "Missing GROUPS_ENCRYPTION_KEY (or AUTH_SECRET) in server environment for encrypted group chat."
    );
  }

  if (cachedMasterKey && cachedSecretFingerprint === rawSecret) {
    return cachedMasterKey;
  }

  const derived = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      Buffer.from(rawSecret, "utf8"),
      Buffer.from("focusdesk:groups:salt:v1", "utf8"),
      Buffer.from("focusdesk:groups:master-key:v1", "utf8"),
      KEY_BYTES
    )
  );
  cachedMasterKey = derived;
  cachedSecretFingerprint = rawSecret;
  return derived;
}

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  authTag: string;
}

export interface WrappedGroupKey {
  wrappedGroupKey: string;
  keyIv: string;
  keyTag: string;
  keyVersion: number;
}

export function generateInviteCode(): string {
  return `FD-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
}

export function generateWrappedGroupKey(): WrappedGroupKey {
  const masterKey = getMasterKey();
  const groupKey = crypto.randomBytes(KEY_BYTES);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, masterKey, iv);
  const wrapped = Buffer.concat([cipher.update(groupKey), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    wrappedGroupKey: wrapped.toString("base64"),
    keyIv: iv.toString("base64"),
    keyTag: tag.toString("base64"),
    keyVersion: 1,
  };
}

export function unwrapGroupKey(
  wrappedGroupKey: string,
  keyIv: string,
  keyTag: string
): Buffer {
  const iv = Buffer.from(keyIv, "base64");
  const tag = Buffer.from(keyTag, "base64");
  if (iv.length !== IV_BYTES || tag.length !== 16) {
    throw new Error("Invalid wrapped group key envelope");
  }
  const masterKey = getMasterKey();
  const decipher = crypto.createDecipheriv(ALGORITHM, masterKey, iv, {
    authTagLength: 16,
  });
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(Buffer.from(wrappedGroupKey, "base64")),
    decipher.final(),
  ]);
}

export function encryptGroupMessage(
  plaintext: string,
  groupKey: Buffer
): EncryptedPayload {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, groupKey, iv);
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(plaintext, "utf8")),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: tag.toString("base64"),
  };
}

export function decryptGroupMessage(
  ciphertext: string,
  iv: string,
  authTag: string,
  groupKey: Buffer
): string | null {
  try {
    const ivBuf = Buffer.from(iv, "base64");
    const tagBuf = Buffer.from(authTag, "base64");
    if (ivBuf.length !== IV_BYTES || tagBuf.length !== 16) {
      return null;
    }
    const decipher = crypto.createDecipheriv(ALGORITHM, groupKey, ivBuf, {
      authTagLength: 16,
    });
    decipher.setAuthTag(tagBuf);
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(ciphertext, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export function encryptServerSecret(plaintext: string): EncryptedPayload {
  const masterKey = getMasterKey();
  return encryptGroupMessage(plaintext, masterKey);
}

export function decryptServerSecret(
  ciphertext: string,
  iv: string,
  authTag: string
): string | null {
  const masterKey = getMasterKey();
  return decryptGroupMessage(ciphertext, iv, authTag, masterKey);
}

export function signOAuthState(
  userId: string,
  ttlMs = 10 * 60 * 1000
): { state: string; nonce: string } {
  const masterKey = getMasterKey();
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + ttlMs, n: nonce }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", masterKey)
    .update(payload)
    .digest("base64url");
  return { state: `${payload}.${sig}`, nonce };
}

export function verifyOAuthState(
  state: string,
  expectedNonce?: string
): string | null {
  try {
    const parts = state.split(".");
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    if (!payload || !sig) return null;
    const masterKey = getMasterKey();
    const expected = crypto
      .createHmac("sha256", masterKey)
      .update(payload)
      .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length) return null;
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed?.uid || typeof parsed.exp !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    if (expectedNonce) {
      if (typeof parsed.n !== "string") return null;
      const nA = Buffer.from(parsed.n);
      const nB = Buffer.from(expectedNonce);
      if (nA.length !== nB.length || !crypto.timingSafeEqual(nA, nB)) {
        return null;
      }
    }
    return String(parsed.uid);
  } catch {
    return null;
  }
}
