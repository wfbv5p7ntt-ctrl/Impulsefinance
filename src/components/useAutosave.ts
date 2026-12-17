"use client";

import { useEffect, useRef, useState } from "react";
import { saveProject } from "@/app/actions";

export type SaveStatus = "saved" | "dirty" | "saving" | "error";

/** Enregistre le projet 1 s après la dernière modification. */
export function useAutosave(projectId: string, name: string, data: unknown, readOnly: boolean): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const lastSaved = useRef(JSON.stringify([name, data]));

  useEffect(() => {
    if (readOnly) return;
    const snapshot = JSON.stringify([name, data]);
    if (snapshot === lastSaved.current) return;
    setStatus("dirty");
    const t = setTimeout(async () => {
      setStatus("saving");
      const r = await saveProject(projectId, name, data);
      if (r.ok) lastSaved.current = snapshot;
      setStatus(r.ok ? "saved" : "error");
    }, 1000);
    return () => clearTimeout(t);
  }, [data, name, projectId, readOnly]);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (status !== "saved") e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [status]);

  return status;
}

export const STATUS_LABEL: Record<SaveStatus, string> = {
  saved: "Enregistré",
  dirty: "Modifications…",
  saving: "Enregistrement…",
  error: "⚠ Échec de l'enregistrement",
};
