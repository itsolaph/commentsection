"use client";

import Script from "next/script";

/**
 * Mindcase attribution + Break the Feed badge mount.
 * Once the official Break the Feed badge script URL is issued on Dec 26,
 * set NEXT_PUBLIC_MINDCASE_BADGE_SCRIPT in Netlify env vars and it activates
 * automatically on every main-action view.
 */
export function MindcaseBadge() {
  const badgeScriptSrc = process.env.NEXT_PUBLIC_MINDCASE_BADGE_SCRIPT;
  const badgeProjectId = process.env.NEXT_PUBLIC_MINDCASE_BADGE_ID;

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
      {badgeScriptSrc ? (
        <Script
          src={badgeScriptSrc}
          data-project-id={badgeProjectId || undefined}
          strategy="afterInteractive"
        />
      ) : null}
    </div>
  );
}
