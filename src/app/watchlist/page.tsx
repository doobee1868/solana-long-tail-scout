"use client";

// Watchlist: tokens saved in this browser (localStorage), refreshed from
// CoinGecko via /api/watchlist, each with a "why did it move" report that
// includes deltas against the baseline captured when the token was added.

import { useCallback, useEffect, useState } from "react";
import WatchButton from "@/components/WatchButton";
import { loadWatchlist, WATCHLIST_EVENT, type WatchItem } from "@/lib/watchlist";
import { explainMove, type WhyReport } from "@/lib/why";
import type { TokenSummary } from "@/lib/summary";
import { pct, price, shortAddr, usd } from "@/lib/format";

interface ApiItem {
  address: string;
  summary: TokenSummary | null;
  why: WhyReport | null;
  error: string | null;
}

export default function WatchlistPage() {
  const [items, setItems] = useState<WatchItem[]>([]);
  const [data, setData] = useState<Record<string, ApiItem>>({});
  const [live, setLive] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const refresh = useCallback(async (list: WatchItem[]) => {
    if (!list.length) {
      setData({});
      return;
    }
    setLoading(true);
    setFetchError(null);
    try {
      const addresses = list.map((i) => i.address).join(",");
      const res = await fetch(`/api/watchlist?addresses=${encodeURIComponent(addresses)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as { live: boolean; items: ApiItem[] };
      setLive(json.live);
      setData(Object.fromEntries(json.items.map((i) => [i.address, i])));
    } catch {
      setFetchError("Could not refresh watchlist data. Check your connection and retry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const sync = () => {
      const list = loadWatchlist();
      setItems(list);
      void refresh(list);
    };
    sync();
    window.addEventListener(WATCHLIST_EVENT, sync);
    return () => window.removeEventListener(WATCHLIST_EVENT, sync);
  }, [refresh]);

  return (
    <main>
      <h2>⭐ Watchlist</h2>
      <p className="sub">
        Saved in this browser only (localStorage) — no account, no database. Each refresh pulls
        fresh CoinGecko data and explains the move, including what changed since you added the
        token.
      </p>
      {live === false && (
        <p>
          <span className="badge demo">Demo data</span>{" "}
          <span className="sub">
            No COINGECKO_API_KEY configured — showing captured CoinGecko responses. Tokens outside
            the captured fixtures have no demo data and say so.
          </span>
        </p>
      )}
      {fetchError && (
        <div className="card">
          {fetchError}{" "}
          <button type="button" className="watch-btn" onClick={() => void refresh(items)}>
            Retry
          </button>
        </div>
      )}
      {!items.length ? (
        <div className="card">
          <p style={{ marginTop: 0 }}>Nothing here yet.</p>
          <p className="sub">
            Hit <strong>☆ Watch</strong> on any token on the <a href="/">home page</a>, in search
            results, or on a token brief, and it will show up here with a “why did it move” report.
          </p>
        </div>
      ) : (
        <>
          <p className="sub">
            {items.length} token{items.length === 1 ? "" : "s"}
            {loading ? " · refreshing…" : ""}{" "}
            <button
              type="button"
              className="watch-btn"
              onClick={() => void refresh(items)}
              disabled={loading}
            >
              ↻ Refresh
            </button>
          </p>
          <div style={{ display: "grid", gap: 16 }}>
            {items.map((item) => {
              const entry = data[item.address];
              const s = entry?.summary ?? null;
              // Recompute with the baseline so "since you added it" lines appear.
              const why = s ? explainMove(s, item.baseline) : entry?.why;
              const change24 = s?.change.h24 ?? null;
              return (
                <div className="card" key={item.address}>
                  <div
                    style={{
                      display: "flex",
                      gap: 12,
                      alignItems: "center",
                      flexWrap: "wrap",
                      justifyContent: "space-between",
                    }}
                  >
                    <a className="token-cell" href={`/token/${item.address}`}>
                      {(s?.imageUrl ?? item.imageUrl) ? (
                        <img src={s?.imageUrl ?? item.imageUrl ?? ""} alt="" width={32} height={32} />
                      ) : null}
                      <span>
                        <span className="sym">
                          {s?.name ?? item.name} ({s?.symbol ?? item.symbol})
                        </span>
                        <br />
                        <span className="sub src">{shortAddr(item.address)}</span>
                      </span>
                    </a>
                    <WatchButton
                      address={item.address}
                      symbol={item.symbol}
                      name={item.name}
                      imageUrl={item.imageUrl}
                    />
                  </div>

                  {entry?.error && <p className="sub">{entry.error}</p>}
                  {!entry && loading && <p className="sub">Loading…</p>}

                  {s && (
                    <>
                      <div className="grid" style={{ marginTop: 14 }}>
                        <div className="stat">
                          <div className="label">Price</div>
                          <div className="value" style={{ fontSize: 17 }}>
                            {s.priceUsd != null ? price(s.priceUsd) : "—"}
                          </div>
                          {change24 != null && (
                            <div className={change24 >= 0 ? "up" : "down"}>{pct(change24)} 24h</div>
                          )}
                        </div>
                        <div className="stat">
                          <div className="label">
                            Liquidity{s.source === "demo-fixture" ? " (main pool)" : ""}
                          </div>
                          <div className="value" style={{ fontSize: 17 }}>
                            {s.liquidityUsd != null ? usd(s.liquidityUsd) : "—"}
                          </div>
                        </div>
                        <div className="stat">
                          <div className="label">Volume 24h</div>
                          <div className="value" style={{ fontSize: 17 }}>
                            {s.volume24hUsd != null ? usd(s.volume24hUsd) : "—"}
                          </div>
                        </div>
                        <div className="stat">
                          <div className="label">Holders</div>
                          <div className="value" style={{ fontSize: 17 }}>
                            {s.holdersCount != null ? s.holdersCount.toLocaleString() : "—"}
                          </div>
                        </div>
                      </div>
                      {why && (
                        <div style={{ marginTop: 14 }}>
                          <strong>Why did it move?</strong> {why.headline}
                          <ul className="clean">
                            {why.lines.map((line, i) => (
                              <li key={i}>
                                <span>
                                  {line.text}
                                  <br />
                                  <span className="src">{line.source}</span>
                                </span>
                              </li>
                            ))}
                          </ul>
                          <p className="sub">
                            Every line is computed from the CoinGecko field named under it — no
                            invented causes. <a href={`/token/${item.address}`}>Full brief →</a>
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}
