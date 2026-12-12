// GET /api/watchlist?addresses=<mint>,<mint>,...
// Returns a CoinGecko summary + "why did it move" report per address.
// The watchlist itself lives in the browser (localStorage); this route only
// fetches market data server-side so the CoinGecko key never reaches clients.

import { NextResponse } from "next/server";
import { getTokenSummaries } from "@/lib/coingecko";
import { explainMove } from "@/lib/why";
import { isValidSolanaAddress } from "@/lib/base58";

export const dynamic = "force-dynamic";

const MAX_ADDRESSES = 25;

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("addresses") ?? "";
  const addresses = raw.split(",").map((a) => a.trim()).filter(Boolean);
  if (!addresses.length) {
    return NextResponse.json({ error: "Pass ?addresses=<mint>,<mint>,..." }, { status: 400 });
  }
  if (addresses.length > MAX_ADDRESSES) {
    return NextResponse.json(
      { error: `At most ${MAX_ADDRESSES} addresses per request.` },
      { status: 400 }
    );
  }
  const invalid = addresses.filter((a) => !isValidSolanaAddress(a));
  if (invalid.length) {
    return NextResponse.json(
      { error: `Not valid Solana addresses: ${invalid.join(", ")}` },
      { status: 400 }
    );
  }

  const { live, summaries } = await getTokenSummaries(addresses);
  const items = addresses.map((address) => {
    const summary = summaries[address] ?? null;
    return {
      address,
      summary,
      why: summary ? explainMove(summary) : null,
      error: summary
        ? null
        : live
          ? "CoinGecko has no Solana token data for this mint."
          : "Not in the captured demo fixtures — set COINGECKO_API_KEY for live data on any token.",
    };
  });
  return NextResponse.json({ live, items });
}
