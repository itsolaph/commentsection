"use client";

import { FormEvent, KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getAllSearchableSongs, getSongsByPack, PACKS } from "@/data/packs";
import {
  buildShareText,
  checkGuess,
  decodeChallengeParam,
  encodeChallengeParam,
} from "@/lib/game";
import type { ChallengeComparison, PackId, RoundOutcome, SongEntry } from "@/lib/types";
import { MindcaseBadge, trackFinish, trackStart } from "./MindcaseBadge";

type ViewMode = "play" | "packs" | "custom";

export function CommentSectionGame() {
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<ViewMode>("play");
  const [packId, setPackId] = useState<PackId>("daily");
  const [songs, setSongs] = useState<SongEntry[]>(() => getSongsByPack("daily"));
  const [roundIdx, setRoundIdx] = useState(0);
  const [cluesShown, setCluesShown] = useState(1);
  const [guessInput, setGuessInput] = useState("");
  const [wrongGuesses, setWrongGuesses] = useState<string[]>([]);
  const [roundDone, setRoundDone] = useState<null | { won: boolean }>(null);
  const [outcomes, setOutcomes] = useState<RoundOutcome[]>([]);
  const [gameOver, setGameOver] = useState(false);

  // Autocomplete
  const [showSuggest, setShowSuggest] = useState(false);
  const [hlIdx, setHlIdx] = useState(0);

  // Challenge comparison (?ch=...)
  const [challenger, setChallenger] = useState<ChallengeComparison | null>(null);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);

  // Custom YouTube URL state
  const [customUrl, setCustomUrl] = useState("");
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [isCustomRun, setIsCustomRun] = useState(false);

  // Native <dialog> for rules
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const searchableSongs = useMemo(() => getAllSearchableSongs(), []);

  // Hydrate from URL params (?ch=..., ?pack=..., ?v=...)
  useEffect(() => {
    const ch = searchParams.get("ch");
    const p = searchParams.get("pack") as PackId | null;
    const v = searchParams.get("v");

    if (v) {
      setMode("play");
      setCustomLoading(true);
      fetch(`/api/custom?v=${encodeURIComponent(v)}`)
        .then((r) => r.json())
        .then((j) => {
          if (j.song) {
            startCustomSong(j.song as SongEntry);
          } else {
            setCustomError(j.error || "Could not load custom YouTube challenge.");
            setMode("custom");
          }
        })
        .catch(() => {
          setCustomError("Network error loading custom challenge.");
          setMode("custom");
        })
        .finally(() => setCustomLoading(false));
      return;
    }

    if (ch) {
      const decoded = decodeChallengeParam(ch);
      if (decoded) {
        setChallenger(decoded.comparison);
        loadPack(decoded.pack, true);
        return;
      }
    }

    if (p && PACKS.some((pk) => pk.id === p)) {
      loadPack(p, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  function loadPack(nextPack: PackId, keepChallenger = false) {
    setPackId(nextPack);
    setSongs(getSongsByPack(nextPack));
    setRoundIdx(0);
    setCluesShown(1);
    setGuessInput("");
    setWrongGuesses([]);
    setRoundDone(null);
    setOutcomes([]);
    setGameOver(false);
    setIsCustomRun(false);
    setMode("play");
    setCopiedMsg(null);
    if (!keepChallenger) setChallenger(null);
  }

  function startCustomSong(song: SongEntry) {
    setSongs([song]);
    setRoundIdx(0);
    setCluesShown(1);
    setGuessInput("");
    setWrongGuesses([]);
    setRoundDone(null);
    setOutcomes([]);
    setGameOver(false);
    setIsCustomRun(true);
    setChallenger(null);
    setMode("play");
    setCopiedMsg(null);
  }

  const currentSong = songs[roundIdx] ?? songs[0];
  const currentPackMeta = PACKS.find((p) => p.id === packId) ?? PACKS[0];

  const suggestions = useMemo(() => {
    const q = guessInput.trim().toLowerCase();
    if (q.length < 2 || isCustomRun) return [];
    return searchableSongs
      .filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.artist.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [guessInput, searchableSongs, isCustomRun]);

  function finishRound(won: boolean, finalGuesses: string[], usedClues: number) {
    trackFinish();
    setRoundDone({ won });
    setShowSuggest(false);
    setOutcomes((prev) => [
      ...prev,
      {
        songId: currentSong.id,
        title: currentSong.title,
        artist: currentSong.artist,
        solved: won,
        cluesUsed: won ? usedClues : 6,
        guesses: finalGuesses,
      },
    ]);
  }

  function submitGuessValue(raw: string) {
    if (roundDone || !currentSong) return;
    const cleaned = raw.trim();
    if (!cleaned) return;
    trackStart();

    if (checkGuess(cleaned, currentSong)) {
      finishRound(true, [...wrongGuesses, cleaned], cluesShown);
      setGuessInput("");
      return;
    }

    const nextWrong = [...wrongGuesses, cleaned];
    setWrongGuesses(nextWrong);
    setGuessInput("");
    setShowSuggest(false);

    if (cluesShown >= 5) {
      finishRound(false, nextWrong, 5);
    } else {
      setCluesShown((c) => Math.min(5, c + 1));
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    if (showSuggest && suggestions[hlIdx]) {
      submitGuessValue(`${suggestions[hlIdx].title} — ${suggestions[hlIdx].artist}`);
      return;
    }
    submitGuessValue(guessInput);
  }

  function handleSkipClue() {
    if (roundDone || !currentSong) return;
    trackStart();
    const nextWrong = [...wrongGuesses, "SKIPPED"];
    setWrongGuesses(nextWrong);
    setGuessInput("");
    setShowSuggest(false);

    if (cluesShown >= 5) {
      finishRound(false, nextWrong, 5);
    } else {
      setCluesShown((c) => Math.min(5, c + 1));
    }
  }

  function handleNextRound() {
    if (roundIdx + 1 >= songs.length) {
      setGameOver(true);
      return;
    }
    setRoundIdx((r) => r + 1);
    setCluesShown(1);
    setGuessInput("");
    setWrongGuesses([]);
    setRoundDone(null);
    setShowSuggest(false);
    setTimeout(() => inputRef.current?.focus(), 40);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!showSuggest || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHlIdx((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHlIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Escape") {
      setShowSuggest(false);
    }
  }

  async function handleCustomSubmit(e: FormEvent) {
    e.preventDefault();
    setCustomError(null);
    if (!customUrl.trim()) {
      setCustomError("Paste a YouTube music video URL first.");
      return;
    }
    setCustomLoading(true);
    trackStart();
    try {
      const res = await fetch("/api/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: customUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCustomError(data.error || "Could not load comments for that video.");
        return;
      }
      startCustomSong(data.song as SongEntry);
    } catch {
      setCustomError("Could not reach the server. Try again.");
    } finally {
      setCustomLoading(false);
    }
  }

  function getChallengeUrl(): string {
    if (typeof window === "undefined") return "";
    const origin = window.location.origin;
    if (isCustomRun && currentSong) {
      return `${origin}/?v=${encodeURIComponent(currentSong.youtubeId)}`;
    }
    const token = encodeChallengeParam(packId, outcomes);
    return `${origin}/?ch=${encodeURIComponent(token)}`;
  }

  async function copyShare(kind: "grid" | "link") {
    const url = getChallengeUrl();
    const label = isCustomRun ? "Custom Track" : currentPackMeta.label;
    const text = kind === "link" ? url : buildShareText(label, outcomes, url);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsg(kind === "link" ? "Challenge link copied!" : "Score card copied — paste in chat!");
      setTimeout(() => setCopiedMsg(null), 2600);
    } catch {
      setCopiedMsg("Copy failed — select and copy from the address bar.");
    }
  }

  function openRules() {
    const d = dialogRef.current;
    if (!d) return;
    d.showModal();
    d.scrollTop = 0;
  }

  const solvedCount = outcomes.filter((o) => o.solved).length;
  const nextPackObj = PACKS[(PACKS.findIndex((p) => p.id === packId) + 1) % PACKS.length];

  return (
    <>
      <header className="masthead">
        <div className="topbar">
          <nav className="nav-pills" aria-label="Game modes">
            <button
              type="button"
              className="pill-btn"
              data-active={mode === "play" && !isCustomRun}
              onClick={() => (mode !== "play" ? setMode("play") : loadPack("daily"))}
            >
              Daily
            </button>
            <button
              type="button"
              className="pill-btn"
              data-active={mode === "packs"}
              onClick={() => setMode("packs")}
            >
              Packs
            </button>
            <button
              type="button"
              className="pill-btn"
              data-active={mode === "custom" || isCustomRun}
              onClick={() => setMode("custom")}
            >
              Custom URL
            </button>
          </nav>

          <div className="ticker-wrap" aria-hidden="true">
            <div className="ticker-text">
              REAL YOUTUBE COMMENTS · PLAY ON MUTE · 5 CLUES PER SONG · ZERO AUDIO NEEDED
            </div>
          </div>

          <div className="nav-pills">
            <button type="button" className="pill-btn" onClick={openRules}>
              Rules
            </button>
          </div>
        </div>

        <div className="masthead-title-wrap">
          <h1 className="masthead-title">COMMENTSECTION</h1>
        </div>
      </header>

      <main className="stage-shell">
        {challenger && mode === "play" && (
          <div className="challenger-banner">
            <span>
              FRIEND CHALLENGE · THEY SCORED {challenger.challengerScore}/{challenger.challengerTotal}{" "}
              {challenger.challengerGrid}
            </span>
            <span>BEAT THEM ON THE EXACT SAME 5 SONGS</span>
          </div>
        )}

        {mode === "packs" ? (
          <section className="pack-list" aria-label="Song packs">
            {PACKS.map((pk) => (
              <button
                key={pk.id}
                type="button"
                className="pack-row"
                onClick={() => loadPack(pk.id)}
              >
                <span className="pack-tag">{pk.tag}</span>
                <span>
                  <span className="pack-name">{pk.label}</span>
                  <span className="pack-sub">{pk.subtitle}</span>
                </span>
                <span className="btn-secondary" style={{ display: "inline-flex", alignItems: "center", height: 42 }}>
                  PLAY →
                </span>
              </button>
            ))}
            <div style={{ marginTop: 24 }}>
              <MindcaseBadge />
            </div>
          </section>
        ) : mode === "custom" ? (
          <section className="custom-panel" aria-label="Create custom YouTube challenge">
            <p className="rail-kicker">LIVE MINDCASE YOUTUBE SCRAPER</p>
            <h2 className="rail-pack-title" style={{ marginBottom: 10 }}>
              Turn Any YouTube Song Into a Mute Challenge
            </h2>
            <p className="rail-desc" style={{ maxWidth: 640 }}>
              Paste any public YouTube music video link. We pull its real top comments live via Mindcase API, strip
              title &amp; artist spoilers, and build a 5-clue puzzle link you can send straight to friends.
            </p>
            <form onSubmit={handleCustomSubmit} className="guess-form" style={{ maxWidth: 720 }}>
              <input
                type="url"
                className="guess-input"
                placeholder="https://www.youtube.com/watch?v=..."
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                required
              />
              <button
                type="submit"
                className="btn-primary"
                aria-busy={customLoading}
                disabled={customLoading}
              >
                {customLoading ? "PULLING COMMENTS..." : "BUILD PUZZLE →"}
              </button>
            </form>
            {customError && <div className="custom-error">{customError}</div>}
            <div style={{ marginTop: 28 }}>
              <MindcaseBadge />
            </div>
          </section>
        ) : gameOver ? (
          <section className="score-card" aria-label="Final score card">
            <div className="score-header">
              <div>
                <p className="rail-kicker" style={{ color: "#9b978f" }}>
                  {isCustomRun ? "CUSTOM YOUTUBE CHALLENGE" : `${currentPackMeta.label} · COMPLETED ON MUTE`}
                </p>
                <p className="score-big">
                  {solvedCount}/{outcomes.length}
                </p>
                <p className="score-verdict">
                  {challenger
                    ? solvedCount > challenger.challengerScore
                      ? `You beat your friend (${solvedCount} vs ${challenger.challengerScore}). Send the receipt back.`
                      : solvedCount === challenger.challengerScore
                      ? `Dead tie (${solvedCount} vs ${challenger.challengerScore}). Rematch on another pack.`
                      : `Your friend still leads (${challenger.challengerScore} vs ${solvedCount}). Run another pack.`
                    : solvedCount === outcomes.length
                    ? "Chronically online. You don't even need speakers."
                    : solvedCount >= 3
                    ? "Solid comment-section radar. Challenge a friend to beat it."
                    : "Tough crowd. See if your friends do any better."}
                </p>
              </div>
            </div>

            <ul className="score-rows">
              {outcomes.map((o, idx) => (
                <li key={`${o.songId}-${idx}`} className="score-row">
                  <div>
                    <span className="score-row-title">{o.title}</span>{" "}
                    <span className="score-row-artist">— {o.artist}</span>
                  </div>
                  <span className="score-pips">
                    {o.solved ? `CLUE ${o.cluesUsed}/5 🟩` : "MISSED 🟥"}
                  </span>
                </li>
              ))}
            </ul>

            <div className="reveal-actions">
              <button type="button" className="btn-light" onClick={() => copyShare("grid")}>
                COPY SCORE + CHALLENGE LINK
              </button>
              <a
                href={`https://x.com/intent/post?text=${encodeURIComponent(
                  buildShareText(
                    isCustomRun ? "Custom Track" : currentPackMeta.label,
                    outcomes,
                    getChallengeUrl()
                  )
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-outline-light"
              >
                SHARE ON X ↗
              </a>
              <button type="button" className="btn-outline-light" onClick={() => copyShare("link")}>
                COPY LINK ONLY
              </button>
              <button
                type="button"
                className="btn-outline-light"
                onClick={() => loadPack(nextPackObj.id)}
              >
                PLAY {nextPackObj.label} →
              </button>
            </div>
            {copiedMsg && (
              <p style={{ marginTop: 14, marginBottom: 0, fontFamily: "var(--font-mono)", fontSize: 12, color: "#9ae6b4" }}>
                {copiedMsg}
              </p>
            )}
            <div style={{ marginTop: 22 }}>
              <MindcaseBadge />
            </div>
          </section>
        ) : (
          <div className="stage-grid">
            <aside className="editorial-rail">
              <div>
                <p className="rail-kicker">
                  {isCustomRun ? "LIVE CUSTOM TRACK" : currentPackMeta.tag}
                </p>
                <h2 className="rail-pack-title">
                  {isCustomRun ? "Mystery URL" : currentPackMeta.label}
                </h2>
                <p className="rail-desc">
                  Name the song from its real YouTube comments. Every wrong guess or skip unlocks a clearer comment.
                </p>
              </div>

              <div className="rail-meter-block">
                <div className="rail-row">
                  <span className="rail-label">SONG</span>
                  <span className="rail-big-num">
                    {String(roundIdx + 1).padStart(2, "0")}/{String(songs.length).padStart(2, "0")}
                  </span>
                </div>

                <div className="clue-steps" aria-label="Clue progress">
                  {[1, 2, 3, 4, 5].map((n) => {
                    let state = "locked";
                    if (roundDone?.won && n === cluesShown) state = "solved";
                    else if (roundDone && !roundDone.won) state = "missed";
                    else if (n < cluesShown) state = "missed";
                    else if (n === cluesShown) state = "active";
                    return (
                      <div key={n} className="clue-step" data-state={state}>
                        0{n}
                      </div>
                    );
                  })}
                </div>

                <div className="round-dots" aria-label="Round history">
                  {songs.map((s, idx) => {
                    const out = outcomes[idx];
                    const state = out
                      ? out.solved
                        ? "won"
                        : "lost"
                      : idx === roundIdx
                      ? "current"
                      : "pending";
                    return <div key={s.id} className="round-pip" data-state={state} />;
                  })}
                </div>
              </div>

              <div className="mute-tag">
                <span className="mute-indicator" aria-hidden="true" />
                <span>MUTE-FRIENDLY · ZERO AUDIO</span>
              </div>

              <MindcaseBadge />
            </aside>

            <section className="clue-stage" aria-label="YouTube comments clues">
              <div className="stage-header">
                <h3 className="stage-heading">
                  CLUE {cluesShown} OF 5 · {currentSong.viewsLabel}
                </h3>
                <span className="stage-meta">
                  {currentSong.source === "mindcase-live" ? "LIVE MINDCASE PULL" : "MINDCASE SNAPSHOT"}
                </span>
              </div>

              <ol className="clue-list">
                {currentSong.clues.slice(0, cluesShown).map((clue, idx) => (
                  <li key={`${currentSong.id}-c-${idx}`} className="clue-item">
                    <div className="clue-meta-row">
                      <span className="clue-num-tag">CLUE 0{idx + 1}</span>
                      <span>{clue.handle}</span>
                      <span className="clue-likes">▲ {clue.likes}</span>
                      <span>{clue.age}</span>
                    </div>
                    <p className="clue-quote">&ldquo;{clue.text}&rdquo;</p>
                  </li>
                ))}
              </ol>

              {!roundDone && cluesShown < 5 && (
                <div className="locked-teaser">
                  <span>CLUE 0{cluesShown + 1} LOCKED</span>
                  <span>GUESS OR SKIP TO REVEAL</span>
                </div>
              )}

              {!roundDone ? (
                <div className="action-dock">
                  <form onSubmit={handleFormSubmit} className="guess-form" autoComplete="off">
                    <input
                      ref={inputRef}
                      type="text"
                      className="guess-input"
                      placeholder="Type the song title or artist..."
                      value={guessInput}
                      onChange={(e) => {
                        setGuessInput(e.target.value);
                        setShowSuggest(true);
                        setHlIdx(0);
                      }}
                      onFocus={() => setShowSuggest(true)}
                      onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
                      onKeyDown={handleKeyDown}
                      aria-label="Guess the song"
                    />
                    <button type="submit" className="btn-primary">
                      GUESS →
                    </button>
                    <button type="button" className="btn-secondary" onClick={handleSkipClue}>
                      {cluesShown < 5 ? "SKIP (+CLUE)" : "GIVE UP"}
                    </button>
                  </form>

                  {showSuggest && suggestions.length > 0 && (
                    <ul className="suggestions-list" role="listbox">
                      {suggestions.map((s, idx) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            className="suggestion-btn"
                            data-highlighted={idx === hlIdx}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              submitGuessValue(`${s.title} — ${s.artist}`);
                            }}
                          >
                            <span className="suggestion-title">{s.title}</span>
                            <span className="suggestion-artist">
                              {s.artist} ({s.year})
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {wrongGuesses.length > 0 && (
                    <div className="wrong-guesses" aria-label="Previous guesses">
                      {wrongGuesses.map((g, i) => (
                        <span key={`${g}-${i}`} className="wrong-chip">
                          {g}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="reveal-band">
                  <span className="reveal-status" data-won={roundDone.won}>
                    {roundDone.won ? `NAILED IN ${cluesShown} CLUE${cluesShown > 1 ? "S" : ""}` : "OUT OF CLUES"}
                  </span>
                  <h4 className="reveal-song">{currentSong.title}</h4>
                  <p className="reveal-sub">
                    {currentSong.artist} · {currentSong.year} · {currentSong.viewsLabel}
                  </p>
                  <div className="reveal-actions">
                    <button type="button" className="btn-light" onClick={handleNextRound}>
                      {roundIdx + 1 >= songs.length ? "SEE FINAL SCORE CARD →" : "NEXT SONG →"}
                    </button>
                    <a
                      href={`https://www.youtube.com/watch?v=${currentSong.youtubeId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-outline-light"
                    >
                      WATCH ON YOUTUBE ↗
                    </a>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <dialog ref={dialogRef} className="rules-dialog" autoFocus>
        <div className="dialog-head">
          <h2 className="dialog-title">How to Play</h2>
          <button
            type="button"
            className="btn-secondary"
            style={{ height: 34, paddingLeft: 12, paddingRight: 12 }}
            onClick={() => dialogRef.current?.close()}
          >
            CLOSE
          </button>
        </div>
        <ol className="rules-list">
          <li>Read Clue 01 — a real YouTube comment from a mystery song. No audio required.</li>
          <li>Type the song title (or artist + title). Wrong guesses or skips unlock up to 5 progressive clues.</li>
          <li>Finish all 5 tracks to get your spoiler-free score card and a link so friends play the exact same 5 songs.</li>
          <li>Use <strong>Custom URL</strong> to paste any YouTube music video and pull live comments via Mindcase API.</li>
        </ol>
      </dialog>
    </>
  );
}
