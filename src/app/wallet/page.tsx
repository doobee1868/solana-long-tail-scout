"use client";

// Read-only wallet view: paste any public Solana address, see its holdings,
// jump to a brief per token. Scout never connects a wallet, never requests a
// signature and cannot move funds — this page only reads public chain data
// (Solana RPC) and CoinGecko market data.

import { useState } from "react";
import WatchButton from "@/components/WatchButton";
import { isValidSolanaAddress } from "@/lib/base58";
import type { TokenSummary } from "@/lib/summary";
import { pct, price, shortAddr, usd } from "@/lib/format";

interface HoldingRow {
  mint: string;
  amount: number;
  decimals: number;
  accounts: number;
  program: string;
  summary: TokenSummary | null;
  valueUsd: number | null;
}

interface WalletResponse {
  live: boolean;
  address: string;
  solBalance: number;
  solPriceUsd: number | null;
  slot: number | null;
  rpcHost: string;
  emptyAccounts: number;
  holdings: HoldingRow[];
  knownValueUsd: number;
  unpricedCount: number;
  enrichedCount: number;
}

function amountFmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (n >= 1) return n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  return n.toPrecision(3);
}

export default function WalletPage() {
  const [address, setAddress] = useState("");
  const [result, setResult] = useState<WalletResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = address.trim();
    setResult(null);
    if (!isValidSolanaAddress(v)) {
      setError("That is not a valid Solana wallet address (base58 that decodes to 32 bytes).");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/wallet?address=${encodeURIComponent(v)}`);
      const json = (await res.json()) as WalletResponse & { error?: string };
      if (!res.ok) {
        setError(json.error ?? `Lookup failed (HTTP ${res.status}).`);
      } else {
        setResult(json);
      }
    } catch {
      setError("Could not reach the Scout server. Check your connection and retry.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main>
      <h2>👛 Wallet holdings (read-only)</h2>
      <div className="card" style={{ marginBottom: 16 }}>
        <strong>Read-only, always.</strong>{" "}
        <span className="sub" style={{ fontSize: 13 }}>
          Paste any public Solana address. Scout reads its token accounts from Solana RPC and
          prices them with CoinGecko. It never connects your wallet, never asks for a signature,
          and cannot move funds. Never paste a seed phrase or private key anywhere — Scout will
          never ask for one.
        </span>
      </div>

      <form className="search" onSubmit={submit} style={{ marginBottom: 16 }}>
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="Paste a Solana wallet address…"
          aria-label="Solana wallet address"
          spellCheck={false}
        />
        <button type="submit" disabled={loading}>
          {loading ? "Reading chain…" : "View holdings"}
        </button>
      </form>

      {error && (
        <div className="card">
          <strong>Lookup failed.</strong>
          <p className="sub" style={{ fontSize: 13 }}>
            {error}
          </p>
        </div>
      )}

      {result && (
        <>
          {!result.live && (
            <p>
              <span className="badge demo">Demo market data</span>{" "}
              <span className="sub">
                Holdings below are real on-chain balances, but token names/prices come from
                captured CoinGecko fixtures (no COINGECKO_API_KEY configured), so most tokens will
                show as unpriced. Set the key for live pricing.
              </span>
            </p>
          )}
          <div className="grid">
            <div className="card stat">
              <div className="label">Wallet</div>
              <div className="value" style={{ fontSize: 15 }}>
                <a
                  className="src"
                  href={`https://solscan.io/account/${result.address}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {shortAddr(result.address)} ↗
                </a>
              </div>
              <div className="sub">
                via {result.rpcHost}
                {result.slot ? ` · slot ${result.slot.toLocaleString()}` : ""}
              </div>
            </div>
            <div className="card stat">
              <div className="label">SOL balance</div>
              <div className="value">{amountFmt(result.solBalance)} SOL</div>
              <div className="sub">
                {result.solPriceUsd != null
                  ? `≈ ${usd(result.solPriceUsd * result.solBalance)}`
                  : "price unavailable"}
              </div>
            </div>
            <div className="card stat">
              <div className="label">Known value (priced tokens + SOL)</div>
              <div className="value">{usd(result.knownValueUsd)}</div>
              <div className="sub">
                {result.holdings.length} token{result.holdings.length === 1 ? "" : "s"} held
                {result.unpricedCount > 0
                  ? ` · ${result.unpricedCount} unpriced (no CoinGecko data)`
                  : ""}
                {result.emptyAccounts > 0 ? ` · ${result.emptyAccounts} empty accounts hidden` : ""}
              </div>
            </div>
          </div>

          {result.holdings.length === 0 ? (
            <div className="card" style={{ marginTop: 16 }}>
              This wallet holds no SPL or Token-2022 tokens (only its SOL balance above).
            </div>
          ) : (
            <div className="card" style={{ overflowX: "auto", padding: 4, marginTop: 16 }}>
              <table>
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Amount</th>
                    <th>Price</th>
                    <th>24h</th>
                    <th>Value</th>
                    <th>Brief</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {result.holdings.map((h) => {
                    const s = h.summary;
                    const change24 = s?.change.h24 ?? null;
                    return (
                      <tr key={h.mint}>
                        <td>
                          <span className="token-cell">
                            {s?.imageUrl ? <img src={s.imageUrl} alt="" width={28} height={28} /> : null}
                            <span>
                              <span className="sym">{s ? `${s.name} (${s.symbol})` : "Unknown token"}</span>
                              <br />
                              <span className="sub src">
                                {shortAddr(h.mint)}
                                {h.program === "token-2022" ? " · Token-2022" : ""}
                                {h.accounts > 1 ? ` · ${h.accounts} accounts` : ""}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td>{amountFmt(h.amount)}</td>
                        <td>{s?.priceUsd != null ? price(s.priceUsd) : "—"}</td>
                        <td className={change24 != null && change24 < 0 ? "down" : "up"}>
                          {change24 != null ? pct(change24) : "—"}
                        </td>
                        <td>{h.valueUsd != null ? usd(h.valueUsd) : "unpriced"}</td>
                        <td>
                          <a href={`/token/${h.mint}`} style={{ color: "var(--accent)", fontWeight: 700 }}>
                            Brief →
                          </a>
                        </td>
                        <td>
                          <WatchButton
                            address={h.mint}
                            symbol={s?.symbol ?? shortAddr(h.mint)}
                            name={s?.name ?? "Unknown token"}
                            imageUrl={s?.imageUrl ?? null}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="sub" style={{ marginTop: 12 }}>
            Balances: Solana RPC <span className="src">getTokenAccountsByOwner</span> +{" "}
            <span className="src">getBalance</span> via {result.rpcHost}. Names, prices and 24h
            change: CoinGecko Onchain API. “Unpriced” means CoinGecko has no market data for that
            mint — the on-chain amount is still real.
          </p>
        </>
      )}
    </main>
  );
}
