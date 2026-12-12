import { getNewPools, getTrendingPools, hasApiKey } from "@/lib/coingecko";
import PoolTable from "@/components/PoolTable";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [trending, fresh] = await Promise.all([getTrendingPools(), getNewPools()]);
  return (
    <main>
      {!hasApiKey && (
        <p>
          <span className="badge demo">Demo data</span>{" "}
          <span className="sub">
            No COINGECKO_API_KEY configured — showing a captured CoinGecko response. Set the key
            in .env.local for live data.
          </span>
        </p>
      )}
      <h2>🔥 Trending Solana pools</h2>
      <PoolTable res={trending.data} />
      <h2>🌱 New Solana pools</h2>
      <PoolTable res={fresh.data} />
      <p className="sub" style={{ marginTop: 12 }}>
        Click any token for a full due-diligence brief with a transparent risk score. Data:
        CoinGecko Onchain API (network = solana).
      </p>
    </main>
  );
}
