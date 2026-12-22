import type { NextRequest } from "next/server";
import { searchTracks } from "@/lib/itunes";

export async function GET(request: NextRequest) {
  const term = request.nextUrl.searchParams.get("q")?.trim();
  if (!term) {
    return Response.json({ error: "Missing query parameter q" }, { status: 400 });
  }
  if (term.length > 200) {
    return Response.json({ error: "Query is too long" }, { status: 400 });
  }

  try {
    const tracks = await searchTracks(term);
    return Response.json({ tracks });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Music search is unavailable right now" }, { status: 502 });
  }
}
