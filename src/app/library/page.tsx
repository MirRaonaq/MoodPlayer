import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getAppleMusicConfigError } from "@/lib/apple-music";
import { AUTH_COOKIE_NAME, isValidSessionCookie } from "@/lib/auth";
import { isPublicNoticeMode } from "@/lib/public-notice";
import PreviewNotice from "../preview-notice";
import LibraryCleaner from "./library-cleaner";

export const metadata = {
  title: "Library cleaner · MoodPlayer",
  robots: { index: false, follow: false },
};

export default async function LibraryPage() {
  const cookieStore = await cookies();
  if (isPublicNoticeMode()) return <PreviewNotice />;
  if (!isValidSessionCookie(cookieStore.get(AUTH_COOKIE_NAME))) redirect("/");

  return (
    <main className="relative mx-auto w-full max-w-xl flex-1 px-4 pb-12 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-72 bg-[radial-gradient(ellipse_at_top,rgba(236,72,153,0.28),transparent_70%)]"
      />
      <header className="pt-4">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-full bg-white/[0.06] px-3 text-sm font-medium text-zinc-300 active:scale-95"
        >
          ← Search
        </Link>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-white">Library cleaner</h1>
        <p className="mt-1.5 text-sm text-zinc-400">
          Swipe through your Apple Music library. Keep what you love, and flag the rest for removal.
        </p>
      </header>
      <LibraryCleaner configured={!getAppleMusicConfigError()} />
    </main>
  );
}
