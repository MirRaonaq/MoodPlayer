import type { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { AUTH_COOKIE_NAME, isValidSessionCookie } from "@/lib/auth";
import { searchTracks } from "@/lib/itunes";
import { isPublicNoticeMode, publicNoticeApiResponse } from "@/lib/public-notice";

export async function GET(request: NextRequest) {
  if (isPublicNoticeMode()) return publicNoticeApiResponse();
  const cookieStore = await cookies();
  if (!isValidSessionCookie(cookieStore.get(AUTH_COOKIE_NAME))) {
    return Response.json(
      { error: "Unlock MoodPlayer to search music." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const term = request.nextUrl.searchParams.get("q")?.trim();
  if (!term) {
    return Response.json(
      { error: "Missing query parameter q" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (term.length > 200) {
    return Response.json(
      { error: "Query is too long" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const tracks = await searchTracks(term);
    return Response.json({ tracks }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error);
    return Response.json(
      { error: "Music search is unavailable right now" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
