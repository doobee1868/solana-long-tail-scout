// "Why did it move?" — a plain-language explanation of a token's recent
// move, built only from CoinGecko fields already in the summary. Every line
// names its source field, same rule as the transparent risk score. When a
// field is missing the report says so instead of guessing a cause.

import type { BaselineSnapshot, TokenSummary } from "./summary";
import { pct, usd } from "./format";

export interface WhyLine {
  text: string;
  source: string;
}

export interface WhyReport {
  headline: string;
  lines: WhyLine[];
}

function headlineFor(s: TokenSummary): string {
  const h24 = s.change.h24;
  const h1 = s.change.h1;
  if (h24 === null) return "No 24h price-change data from CoinGecko for the main pool.";
  let head: string;
  if (h24 >= 100) head = `🚀 Exploding: ${pct(h24)} in 24h`;
  else if (h24 >= 25) head = `📈 Surging: ${pct(h24)} in 24h`;
  else if (h24 >= 5) head = `↗️ Climbing: ${pct(h24)} in 24h`;
  else if (h24 <= -50) head = `💥 Crashing: ${pct(h24)} in 24h`;
  else if (h24 <= -25) head = `📉 Dropping hard: ${pct(h24)} in 24h`;
  else if (h24 <= -5) head = `↘️ Sliding: ${pct(h24)} in 24h`;
  else head = `➡️ Mostly flat: ${pct(h24)} in 24h`;
  if (h1 !== null && Math.abs(h24) >= 5 && Math.sign(h1) !== Math.sign(h24) && Math.abs(h1) >= 5) {
    head += h24 > 0 ? `, but cooling (${pct(h1)} in the last hour)` : `, but bouncing (${pct(h1)} in the last hour)`;
  }
  return head;
}

