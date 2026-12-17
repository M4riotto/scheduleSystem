"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { authClient } from "@/lib/auth-client";
import { resetSchema } from "@/lib/validation/auth";
import { FormField } from "@/app/_components/shared/form";
import { Input } from "@/app/_components/ui/input";
import { Button } from "@/app/_components/ui/button";

type ResetData = z.infer<typeof resetSchema>;

export default function ResetForm() {
  const token = useSearchParams().get("token") || "";
  const [status, setStatus] = useState<"idle" | "done" | "error">("idle");
  const { register, handleSubmit, formState } = useForm<ResetData>({ resolver: zodResolver(resetSchema) });

  if (!token) {
    return (
      <p className="text-sm">
        Link inválido ou expirado. <Link href="/esqueci-senha" className="text-primary hover:underline">Peça um novo link</Link>.
      </p>
    );
  }

  async function onSubmit(data: ResetData) {
    const result = await authClient.resetPassword({ newPassword: data.password, token });
    setStatus(result.error ? "error" : "done");
  }

  if (status === "done") {
    return (
      <p className="text-sm">
        Senha alterada! <Link href="/login" className="text-primary hover:underline">Entrar agora</Link>.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <FormField label="Nova senha" htmlFor="password" error={formState.errors.password?.message}>
        <Input id="password" type="password" autoComplete="new-password" className="h-10" {...register("password")} />
      </FormField>
      <FormField label="Confirmar senha" htmlFor="confirm" error={formState.errors.confirm?.message}>
        <Input id="confirm" type="password" autoComplete="new-password" className="h-10" {...register("confirm")} />
      </FormField>
      {status === "error" && (
        <p className="text-xs text-destructive">
          Link inválido ou expirado. <Link href="/esqueci-senha" className="underline">Peça um novo</Link>.
        </p>
      )}
      <Button type="submit" className="h-10 w-full" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? "Salvando..." : "Salvar nova senha"}
      </Button>
    </form>
  );
}
