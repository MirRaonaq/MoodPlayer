import { cookies } from "next/headers";
import {
  AUTH_COOKIE_NAME,
  createSessionCookieValue,
  getAuthConfigurationError,
  isPasswordCorrect,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/auth";
import { isPublicNoticeMode, publicNoticeApiResponse } from "@/lib/public-notice";

const COOKIE_OPTIONS = {
  httpOnly: true,
  maxAge: SESSION_MAX_AGE_SECONDS,
  path: "/",
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
};

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const attempts = new Map<string, { count: number; resetAt: number }>();

export async function POST(request: Request) {
  if (isPublicNoticeMode()) return publicNoticeApiResponse();
  const configurationError = getAuthConfigurationError();
  if (configurationError) {
    return Response.json(
      { error: "Password protection is not configured on the server." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return Response.json({ error: "Expected a JSON request." }, { status: 415 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  const password =
    typeof body === "object" && body !== null && "password" in body
      ? body.password
      : undefined;
  if (typeof password !== "string" || password.length === 0 || password.length > 256) {
    return Response.json({ error: "Enter a valid password." }, { status: 400 });
  }

  const key = getClientKey(request);
  const now = Date.now();
  const attempt = attempts.get(key);
  if (attempt && attempt.resetAt > now && attempt.count >= MAX_ATTEMPTS) {
    return Response.json(
      { error: "Too many attempts. Please wait 15 minutes and try again." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(Math.ceil((attempt.resetAt - now) / 1000)),
        },
      },
    );
  }

  if (!isPasswordCorrect(password)) {
    const current =
      attempt && attempt.resetAt > now ? attempt : { count: 0, resetAt: now + WINDOW_MS };
    current.count += 1;
    attempts.set(key, current);
    if (attempts.size > 5000) {
      for (const [entryKey, value] of attempts) {
        if (value.resetAt <= now) attempts.delete(entryKey);
      }
      if (attempts.size > 5000) {
        const oldestKey = attempts.keys().next().value;
        if (oldestKey) attempts.delete(oldestKey);
      }
    }
    return Response.json(
      { error: "That password didn't work. Try again." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  attempts.delete(key);
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, createSessionCookieValue(now), COOKIE_OPTIONS);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE() {
  if (isPublicNoticeMode()) return publicNoticeApiResponse();
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, "", { ...COOKIE_OPTIONS, maxAge: 0 });
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

function getClientKey(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  return forwardedFor?.split(",").at(-1)?.trim() || "unknown";
}
