"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearDecision,
  loadProgress,
  PAGE_SIZE,
  parseLibraryPage,
  recordDecision,
  saveProgress,
  type Decision,
  type ReviewProgress,
  type ReviewSong,
} from "@/lib/library-review";

const MUSICKIT_SRC = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
const API_ROOT = "https://api.music.apple.com";
const SWIPE_THRESHOLD = 110;
const PREFETCH_WHEN_BELOW = 5;

type MusicKitInstance = {
  isAuthorized: boolean;
  musicUserToken?: string;
  authorize(): Promise<string>;
  unauthorize(): Promise<void>;
};

type MusicKitGlobal = {
  configure(options: { developerToken: string; app: { name: string; build: string } }): Promise<MusicKitInstance>;
  getInstance(): MusicKitInstance;
};

declare global {
  interface Window {
    MusicKit?: MusicKitGlobal;
  }
}

type Phase =
  | { kind: "preparing" }
  | { kind: "connect" }
  | { kind: "connecting" }
  | { kind: "loading" }
  | { kind: "reviewing" }
  | { kind: "error"; message: string; retry: "prepare" | "connect" | "load" };

type SaveState =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; name: string; count: number }
  | { kind: "error"; message: string };

type Preview = { songId: string; status: "buffering" | "playing" | "failed" };

class AppleMusicError extends Error {
  constructor(
    message: string,
    readonly reconnect = false,
  ) {
    super(message);
  }
}