export function explainMove(s: TokenSummary, baseline?: BaselineSnapshot | null): WhyReport {
  const lines: WhyLine[] = [];
  const baselineLines: WhyLine[] = [];
  const add = (text: string, source: string) => lines.push({ text, source });
  const addBaseline = (text: string, source: string) => baselineLines.push({ text, source });

  // Short-window momentum vs the 24h move.
  if (s.change.h1 !== null || s.change.m5 !== null) {
    const parts: string[] = [];
    if (s.change.h6 !== null) parts.push(`${pct(s.change.h6)} over 6h`);
    if (s.change.h1 !== null) parts.push(`${pct(s.change.h1)} over 1h`);
    if (s.change.m5 !== null) parts.push(`${pct(s.change.m5)} over 5m`);
    add(`Momentum: ${parts.join(", ")} on the main pool.`, "pool.price_change_percentage.h6/h1/m5");
  }

  // Trading pace: last hour's volume vs the average hour of the last 24h.
  if (s.volume1hUsd !== null && s.volume24hUsd !== null && s.volume24hUsd > 0) {
    const pace = s.volume1hUsd / (s.volume24hUsd / 24);
    if (pace >= 3)
      add(
        `Trading is running at ${pace.toFixed(1)}× its average hourly pace (${usd(s.volume1hUsd)} in the last hour) — fresh money or fresh panic is hitting the pool now.`,
        "pool.volume_usd.h1 vs volume_usd.h24/24"
      );
    else if (pace <= 0.3)
      add(
        `Trading has gone quiet: ${usd(s.volume1hUsd)} in the last hour, ${pace.toFixed(2)}× the average hourly pace. Moves on thin volume reverse easily.`,
        "pool.volume_usd.h1 vs volume_usd.h24/24"
      );
    else
      add(
        `Trading pace is near normal (${pace.toFixed(1)}× the average hour, ${usd(s.volume1hUsd)} in the last hour).`,
        "pool.volume_usd.h1 vs volume_usd.h24/24"
      );
  }

  // Buy/sell pressure.
  const tx = s.tx1h ?? s.tx24h;
  if (tx && tx.buys + tx.sells >= 20) {
    const window = s.tx1h ? "last hour" : "last 24h";
    const buyShare = tx.buys / (tx.buys + tx.sells);
    if (buyShare >= 0.6)
      add(
        `Buyers are in control: ${tx.buys.toLocaleString()} buys vs ${tx.sells.toLocaleString()} sells in the ${window} (${(buyShare * 100).toFixed(0)}% buys).`,
        `pool.transactions.${s.tx1h ? "h1" : "h24"}.buys/sells`
      );
    else if (buyShare <= 0.4)
      add(
        `Sellers are in control: ${tx.sells.toLocaleString()} sells vs ${tx.buys.toLocaleString()} buys in the ${window} (${((1 - buyShare) * 100).toFixed(0)}% sells).`,
        `pool.transactions.${s.tx1h ? "h1" : "h24"}.buys/sells`
      );
    else
      add(
        `Buys and sells are roughly balanced in the ${window} (${tx.buys.toLocaleString()} vs ${tx.sells.toLocaleString()}).`,
        `pool.transactions.${s.tx1h ? "h1" : "h24"}.buys/sells`
      );
  }

  // Turnover vs liquidity: how violently the pool is being churned.
  if (s.volume24hUsd !== null && s.liquidityUsd !== null && s.liquidityUsd > 0) {
    const turn = s.volume24hUsd / s.liquidityUsd;
    if (turn >= 5)
      add(
        `24h volume (${usd(s.volume24hUsd)}) is ${turn.toFixed(1)}× the liquidity (${usd(s.liquidityUsd)}) — extreme churn; this can be hype, bots, or wash trading, and exits get crowded fast.`,
        s.source === "demo-fixture" ? "pool.volume_usd.h24 / pool.reserve_in_usd (demo fixture)" : "token.volume_usd.h24 / total_reserve_in_usd"
      );
    else if (turn < 0.05)
      add(
        `24h volume (${usd(s.volume24hUsd)}) is under 5% of liquidity — almost nobody is trading; the quoted price may be stale.`,
        s.source === "demo-fixture" ? "pool.volume_usd.h24 / pool.reserve_in_usd (demo fixture)" : "token.volume_usd.h24 / total_reserve_in_usd"
      );
  }

  // Liquidity depth explains how easily price moves at all.
  if (s.liquidityUsd !== null) {
    if (s.liquidityUsd < 10_000)
      add(
        `Liquidity is only ${usd(s.liquidityUsd)} — a single small trade can move this price double digits, in either direction.`,
        s.source === "demo-fixture" ? "pool.reserve_in_usd (demo fixture)" : "token.total_reserve_in_usd"
      );
    else if (s.liquidityUsd < 100_000)
      add(`Liquidity is thin (${usd(s.liquidityUsd)}), so ordinary trades still move the price a lot.`, s.source === "demo-fixture" ? "pool.reserve_in_usd (demo fixture)" : "token.total_reserve_in_usd");
  }

  // Pool age.
  if (s.poolCreatedAt) {
    const ageHours = (Date.now() - Date.parse(s.poolCreatedAt)) / 3_600_000;
    if (Number.isFinite(ageHours) && ageHours >= 0 && ageHours < 24)
      add(
        `The main pool is under 24 hours old — new pools swing wildly while price discovery and sniper exits play out.`,
        "pool.pool_created_at"
      );
    else if (Number.isFinite(ageHours) && ageHours < 24 * 7)
      add(`The main pool is under a week old; early-pool volatility is normal but rug risk is highest here.`, "pool.pool_created_at");
  }

  // Security flags / concentration, or an honest "not available".
  if (s.isHoneypot === "yes") add(`⚠️ CoinGecko flags this token as a honeypot — buyers may not be able to sell.`, "info.is_honeypot");
  if (s.mintAuthority === "yes") add(`⚠️ Mint authority is still active — supply can be inflated at any time.`, "info.mint_authority");
  if (s.freezeAuthority === "yes") add(`⚠️ Freeze authority is still active — wallets can be frozen.`, "info.freeze_authority");
  if (s.mintAuthority === null && s.freezeAuthority === null && s.isHoneypot === null) {
    add(
      s.source === "demo-fixture"
        ? "Security flags (mint/freeze authority, honeypot) are not in the demo fixture for this token — set a CoinGecko key for live flags."
        : "Security flags were unavailable from CoinGecko for this token.",
      "info.mint_authority / freeze_authority / is_honeypot"
    );
  }
  if (s.top10Pct !== null && s.top10Pct > 50)
    add(
      `Top 10 holders control ${s.top10Pct.toFixed(1)}% of supply — one whale sell can cause a move like this on its own.`,
      "info.holders.distribution_percentage.top_10"
    );
  if (s.holdersCount !== null && s.holdersCount < 500)
    add(`Only ${s.holdersCount.toLocaleString()} holders — a tiny holder base makes price moves jumpy.`, "info.holders.count");

  // Deltas since the token was added to the watchlist.
  if (baseline) {
    const since = new Date(baseline.capturedAt).toLocaleString();
    if (baseline.priceUsd && s.priceUsd) {
      const d = ((s.priceUsd - baseline.priceUsd) / baseline.priceUsd) * 100;
      addBaseline(`Since you added it (${since}): price ${pct(d)}.`, "watchlist baseline snapshot vs token.price_usd");
    }
    if (baseline.liquidityUsd && s.liquidityUsd) {
      const d = ((s.liquidityUsd - baseline.liquidityUsd) / baseline.liquidityUsd) * 100;
      if (Math.abs(d) >= 10)
        addBaseline(
          d < 0
            ? `⚠️ Liquidity is down ${Math.abs(d).toFixed(0)}% since you added it (${usd(baseline.liquidityUsd)} → ${usd(s.liquidityUsd)}) — liquidity leaving is a classic pre-rug signal.`
            : `Liquidity is up ${d.toFixed(0)}% since you added it (${usd(baseline.liquidityUsd)} → ${usd(s.liquidityUsd)}).`,
          "watchlist baseline snapshot vs token.total_reserve_in_usd"
        );
    }
    const flagChange = (label: string, before: string | null, now: string | null, source: string) => {
      if (before && now && before !== now && now === "yes")
        addBaseline(`⚠️ ${label} changed from "${before}" to "yes" since you added it.`, source);
    };
    flagChange("Mint authority", baseline.mintAuthority, s.mintAuthority, "info.mint_authority");
    flagChange("Freeze authority", baseline.freezeAuthority, s.freezeAuthority, "info.freeze_authority");
    flagChange("Honeypot flag", baseline.isHoneypot, s.isHoneypot, "info.is_honeypot");
    if (baseline.top10Pct !== null && s.top10Pct !== null && Math.abs(s.top10Pct - baseline.top10Pct) >= 5)
      addBaseline(
        `Top-10 concentration moved ${baseline.top10Pct.toFixed(1)}% → ${s.top10Pct.toFixed(1)}% since you added it.`,
        "info.holders.distribution_percentage.top_10"
      );
  }

  // Baseline deltas first: "what changed since you added it" is the alert.
  return { headline: headlineFor(s), lines: [...baselineLines, ...lines].slice(0, 10) };
}
