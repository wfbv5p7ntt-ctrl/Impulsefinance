import { createClient } from "@/lib/supabase/server";
import { updateProfile } from "@/app/actions";

export default async function Compte({ searchParams }: { searchParams: { ok?: string; erreur?: string } }) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from("profiles").select("full_name, email").eq("id", auth.user!.id).maybeSingle();
  return (
    <form action={updateProfile} className="card mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-lg font-semibold">Mon compte</h1>
      <p className="text-sm text-slate-500">{profile?.email ?? auth.user?.email}</p>
      {searchParams.ok && <p className="rounded bg-emerald-50 p-2 text-sm text-emerald-700">Enregistré.</p>}
      {searchParams.erreur && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{searchParams.erreur}</p>}
      <div>
        <label className="label">Nom complet</label>
        <input name="fullName" className="input" defaultValue={profile?.full_name ?? ""} />
      </div>
      <div>
        <label className="label">Nouveau mot de passe</label>
        <input name="password" type="password" className="input" autoComplete="new-password" placeholder="10 caractères minimum" />
      </div>
      <button className="btn-primary">Enregistrer</button>
    </form>
  );
}
