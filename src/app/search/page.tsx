import { searchPools } from "@/lib/coingecko";
import PoolTable from "@/components/PoolTable";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const res = await searchPools(q);
  return (
    <main>
      <h2>Results for “{q}” on Solana</h2>
      {res.data.data.length ? (
        <PoolTable res={res.data} />
      ) : (
        <div className="card">No Solana pools matched. Check the ticker or paste the contract address.</div>
      )}
    </main>
  );
}
