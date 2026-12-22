"use client";

import { useRef, useState } from "react";
import type { Track } from "@/lib/itunes";

type Status = "idle" | "loading" | "error";

export default function Home() {
  const [query, setQuery] = useState("");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  async function search(event: React.FormEvent) {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;

    stopPreview();
    setStatus("loading");
    setError(null);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Search failed");
      setTracks(data.tracks);
      setStatus("idle");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
      setStatus("error");
    }
  }

  function stopPreview() {
    audioRef.current?.pause();
    audioRef.current = null;
    setPlayingId(null);
  }

  function togglePreview(track: Track) {
    if (playingId === track.id) {
      stopPreview();
      return;
    }
    stopPreview();
    if (!track.previewUrl) return;
    const audio = new Audio(track.previewUrl);
    audio.onended = () => setPlayingId(null);
    audioRef.current = audio;
    audio.play().catch(() => setPlayingId(null));
    setPlayingId(track.id);
  }

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 pb-12 pt-[max(env(safe-area-inset-top),2rem)]">
      <h1 className="text-3xl font-bold tracking-tight">MoodPlayer</h1>
      <p className="mt-1 text-sm text-zinc-400">
        Search the Apple Music catalog. Mood-based picks are coming next.
      </p>

      <form onSubmit={search} className="mt-6 flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Song, artist, or vibe"
          aria-label="Search music"
          className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-base outline-none focus:border-violet-500"
        />
        <button
          type="submit"
          disabled={status === "loading"}
          className="rounded-xl bg-violet-600 px-5 py-3 font-semibold text-white disabled:opacity-50"
        >
          {status === "loading" ? "…" : "Search"}
        </button>
      </form>

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

      <ul className="mt-6 space-y-3">
        {tracks.map((track) => (
          <li key={track.id} className="flex items-center gap-3 rounded-xl bg-zinc-900 p-3">
            {track.artworkUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={track.artworkUrl}
                alt=""
                width={56}
                height={56}
                className="h-14 w-14 shrink-0 rounded-lg"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{track.title}</p>
              <p className="truncate text-sm text-zinc-400">
                {track.artist}
                {track.releaseYear ? ` · ${track.releaseYear}` : ""}
                {track.genre ? ` · ${track.genre}` : ""}
              </p>
            </div>
            {track.previewUrl && (
              <button
                onClick={() => togglePreview(track)}
                aria-label={playingId === track.id ? "Stop preview" : "Play preview"}
                className="h-10 w-10 shrink-0 rounded-full bg-zinc-800 text-lg"
              >
                {playingId === track.id ? "■" : "▶"}
              </button>
            )}
            <a
              href={track.appleMusicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 rounded-full bg-pink-600 px-3 py-2 text-xs font-semibold text-white"
            >
              Open
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
