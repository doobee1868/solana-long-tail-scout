// Client-side watchlist storage. No account, no database: the list lives in
// this browser's localStorage, including a baseline snapshot captured when
// each token was added so the watchlist can report what changed since.

import type { BaselineSnapshot } from "./summary";

export interface WatchItem {
  address: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
  addedAt: string;
  baseline: BaselineSnapshot | null;
}

const KEY = "scout-watchlist-v1";
export const WATCHLIST_EVENT = "scout-watchlist-changed";
export const MAX_WATCHLIST = 25;

export function loadWatchlist(): WatchItem[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WatchItem[];
    return Array.isArray(parsed) ? parsed.filter((i) => i && typeof i.address === "string") : [];
  } catch {
    return [];
  }
}

function save(items: WatchItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    // Storage full/blocked: the in-memory UI still updates via the event.
  }
  window.dispatchEvent(new Event(WATCHLIST_EVENT));
}

export function isWatched(address: string): boolean {
  return loadWatchlist().some((i) => i.address === address);
}

/** Returns false when the list is already at MAX_WATCHLIST. */
export function addToWatchlist(item: WatchItem): boolean {
  const items = loadWatchlist();
  if (items.some((i) => i.address === item.address)) return true;
  if (items.length >= MAX_WATCHLIST) return false;
  save([item, ...items]);
  return true;
}

export function removeFromWatchlist(address: string) {
  save(loadWatchlist().filter((i) => i.address !== address));
}
