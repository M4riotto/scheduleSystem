import { Suspense } from "react";
import { AuthShell } from "@/app/_components/shared/auth-shell";
import ResetForm from "./reset-form";

export const metadata = { title: "Nova senha" };

export default function ResetPasswordPage() {
  return (
    <AuthShell title="Criar nova senha" description="Use ao menos 8 caracteres, com letras e números.">
      <Suspense>
        <ResetForm />
      </Suspense>
    </AuthShell>
  );
}
