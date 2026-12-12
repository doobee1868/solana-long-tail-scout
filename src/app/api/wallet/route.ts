// GET /api/wallet?address=<wallet>
// Read-only: lists the wallet's SPL / Token-2022 holdings from Solana RPC and
// enriches each mint with CoinGecko market data. No signing, no funds, ever —
// the address is public information and nothing here can move tokens.

import { NextResponse } from "next/server";
import { getTokenSummaries } from "@/lib/coingecko";
import { getWalletHoldings, RpcUnavailableError } from "@/lib/solana";
import { isValidSolanaAddress } from "@/lib/base58";
import type { TokenSummary } from "@/lib/summary";

export const dynamic = "force-dynamic";

// Wrapped SOL mint, used to price the native SOL balance via CoinGecko.
const WSOL_MINT = "So11111111111111111111111111111111111111112";
const MAX_ENRICHED = 100;

export async function GET(request: Request) {
  const address = (new URL(request.url).searchParams.get("address") ?? "").trim();
  if (!isValidSolanaAddress(address)) {
    return NextResponse.json(
      { error: "That is not a valid Solana wallet address (base58, 32 bytes)." },
      { status: 400 }
    );
  }

  let wallet;
  try {
    wallet = await getWalletHoldings(address);
  } catch (e) {
    if (e instanceof RpcUnavailableError) {
      return NextResponse.json({ error: e.message, tried: e.tried }, { status: 502 });
    }
    return NextResponse.json({ error: "Wallet lookup failed unexpectedly." }, { status: 502 });
  }

  // Enrich the largest positions first; anything past the cap is still listed
  // with its on-chain amount, just without market data.
  const sorted = [...wallet.holdings].sort((a, b) => b.amount - a.amount);
  const enrichMints = sorted.slice(0, MAX_ENRICHED).map((h) => h.mint);
  const { live, summaries } = await getTokenSummaries([...enrichMints, WSOL_MINT], { withInfo: false });

  const holdings = sorted.map((h) => {
    const summary: TokenSummary | null = summaries[h.mint] ?? null;
    return {
      ...h,
      summary,
      valueUsd: summary?.priceUsd != null ? summary.priceUsd * h.amount : null,
    };
  });
  holdings.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));

  const solPriceUsd = summaries[WSOL_MINT]?.priceUsd ?? null;
  const knownValueUsd =
    holdings.reduce((sum, h) => sum + (h.valueUsd ?? 0), 0) +
    (solPriceUsd != null ? solPriceUsd * wallet.solBalance : 0);
  const unpriced = holdings.filter((h) => h.valueUsd === null).length;

  return NextResponse.json({
    live,
    address: wallet.address,
    solBalance: wallet.solBalance,
    solPriceUsd,
    slot: wallet.slot,
    rpcHost: wallet.rpcHost,
    emptyAccounts: wallet.emptyAccounts,
    holdings,
    knownValueUsd,
    unpricedCount: unpriced,
    enrichedCount: enrichMints.length,
  });
}
