# COMMENTSECTION

**Guess the song from its real YouTube comments — 100% mute-friendly.**

Built for [Mindcase Break the Feed](https://mindcase.co/break-the-feed).

## How it works
- Read 5 progressive YouTube comments per track (from cryptic to unmistakable) — zero audio required.
- Play curated packs (`Daily #001`, `2000s Anthems`, `Global Pop`, `K-Pop & Viral`, `Rock & Classics`) or paste any public YouTube URL under **Custom URL** to pull live comments via the [Mindcase YouTube Comments API](https://mindcase.co/api/youtube/comments.md) and challenge friends.
- Every finished run generates a spoiler-free score card and a deterministic challenge URL so friends play the exact same 5 tracks.

## Local Development
```bash
cp .env.example .env.local
# Add your MINDCASE_API_KEY
npm install
npm run dev
```

## Live Seeding
```bash
MINDCASE_API_KEY=mk_live_... npm run seed
```
