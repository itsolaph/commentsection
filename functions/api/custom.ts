interface Env {
  MINDCASE_API_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

const NO_CACHE_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "Cache-Control": "private, no-store, max-age=0",
};

const MINDCASE_BASE = "https://api.mindcase.co/v1/data";

function extractYouTubeId(input: string): string | null {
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

function formatCompact(n: unknown): string {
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
    .replace(/\s+/g, " ")
    .trim();
  const sep = cleaned.match(/^(.+?)\s*[-–—|:]\s*(.+)$/);
  if (sep) return { artist: sep[1].trim(), title: sep[2].trim() };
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
  const stopWords = new Set(["the", "and", "for", "you", "your", "with", "this", "that", "from", "song", "music", "official", "video", "feat"]);
  const tokens = `${title} ${artist}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w));
  for (const tok of tokens) {
    if (new RegExp(`\\b${escapeRegExp(tok)}\\b`, "i").test(lower)) return true;
  }
  return false;
}

function anonymizeHandle(idx: number, raw?: string): string {
  const seed = (raw || `u${idx}`).split("").reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9000, 1000);
  const prefixes = ["listener", "replay", "aux_cord", "nightowl", "vinylhead"];
  return `@${prefixes[idx % prefixes.length]}_${seed}`;
}

async function runMindcase(endpoint: string, params: Record<string, unknown>, apiKey: string) {
  const res = await fetch(`${MINDCASE_BASE}/${endpoint}/run?wait=true`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ params }),
  });
  if (!res.ok) throw new Error(`Mindcase ${endpoint} HTTP ${res.status}`);
  const j = (await res.json()) as { data?: Array<Record<string, unknown>> };
  return Array.isArray(j.data) ? j.data : [];
}

async function handleLookup(rawInput: string, env: Env): Promise<Response> {
  const videoId = extractYouTubeId(rawInput);
  if (!videoId) {
    return new Response(
      JSON.stringify({ error: "Invalid YouTube URL. Paste a youtube.com/watch?v=... or youtu.be/... link." }),
      { status: 400, headers: NO_CACHE_HEADERS }
    );
  }

  // Edge cache check by videoId (avoids repeat Mindcase API charges!)
  const cache = (caches as unknown as { default?: Cache }).default;
  const cacheKey = new Request(`https://commentsection.internal/cache/v1/${videoId}`);
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const data = await hit.json();
      return new Response(JSON.stringify({ song: data, cached: true }), { status: 200, headers: NO_CACHE_HEADERS });
    }
  }

  const apiKey = env.MINDCASE_API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({
        error: "Live YouTube URL lookup needs MINDCASE_API_KEY configured on the server. Play any of the 5 curated packs right now!",
        code: "KEY_MISSING",
      }),
      { status: 503, headers: NO_CACHE_HEADERS }
    );
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const [videoRows, commentRows] = await Promise.all([
    runMindcase("youtube/videos", { urls: [canonicalUrl] }, apiKey),
    runMindcase("youtube/comments", { videoUrl: canonicalUrl, maxResults: 100 }, apiKey),
  ]);

  if (commentRows.length === 0) {
    return new Response(JSON.stringify({ error: "No public comments found on this video." }), {
      status: 422,
      headers: NO_CACHE_HEADERS,
    });
  }

  const v = videoRows[0] ?? {};
  const { title, artist } = parseTitleAndArtist(String(v.title ?? "Mystery Track"), String(v.channelName ?? v.channel ?? ""));
  const viewsLabel = `${formatCompact(v.viewCount)} views`;
  const yearMatch = String(v.date ?? v.publishDate ?? "").match(/(19|20)\d\d/);
  const year = yearMatch ? Number(yearMatch[0]) : 2020;

  const seen = new Set<string>();
  const normalized = commentRows
    .map((c, idx) => ({
      text: String(c.text ?? c.comment ?? c.content ?? "").replace(/\s+/g, " ").trim(),
      likesNum: Number(c.likes ?? c.likeCount ?? 0) || 0,
      age: String(c.publishedTimeText ?? c.publishedAt ?? "recent").slice(0, 20),
      author: String(c.author ?? c.authorName ?? ""),
      idx,
    }))
    .filter((c) => {
      if (c.text.length < 16) return false;
      const k = c.text.toLowerCase().slice(0, 40);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });

  const clean = normalized.filter((c) => !isGiveaway(c.text, title, artist));
  const pool = (clean.length >= 5 ? clean : normalized)
    .sort((a, b) => b.likesNum - a.likesNum)
    .slice(0, 15)
    .map((c) => ({
      ...c,
      ob: Math.min(c.text.length / 40, 4) + (/20\d\d|19\d\d|radio|guitar|piano|chorus|beat|club|wedding|gym/i.test(c.text) ? 2.5 : 0),
    }))
    .sort((a, b) => a.ob - b.ob);

  const clues = [0, 0.25, 0.5, 0.75, 1].map((pct, i) => {
    const item = pool[Math.min(pool.length - 1, Math.floor(pct * (pool.length - 1)))] ?? pool[0];
    return {
      text: item?.text || "Everyone knows this track the second the intro hits.",
      likes: formatCompact(item?.likesNum ?? 500),
      age: item?.age || "1 year ago",
      handle: anonymizeHandle(i, item?.author),
    };
  });

  const song = {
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

  if (cache) {
    await cache.put(
      cacheKey,
      new Response(JSON.stringify(song), {
        headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=604800" },
      })
    );
  }

  return new Response(JSON.stringify({ song, cached: false }), { status: 200, headers: NO_CACHE_HEADERS });
}

export async function onRequestPost(ctx: PagesContext): Promise<Response> {
  try {
    const body = (await ctx.request.json()) as { url?: string };
    return await handleLookup(String(body?.url ?? ""), ctx.env);
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Request failed" }), {
      status: 422,
      headers: NO_CACHE_HEADERS,
    });
  }
}

export async function onRequestGet(ctx: PagesContext): Promise<Response> {
  const url = new URL(ctx.request.url);
  const v = url.searchParams.get("v") || "";
  if (!v) {
    return new Response(JSON.stringify({ error: "Missing ?v= YouTube video ID" }), {
      status: 400,
      headers: NO_CACHE_HEADERS,
    });
  }
  try {
    return await handleLookup(v, ctx.env);
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Lookup failed" }), {
      status: 422,
      headers: NO_CACHE_HEADERS,
    });
  }
}
