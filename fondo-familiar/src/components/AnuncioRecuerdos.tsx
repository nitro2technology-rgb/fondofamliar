import { crearClienteServidor } from "@/lib/supabase/server";
import { fechaCorta, hoyColombia } from "@/lib/format";
import { albumAbierto, horaApertura } from "@/lib/recuerdos";
import PanfletoRecuerdos from "./PanfletoRecuerdos";

// Anuncio de Recuerdos: solo aparece la víspera y el día de cada reunión.
export default async function AnuncioRecuerdos() {
  const supabase = await crearClienteServidor();
  const hoy = hoyColombia();
  const manana = new Date(Date.parse(hoy) + 86_400_000).toISOString().slice(0, 10);
  const { data } = await supabase.from("reuniones").select("id, fecha, hora").in("fecha", [hoy, manana]).order("fecha").limit(1);
  const reunion = data?.[0];
  if (!reunion) return null;
  const esHoy = reunion.fecha === hoy;
  return <PanfletoRecuerdos esHoy={esHoy} fecha={fechaCorta(reunion.fecha)} desde={albumAbierto(reunion.fecha, reunion.hora) ? null : horaApertura(reunion.fecha, reunion.hora)} href={esHoy ? `/recuerdos/${reunion.id}` : "/recuerdos"} />;
}
