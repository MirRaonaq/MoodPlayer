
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
5. Optional: Apple MusicKit for saving playlists and personalization. This needs an Apple Developer account.

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000. To try it on your phone, deploy it, then use Share → Add to Home Screen in Safari.

## Notes

- `package.json` overrides `@babel/core` to 7.29.16 because a newer Babel release wasn't fully available on the npm mirror. Remove the override once `npm install` works without it.
- The iTunes Search API is rate limited to roughly 20 requests per minute.
