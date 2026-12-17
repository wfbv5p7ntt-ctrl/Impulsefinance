import { signOut } from "../actions";

export default function Page() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card max-w-md space-y-3 p-8">
        <h1 className="text-lg font-semibold">Aucun cabinet associé</h1>
        <p className="text-sm text-slate-600">
          Votre compte n'est rattaché à aucun cabinet. Demandez à un administrateur de vous inviter.
        </p>
        <form action={signOut}><button className="btn-ghost">Se déconnecter</button></form>
      </div>
    </main>
  );
}