export default function LibraryCleaner({ configured }: { configured: boolean }) {
  const [phase, setPhase] = useState<Phase>({ kind: "preparing" });
  const [queue, setQueue] = useState<ReviewSong[]>([]);
  const [progress, setProgress] = useState<ReviewProgress>({ decisions: {}, removals: [] });
  const [history, setHistory] = useState<Array<{ song: ReviewSong; decision: Decision }>>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(0);
  const [total, setTotal] = useState<number | null>(null);
  const [fetchingMore, setFetchingMore] = useState(false);
  const [view, setView] = useState<"review" | "removals">("review");
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [preview, setPreview] = useState<Preview | null>(null);

  const musicRef = useRef<MusicKitInstance | null>(null);
  const developerTokenRef = useRef<string | null>(null);
  const progressRef = useRef(progress);
  const fetchingRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopPreview = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.onplaying = audio.onwaiting = audio.onended = audio.onerror = null;
      audio.pause();
    }
    audioRef.current = null;
    setPreview(null);
  }, []);

  const updateProgress = useCallback((next: ReviewProgress) => {
    progressRef.current = next;
    saveProgress(next);
    setProgress(next);
  }, []);

  const apiFetch = useCallback(async (path: string, init?: RequestInit) => {
    const music = musicRef.current;
    const developerToken = developerTokenRef.current;
    if (!music?.musicUserToken || !developerToken) {
      throw new AppleMusicError("Connect Apple Music to continue.", true);
    }
    let res: Response;
    try {
      res = await fetch(`${API_ROOT}${path}`, {
        ...init,
        headers: {
          ...init?.headers,
          Authorization: `Bearer ${developerToken}`,
          "Music-User-Token": music.musicUserToken,
        },
      });
    } catch {
      throw new AppleMusicError(
        typeof navigator !== "undefined" && !navigator.onLine
          ? "You're offline. Reconnect and try again."
          : "Couldn't reach Apple Music. Try again.",
      );
    }
    if (res.status === 401 || res.status === 403) {
      throw new AppleMusicError(
        "Apple Music needs you to sign in again. An active Apple Music subscription is required.",
        true,
      );
    }
    if (!res.ok) throw new AppleMusicError(`Apple Music returned an error (${res.status}). Try again.`);
    return res.status === 204 ? null : res.json();
  }, []);

  const loadMore = useCallback(
    async (offset: number) => {
      if (fetchingRef.current) return;
      fetchingRef.current = true;
      setFetchingMore(true);
      try {
        let cursor: number | null = offset;
        let added = 0;
        // Skip past pages the user has already fully reviewed.
        while (cursor !== null && added < PREFETCH_WHEN_BELOW) {
          const page = parseLibraryPage(
            await apiFetch(
              `/v1/me/library/songs?limit=${PAGE_SIZE}&offset=${cursor}&include=catalog`,
            ),
          );
          const decided = progressRef.current.decisions;
          const fresh = page.songs.filter((song) => !decided[song.id]);
          added += fresh.length;
          setQueue((current) => {
            const seen = new Set(current.map((song) => song.id));
            return [...current, ...fresh.filter((song) => !seen.has(song.id))];
          });
          if (page.total !== null) setTotal(page.total);
          cursor = page.nextOffset;
          setNextOffset(cursor);
        }
        setPhase({ kind: "reviewing" });
      } catch (error) {
        const reconnect = error instanceof AppleMusicError && error.reconnect;
        setPhase({
          kind: "error",
          message: error instanceof Error ? error.message : "Couldn't load your library.",
          retry: reconnect ? "connect" : "load",
        });
      } finally {
        fetchingRef.current = false;
        setFetchingMore(false);
      }
    },
    [apiFetch],
  );

  const prepare = useCallback(async () => {
    setPhase({ kind: "preparing" });
    try {
      const res = await fetch("/api/apple-music/token", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't start Apple Music.");
      developerTokenRef.current = data.token;

      const MusicKit = await loadMusicKitScript();
      const music = await MusicKit.configure({
        developerToken: data.token,
        app: { name: "MoodPlayer", build: "1.0.0" },
      });
      musicRef.current = music;
      const saved = loadProgress();
      progressRef.current = saved;
      setProgress(saved);

      if (music.isAuthorized && music.musicUserToken) {
        setPhase({ kind: "loading" });
        await loadMore(0);
      } else {
        setPhase({ kind: "connect" });
      }
    } catch (error) {
      setPhase({
        kind: "error",
        message: error instanceof Error ? error.message : "Couldn't start Apple Music.",
        retry: "prepare",
      });
    }
  }, [loadMore]);

  useEffect(() => {
    if (!configured) return;
    const start = setTimeout(() => void prepare(), 0);
    return () => clearTimeout(start);
  }, [configured, prepare]);

  useEffect(() => () => stopPreview(), [stopPreview]);

  async function connect() {
    const music = musicRef.current;
    if (!music) {
      void prepare();
      return;
    }
    setPhase({ kind: "connecting" });
    try {
      await music.authorize();
      if (!music.musicUserToken) throw new Error("Apple Music access wasn't granted.");
      setQueue([]);
      setNextOffset(0);
      setPhase({ kind: "loading" });
      await loadMore(0);
    } catch (error) {
      setPhase({
        kind: "error",
        message:
          error instanceof Error && error.message
            ? error.message
            : "Apple Music access wasn't granted.",
        retry: "connect",
      });
    }
  }

  const current = queue[0];

  const decide = useCallback(
    (decision: Decision) => {
      if (!current) return;
      stopPreview();
      updateProgress(recordDecision(progressRef.current, current, decision));
      setHistory((items) => [...items, { song: current, decision }].slice(-50));
      setQueue((items) => items.slice(1));
    },
    [current, stopPreview, updateProgress],
  );

  const skip = useCallback(() => {
    if (queue.length < 2) return;
    stopPreview();
    setQueue((items) => [...items.slice(1), items[0]]);
  }, [queue.length, stopPreview]);

  const undo = useCallback(() => {
    const last = history.at(-1);
    if (!last) return;
    stopPreview();
    updateProgress(clearDecision(progressRef.current, last.song.id));
    setHistory((items) => items.slice(0, -1));
    setQueue((items) => [last.song, ...items.filter((song) => song.id !== last.song.id)]);
  }, [history, stopPreview, updateProgress]);

  function keepInstead(song: ReviewSong) {
    updateProgress(recordDecision(progressRef.current, song, "keep"));
    setHistory((items) => items.filter((item) => item.song.id !== song.id));
    setSave({ kind: "idle" });
  }

  function startOver() {
    if (!window.confirm("Clear every keep and remove decision and start reviewing again?")) return;
    stopPreview();
    updateProgress({ decisions: {}, removals: [] });
    setHistory([]);
    setQueue([]);
    setNextOffset(0);
    setSave({ kind: "idle" });
    setView("review");
    setPhase({ kind: "loading" });
    void loadMore(0);
  }

  useEffect(() => {
    if (phase.kind !== "reviewing" || fetchingMore || nextOffset === null) return;
    if (queue.length >= PREFETCH_WHEN_BELOW) return;
    const timer = setTimeout(() => void loadMore(nextOffset), 0);
    return () => clearTimeout(timer);
  }, [phase.kind, fetchingMore, nextOffset, queue.length, loadMore]);

  useEffect(() => {
    if (phase.kind !== "reviewing" || view !== "review") return;
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "ArrowLeft") decide("remove");
      else if (event.key === "ArrowRight") decide("keep");
      else if (event.key === "ArrowDown") skip();
      else if (event.key === "Backspace" || (event.key === "z" && (event.metaKey || event.ctrlKey))) undo();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase.kind, view, decide, skip, undo]);

  function togglePreview(song: ReviewSong) {
    if (preview?.songId === song.id && preview.status !== "failed") {
      stopPreview();
      return;
    }
    stopPreview();
    if (!song.previewUrl) return;
    const audio = new Audio(song.previewUrl);
    audioRef.current = audio;
    const update = (status: Preview["status"]) =>
      setPreview((value) => (value?.songId === song.id ? { songId: song.id, status } : value));
    audio.onplaying = () => update("playing");
    audio.onwaiting = () => update("buffering");
    audio.onended = () => stopPreview();
    audio.onerror = () => update("failed");
    setPreview({ songId: song.id, status: "buffering" });
    audio.play().catch(() => update("failed"));
  }

  async function saveRemovalPlaylist() {
    const songs = progressRef.current.removals;
    if (songs.length === 0) return;
    setSave({ kind: "saving" });
    const date = new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" });
    const name = `MoodPlayer · To remove (${date})`;
    const toTrack = (song: ReviewSong) => ({ id: song.id, type: "library-songs" });
    try {
      const created = await apiFetch("/v1/me/library/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attributes: {
            name,
            description: "Songs you swiped left on in MoodPlayer. Delete them from your library in Apple Music.",
          },
          relationships: { tracks: { data: songs.slice(0, PAGE_SIZE).map(toTrack) } },
        }),
      });
      const playlistId: string | undefined = created?.data?.[0]?.id;
      for (let start = PAGE_SIZE; start < songs.length && playlistId; start += PAGE_SIZE) {
        await apiFetch(`/v1/me/library/playlists/${encodeURIComponent(playlistId)}/tracks`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: songs.slice(start, start + PAGE_SIZE).map(toTrack) }),
        });
      }
      setSave({ kind: "saved", name, count: songs.length });
    } catch (error) {
      setSave({
        kind: "error",
        message: error instanceof Error ? error.message : "Couldn't create the playlist.",
      });
    }
  }

  if (!configured) return <SetupNeeded />;

  const reviewedCount = Object.keys(progress.decisions).length;
  const removalCount = progress.removals.length;
  const finished =
    phase.kind === "reviewing" && queue.length === 0 && nextOffset === null && !fetchingMore;

  return (
    <div className="mt-6">
      {phase.kind === "preparing" && <StatusCard title="Getting Apple Music ready…" spinner />}

      {(phase.kind === "connect" || phase.kind === "connecting") && (
        <Panel>
          <p className="font-semibold text-white">Connect your Apple Music library</p>
          <p className="mt-1 text-sm leading-6 text-zinc-400">
            MoodPlayer shows your saved songs one at a time. Swipe right to keep a song, or left to
            add it to a removal list you can clear out in Apple Music. Nothing is deleted
            automatically.
          </p>
          <button
            type="button"
            onClick={connect}
            disabled={phase.kind === "connecting"}
            className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-pink-500 to-rose-500 px-5 font-semibold text-white transition active:scale-[0.99] disabled:opacity-60"
          >
            {phase.kind === "connecting" ? <Spinner label="Connecting" /> : null}
            {phase.kind === "connecting" ? "Waiting for Apple Music…" : "Connect Apple Music"}
          </button>
          <p className="mt-3 text-xs text-zinc-500">Requires an Apple Music subscription.</p>
        </Panel>
      )}

      {phase.kind === "loading" && <StatusCard title="Loading your library…" spinner />}

      {phase.kind === "error" && (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-center">
          <p className="font-semibold text-red-200">Something went wrong</p>
          <p className="mt-1 text-sm text-red-200/80">{phase.message}</p>
          <button
            type="button"
            onClick={() =>
              phase.retry === "prepare"
                ? void prepare()
                : phase.retry === "connect"
                  ? void connect()
                  : (setPhase({ kind: "loading" }), void loadMore(nextOffset ?? 0))
            }
            className="mt-4 min-h-11 rounded-xl bg-white/10 px-5 text-sm font-semibold text-white active:scale-95"
          >
            {phase.retry === "connect" ? "Reconnect Apple Music" : "Try again"}
          </button>
        </div>
      )}

      {phase.kind === "reviewing" && (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              {reviewedCount} reviewed{total !== null ? ` of ${total}` : ""}
            </p>
            <div className="flex rounded-full bg-white/[0.06] p-1 text-sm" role="tablist">
              <TabButton active={view === "review"} onClick={() => setView("review")}>
                Review
              </TabButton>
              <TabButton active={view === "removals"} onClick={() => setView("removals")}>
                To remove{removalCount ? ` (${removalCount})` : ""}
              </TabButton>
            </div>
          </div>
          {total !== null && total > 0 && (
            <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10">
              <div
                role="progressbar"
                aria-label="Library reviewed"
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={Math.min(reviewedCount, total)}
                className="h-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-[width]"
                style={{ width: `${Math.min(100, (reviewedCount / total) * 100)}%` }}
              />
            </div>
          )}

          {view === "review" && (
            <section aria-live="polite" className="mt-5">
              {current ? (
                <>
                  <SwipeCard
                    key={current.id}
                    song={current}
                    upNext={queue[1]}
                    preview={preview?.songId === current.id ? preview.status : null}
                    onPreview={() => togglePreview(current)}
                    onDecide={decide}
                  />
                  <div className="mt-6 flex items-center justify-center gap-4">
                    <RoundButton label="Undo" onClick={undo} disabled={history.length === 0} small>
                      ↺
                    </RoundButton>
                    <RoundButton label={`Remove ${current.title}`} onClick={() => decide("remove")} tone="remove">
                      ✕
                    </RoundButton>
                    <RoundButton label={`Keep ${current.title}`} onClick={() => decide("keep")} tone="keep">
                      ♥
                    </RoundButton>
                    <RoundButton label="Skip for now" onClick={skip} disabled={queue.length < 2} small>
                      ↷
                    </RoundButton>
                  </div>
                  <p className="mt-4 text-center text-xs text-zinc-500">
                    Swipe right to keep · left to flag for removal
                  </p>
                </>
              ) : finished ? (
                <Panel>
                  <p className="text-center text-3xl">🎉</p>
                  <p className="mt-3 text-center font-semibold text-white">
                    {total === 0 ? "Your library is empty" : "You reviewed your whole library"}
                  </p>
                  <p className="mt-1 text-center text-sm text-zinc-400">
                    {removalCount
                      ? `${removalCount} song${removalCount === 1 ? "" : "s"} flagged for removal.`
                      : "Nothing flagged for removal."}
                  </p>
                  {removalCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setView("removals")}
                      className="mt-5 min-h-12 w-full rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 font-semibold text-white active:scale-[0.99]"
                    >
                      Review removal list
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={startOver}
                    className="mt-3 min-h-11 w-full rounded-xl bg-white/[0.06] text-sm font-semibold text-zinc-300 active:scale-[0.99]"
                  >
                    Start over
                  </button>
                </Panel>
              ) : (
                <StatusCard title="Loading more songs…" spinner />
              )}
            </section>
          )}

          {view === "removals" && (
            <RemovalList
              songs={progress.removals}
              save={save}
              onSave={saveRemovalPlaylist}
              onKeep={keepInstead}
              onStartOver={startOver}
            />
          )}
        </>
      )}
    </div>
  );
}

