import { NextRequest, NextResponse } from "next/server";
import { fetchLiveSongFromMindcase } from "@/lib/mindcase";

const NO_CACHE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "CDN-Cache-Control": "no-store",
  "Netlify-CDN-Cache-Control": "no-store",
};

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { url?: string };
    const url = String(body?.url ?? "").trim();
    if (!url) {
      return NextResponse.json(
        { error: "Paste a YouTube video link first." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const { song, cached } = await fetchLiveSongFromMindcase(url);
    return NextResponse.json({ song, cached }, { status: 200, headers: NO_CACHE_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch comments from Mindcase.";
    if (message === "MINDCASE_API_KEY_MISSING") {
      return NextResponse.json(
        {
          error:
            "Live YouTube URL lookup needs MINDCASE_API_KEY configured on the server. Play any of the 5 curated packs while live key provisioning completes.",
          code: "KEY_MISSING",
        },
        { status: 503, headers: NO_CACHE_HEADERS }
      );
    }
    return NextResponse.json({ error: message }, { status: 422, headers: NO_CACHE_HEADERS });
  }
}

export async function GET(req: NextRequest) {
  const v = req.nextUrl.searchParams.get("v")?.trim();
  if (!v) {
    return NextResponse.json({ error: "Missing ?v= YouTube video ID" }, { status: 400, headers: NO_CACHE_HEADERS });
  }
  try {
    const { song, cached } = await fetchLiveSongFromMindcase(v);
    return NextResponse.json({ song, cached }, { status: 200, headers: NO_CACHE_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unable to load custom song.";
    return NextResponse.json({ error: message }, { status: 422, headers: NO_CACHE_HEADERS });
  }
}
