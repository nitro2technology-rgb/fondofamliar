import AvatarSocio from "@/components/AvatarSocio";
import { solicitudesQueAlcanzan } from "@/lib/cola";
import { fechaCorta, pesos } from "@/lib/format";
import { clienteAdmin } from "@/lib/supabase/admin";

// Cola de préstamos visible para todos los asociados: quién espera, cuánto pidió y en qué puesto va.
// Usa el cliente de servicio porque cada asociado solo puede leer lo suyo; aquí se expone únicamente
// nombre, monto, estado y fecha. Solo debe mostrarse en páginas que ya exigen sesión.
export default async function ColaPrestamos({ miId, ocultarVacia = false }: { miId: string; ocultarVacia?: boolean }) {
  const db = clienteAdmin();
  const [{ data, error }, { data: caja }] = await Promise.all([
    db
      .from("prestamos")
      .select("id, asociado_id, monto, estado, radicado_en, perfiles!prestamos_asociado_id_fkey(nombre)")
      .in("estado", ["radicado", "aprobado"])
      .order("radicado_en"),
    db.rpc("caja_disponible"),
  ]);
  if (error) return null;
  const cola = data ?? [];
  if (cola.length === 0 && ocultarVacia) return null;
  const alcanzan = solicitudesQueAlcanzan(Number(caja ?? 0), cola);

  return (
    <section className="space-y-2">
      <h2 className="px-1 text-lg font-semibold">Cola de préstamos</h2>
      {cola.map((x, i) => {
        const nombre = (x.perfiles as unknown as { nombre: string } | null)?.nombre ?? "Asociado";
        const mio = x.asociado_id === miId;
        return (
          <div key={x.id} className={`flex items-center gap-3 rounded-2xl bg-card p-3 text-sm ${mio ? "ring-2 ring-accent" : ""}`}>
            <span className="w-5 shrink-0 text-center font-bold text-muted">{i + 1}</span>
            <AvatarSocio nombre={nombre} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{mio ? `${nombre} (tú)` : nombre}</p>
              <p className="text-xs text-muted">
                {x.estado === "aprobado" ? "Aprobado" : "En votación"} · {fechaCorta(x.radicado_en.slice(0, 10))}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="font-semibold">{pesos(Number(x.monto))}</p>
              <p className={`text-xs ${alcanzan.has(x.id) ? "text-accent" : "text-muted"}`}>
                {alcanzan.has(x.id) ? "Hay saldo" : "Espera saldo"}
              </p>
            </div>
          </div>
        );
      })}
      <p className="px-1 text-xs text-muted">
        {cola.length === 0
          ? "No hay nadie en cola: si pides ahora quedas de primero."
          : `Si pides ahora quedas en el puesto ${cola.length + 1}. El orden es por llegada; si una solicitud no alcanza con la caja, las menores que sí alcancen se desembolsan antes.`}
      </p>
    </section>
  );
}
