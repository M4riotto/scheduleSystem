import { NextRequest, NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

const handler = toNextJsHandler(auth);

/**
 * Cadastro público DESATIVADO. Contas de clientes são criadas só pelo painel do admin
 * (auth.api.signUpEmail no servidor, que não passa por esta rota HTTP).
 */
export const GET = handler.GET;

export async function POST(request: NextRequest) {
  if (request.nextUrl.pathname.includes("/sign-up")) {
    return NextResponse.json({ error: "Cadastro público desativado." }, { status: 403 });
  }
  return handler.POST(request);
}
