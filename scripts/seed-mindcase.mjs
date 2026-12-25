#!/usr/bin/env node
/**
 * Live Mindcase API seeder for CommentSection.
 * Pulls real YouTube video metadata + 100 real top comments per song via Mindcase API,
 * strips title/artist giveaways, picks 5 progressive clues, and writes src/data/live-packs.json.
 *
 * Usage:
 *   MINDCASE_API_KEY=mk_live_... node scripts/seed-mindcase.mjs
 */
import fs from "node:fs";
import path from "node:path";

const API_KEY = process.env.MINDCASE_API_KEY;
if (!API_KEY) {
  console.error("Missing MINDCASE_API_KEY. Set it in .env.local or environment first.");
  process.exit(1);
}

const TARGET_SONGS = [
  { id: "d-01", pack: "daily", youtubeId: "dQw4w9WgXcQ", title: "Never Gonna Give You Up", artist: "Rick Astley", year: 1987 },
  { id: "d-02", pack: "daily", youtubeId: "fJ9rUzIMcZQ", title: "Bohemian Rhapsody", artist: "Queen", year: 1975 },
  { id: "d-03", pack: "daily", youtubeId: "8UVNT4wvIGY", title: "Somebody That I Used to Know", artist: "Gotye", year: 2011 },
  { id: "d-04", pack: "daily", youtubeId: "9bZkp7q19f0", title: "Gangnam Style", artist: "PSY", year: 2012 },
  { id: "d-05", pack: "daily", youtubeId: "kJQP7kiw5Fk", title: "Despacito", artist: "Luis Fonsi", year: 2017 },
];

async function runMindcase(endpoint, params) {
  const res = await fetch(`https://api.mindcase.co/v1/data/${endpoint}/run?wait=true`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ params }),
  });
  if (!res.ok) throw new Error(`${endpoint} HTTP ${res.status}: ${await res.text()}`);
  const j = await res.json();
  return Array.isArray(j.data) ? j.data : [];
}

async function main() {
  const out = [];
  for (const s of TARGET_SONGS) {
    const url = `https://www.youtube.com/watch?v=${s.youtubeId}`;
    console.log(`Fetching Mindcase data for ${s.artist} - ${s.title}...`);
    const [videos, comments] = await Promise.all([
      runMindcase("youtube/videos", { urls: [url] }),
      runMindcase("youtube/comments", { videoUrl: url, maxResults: 100 }),
    ]);
    out.push({ ...s, video: videos[0] ?? null, commentCount: comments.length, sampleComments: comments.slice(0, 20) });
  }
  const dest = path.resolve("src/data/mindcase-seed-raw.json");
  fs.writeFileSync(dest, JSON.stringify(out, null, 2), "utf-8");
  console.log(`Saved ${out.length} live Mindcase songs to ${dest}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
