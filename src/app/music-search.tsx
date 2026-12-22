"use client";

import { useEffect, useRef, useState } from "react";
import type { Track } from "@/lib/itunes";

type SearchState =
  | { kind: "idle" }
  | { kind: "loading"; query: string }
  | { kind: "results"; query: string; tracks: Track[] }
  | { kind: "error"; query: string; message: string };

type PlaybackStatus = "buffering" | "playing" | "failed";

type Playback = { track: Track; status: PlaybackStatus; progress: number };

const MOOD_STARTERS = [
  { label: "Rainy day", query: "rainy day acoustic" },
  { label: "Focus", query: "lofi beats" },
  { label: "Workout", query: "workout hip hop" },
  { label: "Late-night drive", query: "synthwave night drive" },
  { label: "Feel-good", query: "feel good summer pop" },
  { label: "Wind down", query: "ambient piano" },
];

export default function MusicSearch() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<SearchState>({ kind: "idle" });
  const [playback, setPlayback] = useState<Playback | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      requestRef.current?.abort();
      audioRef.current?.pause();
    },
    [],
  );

  async function runSearch(raw: string) {
    const q = raw.trim();
    if (!q) return;

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;

    setSearch({ kind: "loading", query: q });
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Search failed");
      setSearch({ kind: "results", query: q, tracks: data.tracks ?? [] });
    } catch (err) {
      if (controller.signal.aborted) return;
      const offline = typeof navigator !== "undefined" && !navigator.onLine;
      setSearch({
        kind: "error",
        query: q,
        message: offline
          ? "You're offline. Reconnect and try again."
          : err instanceof Error
            ? err.message
            : "Search failed",
      });
    }
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    runSearch(query);
  }

  function pickMood(moodQuery: string) {
    setQuery(moodQuery);
    runSearch(moodQuery);
  }

  function stopPreview() {
    const audio = audioRef.current;
    if (audio) {
      audio.onended = audio.ontimeupdate = audio.onplaying = audio.onwaiting = audio.onerror = null;
      audio.pause();
    }
    audioRef.current = null;
    setPlayback(null);
  }

  function togglePreview(track: Track) {
    if (playback?.track.id === track.id && playback.status !== "failed") {
      stopPreview();
      return;
    }
    stopPreview();
    if (!track.previewUrl) return;

    const audio = new Audio(track.previewUrl);
    audioRef.current = audio;
    const update = (patch: Partial<Playback>) =>
      setPlayback((current) =>
        current && current.track.id === track.id ? { ...current, ...patch } : current,
      );

    audio.onplaying = () => update({ status: "playing" });
    audio.onwaiting = () => update({ status: "buffering" });
    audio.ontimeupdate = () =>
      update({ progress: audio.duration ? audio.currentTime / audio.duration : 0 });
    audio.onended = () => stopPreview();
    audio.onerror = () => update({ status: "failed" });

    setPlayback({ track, status: "buffering", progress: 0 });
    audio.play().catch(() => update({ status: "failed" }));
  }

  const loading = search.kind === "loading";

  return (
    <>
      <form onSubmit={onSubmit} role="search" className="mt-6">
        <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.06] p-1.5 pl-4 shadow-lg shadow-black/20 backdrop-blur focus-within:border-violet-400/60">
          <SearchIcon />
          <input
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Song, artist, or vibe"
            aria-label="Search music"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-white placeholder:text-zinc-500 outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="min-h-11 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 px-4 text-sm font-semibold text-white transition active:scale-95 disabled:opacity-40"
          >
            {loading ? <Spinner label="Searching" /> : "Search"}
          </button>
        </div>
      </form>

      <div className="-mx-4 mt-4 overflow-x-auto px-4 [scrollbar-width:none]">
        <ul className="flex w-max gap-2" aria-label="Mood starters">
          {MOOD_STARTERS.map((mood) => {
            const active = search.kind !== "idle" && search.query === mood.query;
            return (
              <li key={mood.label}>
                <button
                  type="button"
                  onClick={() => pickMood(mood.query)}
                  aria-pressed={active}
                  className={`min-h-11 rounded-full border px-3.5 text-sm transition active:scale-95 ${
                    active
                      ? "border-violet-400/70 bg-violet-500/20 text-violet-100"
                      : "border-white/10 bg-white/[0.04] text-zinc-300"
                  }`}
                >
                  {mood.label}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <section aria-live="polite" aria-busy={loading} className={`mt-6 ${playback ? "pb-28" : ""}`}>
        {search.kind === "idle" && (
          <EmptyState
            title="What are you in the mood for?"
            body="Search for a song or artist, or tap a mood above. Tap ▶ for a 30-second preview, then open the full song in Apple Music."
          />
        )}

        {search.kind === "loading" && <ResultsSkeleton />}

        {search.kind === "error" && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-center">
            <p className="font-semibold text-red-200">Couldn&apos;t load music</p>
            <p className="mt-1 text-sm text-red-200/80">{search.message}</p>
            <button
              type="button"
              onClick={() => runSearch(search.query)}
              className="mt-4 min-h-11 rounded-xl bg-white/10 px-5 text-sm font-semibold text-white active:scale-95"
            >
              Try again
            </button>
          </div>
        )}

        {search.kind === "results" && search.tracks.length === 0 && (
          <EmptyState
            title={`No matches for “${search.query}”`}
            body="Try a different spelling, an artist name, or one of the moods above."
          />
        )}

        {search.kind === "results" && search.tracks.length > 0 && (
          <>
            <p className="mb-3 text-xs font-medium uppercase tracking-wider text-zinc-500">
              {search.tracks.length} songs for “{search.query}”
            </p>
            <ul className="space-y-2">
              {search.tracks.map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  status={playback?.track.id === track.id ? playback.status : null}
                  onToggle={() => togglePreview(track)}
                />
              ))}
            </ul>
          </>
        )}
      </section>

      {playback && <NowPlaying playback={playback} onStop={stopPreview} />}
    </>
  );
}

