import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "rm_session";
/** Absolute session lifetime: one working day. */
export const SESSION_TTL_MS = 10 * 60 * 60 * 1000;

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set (min 32 chars)");
  return s;
}

/** 256-bit opaque token for the cookie. */
export function newSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Only this keyed hash is stored, so a leaked database cannot be replayed as cookies. */
export function hashToken(token: string): string {
  return createHmac("sha256", secret()).update(`session:${token}`).digest("hex");
}

/** Pseudonymous IP fingerprint for rate limiting (raw IPs are not stored). */
export function hashIp(ip: string): string {
  return createHmac("sha256", secret()).update(`ip:${ip}`).digest("hex").slice(0, 32);
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
