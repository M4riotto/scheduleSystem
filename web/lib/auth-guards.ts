import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ADMIN_HOME_PATH, PORTAL_PATH } from "@/lib/config/app";
import { CompanyStatus } from "@prisma/client";

/**
 * Autorização no servidor.
 *
 * Toda Server Action exportada é um endpoint público (pode ser chamada via POST
 * direto). Por isso CADA action chama requireAdmin() ou requireClient() — proteger
 * só a página não basta. O papel é sempre lido do banco, nunca do cookie.
 */
export type AppRole = "ADMIN" | "CLIENT";
const KNOWN_ROLES: AppRole[] = ["ADMIN", "CLIENT"];

export class AuthorizationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: AppRole;
}

export interface ClientContext extends AuthenticatedUser {
  contactId: string;
  companyId: string;
  companyName: string;
  contactPhone: string | null;
}

async function readSessionUser(): Promise<AuthenticatedUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) return null;

  const databaseUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true },
  });
  const role = (databaseUser?.role || "").toUpperCase() as AppRole;
  if (!databaseUser || !KNOWN_ROLES.includes(role)) return null;

  return { id: databaseUser.id, name: databaseUser.name, email: databaseUser.email, role };
}

async function loadClientContext(user: AuthenticatedUser): Promise<ClientContext | null> {
  const contact = await prisma.contact.findUnique({
    where: { userId: user.id },
    select: {
      id: true,
      phone: true,
      companyId: true,
      company: { select: { name: true, status: true } },
    },
  });
  if (!contact || contact.company.status === CompanyStatus.INACTIVE) return null;

  return {
    ...user,
    contactId: contact.id,
    companyId: contact.companyId,
    companyName: contact.company.name,
    contactPhone: contact.phone,
  };
}

// ---------- Para Server Actions / Route Handlers (lançam erro) ----------

export async function requireAdmin(): Promise<AuthenticatedUser> {
  const user = await readSessionUser();
  if (!user) throw new AuthorizationError("Sessão expirada. Faça login novamente.");
  if (user.role !== "ADMIN") throw new AuthorizationError("Acesso negado.");
  return user;
}

export async function requireClient(): Promise<ClientContext> {
  const user = await readSessionUser();
  if (!user) throw new AuthorizationError("Sessão expirada. Faça login novamente.");
  if (user.role !== "CLIENT") throw new AuthorizationError("Acesso negado.");
  const context = await loadClientContext(user);
  if (!context) throw new AuthorizationError("Seu acesso está desativado. Fale com o suporte.");
  return context;
}

/** Admin ou cliente (usado em rotas de download que atendem os dois) */
export async function requireAnyUser(): Promise<
  { kind: "ADMIN"; user: AuthenticatedUser } | { kind: "CLIENT"; user: ClientContext }
> {
  const user = await readSessionUser();
  if (!user) throw new AuthorizationError("Sessão expirada. Faça login novamente.");
  if (user.role === "ADMIN") return { kind: "ADMIN", user };
  const context = await loadClientContext(user);
  if (!context) throw new AuthorizationError("Acesso negado.");
  return { kind: "CLIENT", user: context };
}

// ---------- Para páginas e layouts (redirecionam) ----------

export function homePathForRole(role?: string | null): string {
  return role?.toUpperCase() === "ADMIN" ? ADMIN_HOME_PATH : PORTAL_PATH;
}

export async function pageRequireAdmin(): Promise<AuthenticatedUser> {
  const user = await readSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect(PORTAL_PATH);
  return user;
}

export async function pageRequireClient(): Promise<ClientContext> {
  const user = await readSessionUser();
  if (!user) redirect("/login");
  if (user.role === "ADMIN") redirect(ADMIN_HOME_PATH);
  const context = await loadClientContext(user);
  if (!context) redirect("/login?error=disabled");
  return context;
}

export async function getOptionalSessionUser(): Promise<AuthenticatedUser | null> {
  return readSessionUser();
}
