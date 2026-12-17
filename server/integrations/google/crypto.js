/**
 * Server-Side OAuth Token Encryption & HMAC Signing Utility
 *
 * Uses AES-256-GCM with random 12-byte IVs and authenticated tags so
 * refresh tokens, access tokens, and PKCE verifiers are never stored in plaintext.
 */

const crypto = require("crypto");

const CIPHER_ALGO = "aes-256-gcm";
const PREFIX = "enc:v1:";

function getEncryptionKeyBuffer() {
  const raw =
    process.env.OAUTH_TOKEN_ENCRYPTION_KEY ||
    process.env.GOOGLE_OAUTH_ENCRYPTION_KEY ||
    "";
  const cleaned = String(raw).trim().replace(/^["']|["']$/g, "");
  if (!cleaned || cleaned === "[SENSITIVE]") {
    throw Object.assign(
      new Error("OAUTH_TOKEN_ENCRYPTION_KEY is not configured on the server."),
      { statusCode: 503, code: "OAUTH_ENCRYPTION_KEY_MISSING" }
    );
  }

  // 64 hex characters = 32 bytes
  if (/^[0-9a-fA-F]{64}$/.test(cleaned)) {
    return Buffer.from(cleaned, "hex");
  }

  // Base64 encoding of 32 bytes
  try {
    const b64 = Buffer.from(cleaned, "base64");
    if (b64.length === 32) {
      return b64;
    }
  } catch {}

  if (Buffer.byteLength(cleaned, "utf8") >= 32) {
    return crypto.createHash("sha256").update(cleaned, "utf8").digest();
  }

  throw Object.assign(
    new Error("OAUTH_TOKEN_ENCRYPTION_KEY must be at least 32 bytes (e.g. 64 hex chars or 32-byte base64)."),
    { statusCode: 503, code: "OAUTH_ENCRYPTION_KEY_INVALID" }
  );
}

function encryptSecret(plaintext) {
  if (typeof plaintext !== "string" || !plaintext) {
    throw new Error("Cannot encrypt empty secret.");
  }
  const key = getEncryptionKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(CIPHER_ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

function decryptSecret(encoded) {
  if (typeof encoded !== "string" || !encoded.startsWith(PREFIX)) {
    throw new Error("Invalid encrypted token payload.");
  }
  const key = getEncryptionKeyBuffer();
  const body = encoded.slice(PREFIX.length);
  const parts = body.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed encrypted token payload.");
  }
  const iv = Buffer.from(parts[0], "base64url");
  const tag = Buffer.from(parts[1], "base64url");
  const ciphertext = Buffer.from(parts[2], "base64url");

  const decipher = crypto.createDecipheriv(CIPHER_ALGO, key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plain.toString("utf8");
}

function signCookiePayload(payloadObj) {
  const key = getEncryptionKeyBuffer();
  const data = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", key).update(data).digest("base64url");
  return `${data}.${sig}`;
}

function verifyCookiePayload(cookieValue) {
  if (typeof cookieValue !== "string" || !cookieValue.includes(".")) return null;
  const [data, sig] = cookieValue.split(".");
  if (!data || !sig) return null;
  const key = getEncryptionKeyBuffer();
  const expected = crypto.createHmac("sha256", key).update(data).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function sha256Base64Url(input) {
  return crypto.createHash("sha256").update(String(input), "utf8").digest("base64url");
}

module.exports = {
  getEncryptionKeyBuffer,
  encryptSecret,
  decryptSecret,
  signCookiePayload,
  verifyCookiePayload,
  sha256Base64Url,
};
