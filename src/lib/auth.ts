import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const AUTH_COOKIE_NAME = "moodplayer_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14;

const MIN_PASSWORD_LENGTH = 16;
const MIN_SECRET_LENGTH = 32;

export function getAuthConfigurationError(): string | null {
  const password = process.env.MOODPLAYER_PASSWORD;
  const secret = process.env.MOODPLAYER_SESSION_SECRET;

  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return `Set MOODPLAYER_PASSWORD to a unique passphrase of at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    return `Set MOODPLAYER_SESSION_SECRET to a random secret of at least ${MIN_SECRET_LENGTH} characters.`;
  }
  return null;
}

export function isPasswordCorrect(candidate: string): boolean {
  const expected = process.env.MOODPLAYER_PASSWORD;
  if (!expected || getAuthConfigurationError()) return false;

  const candidateHash = createHash("sha256").update(candidate).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(candidateHash, expectedHash);
}

export function createSessionCookieValue(now = Date.now()): string {
  const expiresAt = Math.floor(now / 1000) + SESSION_MAX_AGE_SECONDS;
  const payload = `v1.${expiresAt}`;
  return `${payload}.${sign(payload)}`;
}

export function isValidSessionCookie(
  cookie: { value: string } | undefined,
  now = Date.now(),
): boolean {
  if (getAuthConfigurationError()) return false;
  if (!cookie) return false;

  const [version, expiry, signature, extra] = cookie.value.split(".");
  if (version !== "v1" || !expiry || !signature || extra !== undefined) return false;

  const expiresAt = Number(expiry);
  const nowSeconds = Math.floor(now / 1000);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= nowSeconds) return false;
  if (expiresAt > nowSeconds + SESSION_MAX_AGE_SECONDS + 1) return false;

  const expected = sign(`${version}.${expiry}`);
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  );
}

function sign(payload: string): string {
  const secret = process.env.MOODPLAYER_SESSION_SECRET;
  const password = process.env.MOODPLAYER_PASSWORD;
  if (
    !secret ||
    secret.length < MIN_SECRET_LENGTH ||
    !password ||
    password.length < MIN_PASSWORD_LENGTH
  ) {
    throw new Error("MoodPlayer password and session secret must be configured before signing sessions.");
  }
  const signingKey = createHmac("sha256", secret).update(password).digest();
  return createHmac("sha256", signingKey).update(payload).digest("base64url");
}
