import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext, canEdit } from "@/lib/org";
import { normalizeFormality } from "@/lib/legal/formality";
import { FormalityEditor } from "@/components/legal/FormalityEditor";
import { deleteFormality, duplicateFormality } from "@/app/juridique-actions";

export default async function FormalityPage({ params }: { params: { id: string } }) {
  const ctx = await getOrgContext();
  const supabase = createClient();
  const { data: row } = await supabase.from("formalities").select("id, title, status, data, dossiers(id, name, legal, pennylane_enabled)").eq("id", params.id).maybeSingle();
  if (!row) notFound();
  const d: any = row.dossiers;
  const { data: integ } = await supabase.rpc("org_integrations", { o: ctx.orgId }).maybeSingle();
  const i: any = integ ?? {};
  const editable = canEdit(ctx.role);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <Link href="/juridique" className="text-slate-500 hover:text-slate-800">← Formalités</Link>
        <span className="text-slate-300">/</span>
        <Link href={`/dossiers/${d.id}/juridique`} className="text-slate-500 hover:text-slate-800">{d.name}</Link>
        {editable && (
          <div className="ml-auto flex gap-1">
            <form action={duplicateFormality}><input type="hidden" name="id" value={row.id} /><button className="btn-ghost text-xs">Dupliquer</button></form>
            <form action={deleteFormality}><input type="hidden" name="id" value={row.id} /><button className="btn-danger text-xs">Supprimer</button></form>
          </div>
        )}
      </div>
      <FormalityEditor
        id={row.id} initialTitle={row.title} initial={normalizeFormality(row.data)} initialStatus={row.status}
        dossier={{ id: d.id, name: d.name, legal: d.legal, pennylane: !!d.pennylane_enabled }}
        integrations={{ yousign: !!i.yousign, yousignEnv: i.yousign_env ?? "sandbox", inpi: !!i.inpi, inpiEnv: i.inpi_env ?? "demo" }}
        readOnly={!editable}
      />
    </div>
  );
}
