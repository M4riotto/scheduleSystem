"use client";

import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useState } from "react";

/** Busca por código (CH-, FAT-, CTR-, PRJ-), nome de cliente, e-mail ou documento */
export function GlobalSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");

  return (
    <form
      className="relative w-full max-w-md"
      onSubmit={(event) => {
        event.preventDefault();
        const value = query.trim();
        if (value.length >= 2) router.push(`/busca?q=${encodeURIComponent(value)}`);
      }}
    >
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        maxLength={80}
        placeholder="Buscar protocolo (CH-…), fatura, contrato, cliente…"
        className="h-9 w-full rounded-xl border border-input bg-input/30 pl-9 pr-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      />
    </form>
  );
}
