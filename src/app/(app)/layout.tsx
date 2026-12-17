import { AppShell } from "@/components/AppShell";
import { getOrgContext } from "@/lib/org";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const ctx = await getOrgContext();
  return <AppShell ctx={ctx}>{children}</AppShell>;
}
