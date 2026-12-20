/**
 * Developer Panel username/password (owner, 2026-12-19) — pure
 * crypto helpers, server only (Node crypto). Passwords are stored
 * as scrypt hash + random salt; the session cookie is an HMAC
 * signed expiry, keyed by the service-role key + stored hash, so
 * changing the password invalidates every existing session.
 */
import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

export type DeveloperCredential = {
  username: string;
  salt: string;
  hash: string;
};

export const DEVELOPER_SESSION_COOKIE = "flexpharma-developer-session";
export const DEVELOPER_SESSION_HOURS = 12;

export function hashDeveloperPassword(
  username: string,
  password: string,
): DeveloperCredential {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return { username: username.trim(), salt, hash };
}

export function verifyDeveloperPassword(
  credential: DeveloperCredential,
  username: string,
  password: string,
): boolean {
  const candidate = scryptSync(password, credential.salt, 64);
  const expected = Buffer.from(credential.hash, "hex");
  const passwordOk =
    candidate.length === expected.length &&
    timingSafeEqual(candidate, expected);
  const userA = Buffer.from(username.trim().toLowerCase());
  const userB = Buffer.from(credential.username.trim().toLowerCase());
  const usernameOk = userA.length === userB.length && timingSafeEqual(userA, userB);
  return passwordOk && usernameOk;
}

function signingKey(serviceKey: string, credential: DeveloperCredential) {
  return createHash("sha256")
    .update(`${serviceKey}:${credential.hash}`)
    .digest();
}

export function signDeveloperSession(
  serviceKey: string,
  credential: DeveloperCredential,
  nowMs: number = Date.now(),
): string {
  const exp = Math.floor(nowMs / 1000) + DEVELOPER_SESSION_HOURS * 3600;
  const payload = `v1.${exp}`;
  const sig = createHmac("sha256", signingKey(serviceKey, credential))
    .update(`${credential.username}.${payload}`)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyDeveloperSession(
  token: string | undefined,
  serviceKey: string,
  credential: DeveloperCredential | null,
  nowMs: number = Date.now(),
): boolean {
  if (!token || !credential || !serviceKey) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp * 1000 <= nowMs) return false;
  const expected = createHmac("sha256", signingKey(serviceKey, credential))
    .update(`${credential.username}.v1.${parts[1]}`)
    .digest("base64url");
  const a = Buffer.from(parts[2]);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Login throttle: 5 failures per key in 15 minutes locks it. */
export type ThrottleState = Map<string, { fails: number; firstAt: number }>;

export function throttleBlocked(
  state: ThrottleState,
  key: string,
  nowMs: number = Date.now(),
): boolean {
  const entry = state.get(key);
  if (!entry) return false;
  if (nowMs - entry.firstAt > 15 * 60_000) {
    state.delete(key);
    return false;
  }
  return entry.fails >= 5;
}

export function throttleRecordFail(
  state: ThrottleState,
  key: string,
  nowMs: number = Date.now(),
): void {
  const entry = state.get(key);
  if (!entry || nowMs - entry.firstAt > 15 * 60_000) {
    state.set(key, { fails: 1, firstAt: nowMs });
  } else {
    entry.fails += 1;
  }
}
