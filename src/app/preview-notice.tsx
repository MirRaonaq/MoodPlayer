import { LogoMark } from "@/lib/logo";
import { LINKEDIN_URL } from "@/lib/public-notice";

export default function PreviewNotice() {
  return (
    <main className="relative mx-auto flex w-full max-w-xl flex-1 items-center px-4 py-[max(env(safe-area-inset-top),2rem)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.3),transparent_70%)]"
      />
      <section className="w-full rounded-3xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl shadow-black/30 sm:p-8">
        <div className="flex items-center gap-3">
          <LogoMark size={56} className="rounded-[13px] shadow-lg shadow-fuchsia-900/40" />
          <span className="text-lg font-semibold tracking-tight text-white">MoodPlayer</span>
        </div>
        <span className="mt-5 inline-flex rounded-full border border-violet-400/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-200">
          Private preview
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">
          Music for whatever mood you&apos;re in
        </h1>
        <p className="mt-2 text-sm leading-6 text-zinc-400">
          MoodPlayer turns a feeling into a soundtrack. Pick a vibe or describe your mood,
          preview matching songs from the Apple Music catalog, and keep listening in Apple Music.
        </p>
        <p className="mt-3 text-sm leading-6 text-zinc-400">
          It&apos;s currently open to friends and family. If you&apos;d like access, reach out to me
          on LinkedIn.
        </p>
        <a
          href={LINKEDIN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-6 flex min-h-12 w-full items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 px-5 font-semibold text-white transition active:scale-[0.99]"
        >
          Message me on LinkedIn
        </a>
      </section>
    </main>
  );
}
