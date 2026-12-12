import type { Metadata } from "next";
import "./globals.css";
import SearchBar from "@/components/SearchBar";

export const metadata: Metadata = {
  title: "Solana Long-Tail Scout",
  description:
    "Due-diligence briefs for long-tail Solana tokens: liquidity, holder concentration, security flags and a transparent risk score. Data by CoinGecko.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="wrap">
          <header className="top">
            <a className="logo" href="/">
              Solana Long-Tail <span>Scout</span>
            </a>
            <SearchBar />
          </header>
          <nav className="nav">
            <a href="/">🏠 Pools</a>
            <a href="/watchlist">⭐ Watchlist</a>
            <a href="/wallet">👛 Wallet (read-only)</a>
          </nav>
          <p className="tagline">
            Plain-language due diligence for long-tail Solana tokens — every number sourced, every
            risk deduction explained.
          </p>
          {children}
          <footer>
            Market data provided by{" "}
            <a href="https://www.coingecko.com" target="_blank" rel="noreferrer">
              CoinGecko
            </a>{" "}
            (CoinGecko Onchain API). Not financial advice. Long-tail tokens can go to zero —
            always verify contract addresses yourself.
          </footer>
        </div>
      </body>
    </html>
  );
}
