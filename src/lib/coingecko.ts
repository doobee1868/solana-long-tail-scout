// Server-side CoinGecko Onchain API client.
// The API key is read from the COINGECKO_API_KEY environment variable and is
// only ever used in server components / route handlers. It never reaches the
// browser. When no key is configured, bundled fixtures (real responses
// captured from the CoinGecko API) are served so the UI still renders, and
// pages show a "demo data" badge.

import trendingFixture from "./fixtures/trending_pools.json";
import newPoolsFixture from "./fixtures/new_pools.json";
import tokenFixture from "./fixtures/token.json";
import tokenInfoFixture from "./fixtures/token_info.json";
import topHoldersFixture from "./fixtures/top_holders.json";

const BASE = "https://pro-api.coingecko.com/api/v3/onchain";
export const NETWORK = "solana";

export const hasApiKey = Boolean(process.env.COINGECKO_API_KEY);

export interface PoolAttributes {
  address: string;
  name: string;
  base_token_price_usd: string;
  pool_created_at: string;
  fdv_usd: string | null;
  market_cap_usd: string | null;
  price_change_percentage: Record<string, string>;
  transactions: Record<string, { buys: number; sells: number; buyers: number; sellers: number }>;
  volume_usd: Record<string, string>;
  reserve_in_usd: string;
}

export interface Pool {
  id: string;
  type: "pool";
  attributes: PoolAttributes;
  relationships: {
    base_token: { data: { id: string; type: string } };
    quote_token: { data: { id: string; type: string } };
    dex: { data: { id: string; type: string } };
  };
}

export interface IncludedItem {
  id: string;
  type: string;
  attributes: Record<string, unknown>;
}

export interface PoolListResponse {
  data: Pool[];
  included?: IncludedItem[];
}

export interface TokenAttributes {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  image_url: string | null;
  coingecko_coin_id: string | null;
  total_supply: string;
  normalized_total_supply: string;
  price_usd: string;
  fdv_usd: string;
  total_reserve_in_usd: string;
  volume_usd: { h24: string };
  market_cap_usd: string | null;
  launchpad_details?: {
    graduation_percentage: number;
    completed: boolean;
    completed_at: string | null;
  } | null;
}

export interface TokenInfoAttributes {
  address: string;
  name: string;
  symbol: string;
  image_url: string | null;
  websites: string[];
  twitter_handle: string | null;
  telegram_handle: string | null;
  discord_url: string | null;
  description: string | null;
  categories: string[];
  gt_score: number | null;
  gt_score_details: Record<string, number> | null;
  gt_verified: boolean;
  mint_authority: string;
  freeze_authority: string;
  is_honeypot: string;
  developer_address: string | null;
  developer_holding_percentage: string | number | null;
  holders: {
    count: number;
    distribution_percentage: {
      top_10: string;
      "11_20": string;
      "21_40": string;
      rest: string;
    };
    last_updated: string;
  } | null;
}

export interface Holder {
  rank: number;
  address: string;
  label: string | null;
  amount: string;
  percentage: string;
  value: string;
}

async function cgGet<T>(path: string, fixture: T): Promise<{ data: T; live: boolean }> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return { data: fixture, live: false };
  const res = await fetch(`${BASE}${path}`, {
    headers: { "x-cg-pro-api-key": key, accept: "application/json" },
    next: { revalidate: 60 },
  });
  if (!res.ok) {
    throw new Error(`CoinGecko API ${res.status} for ${path}`);
  }
  return { data: (await res.json()) as T, live: true };
}

export function getTrendingPools() {
  return cgGet<PoolListResponse>(
    `/networks/${NETWORK}/trending_pools?include=base_token,dex&page=1`,
    trendingFixture as unknown as PoolListResponse
  );
}

export function getNewPools() {
  return cgGet<PoolListResponse>(
    `/networks/${NETWORK}/new_pools?include=base_token,dex&page=1`,
    newPoolsFixture as unknown as PoolListResponse
  );
}

export function searchPools(query: string) {
  return cgGet<PoolListResponse>(
    `/search/pools?query=${encodeURIComponent(query)}&network=${NETWORK}&include=base_token,dex`,
    trendingFixture as unknown as PoolListResponse
  );
}

export interface TokenResponse {
  data: { id: string; type: string; attributes: TokenAttributes };
  included?: Pool[];
}

export function getToken(address: string) {
  return cgGet<TokenResponse>(
    `/networks/${NETWORK}/tokens/${address}?include=top_pools`,
    tokenFixture as unknown as TokenResponse
  );
}

export function getTokenInfo(address: string) {
  return cgGet<{ data: { attributes: TokenInfoAttributes } }>(
    `/networks/${NETWORK}/tokens/${address}/info`,
    tokenInfoFixture as unknown as { data: { attributes: TokenInfoAttributes } }
  );
}

export function getTopHolders(address: string) {
  return cgGet<{ data: { attributes: { holders: Holder[]; last_updated_at: string } } }>(
    `/networks/${NETWORK}/tokens/${address}/top_holders`,
    topHoldersFixture as unknown as {
      data: { attributes: { holders: Holder[]; last_updated_at: string } };
    }
  );
}

/** Map included token/dex items by id for pool list rendering. */
export function includedMap(res: PoolListResponse): Map<string, IncludedItem> {
  return new Map((res.included ?? []).map((i) => [i.id, i]));
}

