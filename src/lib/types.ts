export type PackId = "daily" | "2000s" | "pop" | "kpop" | "rock";

export interface CommentClue {
  text: string;
  likes: string;
  age: string;
  handle: string;
}

export interface SongEntry {
  id: string;
  youtubeId: string;
  title: string;
  artist: string;
  aliases: string[];
  year: number;
  pack: PackId;
  viewsLabel: string;
  source: "mindcase-curated" | "mindcase-live";
  clues: [CommentClue, CommentClue, CommentClue, CommentClue, CommentClue];
}

export interface PackMeta {
  id: PackId;
  label: string;
  subtitle: string;
  tag: string;
}

export interface RoundOutcome {
  songId: string;
  title: string;
  artist: string;
  solved: boolean;
  cluesUsed: number; // 1..5 if solved, 6 if failed
  guesses: string[];
}

export interface ChallengeComparison {
  challengerName?: string;
  challengerScore: number;
  challengerTotal: number;
  challengerGrid: string;
}
