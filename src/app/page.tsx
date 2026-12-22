import MusicSearch from "./music-search";

export default function Home() {
  return (
    <main className="relative mx-auto w-full max-w-xl flex-1 px-4 pb-12 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.35),transparent_70%)]"
      />
      <header className="pt-4">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300/80">MoodPlayer</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">Find your soundtrack</h1>
        <p className="mt-1.5 text-sm text-zinc-400">
          Preview songs from the Apple Music catalog, then keep listening in Apple Music.
        </p>
      </header>
      <MusicSearch />
    </main>
  );
}
