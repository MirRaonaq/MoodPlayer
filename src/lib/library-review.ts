export type ReviewSong = {
  id: string;
  title: string;
  artist: string;
  album: string | null;
  year: string | null;
  artworkUrl: string | null;
  previewUrl: string | null;
  appleMusicUrl: string | null;
};

export type Decision = "keep" | "remove";

export type ReviewProgress = {
  decisions: Record<string, Decision>;
  removals: ReviewSong[];
};

export type LibraryPage = { songs: ReviewSong[]; nextOffset: number | null; total: number | null };

export const PAGE_SIZE = 100;
const STORAGE_KEY = "moodplayer.library-review.v1";

type Artwork = { url?: string } | undefined;

type LibrarySongResource = {
  id: string;
  attributes?: {
    name?: string;
    artistName?: string;
    albumName?: string;
    releaseDate?: string;
    artwork?: Artwork;
  };
  relationships?: {
    catalog?: {
      data?: Array<{
        attributes?: {
          url?: string;
          artwork?: Artwork;
          previews?: Array<{ url?: string }>;
        };
      }>;
    };
  };
};

type LibrarySongsResponse = {
  data?: LibrarySongResource[];
  next?: string;
  meta?: { total?: number };
};

export function parseLibraryPage(body: LibrarySongsResponse): LibraryPage {
  const songs = (body.data ?? []).map(toReviewSong);
  return { songs, nextOffset: parseNextOffset(body.next), total: body.meta?.total ?? null };
}

function toReviewSong(resource: LibrarySongResource): ReviewSong {
  const attributes = resource.attributes ?? {};
  const catalog = resource.relationships?.catalog?.data?.[0]?.attributes;
  const artwork = attributes.artwork?.url ?? catalog?.artwork?.url;
  return {
    id: resource.id,
    title: attributes.name ?? "Unknown song",
    artist: attributes.artistName ?? "Unknown artist",
    album: attributes.albumName ?? null,
    year: attributes.releaseDate?.slice(0, 4) ?? null,
    artworkUrl: artwork ? artwork.replace("{w}", "600").replace("{h}", "600") : null,
    previewUrl: catalog?.previews?.[0]?.url ?? null,
    appleMusicUrl: catalog?.url ?? null,
  };
}

function parseNextOffset(next: string | undefined): number | null {
  if (!next) return null;
  const offset = Number(new URL(next, "https://api.music.apple.com").searchParams.get("offset"));
  return Number.isSafeInteger(offset) && offset > 0 ? offset : null;
}

export function loadProgress(): ReviewProgress {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (parsed && typeof parsed.decisions === "object" && Array.isArray(parsed.removals)) {
      return parsed;
    }
  } catch {}
  return { decisions: {}, removals: [] };
}

export function saveProgress(progress: ReviewProgress) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {}
}

export function recordDecision(
  progress: ReviewProgress,
  song: ReviewSong,
  decision: Decision,
): ReviewProgress {
  const cleared = clearDecision(progress, song.id);
  return {
    decisions: { ...cleared.decisions, [song.id]: decision },
    removals: decision === "remove" ? [...cleared.removals, song] : cleared.removals,
  };
}

export function clearDecision(progress: ReviewProgress, songId: string): ReviewProgress {
  const decisions = { ...progress.decisions };
  delete decisions[songId];
  return { decisions, removals: progress.removals.filter((song) => song.id !== songId) };
}
