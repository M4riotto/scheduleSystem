import { redirect } from "next/navigation";
import { getOptionalSessionUser, homePathForRole } from "@/lib/auth-guards";

export default async function RootPage() {
  const user = await getOptionalSessionUser();
  redirect(user ? homePathForRole(user.role) : "/login");
}