function SwipeCard({
  song,
  upNext,
  preview,
  onPreview,
  onDecide,
}: {
  song: ReviewSong;
  upNext: ReviewSong | undefined;
  preview: Preview["status"] | null;
  onPreview: () => void;
  onDecide: (decision: Decision) => void;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [exit, setExit] = useState<Decision | null>(null);
  const startRef = useRef<{ x: number; id: number } | null>(null);

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (exit || (event.target as HTMLElement).closest("button, a")) return;
    startRef.current = { x: event.clientX, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (startRef.current?.id !== event.pointerId) return;
    setDx(event.clientX - startRef.current.x);
  }

  function onPointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    if (startRef.current?.id !== event.pointerId) return;
    startRef.current = null;
    setDragging(false);
    if (Math.abs(dx) < SWIPE_THRESHOLD) {
      setDx(0);
      return;
    }
    const decision: Decision = dx > 0 ? "keep" : "remove";
    setExit(decision);
    setTimeout(() => onDecide(decision), 180);
  }

  const offset = exit ? (exit === "keep" ? 600 : -600) : dx;
  const keepOpacity = Math.min(1, Math.max(0, offset / SWIPE_THRESHOLD));
  const removeOpacity = Math.min(1, Math.max(0, -offset / SWIPE_THRESHOLD));
  const playing = preview === "playing" || preview === "buffering";

  return (
    <div className="relative mx-auto aspect-[3/4] w-full max-w-sm">
      {upNext && (
        <div aria-hidden className="absolute inset-0 translate-y-3 scale-[0.96] overflow-hidden rounded-3xl border border-white/5 bg-white/[0.03]">
          <CardArtwork url={upNext.artworkUrl} />
        </div>
      )}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        aria-label={`${song.title} by ${song.artist}`}
        className={`absolute inset-0 touch-pan-y select-none overflow-hidden rounded-3xl border border-white/10 bg-zinc-900 shadow-2xl shadow-black/50 ${
          dragging ? "" : "transition-transform duration-200 ease-out"
        }`}
        style={{ transform: `translateX(${offset}px) rotate(${offset / 18}deg)` }}
      >
        <CardArtwork url={song.artworkUrl} />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent p-5 pt-20">
          <p className="line-clamp-2 text-2xl font-bold leading-tight text-white">{song.title}</p>
          <p className="mt-1 truncate text-zinc-300">{song.artist}</p>
          <p className="truncate text-sm text-zinc-500">
            {[song.album, song.year].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-4 flex items-center gap-2">
            {song.previewUrl ? (
              <button
                type="button"
                onClick={onPreview}
                aria-label={playing ? `Stop preview of ${song.title}` : `Play preview of ${song.title}`}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold active:scale-95 ${
                  playing ? "bg-violet-500 text-white" : "bg-white text-black"
                }`}
              >
                {preview === "buffering" ? <Spinner label="Loading preview" /> : playing ? "■" : "▶"}
                {playing ? "Stop" : "Preview"}
              </button>
            ) : (
              <span className="text-xs text-zinc-500">No preview available</span>
            )}
            {song.appleMusicUrl && (
              <a
                href={song.appleMusicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center rounded-full bg-white/10 px-4 text-sm font-semibold text-white active:scale-95"
              >
                Apple Music
              </a>
            )}
          </div>
          {preview === "failed" && (
            <p className="mt-2 text-xs text-red-300">Preview couldn&apos;t play. Tap to retry.</p>
          )}
        </div>
        <span
          aria-hidden
          style={{ opacity: keepOpacity }}
          className="absolute left-5 top-5 -rotate-12 rounded-lg border-2 border-emerald-400 px-3 py-1 text-xl font-black tracking-widest text-emerald-400"
        >
          KEEP
        </span>
        <span
          aria-hidden
          style={{ opacity: removeOpacity }}
          className="absolute right-5 top-5 rotate-12 rounded-lg border-2 border-rose-400 px-3 py-1 text-xl font-black tracking-widest text-rose-400"
        >
          REMOVE
        </span>
      </div>
    </div>
  );
}

function RemovalList({
  songs,
  save,
  onSave,
  onKeep,
  onStartOver,
}: {
  songs: ReviewSong[];
  save: SaveState;
  onSave: () => void;
  onKeep: (song: ReviewSong) => void;
  onStartOver: () => void;
}) {
  if (songs.length === 0) {
    return (
      <div className="mt-5 rounded-2xl border border-dashed border-white/10 px-6 py-10 text-center">
        <p className="font-semibold text-white">Nothing flagged yet</p>
        <p className="mt-1 text-sm text-zinc-400">Swipe left on a song to add it here.</p>
      </div>
    );
  }

  return (
    <section className="mt-5">
      <Panel>
        <p className="font-semibold text-white">
          {songs.length} song{songs.length === 1 ? "" : "s"} to remove
        </p>
        <p className="mt-1 text-sm leading-6 text-zinc-400">
          Apple doesn&apos;t let other apps delete songs from your library. Save this list as a
          playlist, then in Apple Music open the playlist, press and hold each song, and choose{" "}
          <span className="text-zinc-200">Delete from Library</span>.
        </p>
        <button
          type="button"
          onClick={onSave}
          disabled={save.kind === "saving"}
          className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-br from-pink-500 to-rose-500 px-5 font-semibold text-white active:scale-[0.99] disabled:opacity-60"
        >
          {save.kind === "saving" && <Spinner label="Saving playlist" />}
          {save.kind === "saving" ? "Saving to Apple Music…" : "Save as Apple Music playlist"}
        </button>
        {save.kind === "saved" && (
          <p role="status" className="mt-3 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-200">
            Saved “{save.name}” with {save.count} song{save.count === 1 ? "" : "s"}. Find it in Apple
            Music under Library → Playlists. It can take a minute to appear.
          </p>
        )}
        {save.kind === "error" && (
          <p role="alert" className="mt-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-200">
            {save.message}
          </p>
        )}
      </Panel>
      <ul className="mt-4 space-y-2">
        {songs.map((song) => (
          <li key={song.id} className="flex items-center gap-3 rounded-2xl bg-white/[0.04] p-2.5">
            {song.artworkUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={song.artworkUrl} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
            ) : (
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-white/5 text-zinc-500">♪</div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-white">{song.title}</p>
              <p className="truncate text-sm text-zinc-400">{song.artist}</p>
            </div>
            <button
              type="button"
              onClick={() => onKeep(song)}
              aria-label={`Keep ${song.title} instead`}
              className="min-h-11 shrink-0 rounded-full bg-white/[0.06] px-3 text-xs font-semibold text-zinc-200 active:scale-95"
            >
              Keep
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onStartOver}
        className="mt-4 min-h-11 w-full rounded-xl text-sm font-semibold text-zinc-500 active:scale-[0.99]"
      >
        Start over
      </button>
    </section>
  );
}

function loadMusicKitScript(): Promise<MusicKitGlobal> {
  if (window.MusicKit) return Promise.resolve(window.MusicKit);
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Apple Music took too long to load.")), 20000);
    const done = () => {
      clearTimeout(timeout);
      if (window.MusicKit) resolve(window.MusicKit);
      else reject(new Error("Apple Music couldn't load."));
    };
    document.addEventListener("musickitloaded", done, { once: true });
    if (!document.querySelector(`script[src="${MUSICKIT_SRC}"]`)) {
      const script = document.createElement("script");
      script.src = MUSICKIT_SRC;
      script.async = true;
      script.onerror = () => {
        clearTimeout(timeout);
        reject(new Error("Apple Music couldn't load. Check your connection and try again."));
      };
      document.head.appendChild(script);
    }
  });
}

function SetupNeeded() {
  return (
    <Panel className="mt-6">
      <p className="font-semibold text-white">Apple Music isn&apos;t connected on this server</p>
      <p className="mt-1 text-sm leading-6 text-zinc-400">
        Reading your library needs a MusicKit key from an Apple Developer Program account. Add{" "}
        <code className="text-zinc-200">APPLE_MUSIC_TEAM_ID</code>,{" "}
        <code className="text-zinc-200">APPLE_MUSIC_KEY_ID</code> and{" "}
        <code className="text-zinc-200">APPLE_MUSIC_PRIVATE_KEY</code> to the server environment,
        then restart MoodPlayer.
      </p>
    </Panel>
  );
}

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-3xl border border-white/10 bg-white/[0.04] p-5 ${className}`}>{children}</div>
  );
}

function StatusCard({ title, spinner }: { title: string; spinner?: boolean }) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-2xl border border-dashed border-white/10 px-6 py-12 text-zinc-300">
      {spinner && <Spinner label={title} />}
      <span>{title}</span>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`min-h-9 rounded-full px-3 font-medium transition ${
        active ? "bg-white text-black" : "text-zinc-300"
      }`}
    >
      {children}
    </button>
  );
}

function RoundButton({
  label,
  onClick,
  disabled,
  tone,
  small,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "keep" | "remove";
  small?: boolean;
  children: React.ReactNode;
}) {
  const toneClass =
    tone === "keep"
      ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
      : tone === "remove"
        ? "border-rose-400/50 bg-rose-500/15 text-rose-300"
        : "border-white/10 bg-white/[0.06] text-zinc-300";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`grid place-items-center rounded-full border text-2xl transition active:scale-90 disabled:opacity-30 ${toneClass} ${
        small ? "h-12 w-12 text-lg" : "h-16 w-16"
      }`}
    >
      {children}
    </button>
  );
}

function CardArtwork({ url }: { url: string | null }) {
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" draggable={false} className="h-full w-full object-cover" />
  ) : (
    <div className="grid h-full w-full place-items-center bg-gradient-to-br from-violet-900/60 to-fuchsia-900/40 text-6xl text-violet-300">
      ♪
    </div>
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
