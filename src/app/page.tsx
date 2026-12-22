import { cookies } from "next/headers";
import { AUTH_COOKIE_NAME, getAuthConfigurationError, isValidSessionCookie } from "@/lib/auth";
import { isPublicNoticeMode } from "@/lib/public-notice";
import { LogoutButton, UnlockForm } from "./auth-controls";
import MusicSearch from "./music-search";
import PreviewNotice from "./preview-notice";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function Home() {
  const cookieStore = await cookies();
  if (isPublicNoticeMode()) return <PreviewNotice />;

  const authorized = isValidSessionCookie(cookieStore.get(AUTH_COOKIE_NAME));

  if (!authorized) {
    const configurationError = getAuthConfigurationError();
    return (
      <main className="relative mx-auto flex w-full max-w-xl flex-1 items-center px-4 py-[max(env(safe-area-inset-top),2rem)]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-96 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.3),transparent_70%)]"
        />
        <section className="w-full rounded-3xl border border-white/10 bg-white/[0.04] p-6 shadow-2xl shadow-black/30 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300/80">
            MoodPlayer
          </p>
          <div className="mt-8 grid h-12 w-12 place-items-center rounded-full bg-violet-500/15 text-xl text-violet-300">
            ♪
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-white">Private listening</h1>
          <p className="mt-2 text-sm leading-6 text-zinc-400">
            This MoodPlayer is password protected. Enter your passphrase to continue.
          </p>
          {configurationError ? (
            <p className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm leading-6 text-amber-100">
              Password protection needs server configuration. Set{" "}
              <code className="text-amber-50">MOODPLAYER_PASSWORD</code> (16+ characters) and{" "}
              <code className="text-amber-50">MOODPLAYER_SESSION_SECRET</code> (32+ characters),
              then restart the app.
            </p>
          ) : (
            <UnlockForm />
          )}
        </section>
      </main>
    );
  }

  return (
    <main className="relative mx-auto w-full max-w-xl flex-1 px-4 pb-12 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.35),transparent_70%)]"
      />
      <header className="flex items-start justify-between gap-3 pt-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-300/80">MoodPlayer</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">Find your soundtrack</h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Preview songs from the Apple Music catalog, then keep listening in Apple Music.
          </p>
        </div>
        <LogoutButton />
      </header>
      <MusicSearch />
    </main>
  );
}
