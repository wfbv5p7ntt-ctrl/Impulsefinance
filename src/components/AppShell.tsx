import Link from "next/link";
import { signOut, switchOrg } from "@/app/actions";
import type { OrgContext } from "@/lib/org";

export function AppShell({ ctx, children }: { ctx: OrgContext; children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-6 px-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-brand-700 text-xs font-bold text-white">IF</span>
            <span className="text-sm font-semibold text-slate-900">Impulse Finance</span>
          </Link>
          <nav className="flex gap-1 text-sm">
            <Link href="/" className="btn-ghost">Outils financiers</Link>
            <Link href="/juridique" className="btn-ghost">Outils juridiques</Link>
            {ctx.role === "admin" || ctx.isPlatformAdmin ? (
              <Link href="/parametres" className="btn-ghost">Paramètres</Link>
            ) : null}
          </nav>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {ctx.orgs.length > 1 ? (
              <form action={switchOrg} className="flex items-center gap-1">
                <select name="orgId" defaultValue={ctx.orgId} className="input py-1">
                  {ctx.orgs.map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
                <button className="btn-ghost">Changer</button>
              </form>
            ) : (
              <span className="font-medium text-slate-700">{ctx.orgName}</span>
            )}
            <Link href="/compte" className="text-slate-500 hover:text-slate-800">{ctx.email}</Link>
            <form action={signOut}><button className="btn-ghost">Déconnexion</button></form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[1400px] px-4 py-6">{children}</main>
    </div>
  );
}
