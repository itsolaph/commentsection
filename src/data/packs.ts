import type { CommentClue, PackId, PackMeta, SongEntry } from "@/lib/types";
import seed from "./seed.json";

/**
 * Song metadata only. Every clue, like count, comment age and view count comes from
 * src/data/seed.json, a snapshot of real YouTube comments pulled through the Mindcase
 * youtube/videos + youtube/comments APIs (Dec 26, 2026). Clue text is verbatim;
 * commenter handles are anonymized.
 */

export const PACKS: PackMeta[] = [
  { id: "daily", label: "Daily #001", subtitle: "Five iconic tracks. Zero audio.", tag: "TODAY" },
  { id: "2000s", label: "2000s Anthems", subtitle: "MP3 players, ringtones, and school bus windows.", tag: "5 SONGS" },
  { id: "pop", label: "Global Pop", subtitle: "Billion-view earworms everyone denies knowing.", tag: "5 SONGS" },
  { id: "kpop", label: "K-Pop & Viral", subtitle: "Choreography, fandom chaos, and instant hooks.", tag: "5 SONGS" },
  { id: "rock", label: "Rock & Classics", subtitle: "Air-guitar riffs and stadium singalongs.", tag: "5 SONGS" },
];

type Meta = { id: string; pack: PackId; title: string; artist: string; year: number; aliases: string[] };

const META: Meta[] = [
  { id: "d-01", pack: "daily", title: "Never Gonna Give You Up", artist: "Rick Astley", year: 1987, aliases: ["rickroll", "rick roll"] },
  { id: "d-02", pack: "daily", title: "Bohemian Rhapsody", artist: "Queen", year: 1975, aliases: [] },
  { id: "d-03", pack: "daily", title: "Somebody That I Used to Know", artist: "Gotye", year: 2011, aliases: ["somebody that i used to know"] },
  { id: "d-04", pack: "daily", title: "Gangnam Style", artist: "PSY", year: 2012, aliases: [] },
  { id: "d-05", pack: "daily", title: "Despacito", artist: "Luis Fonsi", year: 2017, aliases: [] },
  { id: "00s-01", pack: "2000s", title: "Mr. Brightside", artist: "The Killers", year: 2004, aliases: ["mr brightside", "mister brightside"] },
  { id: "00s-02", pack: "2000s", title: "In the End", artist: "Linkin Park", year: 2000, aliases: [] },
  { id: "00s-03", pack: "2000s", title: "Hey Ya!", artist: "OutKast", year: 2003, aliases: ["hey ya"] },
  { id: "00s-04", pack: "2000s", title: "Umbrella", artist: "Rihanna", year: 2007, aliases: [] },
  { id: "00s-05", pack: "2000s", title: "Love the Way You Lie", artist: "Eminem", year: 2010, aliases: [] },
  { id: "pop-01", pack: "pop", title: "Blinding Lights", artist: "The Weeknd", year: 2019, aliases: [] },
  { id: "pop-02", pack: "pop", title: "Uptown Funk", artist: "Mark Ronson ft. Bruno Mars", year: 2014, aliases: [] },
  { id: "pop-03", pack: "pop", title: "Blank Space", artist: "Taylor Swift", year: 2014, aliases: [] },
  { id: "pop-04", pack: "pop", title: "Shape of You", artist: "Ed Sheeran", year: 2017, aliases: [] },
  { id: "pop-05", pack: "pop", title: "Rolling in the Deep", artist: "Adele", year: 2010, aliases: [] },
  { id: "kp-01", pack: "kpop", title: "Dynamite", artist: "BTS", year: 2020, aliases: [] },
  { id: "kp-02", pack: "kpop", title: "How You Like That", artist: "BLACKPINK", year: 2020, aliases: [] },
  { id: "kp-03", pack: "kpop", title: "APT.", artist: "ROSÉ & Bruno Mars", year: 2024, aliases: ["apt", "apateu"] },
  { id: "kp-04", pack: "kpop", title: "Super Shy", artist: "NewJeans", year: 2023, aliases: [] },
  { id: "kp-05", pack: "kpop", title: "Cupid", artist: "FIFTY FIFTY", year: 2023, aliases: [] },
  { id: "rk-01", pack: "rock", title: "Smells Like Teen Spirit", artist: "Nirvana", year: 1991, aliases: [] },
  { id: "rk-02", pack: "rock", title: "Take On Me", artist: "a-ha", year: 1985, aliases: [] },
  { id: "rk-03", pack: "rock", title: "Sweet Child O' Mine", artist: "Guns N' Roses", year: 1987, aliases: ["sweet child of mine", "sweet child o mine"] },
  { id: "rk-04", pack: "rock", title: "Another Brick in the Wall, Pt. 2", artist: "Pink Floyd", year: 1979, aliases: ["another brick in the wall"] },
  { id: "rk-05", pack: "rock", title: "Numb", artist: "Linkin Park", year: 2003, aliases: [] },
];

type SeedRow = { youtubeId: string; viewsLabel: string; clues: CommentClue[] };
const SEED = seed as Record<string, SeedRow>;

export const SONGS: SongEntry[] = META.map((m) => {
  const s = SEED[m.id];
  return {
    id: m.id,
    youtubeId: s.youtubeId,
    title: m.title,
    artist: m.artist,
    aliases: [m.title.toLowerCase(), ...m.aliases],
    year: m.year,
    pack: m.pack,
    viewsLabel: s.viewsLabel,
    source: "mindcase-seed",
    clues: s.clues as SongEntry["clues"],
  };
});

export function getSongsByPack(pack: PackId): SongEntry[] {
  return SONGS.filter((s) => s.pack === pack);
}

export function getAllSearchableSongs(): Array<{ id: string; title: string; artist: string; year: number }> {
  return SONGS.map((s) => ({ id: s.id, title: s.title, artist: s.artist, year: s.year }));
}
