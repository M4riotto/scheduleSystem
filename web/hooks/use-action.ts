"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/app/_components/ui/toast";

type Result<T> = { success: true; data: T; message?: string } | { success: false; error: string };

/** Executa uma Server Action com toast de sucesso/erro e refresh da página */
export function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  function run<T>(
    action: () => Promise<Result<T>>,
    options: { key?: string; onSuccess?: (data: T) => void; refresh?: boolean; silent?: boolean } = {},
  ) {
    setBusyKey(options.key ?? "default");
    startTransition(async () => {
      try {
        const result = await action();
        if (result.success) {
          if (result.message && !options.silent) toast.success(result.message);
          options.onSuccess?.(result.data);
          if (options.refresh !== false) router.refresh();
        } else {
          toast.error(result.error);
        }
      } catch {
        toast.error("Falha de conexão. Tente novamente.");
      } finally {
        setBusyKey(null);
      }
    });
  }

  return { run, pending, busyKey };
}
