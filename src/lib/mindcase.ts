import type { CommentClue, SongEntry } from "./types";

const MINDCASE_BASE = "https://api.mindcase.co/v1/data";

// In-memory server cache keyed by YouTube video ID (prevents repeat Mindcase spend)
const customSongCache = new Map<string, SongEntry>();

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (u.hostname.includes("youtu.be")) {
      const id = u.pathname.replace(/^\//, "").split("/")[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = u.searchParams.get("v");
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const m = u.pathname.match(/\/(shorts|embed|live)\/([a-zA-Z0-9_-]{11})/);
    if (m) return m[2];
  } catch {
    return null;
  }
  return null;
}

function formatCompact(n: number | string | undefined): string {
  const num = typeof n === "string" ? Number(n.replace(/[^0-9.]/g, "")) : Number(n ?? 0);
  if (!Number.isFinite(num) || num <= 0) return "1.2K";
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return String(Math.round(num));
}

function parseTitleAndArtist(rawTitle: string, channelName: string): { title: string; artist: string } {
  const cleaned = rawTitle
    .replace(/\((?:official|music|lyric|audio|hd|4k|mv|visualizer|video|remastered)[^)]*\)/gi, "")
    .replace(/\[(?:official|music|lyric|audio|hd|4k|mv|visualizer|video|remastered)[^\]]*\]/gi, "")
    .replace(/ft\.?|feat\.?/gi, "feat.")
    .replace(/\s+/g, " ")
    .trim();

  const sep = cleaned.match(/^(.+?)\s*[-–—|:]\s*(.+)$/);
  if (sep) {
    return {
      artist: sep[1].trim(),
      title: sep[2].trim(),
    };
  }
  return {
    artist: channelName.replace(/\s*-\s*Topic$/i, "").replace(/VEVO$/i, "").trim() || "Unknown Artist",
    title: cleaned || rawTitle,
  };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isGiveaway(text: string, title: string, artist: string): boolean {
  const lower = text.toLowerCase();
  if (lower.includes("http://") || lower.includes("https://")) return true;
  if (text.length < 18 || text.length > 260) return true;
  if (/who(?:'s| is) (?:here|listening|watching) in 20\d\d/i.test(text) && text.length < 40) return true;

  const stopWords = new Set(["the", "and", "for", "you", "your", "with", "this", "that", "from", "song", "music", "official", "video", "feat"]);
  const tokens = `${title} ${artist}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));

  for (const tok of tokens) {
    if (new RegExp(`\\b${escapeRegExp(tok)}\\b`, "i").test(lower)) {
      return true;
    }
  }
  return false;
}

function anonymizeHandle(idx: number, raw?: string): string {
  const seed = (raw || `user${idx}`).split("").reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9000, 1000);
  const prefixes = ["listener", "replay", "aux_cord", "nightowl", "vinylhead", "mute_mode", "track_id"];
  return `@${prefixes[idx % prefixes.length]}_${seed}`;
}

export function selectFiveProgressiveClues(
  rawComments: Array<Record<string, unknown>>,
  title: string,
  artist: string
): [CommentClue, CommentClue, CommentClue, CommentClue, CommentClue] {
  const normalized = rawComments
    .map((c, idx) => {
      const text = String(c.comment ?? c.text ?? c.content ?? "").replace(/\s+/g, " ").trim();
      const likesNum = Number(c.likes ?? c.likeCount ?? c.voteCount ?? 0) || 0;
      const age = String(c.publishedRelative ?? c.publishedTimeText ?? c.published ?? "recent").slice(0, 20);
      const author = String(c.author ?? c.authorName ?? "");
      return { text, likesNum, age, author, idx };
    })
    .filter((c) => c.text.length >= 16);

  // Deduplicate by lowercase prefix
  const seen = new Set<string>();
  const unique = normalized.filter((c) => {
    const k = c.text.toLowerCase().slice(0, 40);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const clean = unique.filter((c) => !isGiveaway(c.text, title, artist));
  const pool = clean.length >= 5 ? clean : unique;

  // Sort by likes descending, pick top 12 candidates, then arrange 5 from cryptic -> clearest
  const top = [...pool].sort((a, b) => b.likesNum - a.likesNum).slice(0, 15);

  // Score "obviousness": longer + mentions era/mood/scene words => later clue
  const scored = top.map((c) => {
    let ob = Math.min(c.text.length / 40, 4);
    if (/20\d\d|19\d\d|high school|middle school|radio|guitar|piano|chorus|beat|drop|anime|movie|club|wedding|gym/i.test(c.text)) {
      ob += 2.5;
    }
    return { ...c, ob };
  });

  scored.sort((a, b) => a.ob - b.ob);

  const picked: CommentClue[] = [];
  if (scored.length >= 5) {
    const indices = [
      0,
      Math.floor(scored.length * 0.25),
      Math.floor(scored.length * 0.5),
      Math.floor(scored.length * 0.75),
      scored.length - 1,
    ];
    for (let i = 0; i < 5; i++) {
      const item = scored[indices[i]];
      picked.push({
        text: item.text,
        likes: formatCompact(item.likesNum),
        age: item.age,
        handle: anonymizeHandle(i, item.author),
      });
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const item = scored[i] ?? {
        text: "Everyone knows this track the second the intro hits.",
        likesNum: 420 * (i + 1),
        age: "1 year ago",
        author: `u${i}`,
      };
      picked.push({
        text: item.text,
        likes: formatCompact(item.likesNum),
        age: item.age,
        handle: anonymizeHandle(i, item.author),
      });
    }
  }

  return picked as [CommentClue, CommentClue, CommentClue, CommentClue, CommentClue];
}

async function runMindcaseEndpoint(
  endpoint: string,
  params: Record<string, unknown>,
  apiKey: string
): Promise<Array<Record<string, unknown>>> {
  const res = await fetch(`${MINDCASE_BASE}/${endpoint}/run?wait=true`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ params }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Mindcase ${endpoint} HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    status?: string;
    job_id?: string;
    data?: Array<Record<string, unknown>>;
  };

  if (Array.isArray(json.data)) {
    return json.data;
  }

  // Poll briefly if still running
  if (json.job_id) {
    for (let attempt = 0; attempt < 15; attempt++) {
      await new Promise((r) => setTimeout(r, 2000));
      const poll = await fetch(`https://api.mindcase.co/v1/jobs/${json.job_id}/results`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        cache: "no-store",
      });
      if (poll.ok) {
        const pj = (await poll.json()) as { status?: string; data?: Array<Record<string, unknown>> };
        if (Array.isArray(pj.data) && pj.data.length > 0) return pj.data;
        if (pj.status === "failed") throw new Error("Mindcase job failed");
      }
    }
  }

  return [];
}

