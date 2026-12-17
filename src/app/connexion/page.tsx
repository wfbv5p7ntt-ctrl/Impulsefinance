"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Suspense } from "react";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setMsg("Identifiants incorrects.");
    router.replace(params.get("suite") || "/");
    router.refresh();
  }

  async function magicLink() {
    if (!email) return setMsg("Saisissez votre e-mail.");
    setBusy(true);
    const { error } = await createClient().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setBusy(false);
    setMsg(error ? "Adresse inconnue : l'accès se fait sur invitation." : "Lien de connexion envoyé par e-mail.");
  }

  return (
    <form onSubmit={login} className="card w-full max-w-sm space-y-4 p-8">
      <div>
        <div className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">Impulse Finance</div>
        <h1 className="mt-1 text-xl font-semibold text-slate-900">Espace outils financiers</h1>
        <p className="mt-1 text-sm text-slate-500">Accès réservé aux collaborateurs et cabinets partenaires.</p>
      </div>
      <div>
        <label className="label">E-mail</label>
        <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div>
        <label className="label">Mot de passe</label>
        <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {msg && <p className="text-sm text-slate-600">{msg}</p>}
      <button className="btn-primary w-full justify-center" disabled={busy}>Se connecter</button>
      <button type="button" className="btn-ghost w-full justify-center" onClick={magicLink} disabled={busy}>
        Recevoir un lien de connexion
      </button>
    </form>
  );
}

export default function Page() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 to-brand-700 p-4">
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
