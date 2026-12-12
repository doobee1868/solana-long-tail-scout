// Base58 validation for Solana addresses (wallet pubkeys and token mints).
// A valid Solana address is base58 that decodes to exactly 32 bytes — a
// length/charset check alone accepts strings that are not real pubkeys.

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const INDEX = new Map([...ALPHABET].map((c, i) => [c, i]));

/** Decode base58 to bytes, or null if any character is outside the alphabet. */
export function decodeBase58(s: string): Uint8Array | null {
  if (!s) return null;
  let zeros = 0;
  while (zeros < s.length && s[zeros] === "1") zeros++;
  // Big-endian base conversion into a byte array.
  const bytes: number[] = [];
  for (let i = zeros; i < s.length; i++) {
    const digit = INDEX.get(s[i]);
    if (digit === undefined) return null;
    let carry = digit;
    for (let j = bytes.length - 1; j >= 0; j--) {
      carry += 58 * bytes[j];
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.unshift(carry & 0xff);
      carry >>= 8;
    }
  }
  const out = new Uint8Array(zeros + bytes.length);
  out.set(bytes, zeros);
  return out;
}

/** True when `s` is a base58 string decoding to a 32-byte Solana pubkey. */
export function isValidSolanaAddress(s: string): boolean {
  const v = s.trim();
  if (v.length < 32 || v.length > 44) return false;
  const decoded = decodeBase58(v);
  return decoded !== null && decoded.length === 32;
}
