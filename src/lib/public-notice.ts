export const LINKEDIN_URL = "https://www.linkedin.com/in/mirraonaq/";

// Public deployments set this to show only the private-preview notice.
export function isPublicNoticeMode(): boolean {
  return process.env.MOODPLAYER_PUBLIC_NOTICE === "1";
}

export function publicNoticeApiResponse(): Response {
  return Response.json(
    { error: "Not found" },
    { status: 404, headers: { "Cache-Control": "no-store" } },
  );
}
