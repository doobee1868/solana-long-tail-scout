import type { PoolListResponse } from "@/lib/coingecko";
import { includedMap } from "@/lib/coingecko";
import { age, pct, price, usd } from "@/lib/format";
import WatchButton from "@/components/WatchButton";

export default function PoolTable({ res }: { res: PoolListResponse }) {
  const inc = includedMap(res);
  return (
    <div className="card" style={{ overflowX: "auto", padding: 4 }}>
      <table>
        <thead>
          <tr>
            <th>Token / Pool</th>
            <th>Price</th>
            <th>24h</th>
            <th>Liquidity</th>
            <th>Volume 24h</th>
            <th>Age</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {res.data.map((pool) => {
            const a = pool.attributes;
            const base = inc.get(pool.relationships.base_token.data.id);
            const dex = inc.get(pool.relationships.dex.data.id);
            const addr = String(base?.attributes.address ?? "");
            const img = base?.attributes.image_url as string | undefined;
            const change = parseFloat(a.price_change_percentage?.h24 ?? "0");
            return (
              <tr key={pool.id}>
                <td>
                  <a className="token-cell" href={addr ? `/token/${addr}` : "#"}>
                    {img ? <img src={img} alt="" width={28} height={28} /> : null}
                    <span>
                      <span className="sym">{a.name}</span>
                      <br />
                      <span className="sub">{String(dex?.attributes.name ?? pool.relationships.dex.data.id)}</span>
                    </span>
                  </a>
                </td>
                <td>{price(a.base_token_price_usd)}</td>
                <td className={change >= 0 ? "up" : "down"}>{pct(change)}</td>
                <td>{usd(a.reserve_in_usd)}</td>
                <td>{usd(a.volume_usd?.h24)}</td>
                <td>{age(a.pool_created_at)}</td>
                <td>
                  <WatchButton
                    address={addr}
                    symbol={String(base?.attributes.symbol ?? a.name)}
                    name={String(base?.attributes.name ?? a.name)}
                    imageUrl={img ?? null}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
