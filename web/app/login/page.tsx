import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getOptionalSessionUser, homePathForRole } from "@/lib/auth-guards";
import { AuthShell } from "@/app/_components/shared/auth-shell";
import LoginForm from "./login-form";

export const metadata = { title: "Entrar" };

export default async function LoginPage() {
  const user = await getOptionalSessionUser();
  if (user) redirect(homePathForRole(user.role));

  return (
    <AuthShell title="Entrar" description="Acesse o painel ou a sua Área do Cliente.">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