/** Solana mint addresses are base58, 32-44 chars. */
export function looksLikeSolanaAddress(s: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s.trim());
}

// --- Token summaries for watchlist / wallet ---------------------------------
// One multi-token call (with top pools) plus one info call per token for
// security flags. In demo mode the captured pool fixtures are searched by
// base-token address; a token that is not in the fixtures gets no summary
// (reported as unavailable) rather than another token's numbers.

import { summarizePool, summarizeToken, type TokenSummary } from "./summary";

interface MultiTokenResponse {
  data: { id: string; type: string; attributes: TokenAttributes }[];
  included?: Pool[];
}

function getTokensMulti(addresses: string[]) {
  return cgGet<MultiTokenResponse>(
    `/networks/${NETWORK}/tokens/multi/${addresses.join(",")}?include=top_pools`,
    { data: [] }
  );
}

/** Demo-mode summary from the captured trending/new pool fixtures, if present. */
function demoSummary(address: string): TokenSummary | null {
  const lists = [
    trendingFixture as unknown as PoolListResponse,
    newPoolsFixture as unknown as PoolListResponse,
  ];
  for (const list of lists) {
    const inc = includedMap(list);
    for (const pool of list.data) {
      const base = inc.get(pool.relationships.base_token.data.id);
      if (String(base?.attributes.address ?? "") !== address) continue;
      const info =
        (tokenInfoFixture as unknown as { data: { attributes: TokenInfoAttributes } }).data
          .attributes.address === address
          ? (tokenInfoFixture as unknown as { data: { attributes: TokenInfoAttributes } }).data
              .attributes
          : null;
      return summarizePool(
        pool,
        {
          address,
          name: String(base?.attributes.name ?? pool.attributes.name),
          symbol: String(base?.attributes.symbol ?? "?"),
          imageUrl: (base?.attributes.image_url as string | undefined) ?? null,
        },
        info
      );
    }
  }
  // The captured token fixture itself, even if its pool scrolled off the lists.
  const token = (tokenFixture as unknown as TokenResponse).data.attributes;
  if (token.address === address) {
    const info = (tokenInfoFixture as unknown as { data: { attributes: TokenInfoAttributes } })
      .data.attributes;
    return summarizeToken(
      token,
      (tokenFixture as unknown as TokenResponse).included?.[0],
      info,
      "demo-fixture"
    );
  }
  return null;
}

export interface SummariesResult {
  live: boolean;
  /** Keyed by requested address; null = CoinGecko has no data for it. */
  summaries: Record<string, TokenSummary | null>;
}

/**
 * Summaries for up to ~100 addresses. Live mode: multi-token calls in chunks
 * of 25 (falling back to per-token calls if a chunk fails, e.g. one bad
 * mint), then info calls in parallel for flags/concentration. Info failures
 * degrade to null flags, never to invented values.
 */
export async function getTokenSummaries(
  addresses: string[],
  opts: { withInfo?: boolean } = {}
): Promise<SummariesResult> {
  const unique = [...new Set(addresses)];
  const summaries: Record<string, TokenSummary | null> = {};
  if (!hasApiKey) {
    for (const a of unique) summaries[a] = demoSummary(a);
    return { live: false, summaries };
  }

  const tokens = new Map<string, { token: TokenAttributes; pool?: Pool }>();
  for (let i = 0; i < unique.length; i += 25) {
    const chunk = unique.slice(i, i + 25);
    try {
      const res = await getTokensMulti(chunk);
      for (const item of res.data.data) {
        tokens.set(item.attributes.address, { token: item.attributes, pool: undefined });
      }
      // Attach each token's deepest pool via the included pools' base token.
      for (const pool of res.data.included ?? []) {
        const addr = pool.relationships.base_token.data.id.replace(/^solana_/, "");
        const entry = tokens.get(addr);
        if (!entry) continue;
        const reserve = parseFloat(pool.attributes.reserve_in_usd ?? "0");
        const current = entry.pool ? parseFloat(entry.pool.attributes.reserve_in_usd ?? "0") : -1;
        if (reserve > current) entry.pool = pool;
      }
    } catch {
      // One bad mint can fail the chunk; retry token by token.
      const settled = await Promise.allSettled(chunk.map((a) => getToken(a)));
      settled.forEach((r, j) => {
        if (r.status === "fulfilled") {
          tokens.set(chunk[j], {
            token: r.value.data.data.attributes,
            pool: r.value.data.included?.[0],
          });
        }
      });
    }
  }

  // Info calls (flags/concentration) are per-token; the wallet page does not
  // display them, so it opts out to save API quota on large wallets.
  const infos =
    opts.withInfo === false
      ? [...tokens.keys()].map(() => ({ status: "rejected" as const, reason: null }))
      : await Promise.allSettled([...tokens.keys()].map((a) => getTokenInfo(a)));
  const infoByAddr = new Map<string, TokenInfoAttributes>();
  [...tokens.keys()].forEach((a, j) => {
    const r = infos[j];
    if (r.status === "fulfilled") infoByAddr.set(a, r.value.data.data.attributes);
  });

  for (const a of unique) {
    const entry = tokens.get(a);
    summaries[a] = entry
      ? summarizeToken(entry.token, entry.pool, infoByAddr.get(a) ?? null, "coingecko")
      : null;
  }
  return { live: true, summaries };
}
