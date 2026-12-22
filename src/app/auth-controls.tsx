"use client";

import { useState } from "react";

export function UnlockForm() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Unable to unlock MoodPlayer.");
        return;
      }
      window.location.reload();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6">
      <label htmlFor="moodplayer-password" className="sr-only">
        Password
      </label>
      <input
        id="moodplayer-password"
        type="password"
        autoComplete="current-password"
        minLength={16}
        maxLength={256}
        required
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="Enter your passphrase"
        aria-describedby={error ? "unlock-error" : undefined}
        className="min-h-12 w-full rounded-xl border border-white/10 bg-black/20 px-4 text-base text-white outline-none placeholder:text-zinc-500 focus:border-violet-400/60"
      />
      {error && (
        <p id="unlock-error" role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={submitting || password.length < 16}
        className="mt-3 min-h-12 w-full rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 px-5 font-semibold text-white transition active:scale-[0.99] disabled:opacity-50"
      >
        {submitting ? "Checking…" : "Unlock"}
      </button>
    </form>
  );
}

export function LogoutButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function logout() {
    setError(null);
    setPending(true);
    try {
      const response = await fetch("/api/auth", { method: "DELETE" });
      if (!response.ok) {
        setError("Could not lock MoodPlayer. Try again.");
        setPending(false);
        return;
      }
      window.location.reload();
    } catch {
      setError("Could not reach the server. Try again.");
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={logout}
        disabled={pending}
        className="min-h-10 rounded-full border border-white/10 px-3 text-xs font-medium text-zinc-400 hover:text-white disabled:opacity-50"
      >
        {pending ? "…" : "Lock"}
      </button>
      {error && (
        <span role="alert" className="max-w-40 text-right text-xs text-red-300">
          {error}
        </span>
      )}
    </div>
  );
}
