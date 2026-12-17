"use client";

/** Charge une image, la réduit (côté navigateur) et la renvoie en data URL. */
async function toDataUrl(file: File, maxSize: number): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const ratio = Math.min(1, maxSize / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * ratio);
    c.height = Math.round(img.height * ratio);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return file.type === "image/png" || file.type === "image/svg+xml" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function ImageInput({ value, onChange, label, maxSize = 600, dark }: { value: string | null; onChange: (v: string | null) => void; label: string; maxSize?: number; dark?: boolean }) {
  return (
    <div>
      <span className="label">{label}</span>
      <div className="flex items-center gap-3">
        <div className={`flex h-16 w-32 items-center justify-center overflow-hidden rounded border border-dashed border-slate-300 ${dark ? "bg-slate-700" : "bg-white"}`}>
          {value ? <img src={value} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-slate-400">Aucune</span>}
        </div>
        <label className="btn-ghost cursor-pointer border border-slate-200">
          Choisir…
          <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) onChange(await toDataUrl(f, maxSize));
            e.target.value = "";
          }} />
        </label>
        {value && <button type="button" className="btn-danger" onClick={() => onChange(null)}>Retirer</button>}
      </div>
    </div>
  );
}
