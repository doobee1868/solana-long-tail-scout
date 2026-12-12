"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SearchBar() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault();
        const v = q.trim();
        if (!v) return;
        if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v)) router.push(`/token/${v}`);
        else router.push(`/search?q=${encodeURIComponent(v)}`);
      }}
    >
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search ticker or paste a Solana contract address…"
        aria-label="Search token"
      />
      <button type="submit">Scout</button>
    </form>
  );
}