export async function fetchLiveSongFromMindcase(youtubeUrlOrId: string): Promise<{
  song: SongEntry;
  cached: boolean;
}> {
  const videoId = extractYouTubeId(youtubeUrlOrId);
  if (!videoId) {
    throw new Error("Invalid YouTube URL. Paste a standard youtube.com/watch?v=... or youtu.be/... link.");
  }

  const existing = customSongCache.get(videoId);
  if (existing) {
    return { song: existing, cached: true };
  }

  const apiKey = process.env.MINDCASE_API_KEY;
  if (!apiKey) {
    throw new Error("MINDCASE_API_KEY_MISSING");
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const [videoRows, commentRows] = await Promise.all([
    runMindcaseEndpoint("youtube/videos", { urls: [canonicalUrl] }, apiKey),
    runMindcaseEndpoint("youtube/comments", { videoUrl: canonicalUrl, maxResults: 100 }, apiKey),
  ]);

  const v = videoRows[0] ?? {};
  const rawTitle = String(v.title ?? "Mystery Track");
  const channel = String(v.channel ?? v.channelName ?? v.author ?? "");
  const { title, artist } = parseTitleAndArtist(rawTitle, channel);
  const viewsLabel = `${formatCompact((v.views ?? v.viewCount) as number | string | undefined)} views`;
  const yearMatch = String(v.published ?? v.date ?? v.publishDate ?? v.publishedAt ?? "").match(/(19|20)\d\d/);
  const year = yearMatch ? Number(yearMatch[0]) : 2020;

  if (commentRows.length === 0) {
    throw new Error("No public comments found on this YouTube video.");
  }

  const clues = selectFiveProgressiveClues(commentRows, title, artist);
  const entry: SongEntry = {
    id: `custom-${videoId}`,
    youtubeId: videoId,
    title,
    artist,
    aliases: [title.toLowerCase(), `${artist} ${title}`.toLowerCase()],
    year,
    pack: "daily",
    viewsLabel,
    source: "mindcase-live",
    clues,
  };

  customSongCache.set(videoId, entry);
  return { song: entry, cached: false };
}
