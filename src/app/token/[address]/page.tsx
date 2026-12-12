import { getToken, getTokenInfo, getTopHolders, hasApiKey } from "@/lib/coingecko";
import { scoreToken } from "@/lib/risk";
import { age, num, pct, price, shortAddr, usd } from "@/lib/format";
import WatchButton from "@/components/WatchButton";

export const dynamic = "force-dynamic";

const flag = (v: string) =>
  v === "yes" ? "⚠️ Yes" : v === "no" ? "✅ No" : "❓ Unknown";

export default async function TokenPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address } = await params;
  let tokenRes, infoRes, holdersRes;
  try {
    [tokenRes, infoRes, holdersRes] = await Promise.all([
      getToken(address),
      getTokenInfo(address),
      getTopHolders(address),
    ]);
  } catch {
    return (
      <main>
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Token not found</h2>
          <p className="sub">
            CoinGecko has no Solana token at <span className="src">{address}</span>. Double-check
            the contract address — copy-pasting the wrong mint is how people buy fakes.
          </p>
        </div>
      </main>
    );
  }

  const token = tokenRes.data.data.attributes;
  const info = infoRes.data.data.attributes;
  const holders = holdersRes.data.data.attributes.holders;
  const topPools = tokenRes.data.included ?? [];
  const mainPool = topPools[0];
  const change24 = mainPool?.attributes.price_change_percentage?.h24;
  const risk = scoreToken(token, info, topPools);
  const dist = info.holders?.distribution_percentage;

  return (
    <main>
      <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
        {token.image_url ? (
          <img src={token.image_url} alt="" width={48} height={48} style={{ borderRadius: "50%" }} />
        ) : null}
        <div>
          <h2 style={{ margin: 0 }}>
            {token.name} <span className="sub">({token.symbol})</span>
          </h2>
          <span className="src">{token.address}</span>{" "}
          <a
            className="sub"
            href={`https://solscan.io/token/${token.address}`}
            target="_blank"
            rel="noreferrer"
          >
            Solscan ↗
          </a>
        </div>
        {!hasApiKey && <span className="badge demo">Demo data</span>}
        {info.gt_verified && <span className="badge">GeckoTerminal verified</span>}
        <WatchButton
          address={token.address}
          symbol={token.symbol}
          name={token.name}
          imageUrl={token.image_url}
        />
      </div>

      <div className="grid" style={{ marginTop: 20 }}>
        <div className="card stat">
          <div className="label">Price</div>
          <div className="value">{price(token.price_usd)}</div>
          {change24 !== undefined && (
            <div className={num(change24) >= 0 ? "up" : "down"}>{pct(change24)} (24h, main pool)</div>
          )}
        </div>
        <div className="card stat">
          <div className="label">Liquidity (all pools)</div>
          <div className="value">{usd(token.total_reserve_in_usd)}</div>
        </div>
        <div className="card stat">
          <div className="label">Volume 24h</div>
          <div className="value">{usd(token.volume_usd?.h24)}</div>
        </div>
        <div className="card stat">
          <div className="label">Market cap / FDV</div>
          <div className="value">
            {usd(token.market_cap_usd)} <span className="sub">/ {usd(token.fdv_usd)}</span>
          </div>
        </div>
        <div className="card stat">
          <div className="label">Holders</div>
          <div className="value">{info.holders ? info.holders.count.toLocaleString() : "—"}</div>
        </div>
        <div className="card stat">
          <div className="label">GT Score</div>
          <div className="value">{info.gt_score ? num(info.gt_score).toFixed(0) : "—"}</div>
          <div className="sub">GeckoTerminal trust score</div>
        </div>
      </div>

      <div className="cols" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="label sub">TRANSPARENT RISK SCORE</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
            <span className="score">{risk.score}</span>
            <span className="sub">/ 100 · {risk.band}</span>
          </div>
          <p className="sub">
            Starts at 100. Every deduction below names the CoinGecko field it came from — no black
            box.
          </p>
          {risk.deductions.length ? (
            <ul className="clean">
              {risk.deductions.map((d, i) => (
                <li key={i}>
                  <span>
                    {d.reason}
                    <br />
                    <span className="src">{d.source}</span>
                  </span>
                  <span className="deduct">−{d.points}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p>No deductions. Still do your own research.</p>
          )}
          {risk.positives.length > 0 && (
            <>
              <h3>Positives</h3>
              <ul className="clean">
                {risk.positives.map((p, i) => (
                  <li key={i}>
                    <span>✅ {p}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Security flags</h3>
            <ul className="clean">
              <li><span>Mint authority active</span><span>{flag(info.mint_authority)}</span></li>
              <li><span>Freeze authority active</span><span>{flag(info.freeze_authority)}</span></li>
              <li><span>Honeypot</span><span>{flag(info.is_honeypot)}</span></li>
              <li>
                <span>Developer holding</span>
                <span>
                  {info.developer_holding_percentage != null
                    ? `${num(info.developer_holding_percentage).toFixed(2)}%`
                    : "—"}
                </span>
              </li>
              {token.launchpad_details && (
                <li>
                  <span>Launchpad graduation</span>
                  <span>
                    {token.launchpad_details.completed
                      ? "✅ Graduated"
                      : `${token.launchpad_details.graduation_percentage.toFixed(0)}%`}
                  </span>
                </li>
              )}
            </ul>
            <p className="sub">Source: CoinGecko token info endpoint.</p>
          </div>

          {dist && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Holder concentration</h3>
              <ul className="clean">
                <li><span>Top 10</span><span>{num(dist.top_10).toFixed(1)}%</span></li>
                <li><span>11–20</span><span>{num(dist["11_20"]).toFixed(1)}%</span></li>
                <li><span>21–40</span><span>{num(dist["21_40"]).toFixed(1)}%</span></li>
                <li><span>Everyone else</span><span>{num(dist.rest).toFixed(1)}%</span></li>
              </ul>
            </div>
          )}
        </div>
      </div>

      <div className="cols" style={{ marginTop: 16 }}>
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Top holders</h3>
          <ul className="clean">
            {holders.slice(0, 10).map((h) => (
              <li key={h.rank}>
                <span>
                  #{h.rank}{" "}
                  <a
                    className="src"
                    href={`https://solscan.io/account/${h.address}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {shortAddr(h.address)}
                  </a>
                  {h.label ? <span className="badge" style={{ marginLeft: 6 }}>{h.label}</span> : null}
                </span>
                <span>
                  {num(h.percentage).toFixed(2)}% · {usd(h.value)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>Top pools</h3>
          <ul className="clean">
            {topPools.slice(0, 5).map((p) => (
              <li key={p.id}>
                <span>
                  {p.attributes.name}
                  <br />
                  <span className="sub">
                    {p.relationships.dex.data.id} · age {age(p.attributes.pool_created_at)}
                  </span>
                </span>
                <span>
                  {usd(p.attributes.reserve_in_usd)} liq
                  <br />
                  <span className={num(p.attributes.price_change_percentage?.h24) >= 0 ? "up" : "down"}>
                    {pct(p.attributes.price_change_percentage?.h24)} 24h
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {(info.websites?.length || info.twitter_handle || info.telegram_handle) && (
            <p className="sub">
              {info.websites?.map((w) => (
                <span key={w}>
                  <a href={w} target="_blank" rel="noreferrer">{w}</a>{" "}
                </span>
              ))}
              {info.twitter_handle && (
                <a href={`https://x.com/${info.twitter_handle}`} target="_blank" rel="noreferrer">
                  @{info.twitter_handle}
                </a>
              )}{" "}
              {info.telegram_handle && <span>tg: {info.telegram_handle}</span>}
            </p>
          )}
        </div>
      </div>

      {info.description && (
        <div className="card" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>About</h3>
          <p style={{ whiteSpace: "pre-wrap" }}>{info.description}</p>
          <p className="sub">Description via CoinGecko. Project claims are not verified by Scout.</p>
        </div>
      )}
    </main>
  );
}
