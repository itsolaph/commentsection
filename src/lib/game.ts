import type { ChallengeComparison, PackId, RoundOutcome, SongEntry } from "./types";

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(the|a|an|pt|part|feat|ft|official|video|music)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function checkGuess(guess: string, song: SongEntry): boolean {
  const g = normalize(guess);
  if (g.length < 2) return false;

  const targets = [
    normalize(song.title),
    normalize(`${song.title} ${song.artist}`),
    normalize(`${song.artist} ${song.title}`),
    ...song.aliases.map(normalize),
  ].filter(Boolean);

  for (const t of targets) {
    if (g === t) return true;
    // Allow close substring match if user typed the full title cleanly
    if (t.length >= 4 && (g.includes(t) || (g.length >= 5 && t.includes(g) && g.length >= t.length * 0.72))) {
      return true;
    }
  }

  // Token overlap fallback for multi-word titles
  const titleWords = normalize(song.title).split(" ").filter((w) => w.length >= 3);
  if (titleWords.length >= 2) {
    const gWords = new Set(g.split(" "));
    const hits = titleWords.filter((w) => gWords.has(w)).length;
    if (hits === titleWords.length) return true;
  }

  return false;
}

export function buildEmojiGrid(outcomes: RoundOutcome[]): string {
  return outcomes
    .map((o) => {
      if (!o.solved) return "🟥";
      if (o.cluesUsed === 1) return "🟩";
      if (o.cluesUsed <= 3) return "🟨";
      return "🟧";
    })
    .join("");
}

export function buildDetailedGridLines(outcomes: RoundOutcome[]): string[] {
  return outcomes.map((o, idx) => {
    const boxes = Array.from({ length: 5 }, (_, i) => {
      if (!o.solved) return "⬛";
      if (i + 1 < o.cluesUsed) return "⬜";
      if (i + 1 === o.cluesUsed) return "🟩";
      return "·";
    }).join("");
    return `${String(idx + 1).padStart(2, "0")} ${boxes}`;
  });
}

export function encodeChallengeParam(pack: PackId, outcomes: RoundOutcome[]): string {
  const score = outcomes.filter((o) => o.solved).length;
  const grid = buildEmojiGrid(outcomes);
  const raw = JSON.stringify({ p: pack, s: score, t: outcomes.length, g: grid });
  if (typeof window !== "undefined") {
    return btoa(unescape(encodeURIComponent(raw))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  return Buffer.from(raw, "utf-8").toString("base64url");
}

export function decodeChallengeParam(token: string): { pack: PackId; comparison: ChallengeComparison } | null {
  try {
    const padded = token.replace(/-/g, "+").replace(/_/g, "/");
    const json =
      typeof window !== "undefined"
        ? decodeURIComponent(escape(atob(padded)))
        : Buffer.from(padded, "base64").toString("utf-8");
    const parsed = JSON.parse(json) as { p?: PackId; s?: number; t?: number; g?: string };
    if (!parsed.p || typeof parsed.s !== "number" || typeof parsed.t !== "number") return null;
    return {
      pack: parsed.p,
      comparison: {
        challengerScore: parsed.s,
        challengerTotal: parsed.t,
        challengerGrid: parsed.g || "",
      },
    };
  } catch {
    return null;
  }
}

export function buildShareText(packLabel: string, outcomes: RoundOutcome[], challengeUrl: string): string {
  const solved = outcomes.filter((o) => o.solved).length;
  const lines = buildDetailedGridLines(outcomes).join("\n");
  return [
    `COMMENTSECTION · ${packLabel}`,
    `Score: ${solved}/${outcomes.length} (played on mute)`,
    lines,
    `Beat my score on the exact same songs:`,
    challengeUrl,
  ].join("\n");
}
