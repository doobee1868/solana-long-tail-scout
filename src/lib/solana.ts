// Read-only Solana wallet holdings via public JSON-RPC, server-side only.
//
// Scout never connects a wallet, never asks for a signature and never touches
// funds: the user pastes a public address and we read its token accounts with
// `getTokenAccountsByOwner` (SPL Token + Token-2022 programs, jsonParsed)
// plus `getBalance` for native SOL.
//
// Public endpoints are rate-limited and may answer 403/429 (Solana's own docs
// say they are not intended for production), so requests try each endpoint in
// turn and the page shows a clear failure state if all of them refuse. Set
// SOLANA_RPC_URL to your own RPC endpoint (e.g. a free Helius/QuickNode URL)
// for reliable production use; it is tried first.

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

const PUBLIC_ENDPOINTS = [
  "https://api.mainnet-beta.solana.com",
  "https://solana-rpc.publicnode.com",
];

export interface Holding {
  mint: string;
  /** UI amount (already divided by 10^decimals), summed across accounts. */
  amount: number;
  decimals: number;
  /** How many token accounts hold this mint. */
  accounts: number;
  program: "spl-token" | "token-2022";
}

export interface WalletHoldings {
  address: string;
  solBalance: number;
  slot: number | null;
  /** Host of the RPC endpoint that answered, for transparency. */
  rpcHost: string;
  holdings: Holding[];
  /** Token accounts with a zero balance that were filtered out. */
  emptyAccounts: number;
}

export class RpcUnavailableError extends Error {
  constructor(public tried: string[]) {
    super(
      `Solana RPC unavailable (tried ${tried.join(", ")}). Public endpoints ` +
        `rate-limit and sometimes block server IPs; set SOLANA_RPC_URL to your ` +
        `own RPC endpoint and retry.`
    );
    this.name = "RpcUnavailableError";
  }
}

interface RpcResponse<T> {
  result?: T;
  error?: { code: number; message: string };
}

async function rpcCall<T>(endpoint: string, method: string, params: unknown[]): Promise<T> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = (await res.json()) as RpcResponse<T>;
  if (json.error) throw new Error(`RPC ${json.error.code}: ${json.error.message}`);
  if (json.result === undefined) throw new Error("Empty RPC result");
  return json.result;
}

interface TokenAccountsResult {
  context: { slot: number };
  value: {
    pubkey: string;
    account: {
      data: {
        parsed?: {
          info?: {
            mint?: string;
            tokenAmount?: { uiAmount: number | null; decimals: number };
          };
        };
      };
    };
  }[];
}

async function holdingsFrom(endpoint: string, address: string): Promise<WalletHoldings> {
  const [balance, spl, t22] = await Promise.all([
    rpcCall<{ context: { slot: number }; value: number }>(endpoint, "getBalance", [address]),
    rpcCall<TokenAccountsResult>(endpoint, "getTokenAccountsByOwner", [
      address,
      { programId: TOKEN_PROGRAM },
      { encoding: "jsonParsed" },
    ]),
    rpcCall<TokenAccountsResult>(endpoint, "getTokenAccountsByOwner", [
      address,
      { programId: TOKEN_2022_PROGRAM },
      { encoding: "jsonParsed" },
    ]),
  ]);

  const byMint = new Map<string, Holding>();
  let emptyAccounts = 0;
  const ingest = (result: TokenAccountsResult, program: Holding["program"]) => {
    for (const entry of result.value) {
      const info = entry.account.data.parsed?.info;
      const mint = info?.mint;
      const uiAmount = info?.tokenAmount?.uiAmount;
      if (!mint || uiAmount === null || uiAmount === undefined) continue;
      if (uiAmount === 0) {
        emptyAccounts++;
        continue;
      }
      const existing = byMint.get(mint);
      if (existing) {
        existing.amount += uiAmount;
        existing.accounts++;
      } else {
        byMint.set(mint, {
          mint,
          amount: uiAmount,
          decimals: info.tokenAmount?.decimals ?? 0,
          accounts: 1,
          program,
        });
      }
    }
  };
  ingest(spl, "spl-token");
  ingest(t22, "token-2022");

  return {
    address,
    solBalance: balance.value / 1e9,
    slot: spl.context?.slot ?? balance.context?.slot ?? null,
    rpcHost: new URL(endpoint).host,
    holdings: [...byMint.values()],
    emptyAccounts,
  };
}

/** Holdings for a wallet address, trying each configured RPC endpoint. */
export async function getWalletHoldings(address: string): Promise<WalletHoldings> {
  const configured = process.env.SOLANA_RPC_URL?.trim();
  const endpoints = [...(configured ? [configured] : []), ...PUBLIC_ENDPOINTS];
  const tried: string[] = [];
  for (const endpoint of endpoints) {
    try {
      return await holdingsFrom(endpoint, address);
    } catch {
      tried.push(new URL(endpoint).host);
    }
  }
  throw new RpcUnavailableError(tried);
}
