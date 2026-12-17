import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "collaborateur" | "lecture";
export interface OrgContext {
  userId: string;
  email: string;
  orgId: string;
  orgName: string;
  role: Role;
  isPlatformAdmin: boolean;
  orgs: { id: string; name: string; role: Role }[];
}

export const ORG_COOKIE = "if_org";

/** Cabinet courant de l'utilisateur (cookie), ou le premier dont il est membre. */
export async function getOrgContext(): Promise<OrgContext> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/connexion");

  const { data: rows } = await supabase
    .from("memberships")
    .select("role, organizations(id, name)")
    .eq("user_id", auth.user.id);

  const orgs = (rows ?? [])
    .map((r: any) => ({ id: r.organizations?.id as string, name: r.organizations?.name as string, role: r.role as Role }))
    .filter((o) => o.id)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (orgs.length === 0) redirect("/sans-acces");

  const wanted = cookies().get(ORG_COOKIE)?.value;
  const current = orgs.find((o) => o.id === wanted) ?? orgs[0];

  const { data: pa } = await supabase.from("platform_admins").select("user_id").eq("user_id", auth.user.id).maybeSingle();

  return {
    userId: auth.user.id,
    email: auth.user.email ?? "",
    orgId: current.id,
    orgName: current.name,
    role: current.role,
    isPlatformAdmin: !!pa,
    orgs,
  };
}

export const canEdit = (role: Role) => role === "admin" || role === "collaborateur";
