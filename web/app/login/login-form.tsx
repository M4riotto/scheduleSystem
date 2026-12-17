"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { authClient } from "@/lib/auth-client";
import { loginSchema } from "@/lib/validation/auth";
import { Button } from "@/app/_components/ui/button";
import { Input } from "@/app/_components/ui/input";
import { FormField } from "@/app/_components/shared/form";

type LoginData = z.infer<typeof loginSchema>;

const ERROR_FROM_QUERY: Record<string, string> = {
  disabled: "Seu acesso está desativado. Fale com o suporte.",
};

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState(ERROR_FROM_QUERY[searchParams.get("error") || ""] || "");
  const { register, handleSubmit, formState } = useForm<LoginData>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(data: LoginData) {
    setError("");
    const result = await authClient.signIn.email({ email: data.email, password: data.password });
    if (result.error) {
      setError(
        result.error.status === 429
          ? "Muitas tentativas. Aguarde um minuto e tente novamente."
          : "E-mail ou senha incorretos.",
      );
      return;
    }
    // O servidor decide o destino conforme o papel lido do banco
    router.replace("/");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <FormField label="E-mail" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" className="h-10" {...register("email")} />
      </FormField>
      <FormField label="Senha" htmlFor="password" error={formState.errors.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" className="h-10" {...register("password")} />
      </FormField>
      {error && (
        <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="h-10 w-full" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? "Entrando..." : "Entrar"}
      </Button>
      <Link href="/esqueci-senha" className="block text-center text-xs text-muted-foreground hover:text-foreground">
        Esqueci minha senha
      </Link>
    </form>
  );
}
