"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Camera, X } from "lucide-react";

// Panfleto emergente: sale cada vez que se entra a la app (y al volver tras un rato en segundo plano).
// No se muestra dentro de Recuerdos para no tapar la subida de fotos.
export default function PanfletoRecuerdos({ esHoy, fecha, desde, href }: { esHoy: boolean; fecha: string; desde: string | null; href: string }) {
  const [cerrado, setCerrado] = useState(false);
  const ruta = usePathname();

  useEffect(() => {
    let salio = 0;
    const alCambiar = () => {
      if (document.visibilityState === "hidden") salio = Date.now();
      else if (salio && Date.now() - salio > 60_000) setCerrado(false);
    };
    document.addEventListener("visibilitychange", alCambiar);
    return () => document.removeEventListener("visibilitychange", alCambiar);
  }, []);

  if (cerrado || ruta.startsWith("/recuerdos")) return null;
  const cerrar = () => setCerrado(true);
  return (
    <div role="dialog" aria-modal="true" aria-label="Sube tus fotos de la reunión" className="fixed inset-0 z-[52] flex items-center justify-center bg-black/75 p-6">
      <div className="relative w-full max-w-sm overflow-hidden rounded-[32px] bg-gradient-to-br from-[#0b7a57] to-[#0e3b2e] p-7 text-center text-white shadow-2xl">
        <div aria-hidden className="pointer-events-none absolute -left-10 -top-10 size-40 rounded-full bg-[#ffb547]/30 blur-2xl" />
        <button type="button" onClick={cerrar} aria-label="Cerrar" className="absolute right-4 top-4 z-10 grid size-10 place-items-center rounded-full bg-white/20">
          <X size={20} />
        </button>
        <div className="relative space-y-5 pt-6">
          <p className="mx-auto w-fit rounded-full bg-[#ffb547] px-4 py-1 text-xs font-extrabold uppercase tracking-widest text-black">
            {esHoy ? "¡Hoy hay reunión!" : "Mañana hay reunión"}
          </p>
          <span className="mx-auto grid size-24 -rotate-6 place-items-center rounded-3xl bg-white text-[#0b7a57] shadow-xl">
            <Camera size={48} />
          </span>
          <div className="space-y-2">
            <h2 className="text-3xl font-extrabold leading-tight">Guardemos el recuerdo</h2>
            <p className="text-sm opacity-90">
              {!esHoy
                ? `El ${fecha} toma fotos del encuentro: podrás subirlas en la sección «Recuerdos» desde las ${desde}. Hasta 5 por persona.`
                : desde
                  ? `Toma fotos del encuentro: desde las ${desde} podrás subirlas en la sección «Recuerdos». Hasta 5 por persona.`
                  : "Toma fotos del encuentro y súbelas en la sección «Recuerdos». Hasta 5 por persona."}
            </p>
          </div>
          <Link href={href} onClick={cerrar} className="block rounded-full bg-white py-3.5 text-sm font-bold text-black">
            {desde ? "Ver Recuerdos" : "Subir mis fotos"}
          </Link>
        </div>
      </div>
    </div>
  );
}