function TrackRow({
  track,
  status,
  onToggle,
}: {
  track: Track;
  status: PlaybackStatus | null;
  onToggle: () => void;
}) {
  const active = status === "playing" || status === "buffering";
  return (
    <li
      className={`flex items-center gap-3 rounded-2xl p-2.5 transition ${
        active ? "bg-violet-500/15 ring-1 ring-violet-400/40" : "bg-white/[0.04]"
      }`}
    >
      <Artwork url={track.artworkUrl} size="h-14 w-14" />
      <div className="min-w-0 flex-1">
        <p className={`truncate font-medium ${active ? "text-violet-100" : "text-white"}`}>
          {track.title}
        </p>
        <p className="truncate text-sm text-zinc-400">
          {track.artist}
          {track.releaseYear ? ` · ${track.releaseYear}` : ""}
          {track.genre ? ` · ${track.genre}` : ""}
        </p>
        {status === "failed" && (
          <p className="text-xs text-red-300">Preview couldn&apos;t play. Tap to retry.</p>
        )}
      </div>
      {track.previewUrl ? (
        <PlayButton status={status} title={track.title} onClick={onToggle} />
      ) : (
        <span className="shrink-0 text-xs text-zinc-500">No preview</span>
      )}
      <a
        href={track.appleMusicUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open ${track.title} in Apple Music`}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[0.06] text-zinc-300 active:scale-95"
      >
        <ExternalIcon />
      </a>
    </li>
  );
}

function PlayButton({
  status,
  title,
  onClick,
}: {
  status: PlaybackStatus | null;
  title: string;
  onClick: () => void;
}) {
  const active = status === "playing" || status === "buffering";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={active ? `Stop preview of ${title}` : `Play preview of ${title}`}
      className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition active:scale-95 ${
        active ? "bg-violet-500 text-white" : "bg-white text-black"
      }`}
    >
      {status === "buffering" ? (
        <Spinner label="Loading preview" />
      ) : status === "playing" ? (
        <StopIcon />
      ) : (
        <PlayIcon />
      )}
    </button>
  );
}

function NowPlaying({ playback, onStop }: { playback: Playback; onStop: () => void }) {
  const { track, status, progress } = playback;
  const label =
    status === "buffering" ? "Loading preview…" : status === "failed" ? "Preview unavailable" : "Preview";
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
      <div
        role="region"
        aria-label="Now playing"
        className="mx-auto max-w-xl overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/85 shadow-2xl shadow-black/50 backdrop-blur-xl"
      >
        <div className="flex items-center gap-3 p-2.5">
          <Artwork url={track.artworkUrl} size="h-11 w-11" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{track.title}</p>
            <p
              className={`truncate text-xs ${status === "failed" ? "text-red-300" : "text-zinc-400"}`}
            >
              {label} · {track.artist}
            </p>
          </div>
          <a
            href={track.appleMusicUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-gradient-to-br from-pink-500 to-rose-500 px-3 text-xs font-semibold text-white active:scale-95"
          >
            Apple Music
          </a>
          <button
            type="button"
            onClick={onStop}
            aria-label={status === "failed" ? "Dismiss" : "Stop preview"}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/10 text-white active:scale-95"
          >
            {status === "failed" ? "✕" : <StopIcon />}
          </button>
        </div>
        <div className="h-1 bg-white/10">
          <div
            role="progressbar"
            aria-label="Preview progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            className="h-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-[width] duration-200 ease-linear"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function Artwork({ url, size }: { url: string | null; size: string }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={`${size} shrink-0 rounded-xl bg-white/5 object-cover`} />
  ) : (
    <div className={`${size} grid shrink-0 place-items-center rounded-xl bg-white/5 text-zinc-500`}>
      ♪
    </div>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-white/10 px-6 py-10 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-violet-500/15 text-xl text-violet-300">
        ♪
      </div>
      <p className="mt-4 font-semibold text-white">{title}</p>
      <p className="mt-1 text-sm text-zinc-400">{body}</p>
    </div>
  );
}

function ResultsSkeleton() {
  return (
    <ul className="space-y-2" aria-label="Loading results">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="flex animate-pulse items-center gap-3 rounded-2xl bg-white/[0.04] p-2.5">
          <div className="h-14 w-14 rounded-xl bg-white/10" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-3/5 rounded bg-white/10" />
            <div className="h-3 w-2/5 rounded bg-white/[0.07]" />
          </div>
          <div className="h-11 w-11 rounded-full bg-white/10" />
        </li>
      ))}
    </ul>
  );
}

function Spinner({ label }: { label: string }) {
  return (
    <span
      role="status"
      aria-label={label}
      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent align-middle"
    />
  );
}

function SearchIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-zinc-500" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" strokeLinecap="round" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="ml-0.5 h-4 w-4" fill="currentColor">
      <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor">
      <rect x="5" y="5" width="14" height="14" rx="2" />
    </svg>
  );
}

function ExternalIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
    </svg>
  );
}
