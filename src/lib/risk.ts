// Transparent risk scoring: start at 100, deduct points for each red flag.
// Every deduction names the exact CoinGecko field it came from, so a reader
// can verify the score instead of trusting a black box.

import type { Pool, TokenAttributes, TokenInfoAttributes } from "./coingecko";

export interface Deduction {
  points: number;
  reason: string;
  source: string;
}

export interface RiskReport {
  score: number; // 0 (riskiest) - 100 (safest)
  band: "Lower risk" | "Moderate risk" | "High risk" | "Extreme risk";
  deductions: Deduction[];
  positives: string[];
}

const num = (v: string | number | null | undefined): number => {
  const n = typeof v === "number" ? v : parseFloat(v ?? "");
  return Number.isFinite(n) ? n : 0;
};

export function scoreToken(
  token: TokenAttributes,
  info: TokenInfoAttributes,
  topPools: Pool[]
): RiskReport {
  const deductions: Deduction[] = [];
  const positives: string[] = [];
  const deduct = (points: number, reason: string, source: string) =>
    deductions.push({ points, reason, source });

  // Liquidity (total reserve across pools, USD)
  const liquidity = num(token.total_reserve_in_usd);
  if (liquidity < 5_000) deduct(35, `Liquidity is only $${fmt(liquidity)} — a small sell can crash the price`, "token.total_reserve_in_usd");
  else if (liquidity < 25_000) deduct(25, `Thin liquidity: $${fmt(liquidity)}`, "token.total_reserve_in_usd");
  else if (liquidity < 100_000) deduct(15, `Modest liquidity: $${fmt(liquidity)}`, "token.total_reserve_in_usd");
  else if (liquidity < 500_000) deduct(5, `Liquidity $${fmt(liquidity)} is workable but not deep`, "token.total_reserve_in_usd");
  else positives.push(`Deep liquidity: $${fmt(liquidity)} across pools`);

  // Holder concentration
  const top10 = num(info.holders?.distribution_percentage?.top_10);
  if (info.holders) {
    if (top10 > 70) deduct(30, `Top 10 holders control ${top10.toFixed(1)}% of supply`, "info.holders.distribution_percentage.top_10");
    else if (top10 > 50) deduct(20, `Top 10 holders control ${top10.toFixed(1)}% of supply`, "info.holders.distribution_percentage.top_10");
    else if (top10 > 35) deduct(12, `Top 10 holders control ${top10.toFixed(1)}% of supply`, "info.holders.distribution_percentage.top_10");
    else if (top10 > 20) deduct(5, `Top 10 holders control ${top10.toFixed(1)}% of supply`, "info.holders.distribution_percentage.top_10");
    else positives.push(`Supply is spread out: top 10 holders hold ${top10.toFixed(1)}%`);

    const count = info.holders.count;
    if (count < 100) deduct(10, `Only ${count} holders`, "info.holders.count");
    else if (count < 500) deduct(5, `Only ${count} holders`, "info.holders.count");
    else positives.push(`${count.toLocaleString()} holders`);
  } else {
    deduct(10, "Holder distribution data is unavailable", "info.holders");
  }

  // Authorities and honeypot flag
  if (info.mint_authority === "yes") deduct(20, "Mint authority is still active — supply can be inflated", "info.mint_authority");
  else if (info.mint_authority === "no") positives.push("Mint authority renounced");
  else deduct(5, "Mint authority status is unknown", "info.mint_authority");

  if (info.freeze_authority === "yes") deduct(15, "Freeze authority is still active — wallets can be frozen", "info.freeze_authority");
  else if (info.freeze_authority === "no") positives.push("Freeze authority renounced");
  else deduct(5, "Freeze authority status is unknown", "info.freeze_authority");

  if (info.is_honeypot === "yes") deduct(50, "Flagged as a honeypot — buyers may not be able to sell", "info.is_honeypot");
  else if (info.is_honeypot !== "no") deduct(5, "Honeypot check is inconclusive", "info.is_honeypot");
  else positives.push("Not flagged as a honeypot");

  // Developer holding
  const devPct = info.developer_holding_percentage == null ? null : num(info.developer_holding_percentage);
  if (devPct != null) {
    if (devPct > 20) deduct(15, `Developer wallet holds ${devPct.toFixed(1)}% of supply`, "info.developer_holding_percentage");
    else if (devPct > 10) deduct(10, `Developer wallet holds ${devPct.toFixed(1)}% of supply`, "info.developer_holding_percentage");
    else if (devPct > 5) deduct(5, `Developer wallet holds ${devPct.toFixed(1)}% of supply`, "info.developer_holding_percentage");
    else positives.push(`Developer holds ${devPct.toFixed(1)}% of supply`);
  }

  // Pool age (oldest of the top pools)
  const created = topPools
    .map((p) => Date.parse(p.attributes.pool_created_at))
    .filter(Number.isFinite);
  if (created.length) {
    const ageHours = (Date.now() - Math.min(...created)) / 3_600_000;
    if (ageHours < 1) deduct(15, "Main pool is under 1 hour old", "pool.pool_created_at");
    else if (ageHours < 24) deduct(10, "Main pool is under 24 hours old", "pool.pool_created_at");
    else if (ageHours < 24 * 7) deduct(5, "Main pool is under a week old", "pool.pool_created_at");
    else positives.push(`Main pool has traded for ${Math.floor(ageHours / 24)} days`);
  }

  // Trading activity
  const vol24 = num(token.volume_usd?.h24);
  if (vol24 < 1_000) deduct(10, `24h volume is only $${fmt(vol24)} — hard to exit`, "token.volume_usd.h24");
  else if (liquidity > 0 && vol24 / liquidity > 20)
    deduct(5, `24h volume is ${(vol24 / liquidity).toFixed(0)}x liquidity — possible wash trading`, "token.volume_usd.h24 / total_reserve_in_usd");

  // Verification and public presence
  if (!info.gt_verified) deduct(5, "Token info is not verified on GeckoTerminal", "info.gt_verified");
  if (!info.websites?.length && !info.twitter_handle && !info.telegram_handle)
    deduct(5, "No website or social links on file", "info.websites / twitter_handle / telegram_handle");

  const total = deductions.reduce((s, d) => s + d.points, 0);
  const score = Math.max(0, Math.min(100, 100 - total));
  const band =
    score >= 75 ? "Lower risk" : score >= 55 ? "Moderate risk" : score >= 35 ? "High risk" : "Extreme risk";
  return { score, band, deductions: deductions.sort((a, b) => b.points - a.points), positives };
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(0);
}
