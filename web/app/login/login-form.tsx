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
import { Eye, EyeOff, Loader2 } from "lucide-react";

type LoginData = z.infer<typeof loginSchema>;

const ERROR_FROM_QUERY: Record<string, string> = {
  disabled: "Seu acesso está desativado. Fale com o suporte.",
};

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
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
        <Input id="email" type="email" autoComplete="email" inputMode="email" placeholder="voce@empresa.com.br"
          className="h-11" autoFocus {...register("email")} />
      </FormField>
      <FormField label="Senha" htmlFor="password" error={formState.errors.password?.message}>
        <div className="relative">
          <Input id="password" type={showPassword ? "text" : "password"} autoComplete="current-password"
            className="h-11 pr-11" {...register("password")} />
          <button type="button" onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
            className="absolute inset-y-0 right-1 flex w-9 items-center justify-center rounded-full text-muted-foreground hover:text-foreground">
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </FormField>
      <div className="-mt-1 flex justify-end">
        <Link href="/esqueci-senha" className="text-xs font-medium text-primary hover:underline">
          Esqueci minha senha
        </Link>
      </div>
      {error && (
        <p role="alert" className="rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="h-11 w-full" disabled={formState.isSubmitting}>
        {formState.isSubmitting ? <><Loader2 className="size-4 animate-spin" /> Entrando…</> : "Entrar"}
      </Button>
      <p className="pt-2 text-center text-xs text-muted-foreground">
        Primeiro acesso? Use a senha temporária que enviamos por e-mail e WhatsApp.
      </p>
    </form>
  );
}
