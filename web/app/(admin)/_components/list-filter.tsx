"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Input } from "@/app/_components/ui/input";
import { NativeSelect } from "@/app/_components/shared/form";
import { Button } from "@/app/_components/ui/button";

/** Filtro de lista via query string (?q=&status=) — a filtragem acontece no servidor */
export function ListFilter({ placeholder, statusOptions }: { placeholder: string; statusOptions?: Record<string, string> }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  const [status, setStatus] = useState(params.get("status") ?? "");

  function apply(nextStatus = status) {
    const search = new URLSearchParams();
    if (query.trim()) search.set("q", query.trim());
    if (nextStatus) search.set("status", nextStatus);
    router.push(`${pathname}${search.size ? `?${search}` : ""}`);
  }

  return (
    <form
      className="flex flex-col gap-2 sm:flex-row"
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
    >
      <Input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={80} placeholder={placeholder} className="sm:max-w-sm" />
      {statusOptions && (
        <NativeSelect
          value={status}
          className="sm:w-48"
          onChange={(event) => {
            setStatus(event.target.value);
            apply(event.target.value);
          }}
        >
          <option value="">Todos os status</option>
          {Object.entries(statusOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </NativeSelect>
      )}
      <Button type="submit" variant="outline">Filtrar</Button>
    </form>
  );
}
