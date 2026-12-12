// A flat, numeric summary of one token, used by the watchlist, the wallet
// page and the "why did it move" report. Every field is parsed from a named
// CoinGecko Onchain field; anything CoinGecko did not return stays null so
// the UI can say "unavailable" instead of inventing a number.

import type { Pool, TokenAttributes, TokenInfoAttributes } from "./coingecko";
import { num } from "./format";

export interface TokenSummary {
  address: string;
  name: string;
  symbol: string;
  imageUrl: string | null;
  priceUsd: number | null;
  /** Price change % from the main pool, by window. */
  change: { m5: number | null; h1: number | null; h6: number | null; h24: number | null };
  /** Total reserve across pools (token endpoint) or main-pool reserve (demo). */
  liquidityUsd: number | null;
  volume1hUsd: number | null;
  volume24hUsd: number | null;
  tx1h: { buys: number; sells: number } | null;
  tx24h: { buys: number; sells: number } | null;
  poolCreatedAt: string | null;
  poolName: string | null;
  dexId: string | null;
  /** "yes" | "no" | "unknown" from the token info endpoint; null = not fetched. */
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isHoneypot: string | null;
  top10Pct: number | null;
  holdersCount: number | null;
  gtScore: number | null;
  /** Where the numbers came from: live CoinGecko or a captured demo fixture. */
  source: "coingecko" | "demo-fixture";
}

const orNull = (v: string | number | null | undefined): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = num(v);
  return Number.isFinite(n) ? n : null;
};

function poolFields(pool: Pool | undefined) {
  const a = pool?.attributes;
  const tx = (w: string) =>
    a?.transactions?.[w]
      ? { buys: a.transactions[w].buys, sells: a.transactions[w].sells }
      : null;
  return {
    change: {
      m5: orNull(a?.price_change_percentage?.m5),
      h1: orNull(a?.price_change_percentage?.h1),
      h6: orNull(a?.price_change_percentage?.h6),
      h24: orNull(a?.price_change_percentage?.h24),
    },
    volume1hUsd: orNull(a?.volume_usd?.h1),
    tx1h: tx("h1"),
    tx24h: tx("h24"),
    poolCreatedAt: a?.pool_created_at ?? null,
    poolName: a?.name ?? null,
    dexId: pool?.relationships.dex.data.id ?? null,
  };
}

function infoFields(info: TokenInfoAttributes | null | undefined) {
  return {
    mintAuthority: info?.mint_authority ?? null,
    freezeAuthority: info?.freeze_authority ?? null,
    isHoneypot: info?.is_honeypot ?? null,
    top10Pct: orNull(info?.holders?.distribution_percentage?.top_10),
    holdersCount: info?.holders?.count ?? null,
    gtScore: orNull(info?.gt_score),
  };
}

/** Summary from the token endpoint (+ its main pool, + info when available). */
export function summarizeToken(
  token: TokenAttributes,
  mainPool: Pool | undefined,
  info: TokenInfoAttributes | null,
  source: TokenSummary["source"]
): TokenSummary {
  const pf = poolFields(mainPool);
  return {
    address: token.address,
    name: token.name,
    symbol: token.symbol,
    imageUrl: token.image_url,
    priceUsd: orNull(token.price_usd),
    change: pf.change,
    liquidityUsd: orNull(token.total_reserve_in_usd),
    volume1hUsd: pf.volume1hUsd,
    volume24hUsd: orNull(token.volume_usd?.h24) ?? orNull(mainPool?.attributes.volume_usd?.h24),
    tx1h: pf.tx1h,
    tx24h: pf.tx24h,
    poolCreatedAt: pf.poolCreatedAt,
    poolName: pf.poolName,
    dexId: pf.dexId,
    ...infoFields(info),
    source,
  };
}

/**
 * Summary from a single pool (demo mode, where the captured trending/new-pool
 * fixtures are the only per-token data available). Liquidity is the pool's own
 * reserve and security flags are unknown — both are labelled as such in the UI.
 */
export function summarizePool(
  pool: Pool,
  base: { address: string; name: string; symbol: string; imageUrl: string | null },
  info: TokenInfoAttributes | null
): TokenSummary {
  const pf = poolFields(pool);
  return {
    address: base.address,
    name: base.name,
    symbol: base.symbol,
    imageUrl: base.imageUrl,
    priceUsd: orNull(pool.attributes.base_token_price_usd),
    change: pf.change,
    liquidityUsd: orNull(pool.attributes.reserve_in_usd),
    volume1hUsd: pf.volume1hUsd,
    volume24hUsd: orNull(pool.attributes.volume_usd?.h24),
    tx1h: pf.tx1h,
    tx24h: pf.tx24h,
    poolCreatedAt: pf.poolCreatedAt,
    poolName: pf.poolName,
    dexId: pf.dexId,
    ...infoFields(info),
    source: "demo-fixture",
  };
}

/** The slice of a summary stored when a token is added to the watchlist. */
export interface BaselineSnapshot {
  capturedAt: string;
  priceUsd: number | null;
  liquidityUsd: number | null;
  volume24hUsd: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isHoneypot: string | null;
  top10Pct: number | null;
  holdersCount: number | null;
}

export function snapshotOf(s: TokenSummary): BaselineSnapshot {
  return {
    capturedAt: new Date().toISOString(),
    priceUsd: s.priceUsd,
    liquidityUsd: s.liquidityUsd,
    volume24hUsd: s.volume24hUsd,
    mintAuthority: s.mintAuthority,
    freezeAuthority: s.freezeAuthority,
    isHoneypot: s.isHoneypot,
    top10Pct: s.top10Pct,
    holdersCount: s.holdersCount,
  };
}
