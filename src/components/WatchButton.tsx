"use client";

// ☆ Watch / ★ Watching toggle. Adding captures a baseline snapshot from
// /api/watchlist (best effort) so the watchlist page can report changes
// since the token was added.

import { useEffect, useState } from "react";
import {
  addToWatchlist,
  isWatched,
  removeFromWatchlist,
  WATCHLIST_EVENT,
  MAX_WATCHLIST,
} from "@/lib/watchlist";
import { snapshotOf, type TokenSummary } from "@/lib/summary";

export default function WatchButton({
  address,
  symbol,
  name,
  imageUrl,
}: {
  address: string;
  symbol: string;
  name: string;
  imageUrl?: string | null;
}) {
  const [watched, setWatched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const sync = () => setWatched(isWatched(address));
    sync();
    window.addEventListener(WATCHLIST_EVENT, sync);
    return () => window.removeEventListener(WATCHLIST_EVENT, sync);
  }, [address]);

  if (!address) return null;

  const toggle = async () => {
    if (watched) {
      removeFromWatchlist(address);
      return;
    }
    setBusy(true);
    setFull(false);
    let baseline = null;
    try {
      const res = await fetch(`/api/watchlist?addresses=${encodeURIComponent(address)}`);
      if (res.ok) {
        const json = (await res.json()) as { items: { summary: TokenSummary | null }[] };
        const summary = json.items[0]?.summary;
        if (summary) baseline = snapshotOf(summary);
      }
    } catch {
      // Baseline is best-effort; the token can still be watched without one.
    }
    const ok = addToWatchlist({
      address,
      symbol,
      name,
      imageUrl: imageUrl ?? null,
      addedAt: new Date().toISOString(),
      baseline,
    });
    if (!ok) setFull(true);
    setBusy(false);
  };

  return (
    <span>
      <button
        type="button"
        className={`watch-btn${watched ? " on" : ""}`}
        onClick={toggle}
        disabled={busy}
        title={watched ? "Remove from watchlist" : "Add to watchlist"}
        aria-pressed={watched}
      >
        {busy ? "…" : watched ? "★ Watching" : "☆ Watch"}
      </button>
      {full && <span className="sub"> Watchlist full ({MAX_WATCHLIST} max)</span>}
    </span>
  );
}
