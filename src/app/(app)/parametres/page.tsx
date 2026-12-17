import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext } from "@/lib/org";
import { createPartnerFirm, inviteMember, removeMember, updateMemberRole } from "@/app/actions";
import { saveIntegrations } from "@/app/juridique-actions";
import { BrandingForm } from "@/components/BrandingForm";
import { normalizeBranding } from "@/lib/branding";

const ROLES = [
  { v: "admin", l: "Administrateur" },
  { v: "collaborateur", l: "Collaborateur" },
  { v: "lecture", l: "Lecture seule" },
];

export default async function Parametres() {
  const ctx = await getOrgContext();
  if (ctx.role !== "admin" && !ctx.isPlatformAdmin) redirect("/");
  const supabase = createClient();
  const { data: members } = await supabase
    .from("memberships")
    .select("user_id, role, profiles:user_id(email, full_name)")
    .eq("org_id", ctx.orgId);
  const { data: org } = await supabase.from("organizations").select("branding").eq("id", ctx.orgId).single();
  const { data: firms } = ctx.isPlatformAdmin
    ? await supabase.from("organizations").select("id, name, created_at").order("name")
    : { data: null };

  const { data: integ } = await supabase.rpc("org_integrations", { o: ctx.orgId }).maybeSingle();
  const i: any = integ ?? {};

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {ctx.role === "admin" && <BrandingForm initial={normalizeBranding(org?.branding, ctx.orgName)} />}
      {ctx.role === "admin" && (
        <form action={saveIntegrations} className="card space-y-4 p-5">
          <div className="font-medium">Intégrations — outils juridiques</div>
          <p className="text-xs text-slate-500">Les clés restent côté serveur et ne sont jamais réaffichées. Laisser un champ vide conserve la valeur enregistrée.</p>
          <div className="space-y-2 rounded-md bg-slate-50 p-3">
            <div className="flex items-center gap-2 text-sm font-medium">Yousign <span className={`rounded px-1.5 text-xs ${i.yousign ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-500"}`}>{i.yousign ? "configuré" : "non configuré"}</span></div>
            <input name="yousign_api_key" type="password" autoComplete="off" className="input" placeholder="Clé API Yousign" />
            <input name="yousign_webhook_secret" type="password" autoComplete="off" className="input" placeholder="Secret du webhook (https://<site>/api/yousign/webhook)" />
            <select name="yousign_env" defaultValue={i.yousign_env ?? "sandbox"} className="input"><option value="sandbox">Bac à sable (tests)</option><option value="prod">Production</option></select>
          </div>
          <div className="space-y-2 rounded-md bg-slate-50 p-3">
            <div className="flex items-center gap-2 text-sm font-medium">INPI — RNE et guichet unique <span className={`rounded px-1.5 text-xs ${i.inpi ? "bg-emerald-50 text-emerald-700" : "bg-slate-200 text-slate-500"}`}>{i.inpi ? "configuré" : "non configuré"}</span></div>
            <input name="inpi_login" autoComplete="off" className="input" placeholder="Identifiant du compte e-procédures INPI" />
            <input name="inpi_password" type="password" autoComplete="off" className="input" placeholder="Mot de passe" />
            <select name="inpi_env" defaultValue={i.inpi_env ?? "demo"} className="input"><option value="demo">Démonstration (tests)</option><option value="prod">Production</option></select>
          </div>
          <button className="btn-primary">Enregistrer</button>
        </form>
      )}
      <section className="card">
        <div className="border-b border-slate-200 px-5 py-3 font-medium">Utilisateurs — {ctx.orgName}</div>
        <ul className="divide-y divide-slate-100">
          {(members ?? []).map((m: any) => (
            <li key={m.user_id} className="flex flex-wrap items-center gap-2 px-5 py-3 text-sm">
              <div className="mr-auto">
                <div className="font-medium">{m.profiles?.full_name || m.profiles?.email}</div>
                <div className="text-xs text-slate-400">{m.profiles?.email}</div>
              </div>
              {m.user_id === ctx.userId ? (
                <span className="text-xs text-slate-500">Vous · {ROLES.find((r) => r.v === m.role)?.l}</span>
              ) : (
                <>
                  <form action={updateMemberRole} className="flex gap-1">
                    <input type="hidden" name="userId" value={m.user_id} />
                    <select name="role" defaultValue={m.role} className="input py-1 text-xs">
                      {ROLES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
                    </select>
                    <button className="btn-ghost text-xs">OK</button>
                  </form>
                  <form action={removeMember}>
                    <input type="hidden" name="userId" value={m.user_id} />
                    <button className="btn-danger text-xs">Retirer</button>
                  </form>
                </>
              )}
            </li>
          ))}
        </ul>
        {ctx.role === "admin" && (
          <form action={inviteMember} className="flex flex-wrap items-end gap-2 border-t border-slate-200 p-5">
            <div className="flex-1">
              <label className="label">Inviter un utilisateur</label>
              <input name="email" type="email" className="input" placeholder="prenom.nom@impulse-finance.fr" required />
            </div>
            <select name="role" className="input w-auto" defaultValue="collaborateur">
              {ROLES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
            </select>
            <button className="btn-primary">Inviter</button>
          </form>
        )}
      </section>

      {ctx.isPlatformAdmin && (
        <section className="card">
          <div className="border-b border-slate-200 px-5 py-3 font-medium">Cabinets confrères</div>
          <p className="px-5 pt-4 text-sm text-slate-500">
            Chaque cabinet dispose d'un espace privé et étanche : ses dossiers ne sont visibles ni par vous ni par les autres cabinets
            (sauf si vous en êtes membre).
          </p>
          <ul className="divide-y divide-slate-100 px-5 py-2">
            {(firms ?? []).map((f: any) => (
              <li key={f.id} className="flex justify-between py-2 text-sm">
                <span className="font-medium">{f.name}</span>
                <span className="text-xs text-slate-400">depuis le {new Date(f.created_at).toLocaleDateString("fr-FR")}</span>
              </li>
            ))}
          </ul>
          <form action={createPartnerFirm} className="space-y-2 border-t border-slate-200 p-5">
            <label className="label">Ouvrir un accès confrère</label>
            <input name="name" className="input" placeholder="Nom du cabinet" required />
            <input name="email" type="email" className="input" placeholder="E-mail de son administrateur" required />
            <button className="btn-primary">Créer l'espace et inviter</button>
          </form>
        </section>
      )}
    </div>
  );
}
