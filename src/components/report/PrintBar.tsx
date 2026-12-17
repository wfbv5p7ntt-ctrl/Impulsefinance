"use client";

export function PrintBar({ backHref, fileName }: { backHref: string; fileName: string }) {
  return (
    <div className="no-print sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur">
      <a href={backHref} className="btn-ghost">← Retour au projet</a>
      <span className="text-sm text-slate-500">Aperçu du rapport</span>
      <button
        className="btn-primary ml-auto"
        onClick={() => {
          const t = document.title;
          document.title = fileName; // nom proposé pour le PDF
          window.print();
          setTimeout(() => { document.title = t; }, 500);
        }}
      >
        Télécharger le PDF
      </button>
    </div>
  );
}
