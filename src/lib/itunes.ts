export type Track = {
  id: number;
  title: string;
  artist: string;
  album: string;
  genre: string;
  releaseYear: number | null;
  durationMs: number | null;
  artworkUrl: string | null;
  previewUrl: string | null;
  appleMusicUrl: string;
};

type ITunesSong = {
  wrapperType?: string;
  kind?: string;
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  primaryGenreName?: string;
  releaseDate?: string;
  trackTimeMillis?: number;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl: string;
};

const SEARCH_URL = "https://itunes.apple.com/search";

export async function searchTracks(
  term: string,
  { limit = 20, country = "US" }: { limit?: number; country?: string } = {},
): Promise<Track[]> {
  const params = new URLSearchParams({
    term,
    media: "music",
    entity: "song",
    limit: String(Math.min(Math.max(limit, 1), 50)),
    country,
  });

  const res = await fetch(`${SEARCH_URL}?${params}`);
  if (!res.ok) {
    throw new Error(`iTunes Search failed with status ${res.status}`);
  }

  const data = (await res.json()) as { results: ITunesSong[] };
  return data.results.filter((r) => r.kind === "song").map(toTrack);
}

function toTrack(song: ITunesSong): Track {
  const year = song.releaseDate ? new Date(song.releaseDate).getFullYear() : NaN;
  return {
    id: song.trackId,
    title: song.trackName,
    artist: song.artistName,
    album: song.collectionName ?? "",
    genre: song.primaryGenreName ?? "",
    releaseYear: Number.isNaN(year) ? null : year,
    durationMs: song.trackTimeMillis ?? null,
    // iTunes serves larger artwork when the size segment is swapped.
    artworkUrl: song.artworkUrl100?.replace("100x100bb", "300x300bb") ?? null,
    previewUrl: song.previewUrl ?? null,
    appleMusicUrl: song.trackViewUrl,
  };
}
