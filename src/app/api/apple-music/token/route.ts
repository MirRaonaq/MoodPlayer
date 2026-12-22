import { cookies } from "next/headers";
import { getAppleMusicConfigError, getAppleMusicDeveloperToken } from "@/lib/apple-music";
import { AUTH_COOKIE_NAME, isValidSessionCookie } from "@/lib/auth";
import { isPublicNoticeMode, publicNoticeApiResponse } from "@/lib/public-notice";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  if (isPublicNoticeMode()) return publicNoticeApiResponse();
  const cookieStore = await cookies();
  if (!isValidSessionCookie(cookieStore.get(AUTH_COOKIE_NAME))) {
    return Response.json({ error: "Unlock MoodPlayer first." }, { status: 401, headers: NO_STORE });
  }

  if (getAppleMusicConfigError()) {
    return Response.json(
      { error: "Apple Music isn't set up on this server yet." },
      { status: 503, headers: NO_STORE },
    );
  }

  try {
    return Response.json({ token: getAppleMusicDeveloperToken() }, { headers: NO_STORE });
  } catch (error) {
    console.error(error);
    return Response.json(
      { error: "Apple Music key couldn't be read. Check the server configuration." },
      { status: 500, headers: NO_STORE },
    );
  }
}
