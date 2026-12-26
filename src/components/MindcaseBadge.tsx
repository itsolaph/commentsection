"use client";

/** Mindcase attribution. The Break the Feed badge itself is loaded on every page via badge.js in layout.tsx. */
export function MindcaseBadge() {
  return (
    <div className="mindcase-slot" data-mindcase-badge="true">
      <div>
        Data &amp; live YouTube comments via{" "}
        <a
          href="https://mindcase.co/break-the-feed"
          target="_blank"
          rel="noopener noreferrer"
          className="mindcase-link"
        >
          Mindcase API ↗
        </a>
      </div>
    </div>
  );
}

type MindcaseGlobal = { start?: () => void; finish?: () => void };

let started = false;
let finished = false;

/** Call when a visitor starts the main action (first guess/skip, or builds a custom puzzle). */
export function trackStart() {
  if (started || typeof window === "undefined") return;
  started = true;
  (window as unknown as { mindcase?: MindcaseGlobal }).mindcase?.start?.();
}

/** Call when the visitor gets a result (first round revealed). */
export function trackFinish() {
  if (finished || typeof window === "undefined") return;
  trackStart();
  finished = true;
  (window as unknown as { mindcase?: MindcaseGlobal }).mindcase?.finish?.();
}
