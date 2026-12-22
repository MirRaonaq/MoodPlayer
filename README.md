
# MoodPlayer

Describe a mood and get music for it. MoodPlayer is a Next.js web app that you can add to your phone's home screen and that hands songs off to Apple Music.

The original 2018 version was an iOS app that shuffled songs from your local library by genre. It's still in the git history.

## Status

Step 1 is done: you can search the Apple Music catalog through the free [iTunes Search API](https://performance-partners.apple.com/search-api), play 30-second previews, and open any song in Apple Music. The iPhone-first UI has one-tap mood starters, loading skeletons, empty and error states with retry, and a now-playing bar with preview progress.

Planned next steps:

1. A DJ agent that turns a mood prompt into a ranked queue with a reason for each pick.
2. Storage for requests, picks and feedback.
3. An eval harness: an offline prompt set, an LLM judge for mood fit, and real skip and like rates.
4. An eval dashboard that compares prompt and model versions.

## Library cleaner

`/library` connects to your Apple Music library through [MusicKit on the Web](https://developer.apple.com/musickit/) and shows your saved songs one card at a time, with artwork and a 30-second preview when one exists. Swipe right (or tap ♥, or press →) to keep a song, swipe left (✕ or ←) to flag it for removal, and use skip or undo when you change your mind. Decisions are saved in the browser, so you can stop and pick up later.

Apple's API can read a library and create playlists, but it has no way to delete songs from a library. So the cleaner never deletes anything: **Save as Apple Music playlist** creates a "MoodPlayer · To remove" playlist with every flagged song, and you delete them from your library in the Music app (press and hold a song → Delete from Library).

This needs an [Apple Developer Program](https://developer.apple.com/programs/) membership and an Apple Music subscription. Create a Media ID and a MusicKit private key in Certificates, Identifiers & Profiles, then set these server-only variables:

```bash
APPLE_MUSIC_TEAM_ID="your 10-character team ID"
APPLE_MUSIC_KEY_ID="the MusicKit key ID"
APPLE_MUSIC_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
```

The server signs a 12-hour developer token from the key and only gives it to unlocked sessions. Without these variables the page explains what's missing.

## Logo

The MoodPlayer mark is an "M" drawn as a sound wave whose middle dips into a smile, on a violet-to-pink gradient. `src/lib/logo.tsx` is the source of truth: it drives the in-app logo and the generated app icons (`/icon`, `/apple-icon`). A standalone copy is in `public/logo.svg`.

## Run locally

```bash
npm install
```

Set the server-only password and signing secret before starting the app:

```bash
# Create .env.local and set both values. Keep this file private.
MOODPLAYER_PASSWORD="a unique passphrase with at least 16 characters"
MOODPLAYER_SESSION_SECRET="a random secret with at least 32 characters"
npm run dev
```

Generate a session secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"`. Configure both environment variables in the hosting provider before deploying. Without them the app stays locked and displays setup instructions. An unlocked browser stays signed in for 14 days; changing either secret invalidates existing sessions, and **Lock** signs out the current browser. To try it on your phone, deploy it, then use Share → Add to Home Screen in Safari.

Login attempts are throttled in memory per server process (five failures per 15 minutes). This is a basic deterrent, not shared rate limiting across serverless instances; use an edge or shared-store limit for a public deployment.

Set `MOODPLAYER_PUBLIC_NOTICE=1` on a public deployment to show only a "private preview" screen with a LinkedIn contact link. In that mode the app, search API and login API are disabled (404), so the password and session secret aren't needed there.

## Notes

- `package.json` overrides `@babel/core` to 7.29.16 because a newer Babel release wasn't fully available on the npm mirror. Remove the override once `npm install` works without it.
- The iTunes Search API is rate limited to roughly 20 requests per minute.
