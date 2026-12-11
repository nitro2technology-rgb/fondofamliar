import "server-only";
import { hoyColombia } from "@/lib/format";
import { enviarPush } from "@/lib/push";
import { clienteAdmin } from "@/lib/supabase/admin";

// Notificaciones de Recuerdos alrededor de cada reunión:
//  - "vispera": 7 a. m. y 8 p. m. del día anterior.
//  - "reunion": 7 p. m. del día de la reunión.
//  - "despues": 7 a. m. del día siguiente, para ver las fotos de todos.
export type MomentoRecuerdos = "vispera" | "reunion" | "despues";

const DIAS: Record<MomentoRecuerdos, number> = { vispera: 1, reunion: 0, despues: -1 };

export async function avisarRecuerdos(momento: MomentoRecuerdos): Promise<number> {
  const db = clienteAdmin();
  const fecha = new Date(Date.parse(hoyColombia()) + DIAS[momento] * 86_400_000).toISOString().slice(0, 10);
  const { data: reunion } = await db.from("reuniones").select("id").eq("fecha", fecha).maybeSingle();
  if (!reunion) return 0;

  const mes = new Date(`${fecha}T12:00:00Z`).toLocaleDateString("es-CO", { month: "long", timeZone: "UTC" });
  const aviso = {
    vispera: { titulo: "📸 Mañana hay reunión: ¡toma fotos!", cuerpo: "Mañana podrás subirlas en la sección Recuerdos de la app.", url: "/recuerdos" },
    reunion: { titulo: "📸 Hoy: sube tus fotos de la reunión", cuerpo: "Compártelas en la sección Recuerdos de la app.", url: `/recuerdos/${reunion.id}` },
    despues: { titulo: `🖼️ Ver los recuerdos de la reunión de ${mes}`, cuerpo: "Mira las fotos del encuentro y sube las que te falten.", url: `/recuerdos/${reunion.id}` },
  }[momento];

  // Evita repetir el mismo aviso si la tarea se ejecuta dos veces (o ya se envió a mano).
  const { count } = await db
    .from("avisos")
    .select("id", { count: "exact", head: true })
    .eq("titulo", aviso.titulo)
    .gte("creado_en", new Date(Date.now() - 6 * 3_600_000).toISOString());
  if (count) return 0;

  return enviarPush(null, { ...aviso, tag: `recuerdos-${momento}` });
}
