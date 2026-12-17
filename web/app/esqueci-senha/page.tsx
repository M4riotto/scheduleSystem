"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { authClient } from "@/lib/auth-client";
import { forgotSchema } from "@/lib/validation/auth";
import { AuthShell } from "@/app/_components/shared/auth-shell";
import { FormField } from "@/app/_components/shared/form";
import { Input } from "@/app/_components/ui/input";
import { Button } from "@/app/_components/ui/button";

type ForgotData = z.infer<typeof forgotSchema>;

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState } = useForm<ForgotData>({ resolver: zodResolver(forgotSchema) });

  async function onSubmit(data: ForgotData) {
    await authClient.requestPasswordReset({ email: data.email, redirectTo: "/redefinir-senha" });
    // Mesma resposta exista ou não a conta (evita descobrir e-mails cadastrados)
    setSent(true);
  }

  return (
    <AuthShell title="Recuperar senha" description="Enviaremos um link para você criar uma nova senha.">
      {sent ? (
        <div className="space-y-4 text-sm">
          <p>Se o e-mail estiver cadastrado, você vai receber o link em alguns minutos. Ele vale por 1 hora.</p>
          <Link href="/login" className="text-xs text-primary hover:underline">Voltar para o login</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <FormField label="E-mail" htmlFor="email" error={formState.errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" className="h-10" {...register("email")} />
          </FormField>
          <Button type="submit" className="h-10 w-full" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? "Enviando..." : "Enviar link"}
          </Button>
          <Link href="/login" className="block text-center text-xs text-muted-foreground hover:text-foreground">
            Voltar para o login
          </Link>
        </form>
      )}
    </AuthShell>
  );
}
