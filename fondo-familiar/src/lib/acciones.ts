"use server";

import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { crearClienteServidor } from "@/lib/supabase/server";
import { clienteAdmin } from "@/lib/supabase/admin";
import { requerirAdmin, requerirPerfil, requerirSesion as requerirSesionPerfil } from "@/lib/auth";
import { hoyColombia, pesos } from "@/lib/format";
import { enviarCorreos, plantilla, plantillaBienvenida } from "@/lib/correo";
import { resumenPrestamo } from "@/lib/cuentas";
import { solicitudesQueAlcanzan } from "@/lib/cola";
import { cicloCerrado, datosCierre, plazoVencido } from "@/lib/cierre";
import { gmfPorPagar } from "@/lib/prestamos";
import { enviarPush, enviarPushAdmins } from "@/lib/push";
import { albumAbierto } from "@/lib/recuerdos";

export type EstadoForm = { error?: string; ok?: boolean };

const CELULAR = /^3\d{9}$/;
const limpiarCelular = (v: FormDataEntryValue | null) =>
  String(v ?? "").replace(/\D/g, "").replace(/^57(?=3\d{9}$)/, "");

export async function cerrarSesion() {
  const supabase = await crearClienteServidor();
  await supabase.auth.signOut();
  redirect("/login");
}

// Primer ingreso: solo con el celular. Funciona mientras la cuenta no haya sido completada.
export async function primerIngreso(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const celular = limpiarCelular(formData.get("celular"));
  if (!CELULAR.test(celular)) return { error: "Escribe tu celular de 10 dígitos." };

  const admin = clienteAdmin();
  const { data: perfil, error: errorConsulta } = await admin
    .from("perfiles")
    .select("id, activo, primer_ingreso_completo")
    .eq("celular", celular)
    .maybeSingle();

  if (errorConsulta) {
    console.error("primerIngreso: fallo la consulta de perfiles", errorConsulta.message);
    return { error: "Error del servidor al verificar tu celular. Avisa a un administrador." };
  }
  if (!perfil) {
    // Con una clave sin permisos de administrador, RLS devuelve vacío sin error: se comprueba aparte.
    const { error: errorClave } = await admin.auth.admin.listUsers({ perPage: 1 });
    if (errorClave) {
      console.error("primerIngreso: SUPABASE_SERVICE_ROLE_KEY no es válida", errorClave.message);
      return { error: "Error de configuración del servidor (clave de administración). Avisa a un administrador." };
    }
  }
  if (!perfil || !perfil.activo) return { error: "Ese celular no está registrado en el fondo." };
  if (perfil.primer_ingreso_completo) {
    return { error: "Tu cuenta ya está activada. Ingresa con tu correo y contraseña." };
  }

  const { data: usuario } = await admin.auth.admin.getUserById(perfil.id);
  const email = usuario.user?.email;
  if (!email) return { error: "No se pudo iniciar. Avisa a un administrador." };

  const { data: enlace, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !enlace) return { error: "No se pudo iniciar. Intenta de nuevo." };

  const supabase = await crearClienteServidor();
  const { error: errorSesion } = await supabase.auth.verifyOtp({
    token_hash: enlace.properties.hashed_token,
    type: "magiclink",
  });
  if (errorSesion) return { error: "No se pudo iniciar. Intenta de nuevo." };

  redirect("/completar-cuenta");
}

// Segundo paso del primer ingreso: correo real y contraseña propia.
export async function completarCuenta(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const supabase = await crearClienteServidor();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const correo = String(formData.get("correo") ?? "").trim().toLowerCase();
  const clave = String(formData.get("clave") ?? "");
  const confirmar = String(formData.get("confirmar") ?? "");
  const cuentaPago = String(formData.get("cuenta_pago") ?? "").trim().slice(0, 120);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return { error: "Escribe un correo válido." };
  if (clave.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  if (clave !== confirmar) return { error: "Las contraseñas no coinciden." };
  if (cuentaPago.length < 3) return { error: "Escribe la cuenta o llave donde recibirás tus pagos." };

  const admin = clienteAdmin();
  const { data: perfil } = await admin
    .from("perfiles")
    .select("primer_ingreso_completo, nombre")
    .eq("id", user.id)
    .single();
  // Evita usar esta acción para cambiar el correo de una cuenta ya completada.
  if (perfil?.primer_ingreso_completo) redirect("/");

  const { error } = await admin.auth.admin.updateUserById(user.id, {
    email: correo,
    password: clave,
    email_confirm: true,
  });
  if (error) {
    return {
      error: /already|registered|exists/i.test(error.message)
        ? "Ese correo ya está en uso."
        : "No se pudo guardar. Intenta de nuevo.",
    };
  }

  await admin.from("perfiles").update({ correo, cuenta_pago: cuentaPago, primer_ingreso_completo: true }).eq("id", user.id);
  await supabase.auth.signInWithPassword({ email: correo, password: clave });
  // Correo de bienvenida (si falla, la cuenta ya quedó lista).
  await enviarCorreos([correo], "¡Bienvenido al Fondo Familiar!", plantillaBienvenida(perfil?.nombre ?? "")).catch(() => undefined);
  redirect("/elegir-panel");
}

// Cuenta o llave donde el asociado recibe sus pagos (la ven quienes deben consignarle).
export async function guardarCuentaPago(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const perfil = await requerirPerfil();
  const cuenta = String(formData.get("cuenta_pago") ?? "").trim().slice(0, 120);
  if (cuenta.length < 3) return { error: "Escribe tu cuenta o llave." };

  // Los asociados no tienen permiso de escritura sobre perfiles; se actualiza solo su propia fila.
  const { error } = await clienteAdmin().from("perfiles").update({ cuenta_pago: cuenta }).eq("id", perfil.id);
  if (error) return { error: "No se pudo guardar. Intenta de nuevo." };
  revalidatePath("/perfil");
  revalidatePath("/");
  return { ok: true };
}

// ───────── Panel de administración ─────────
export async function actualizarAsociado(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await requerirAdmin();

  const id = String(formData.get("id"));
  const celularTexto = String(formData.get("celular") ?? "").trim();
  const celular = celularTexto ? limpiarCelular(celularTexto) : null;
  const ciudad = String(formData.get("ciudad") ?? "").trim() || null;
  const cuentaPago = String(formData.get("cuenta_pago") ?? "").trim().slice(0, 120) || null;

  if (celular && !CELULAR.test(celular)) return { error: "Celular de 10 dígitos que empiece por 3." };

  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("perfiles").update({ celular, ciudad, cuenta_pago: cuentaPago }).eq("id", id);
  if (error) {
    return { error: error.code === "23505" ? "Ese celular ya lo tiene otro asociado." : "No se pudo guardar." };
  }
  revalidatePath("/admin/asociados");
  return { ok: true };
}

// Permite que la persona vuelva a usar "Primer ingreso" (por ejemplo, si olvidó su contraseña).
export async function reiniciarPrimerIngreso(formData: FormData) {
  await requerirAdmin();
  const supabase = await crearClienteServidor();
  await supabase
    .from("perfiles")
    .update({ primer_ingreso_completo: false })
    .eq("id", String(formData.get("id")));
  revalidatePath("/admin/asociados");
}

// ───────── Cuotas y aportes (tesorero / contador / fiscal) ─────────
export async function registrarAporte(formData: FormData) {
  const admin = await requerirAdmin();
  const tipo = String(formData.get("tipo"));
  if (tipo !== "inicial" && tipo !== "tecnologico") return;
  const clave = tipo === "inicial" ? "aporte_inicial" : "aporte_tecnologico";
  const supabase = await crearClienteServidor();
  const { data: parametro } = await supabase.from("parametros").select("valor").eq("clave", clave).single();
  await supabase.from("aportes_unicos").insert({
    asociado_id: String(formData.get("asociado_id")),
    tipo,
    monto: Number(parametro?.valor ?? 0),
    fecha_pago: String(formData.get("fecha") ?? "") || hoyColombia(),
    registrado_por: admin.id,
  });
  revalidatePath("/admin/aportes");
}

export async function deshacerAporte(formData: FormData) {
  await requerirAdmin();
  const supabase = await crearClienteServidor();
  await supabase.from("aportes_unicos").delete().eq("id", String(formData.get("id")));
  revalidatePath("/admin/aportes");
}

// ───────── Captura mensual de la cuenta NU ─────────
export async function subirCaptura(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const admin = await requerirAdmin();
  const mes = String(formData.get("mes") ?? ""); // YYYY-MM
  const archivo = formData.get("archivo");
  const saldoTexto = String(formData.get("saldo") ?? "").replace(/\D/g, "");

  if (!/^\d{4}-\d{2}$/.test(mes)) return { error: "Elige el mes." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Adjunta la captura de pantalla." };
  if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen." };
  if (archivo.size > 8 * 1024 * 1024) return { error: "La imagen pesa más de 8 MB." };

  const supabase = await crearClienteServidor();
  const { data: previa } = await supabase
    .from("capturas_cuenta")
    .select("ruta_archivo")
    .eq("periodo", `${mes}-01`)
    .maybeSingle();
  const ruta = `${mes}/${Date.now()}-${archivo.name.replace(/[^\w.-]/g, "_")}`;
  const { error: errorSubida } = await supabase.storage.from("capturas-nu").upload(ruta, archivo);
  if (errorSubida) return { error: "No se pudo subir la imagen." };

  const { error } = await supabase.from("capturas_cuenta").upsert(
    {
      periodo: `${mes}-01`,
      ruta_archivo: ruta,
      saldo_declarado: saldoTexto ? Number(saldoTexto) : null,
      subido_por: admin.id,
      subido_en: new Date().toISOString(),
    },
    { onConflict: "periodo" },
  );
  if (error) return { error: "No se pudo guardar el registro." };
  if (previa?.ruta_archivo) await supabase.storage.from("capturas-nu").remove([previa.ruta_archivo]);
  revalidatePath("/admin/capturas");
  return { ok: true };
}

// Corrige una captura ya subida: cambia el saldo declarado y, si se adjunta, reemplaza la imagen.
export async function editarCaptura(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const admin = await requerirAdmin();
  const periodo = String(formData.get("periodo") ?? "");
  const archivo = formData.get("archivo");
  const saldoTexto = String(formData.get("saldo") ?? "").replace(/\D/g, "");
  if (!/^\d{4}-\d{2}-01$/.test(periodo)) return { error: "Captura no válida." };

  const supabase = await crearClienteServidor();
  const { data: previa } = await supabase.from("capturas_cuenta").select("ruta_archivo").eq("periodo", periodo).maybeSingle();
  if (!previa) return { error: "La captura ya no existe." };

  const cambios: Record<string, unknown> = {
    saldo_declarado: saldoTexto ? Number(saldoTexto) : null,
    subido_por: admin.id,
  };
  let rutaNueva: string | null = null;
  if (archivo instanceof File && archivo.size > 0) {
    if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen." };
    if (archivo.size > 8 * 1024 * 1024) return { error: "La imagen pesa más de 8 MB." };
    rutaNueva = `${periodo.slice(0, 7)}/${Date.now()}-${archivo.name.replace(/[^\w.-]/g, "_")}`;
    const { error: errorSubida } = await supabase.storage.from("capturas-nu").upload(rutaNueva, archivo);
    if (errorSubida) return { error: "No se pudo subir la imagen." };
    cambios.ruta_archivo = rutaNueva;
    cambios.subido_en = new Date().toISOString();
  }

  const { error } = await supabase.from("capturas_cuenta").update(cambios).eq("periodo", periodo);
  if (error) return { error: "No se pudo guardar el cambio." };
  if (rutaNueva) await supabase.storage.from("capturas-nu").remove([previa.ruta_archivo]);
  revalidatePath("/admin/capturas");
  return { ok: true };
}

export async function eliminarCaptura(periodo: string): Promise<EstadoForm> {
  await requerirAdmin();
  const supabase = await crearClienteServidor();
  const { data: previa } = await supabase.from("capturas_cuenta").select("ruta_archivo").eq("periodo", periodo).maybeSingle();
  if (!previa) return { ok: true };
  const { error } = await supabase.from("capturas_cuenta").delete().eq("periodo", periodo);
  if (error) return { error: "No se pudo eliminar." };
  await supabase.storage.from("capturas-nu").remove([previa.ruta_archivo]);
  revalidatePath("/admin/capturas");
  return { ok: true };
}

// Avisa a los directivos de cada comprobante subido: bandeja y push siempre; por correo solo a quien no
// tiene notificaciones activas en ningún dispositivo (el plan gratis de Resend permite 100 correos al día).
// Sin `tag`, para que cada aviso suene y no reemplace al anterior. Si falla, el pago ya quedó registrado.
async function avisarAdminsPago(titulo: string, cuerpo: string, url: string) {
  try {
    await enviarPushAdmins({ titulo, cuerpo, url });
    const db = clienteAdmin();
    const [{ data: admins }, { data: subs }] = await Promise.all([
      db.from("perfiles").select("id, correo").in("rol", ["tesorero", "contador", "fiscal"]).eq("activo", true),
      db.from("push_suscripciones").select("asociado_id"),
    ]);
    const conPush = new Set((subs ?? []).map((x) => x.asociado_id));
    await enviarCorreos(
      (admins ?? []).filter((a) => !conPush.has(a.id)).map((a) => a.correo),
      titulo,
      plantilla(titulo, [cuerpo], { texto: "Revisar pagos", ruta: url }),
    );
  } catch (e) {
    console.error("Aviso de comprobante falló", e);
  }
}

// ───────── Pagos reportados por los asociados ─────────
// El asociado sube el comprobante de lo que pagó (al fondo y/o a quien tiene la cadena ese mes).
export async function reportarPago(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const perfil = await requerirPerfil();
  const cuotaId = String(formData.get("cuota_id") ?? "");
  const tipo = String(formData.get("tipo") ?? "");
  const archivo = formData.get("archivo");

  if (tipo !== "fondo" && tipo !== "cadena") return { error: "Tipo de pago no válido." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Adjunta la captura del pago." };
  if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen (pantallazo o foto del comprobante)." };
  if (archivo.size > 8 * 1024 * 1024) return { error: "La imagen pesa más de 8 MB." };

  const supabase = await crearClienteServidor();
  const { data: cuota } = await supabase
    .from("cuotas")
    .select("id, periodo, ahorro, cadena, juegos, estado")
    .eq("id", cuotaId)
    .eq("asociado_id", perfil.id)
    .maybeSingle();
  if (!cuota) return { error: "No se encontró la cuota." };
  if (cuota.estado === "pagada") return { error: "Esta cuota ya está registrada como pagada." };

  const monto = tipo === "fondo" ? Number(cuota.ahorro) + Number(cuota.juegos) : Number(cuota.cadena);
  if (monto <= 0) return { error: "Este mes no tienes que pagar esa parte." };

  const { data: previo } = await supabase
    .from("pagos_reportados")
    .select("estado, ruta_archivo")
    .eq("cuota_id", cuotaId)
    .eq("tipo", tipo)
    .maybeSingle();
  if (previo?.estado === "aprobado") return { error: "Este pago ya fue aprobado." };

  const ruta = `${perfil.id}/${cuotaId}-${tipo}-${Date.now()}.jpg`;
  const { error: errorSubida } = await supabase.storage.from("comprobantes-pago").upload(ruta, archivo);
  if (errorSubida) return { error: "No se pudo subir la imagen." };

  const { error } = await supabase.from("pagos_reportados").upsert(
    {
      cuota_id: cuotaId,
      asociado_id: perfil.id,
      tipo,
      monto,
      ruta_archivo: ruta,
      subido_por: perfil.id,
      estado: "pendiente",
      nota: null,
      creado_en: new Date().toISOString(),
      revisado_por: null,
      revisado_en: null,
    },
    { onConflict: "cuota_id,tipo" },
  );
  if (error) {
    await supabase.storage.from("comprobantes-pago").remove([ruta]);
    return { error: "No se pudo registrar el pago." };
  }
  if (previo?.ruta_archivo) await supabase.storage.from("comprobantes-pago").remove([previo.ruta_archivo]);
  await avisarAdminsPago("Comprobante por revisar", `${perfil.nombre} subió su comprobante de ${tipo === "fondo" ? "fondo" : "cadena"} por ${pesos(monto)}.`, `/admin/pagos?tipo=cuota&filtro=todos&periodo=${cuota.periodo}`);
  revalidatePath("/pagos");
  revalidatePath("/admin/pagos");
  return { ok: true };
}

// La cuota queda pagada cuando el pago al fondo y (si tiene cadena) el de la cadena están aprobados.
// Si se deshace una aprobación, vuelve a pendiente.
async function sincronizarCuota(db: SupabaseClient, cuotaId: string, usuarioId: string, estabaAprobado: boolean) {
  const [{ data: cuota }, { data: pagos }] = await Promise.all([
    db.from("cuotas").select("cadena, estado").eq("id", cuotaId).single(),
    db.from("pagos_reportados").select("tipo, estado").eq("cuota_id", cuotaId),
  ]);
  const aprobado = (t: string) => (pagos ?? []).some((x) => x.tipo === t && x.estado === "aprobado");
  const completa = aprobado("fondo") && (Number(cuota?.cadena ?? 0) === 0 || aprobado("cadena"));

  if (completa && cuota?.estado !== "pagada") {
    await db.from("cuotas").update({ estado: "pagada", fecha_pago: hoyColombia(), registrado_por: usuarioId }).eq("id", cuotaId);
  } else if (!completa && estabaAprobado && cuota?.estado === "pagada") {
    await db.from("cuotas").update({ estado: "pendiente", fecha_pago: null, registrado_por: usuarioId }).eq("id", cuotaId);
  }
}

// Quien tiene el turno de cadena confirma (o niega) haber recibido el pago de cada socio.
// Basta una de las dos partes: la confirmación del receptor o la aprobación de un administrador.
export async function confirmarRecepcion(
  pagoId: string,
  decision: "recibido" | "no_recibido" | "deshacer",
): Promise<EstadoForm> {
  const perfil = await requerirPerfil();
  const db = clienteAdmin();

  const { data: pago } = await db
    .from("pagos_reportados")
    .select("cuota_id, tipo, estado, revisado_por")
    .eq("id", pagoId)
    .maybeSingle();
  if (!pago || pago.tipo !== "cadena") return { error: "El pago ya no existe." };

  const { data: cuota } = await db.from("cuotas").select("periodo").eq("id", pago.cuota_id).single();
  const { data: turnos } = await db.from("cadena_turnos").select("fecha_reunion").eq("asociado_id", perfil.id);
  const esMiTurno = (turnos ?? []).some((t) => t.fecha_reunion.slice(0, 7) === cuota?.periodo.slice(0, 7));
  if (!esMiTurno) return { error: "Solo quien tiene el turno de este mes puede confirmar." };

  let cambios: Record<string, unknown>;
  if (decision === "recibido") {
    cambios = { estado: "aprobado", nota: null, revisado_por: perfil.id, revisado_en: new Date().toISOString() };
  } else if (decision === "no_recibido") {
    if (pago.estado === "aprobado" && pago.revisado_por !== perfil.id) {
      return { error: "Un administrador ya aprobó este pago. Avísale para revisarlo." };
    }
    cambios = { estado: "rechazado", nota: "El receptor indica que no lo recibió", revisado_por: perfil.id, revisado_en: new Date().toISOString() };
  } else {
    if (pago.estado !== "pendiente" && pago.revisado_por !== perfil.id) return { error: "Solo puedes deshacer tus propias confirmaciones." };
    cambios = { estado: "pendiente", nota: null, revisado_por: null, revisado_en: null };
  }

  const { error } = await db.from("pagos_reportados").update(cambios).eq("id", pagoId);
  if (error) return { error: "No se pudo guardar." };
  await sincronizarCuota(db, pago.cuota_id, perfil.id, pago.estado === "aprobado");
  revalidatePath("/recibos");
  revalidatePath("/admin/pagos");
  revalidatePath("/pagos");
  revalidatePath("/");
  return { ok: true };
}

// Un administrador sube el comprobante de un asociado que no supo hacerlo. Sin comprobante no hay aprobación.
// Se usa el cliente de servicio porque la política de almacenamiento solo deja subir a la carpeta propia.
export async function subirComprobanteAdmin(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const admin = await requerirAdmin();
  const cuotaId = String(formData.get("cuota_id") ?? "");
  const tipo = String(formData.get("tipo") ?? "");
  const archivo = formData.get("archivo");

  if (tipo !== "fondo" && tipo !== "cadena") return { error: "Tipo de pago no válido." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Adjunta la captura del pago." };
  if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen (pantallazo o foto del comprobante)." };
  if (archivo.size > 8 * 1024 * 1024) return { error: "La imagen pesa más de 8 MB." };

  const db = clienteAdmin();
  const { data: cuota } = await db
    .from("cuotas")
    .select("id, asociado_id, periodo, ahorro, cadena, juegos, estado, perfiles!cuotas_asociado_id_fkey(nombre)")
    .eq("id", cuotaId)
    .maybeSingle();
  if (!cuota) return { error: "No se encontró la cuota." };
  if (cuota.estado === "pagada") return { error: "Esta cuota ya está registrada como pagada." };

  const monto = tipo === "fondo" ? Number(cuota.ahorro) + Number(cuota.juegos) : Number(cuota.cadena);
  if (monto <= 0) return { error: "Esa parte no aplica para este asociado en este mes." };

  const { data: previo } = await db
    .from("pagos_reportados")
    .select("estado, ruta_archivo")
    .eq("cuota_id", cuotaId)
    .eq("tipo", tipo)
    .maybeSingle();
  if (previo?.estado === "aprobado") return { error: "Este pago ya fue aprobado." };

  const ruta = `${cuota.asociado_id}/${cuotaId}-${tipo}-${Date.now()}.jpg`;
  const { error: errorSubida } = await db.storage.from("comprobantes-pago").upload(ruta, archivo);
  if (errorSubida) return { error: "No se pudo subir la imagen." };

  const { error } = await db.from("pagos_reportados").upsert(
    {
      cuota_id: cuotaId,
      asociado_id: cuota.asociado_id,
      tipo,
      monto,
      ruta_archivo: ruta,
      subido_por: admin.id,
      estado: "pendiente",
      nota: null,
      creado_en: new Date().toISOString(),
      revisado_por: null,
      revisado_en: null,
    },
    { onConflict: "cuota_id,tipo" },
  );
  if (error) {
    await db.storage.from("comprobantes-pago").remove([ruta]);
    return { error: "No se pudo registrar el pago." };
  }
  if (previo?.ruta_archivo) await db.storage.from("comprobantes-pago").remove([previo.ruta_archivo]);
  const deudor = (cuota.perfiles as unknown as { nombre: string } | null)?.nombre ?? "un asociado";
  await avisarAdminsPago("Comprobante por revisar", `${admin.nombre} subió el comprobante de ${tipo === "fondo" ? "fondo" : "cadena"} de ${deudor} por ${pesos(monto)}.`, `/admin/pagos?tipo=cuota&filtro=todos&periodo=${cuota.periodo}`);
  revalidatePath("/admin/pagos");
  revalidatePath("/pagos");
  return { ok: true };
}

// Un solo comprobante para varias personas (efectivo recolectado por alguien que transfirió todo junto).
// La imagen se copia en la carpeta de cada asociado marcado y cada pago queda pendiente de aprobar.
export async function subirPagoGrupal(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const admin = await requerirAdmin();
  const periodo = String(formData.get("periodo") ?? "");
  const tipo = String(formData.get("tipo") ?? "");
  const archivo = formData.get("archivo");
  const ids = [...new Set(formData.getAll("asociados").map(String))];
  const recolector = String(formData.get("recolector_id") ?? "") || null;
  const descripcion = String(formData.get("descripcion") ?? "").trim().slice(0, 120) || `Pago dividido en ${ids.length}`;

  if (tipo !== "fondo" && tipo !== "cadena") return { error: "Tipo de pago no válido." };
  if (!/^\d{4}-\d{2}-01$/.test(periodo)) return { error: "Mes no válido." };
  if (ids.length === 0) return { error: "Marca al menos un asociado." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Adjunta la captura del pago." };
  if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen (pantallazo o foto del comprobante)." };
  if (archivo.size > 8 * 1024 * 1024) return { error: "La imagen pesa más de 8 MB." };

  const db = clienteAdmin();
  const { data: cuotas } = await db
    .from("cuotas")
    .select("id, asociado_id, ahorro, cadena, juegos, estado")
    .eq("periodo", periodo)
    .in("asociado_id", ids);

  let registrados = 0;
  const omitidos: string[] = [];
  for (const cuota of cuotas ?? []) {
    const monto = tipo === "fondo" ? Number(cuota.ahorro) + Number(cuota.juegos) : Number(cuota.cadena);
    if (cuota.estado === "pagada" || monto <= 0) {
      omitidos.push(cuota.asociado_id);
      continue;
    }
    const { data: previo } = await db.from("pagos_reportados").select("estado, ruta_archivo").eq("cuota_id", cuota.id).eq("tipo", tipo).maybeSingle();
    if (previo?.estado === "aprobado") {
      omitidos.push(cuota.asociado_id);
      continue;
    }
    const ruta = `${cuota.asociado_id}/${cuota.id}-${tipo}-${Date.now()}.jpg`;
    const { error: errorSubida } = await db.storage.from("comprobantes-pago").upload(ruta, archivo);
    if (errorSubida) {
      omitidos.push(cuota.asociado_id);
      continue;
    }
    const { error } = await db.from("pagos_reportados").upsert(
      {
        cuota_id: cuota.id,
        asociado_id: cuota.asociado_id,
        tipo,
        monto,
        ruta_archivo: ruta,
        subido_por: admin.id,
        descripcion,
        recolector_id: recolector,
        estado: "pendiente",
        nota: null,
        creado_en: new Date().toISOString(),
        revisado_por: null,
        revisado_en: null,
      },
      { onConflict: "cuota_id,tipo" },
    );
    if (error) {
      await db.storage.from("comprobantes-pago").remove([ruta]);
      omitidos.push(cuota.asociado_id);
      continue;
    }
    if (previo?.ruta_archivo) await db.storage.from("comprobantes-pago").remove([previo.ruta_archivo]);
    registrados++;
  }

  if (registrados > 0) {
    await avisarAdminsPago("Comprobante por revisar", `${admin.nombre} subió un comprobante que cubre ${registrados} pago${registrados === 1 ? "" : "s"}.`, `/admin/pagos?tipo=cuota&filtro=todos&periodo=${periodo}`);
  }
  revalidatePath("/admin/pagos");
  revalidatePath("/pagos");
  if (registrados === 0) return { error: "No se registró ninguno (ya estaban pagados o aprobados)." };
  if (omitidos.length > 0) return { error: `Se registraron ${registrados}; ${omitidos.length} se omitieron porque ya estaban pagados o aprobados.` };
  return { ok: true };
}

// Un asociado paga por sí mismo y por otros con una sola transferencia: sube el comprobante una vez y marca
// a quiénes cubre. Se registra en la cuota pendiente más antigua de cada uno y los directivos aprueban cada pago.
export async function subirPagoPorVarios(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const perfil = await requerirPerfil();
  const tipo = String(formData.get("tipo") ?? "");
  const archivo = formData.get("archivo");
  const ids = [...new Set(formData.getAll("asociados").map(String))];
  const nota = String(formData.get("descripcion") ?? "").trim().slice(0, 120);

  if (tipo !== "fondo" && tipo !== "cadena") return { error: "Tipo de pago no válido." };
  if (ids.length === 0) return { error: "Marca al menos una persona." };
  if (ids.length > 25) return { error: "Demasiadas personas en un solo pago." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Adjunta la captura del pago." };
  if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen (pantallazo o foto del comprobante)." };
  if (archivo.size > 8 * 1024 * 1024) return { error: "La imagen pesa más de 8 MB." };

  const db = clienteAdmin();
  const { data: cuotasTodas } = await db
    .from("cuotas")
    .select("id, asociado_id, periodo, ahorro, cadena, juegos, estado")
    .in("asociado_id", ids)
    .neq("estado", "pagada")
    .order("periodo");
  // Cuota pendiente más antigua de cada persona.
  const cuotas = ids
    .map((id) => (cuotasTodas ?? []).find((c) => c.asociado_id === id))
    .filter((c): c is NonNullable<typeof c> => !!c);

  const descripcion = nota || `Pagó ${perfil.nombre} por ${ids.length === 1 ? "1 persona" : `${ids.length} personas`}`;
  let registrados = 0;
  let omitidos = ids.length - cuotas.length;
  for (const cuota of cuotas) {
    const monto = tipo === "fondo" ? Number(cuota.ahorro) + Number(cuota.juegos) : Number(cuota.cadena);
    if (monto <= 0) {
      omitidos++;
      continue;
    }
    const { data: previo } = await db.from("pagos_reportados").select("estado, ruta_archivo").eq("cuota_id", cuota.id).eq("tipo", tipo).maybeSingle();
    if (previo?.estado === "aprobado") {
      omitidos++;
      continue;
    }
    const ruta = `${cuota.asociado_id}/${cuota.id}-${tipo}-${Date.now()}.jpg`;
    const { error: errorSubida } = await db.storage.from("comprobantes-pago").upload(ruta, archivo);
    if (errorSubida) {
      omitidos++;
      continue;
    }
    const { error } = await db.from("pagos_reportados").upsert(
      {
        cuota_id: cuota.id,
        asociado_id: cuota.asociado_id,
        tipo,
        monto,
        ruta_archivo: ruta,
        subido_por: perfil.id,
        descripcion,
        recolector_id: perfil.id,
        estado: "pendiente",
        nota: null,
        creado_en: new Date().toISOString(),
        revisado_por: null,
        revisado_en: null,
      },
      { onConflict: "cuota_id,tipo" },
    );
    if (error) {
      await db.storage.from("comprobantes-pago").remove([ruta]);
      omitidos++;
      continue;
    }
    if (previo?.ruta_archivo) await db.storage.from("comprobantes-pago").remove([previo.ruta_archivo]);
    registrados++;
  }

  if (registrados > 0) {
    await avisarAdminsPago("Comprobante por revisar", `${perfil.nombre} subió un comprobante que cubre ${registrados} pago${registrados === 1 ? "" : "s"}.`, "/admin/pagos");
  }
  revalidatePath("/admin/pagos");
  revalidatePath("/pagos");
  if (registrados === 0) return { error: "No se registró ninguno (ya estaban pagados, aprobados o no aplica esa parte)." };
  if (omitidos > 0) return { error: `Se registraron ${registrados}; ${omitidos} se omitieron porque ya estaban pagados, aprobados o no aplica esa parte.` };
  return { ok: true };
}

// Registro manual de un préstamo que no se pidió por la app (un directivo lo entrega y lo anota ya desembolsado).
export async function registrarPrestamoManual(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const admin = await requerirAdmin();
  const asociadoId = String(formData.get("asociado_id") ?? "");
  const monto = montoDe(formData.get("monto"));
  const fecha = String(formData.get("fecha") ?? "");
  const externo = String(formData.get("externo") ?? "").trim();
  const nota = String(formData.get("nota") ?? "").trim().slice(0, 500) || null;
  const cobrar4x1000 = formData.get("cobrar_4x1000") === "on";

  if (!asociadoId) return { error: "Elige el asociado." };
  if (!monto || monto < 10000) return { error: "Escribe un monto de al menos $10.000." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > hoyColombia()) return { error: "La fecha del desembolso no es válida (no puede ser futura)." };

  const db = clienteAdmin();
  const { data: socio } = await db.from("perfiles").select("id, nombre").eq("id", asociadoId).maybeSingle();
  if (!socio) return { error: "No se encontró al asociado." };
  let externoId: string | null = null;
  if (externo) {
    const { data, error } = await db.from("externos").insert({ nombre: externo, padrino_id: asociadoId }).select("id").single();
    if (error) return { error: "No se pudo registrar al externo." };
    externoId = data.id;
  }

  const { data: prestamo, error } = await db
    .from("prestamos")
    .insert({
      asociado_id: asociadoId,
      externo_id: externoId,
      monto,
      estado: "vigente",
      desembolsado_en: fecha,
      cobrar_4x1000: cobrar4x1000,
      nota,
    })
    .select("id")
    .single();
  if (error || !prestamo) {
    return { error: "No se pudo registrar el préstamo." };
  }
  const { error: errorMov } = await db
    .from("movimientos_prestamo")
    .insert({ prestamo_id: prestamo.id, tipo: "desembolso", monto, fecha, registrado_por: admin.id });
  if (errorMov) {
    await db.from("prestamos").delete().eq("id", prestamo.id);
    return { error: "No se pudo registrar el desembolso." };
  }

  await enviarPush([asociadoId], {
    titulo: "Se registró tu préstamo",
    cuerpo: `Se registró un préstamo de ${pesos(monto)}. Pagarás el interés cada mes, el día ${Number(fecha.slice(8, 10))}.`,
    url: "/prestamos",
    tag: "prestamo-desembolso",
  }).catch(() => 0);
  revalidatePath("/admin/prestamos");
  revalidatePath("/admin");
  revalidatePath("/prestamos");
  revalidatePath("/");
  return { ok: true };
}

// Un administrador aprueba, rechaza o reabre un pago reportado. Cuando el fondo y (si corresponde)
// la cadena de la cuota están aprobados, la cuota pasa a pagada y cambia el estado de cuenta.
export async function revisarPago(
  id: string,
  decision: "aprobado" | "rechazado" | "pendiente",
  nota?: string,
): Promise<EstadoForm> {
  const admin = await requerirAdmin();
  if (!["aprobado", "rechazado", "pendiente"].includes(decision)) return { error: "Decisión no válida." };
  const supabase = await crearClienteServidor();

  const { data: pago } = await supabase.from("pagos_reportados").select("cuota_id, estado").eq("id", id).maybeSingle();
  if (!pago) return { error: "El pago ya no existe." };

  const { error } = await supabase
    .from("pagos_reportados")
    .update({
      estado: decision,
      nota: decision === "rechazado" ? (nota ?? "").trim().slice(0, 200) || null : null,
      revisado_por: decision === "pendiente" ? null : admin.id,
      revisado_en: decision === "pendiente" ? null : new Date().toISOString(),
    })
    .eq("id", id);
  if (error) return { error: "No se pudo guardar la revisión." };

  await sincronizarCuota(supabase, pago.cuota_id, admin.id, pago.estado === "aprobado");
  revalidatePath("/admin/pagos");
  revalidatePath("/admin/cuotas");
  revalidatePath("/pagos");
  revalidatePath("/");
  return { ok: true };
}

// ───────── Préstamos ─────────
const montoDe = (v: FormDataEntryValue | null) => Number(String(v ?? "").replace(/\D/g, ""));

export async function solicitarPrestamo(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const perfil = await requerirPerfil();
  const monto = montoDe(formData.get("monto"));
  const externo = String(formData.get("externo") ?? "").trim();
  const hoy = hoyColombia();

  if (await cicloCerrado()) return { error: "El ciclo está cerrado: ya no se reciben solicitudes de préstamo." };

  const supabase = await crearClienteServidor();
  const [{ tope, comprometido, cupo }, { data: impagas }, { data: turnos }, { data: multas }] = await Promise.all([
    resumenPrestamo(perfil.id),
    supabase.from("cuotas").select("periodo").eq("asociado_id", perfil.id).neq("estado", "pagada"),
    supabase.from("cadena_turnos").select("fecha_reunion"),
    supabase.from("multas").select("id").eq("asociado_id", perfil.id).eq("pagada", false),
  ]);

  if (!monto || monto < 10000) return { error: "Escribe un monto de al menos $10.000." };
  if (monto > cupo) {
    return {
      error:
        comprometido > 0
          ? `Entre tus préstamos y solicitudes ya tienes ${pesos(comprometido)} de un tope de ${pesos(tope)}. Solo puedes pedir hasta ${pesos(cupo)} más.`
          : `El monto supera el tope por asociado (${pesos(tope)}).`,
    };
  }
  const vencidas = (impagas ?? []).some((c) =>
    (turnos ?? []).some((t) => t.fecha_reunion.slice(0, 7) === c.periodo.slice(0, 7) && t.fecha_reunion < hoy),
  );
  if (vencidas || (multas ?? []).length > 0) {
    return { error: "Debes estar al día (cuotas y multas) para solicitar un préstamo." };
  }

  let externoId: string | null = null;
  if (externo) {
    const { data, error } = await clienteAdmin()
      .from("externos")
      .insert({ nombre: externo, padrino_id: perfil.id })
      .select("id")
      .single();
    if (error) return { error: "No se pudo registrar al externo." };
    externoId = data.id;
  }

  const { error } = await supabase
    .from("prestamos")
    .insert({ asociado_id: perfil.id, externo_id: externoId, monto, estado: "radicado" });
  if (error) {
    return {
      error: "No se pudo radicar la solicitud.",
    };
  }
  // Aviso a los directivos (si falla el correo, la solicitud ya quedó radicada).
  try {
    const { data: admins } = await clienteAdmin().from("perfiles").select("correo").in("rol", ["tesorero", "contador", "fiscal"]).eq("activo", true);
    await enviarCorreos(
      (admins ?? []).map((a) => a.correo),
      "Nueva solicitud de préstamo",
      plantilla("Nueva solicitud de préstamo", [`${perfil.nombre} solicitó ${pesos(monto)}.`, "Revísala y vota en el panel de administración."], { texto: "Ir a préstamos", ruta: "/admin/prestamos" }),
    );
    await enviarPushAdmins({
      titulo: "Nueva solicitud de préstamo",
      cuerpo: `${perfil.nombre} solicitó ${pesos(monto)}. Revísala y vota.`,
      url: "/admin/prestamos",
      tag: "solicitud",
    });
  } catch (e) {
    console.error("Aviso de solicitud falló", e);
  }
  revalidatePath("/prestamos");
  revalidatePath("/");
  return { ok: true };
}

export async function votarPrestamo(formData: FormData) {
  const admin = await requerirAdmin();
  const voto = String(formData.get("voto"));
  if (voto !== "aprobar" && voto !== "rechazar") return;
  const supabase = await crearClienteServidor();
  const prestamoId = String(formData.get("id"));
  const comentario = String(formData.get("comentario") ?? "").trim().slice(0, 200) || null;
  const { error } = await supabase.from("votos_prestamo").insert({ prestamo_id: prestamoId, admin_id: admin.id, voto, comentario });
  if (!error) {
    // Si con este voto se decidió la solicitud, se avisa al solicitante.
    const { data: p } = await supabase.from("prestamos").select("estado, monto, asociado_id").eq("id", prestamoId).single();
    if (p && (p.estado === "aprobado" || p.estado === "rechazado")) {
      const { data: notas } = await supabase.from("votos_prestamo").select("comentario").eq("prestamo_id", prestamoId);
      const detalle = (notas ?? []).map((n) => n.comentario).filter(Boolean).join(" · ");
      await enviarPush([p.asociado_id], {
        titulo: p.estado === "aprobado" ? "Tu préstamo fue aprobado" : "Tu solicitud de préstamo fue rechazada",
        cuerpo:
          (p.estado === "aprobado"
            ? `Los directivos aprobaron ${pesos(Number(p.monto))}. Pronto se te entregará el dinero.`
            : "Los directivos no aprobaron tu solicitud.") + (detalle ? ` Nota: ${detalle}` : " Consulta con ellos los detalles."),
        url: "/prestamos",
        tag: "prestamo-decision",
      }).catch(() => 0);
    }
  }
  revalidatePath("/admin/prestamos");
}

// Nota interna de un préstamo (para dejar constancia de lo que ocurra con él).
export async function guardarNotaPrestamo(id: string, nota: string): Promise<EstadoForm> {
  await requerirAdmin();
  const { error } = await clienteAdmin().from("prestamos").update({ nota: nota.trim().slice(0, 500) || null }).eq("id", id);
  if (error) return { error: "No se pudo guardar la nota." };
  revalidatePath("/admin/prestamos");
  return { ok: true };
}

export async function desembolsarPrestamo(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const admin = await requerirAdmin();
  const id = String(formData.get("id"));
  if (await cicloCerrado()) return { error: "El ciclo está cerrado." };
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Sube el comprobante de la transferencia para registrar el desembolso." };
  if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen (pantallazo o foto del comprobante)." };
  if (archivo.size > 8 * 1024 * 1024) return { error: "La imagen pesa más de 8 MB." };

  const supabase = await crearClienteServidor();
  const [{ data: prestamo }, { data: caja }, { data: enCola }] = await Promise.all([
    supabase.from("prestamos").select("monto, estado, asociado_id").eq("id", id).single(),
    supabase.rpc("caja_disponible"),
    supabase.from("prestamos").select("id, monto, estado, radicado_en").in("estado", ["radicado", "aprobado"]),
  ]);
  if (!prestamo || prestamo.estado !== "aprobado") return { error: "Este préstamo ya no está pendiente de desembolso." };
  // La plata circula: se desembolsa si hoy alcanza para este monto, sin importar que una solicitud
  // anterior más grande siga esperando caja.
  const alcanzan = solicitudesQueAlcanzan(
    Number(caja),
    (enCola ?? []).map((x) => ({ id: x.id, monto: Number(x.monto), estado: x.estado, radicado_en: x.radicado_en })),
  );
  if (!alcanzan.has(id)) return { error: "Aún no hay caja suficiente para este monto." };
  // No se desembolsa a quien tenga multas pendientes.
  const { data: multasPend } = await supabase
    .from("multas")
    .select("id")
    .eq("asociado_id", prestamo.asociado_id)
    .eq("pagada", false)
    .limit(1);
  if ((multasPend ?? []).length > 0) return { error: "Tiene multas pendientes." };

  // Primero el comprobante; solo con él se registra el desembolso (y recién ahí se descuenta de la caja).
  const ruta = `desembolsos/${id}.jpg`;
  const { error: errorSubida } = await clienteAdmin().storage.from("comprobantes-pago").upload(ruta, archivo, { upsert: true, contentType: "image/jpeg" });
  if (errorSubida) return { error: "No se pudo subir el comprobante." };

  const fecha = hoyColombia();
  const { error } = await supabase
    .from("movimientos_prestamo")
    .insert({ prestamo_id: id, tipo: "desembolso", monto: prestamo.monto, fecha, registrado_por: admin.id });
  if (error) return { error: "No se pudo registrar el desembolso." };
  await supabase.from("prestamos").update({ estado: "vigente", desembolsado_en: fecha, cobrar_4x1000: true }).eq("id", id);
  await enviarPush([prestamo.asociado_id], {
    titulo: "Tu préstamo fue desembolsado",
    cuerpo: `Se habilitó tu préstamo de ${pesos(Number(prestamo.monto))}. Pagarás el interés cada mes, el día ${Number(fecha.slice(8, 10))}.`,
    url: "/prestamos",
    tag: "prestamo-desembolso",
  }).catch(() => 0);
  revalidatePath("/admin/prestamos");
  return { ok: true };
}

// Cierra el ciclo: bloquea préstamos nuevos y avisa a todos. Solo si no hay préstamos por cancelar.
export async function cerrarCiclo(): Promise<void> {
  await requerirAdmin();
  if ((await datosCierre()).pendientes.length > 0) return;
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("parametros").upsert({ clave: "ciclo_cerrado", valor: 1, descripcion: "Cierre de ciclo: 1 = cerrado, bloquea préstamos nuevos" });
  if (error) return;
  await enviarPush(null, {
    titulo: "El ciclo del fondo se cerró",
    cuerpo: "Ya no se reciben nuevos préstamos. Pronto se hará la liquidación y la devolución de ahorros y utilidades.",
    url: "/",
    tag: "ciclo-cerrado",
  }).catch(() => 0);
  revalidatePath("/admin/cierre");
  revalidatePath("/prestamos");
  revalidatePath("/");
}

// Reabre el ciclo (por si se cerró por error).
export async function reabrirCiclo(): Promise<void> {
  await requerirAdmin();
  const supabase = await crearClienteServidor();
  await supabase.from("parametros").update({ valor: 0 }).eq("clave", "ciclo_cerrado");
  revalidatePath("/admin/cierre");
  revalidatePath("/prestamos");
  revalidatePath("/");
}

// El asociado reporta un pago de su préstamo (interés, mora y/o abono a capital) con comprobante.
export async function reportarPagoPrestamo(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const perfil = await requerirPerfil();
  const interes = montoDe(formData.get("interes"));
  const mora = montoDe(formData.get("mora"));
  const capital = montoDe(formData.get("capital"));
  const archivo = formData.get("archivo");

  const vencido = await plazoVencido();
  if (vencido) {
    return { error: `El plazo para devolver préstamos terminó a las ${vencido.horaLimite}, antes de la reunión de liquidación. Habla con un directivo.` };
  }
  if (interes + mora + capital <= 0) return { error: "Escribe cuánto vas a pagar (interés, mora o abono a capital)." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Adjunta la captura del pago." };
  if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen (pantallazo o foto del comprobante)." };
  if (archivo.size > 8 * 1024 * 1024) return { error: "La imagen pesa más de 8 MB." };

  const prestamoId = String(formData.get("prestamo_id") ?? "");
  const { prestamos } = await resumenPrestamo(perfil.id);
  const prestamo = prestamos.find((x) => x.id === prestamoId && x.estado === "vigente");
  if (!prestamo || !prestamo.cuentas) return { error: "Ese préstamo no está vigente." };
  const c = prestamo.cuentas;
  if (capital > c.saldoCapital) return { error: `El abono a capital no puede superar tu saldo (${c.saldoCapital.toLocaleString("es-CO")}).` };
  if (capital > 0 && capital === c.saldoCapital && interes < c.interesPendiente) {
    return { error: "Para cancelar el préstamo también debes pagar el interés pendiente." };
  }

  const supabase = await crearClienteServidor();
  const ruta = `${perfil.id}/prestamo-${prestamo.id}-${Date.now()}.jpg`;
  const { error: errorSubida } = await supabase.storage.from("comprobantes-pago").upload(ruta, archivo);
  if (errorSubida) return { error: "No se pudo subir la imagen." };

  // De lo que paga como interés, primero se cubre el reembolso del 4x1000 pendiente.
  const gmf = Math.min(interes, c.gmfPendiente);
  const { error } = await supabase.from("pagos_prestamo").insert({
    prestamo_id: prestamo.id,
    asociado_id: perfil.id,
    monto_interes: interes - gmf,
    monto_4x1000: gmf,
    monto_mora: mora,
    monto_capital: capital,
    ruta_archivo: ruta,
    subido_por: perfil.id,
  });
  if (error) {
    await supabase.storage.from("comprobantes-pago").remove([ruta]);
    return { error: "No se pudo registrar el pago." };
  }

  try {
    const { data: admins } = await clienteAdmin().from("perfiles").select("correo").in("rol", ["tesorero", "contador", "fiscal"]).eq("activo", true);
    await enviarCorreos(
      (admins ?? []).map((a) => a.correo),
      "Pago de préstamo por revisar",
      plantilla("Pago de préstamo por revisar", [`${perfil.nombre} reportó un pago de ${pesos(interes + mora + capital)} a su préstamo.`], { texto: "Revisar pagos", ruta: "/admin/pagos" }),
    );
    await enviarPushAdmins({
      titulo: "Pago de préstamo por revisar",
      cuerpo: `${perfil.nombre} reportó un pago de ${pesos(interes + mora + capital)}.`,
      url: "/admin/pagos?tipo=prestamo",
    });
  } catch (e) {
    console.error("Aviso de pago de préstamo falló", e);
  }

  revalidatePath("/pagos");
  revalidatePath("/prestamos");
  revalidatePath("/admin/pagos");
  return { ok: true };
}

// Un administrador aprueba (crea los movimientos y, si se cancela el capital, libera al asociado) o rechaza.
export async function revisarPagoPrestamo(id: string, decision: "aprobado" | "rechazado", nota?: string): Promise<EstadoForm> {
  const admin = await requerirAdmin();
  const supabase = await crearClienteServidor();
  const { data: reportado } = await supabase.from("pagos_prestamo").select("asociado_id").eq("id", id).maybeSingle();

  if (decision === "aprobado") {
    const { data, error } = await supabase.rpc("aprobar_pago_prestamo", { p_id: id });
    if (error) return { error: "No se pudo aprobar el pago." };
    if (data !== "ok") return { error: String(data) };
  } else {
    const { data, error } = await supabase
      .from("pagos_prestamo")
      .update({ estado: "rechazado", nota: (nota ?? "").trim().slice(0, 200) || null, revisado_por: admin.id, revisado_en: new Date().toISOString() })
      .eq("id", id)
      .eq("estado", "pendiente")
      .select("id");
    if (error || !data?.length) return { error: "No se pudo rechazar (¿ya fue revisado?)." };
  }
  if (reportado) {
    await enviarPush([reportado.asociado_id], {
      titulo: decision === "aprobado" ? "Pago de préstamo aprobado" : "Pago de préstamo rechazado",
      cuerpo: decision === "aprobado" ? "Un administrador confirmó tu pago. ¡Gracias!" : "Revisa el motivo y vuelve a enviar tu comprobante.",
      url: "/prestamos",
      tag: "pago-prestamo-revisado",
    }).catch(() => 0);
  }
  revalidatePath("/admin/pagos");
  revalidatePath("/admin/prestamos");
  revalidatePath("/admin/socio/[id]", "page");
  revalidatePath("/prestamos");
  revalidatePath("/pagos");
  revalidatePath("/");
  return { ok: true };
}

// ───────── Asistencia, multas y juegos ─────────
const ESTADOS_ASISTENCIA = ["puntual", "tarde", "ausente", "justificada"] as const;

// Guarda la asistencia de una reunión y genera las multas que correspondan.
// Retraso: multa de retraso. Ausencia injustificada: multa solo a residentes en Pasto.
// Es idempotente: repetirla (doble clic, dos admins) no duplica multas gracias al índice único.
export async function guardarAsistencia(reunionId: string, estados: Record<string, string>): Promise<EstadoForm> {
  await requerirAdmin();
  const supabase = await crearClienteServidor();

  const [{ data: perfiles }, { data: params }, { data: multasPrevias }] = await Promise.all([
    supabase.from("perfiles").select("id, ciudad").eq("activo", true),
    supabase.from("parametros").select("clave, valor").in("clave", ["multa_tarde", "multa_ausencia"]),
    supabase.from("multas").select("id, asociado_id, pagada").eq("reunion_id", reunionId),
  ]);
  const p = Object.fromEntries((params ?? []).map((x) => [x.clave, Number(x.valor)]));

  const asistencias: { reunion_id: string; asociado_id: string; estado: string }[] = [];
  const nuevasMultas: { asociado_id: string; reunion_id: string; motivo: string; monto: number }[] = [];

  for (const persona of perfiles ?? []) {
    const estado = String(estados[persona.id] ?? "");
    if (!(ESTADOS_ASISTENCIA as readonly string[]).includes(estado)) continue;
    asistencias.push({ reunion_id: reunionId, asociado_id: persona.id, estado });

    // Las multas ya pagadas no se tocan ni se duplican.
    if ((multasPrevias ?? []).some((m) => m.asociado_id === persona.id && m.pagada)) continue;
    if (estado === "tarde") {
      nuevasMultas.push({ asociado_id: persona.id, reunion_id: reunionId, motivo: "Retraso a la reunión", monto: p.multa_tarde ?? 5000 });
    } else if (estado === "ausente" && persona.ciudad === "Pasto") {
      nuevasMultas.push({ asociado_id: persona.id, reunion_id: reunionId, motivo: "Inasistencia injustificada", monto: p.multa_ausencia ?? 8000 });
    }
  }

  const { error } = await supabase.from("asistencias").upsert(asistencias, { onConflict: "reunion_id,asociado_id" });
  if (error) return { error: "No se pudo guardar la asistencia." };
  await supabase.from("multas").delete().eq("reunion_id", reunionId).eq("pagada", false);
  if (nuevasMultas.length) {
    await supabase.from("multas").upsert(nuevasMultas, { onConflict: "reunion_id,asociado_id", ignoreDuplicates: true });
    // Aviso a quien recibe una multa nueva (no se repite si ya la tenía de antes).
    for (const m of nuevasMultas) {
      if ((multasPrevias ?? []).some((x) => x.asociado_id === m.asociado_id)) continue;
      await enviarPush([m.asociado_id], {
        titulo: `Tienes una multa de ${pesos(m.monto)}`,
        cuerpo: `${m.motivo}. Con multas pendientes no puedes solicitar préstamos. Puedes pagarla junto con tu cuota o en efectivo; te recordaremos cada semana hasta que se registre.`,
        url: "/",
        tag: "multa",
      }).catch(() => 0);
    }
  }
  revalidatePath("/admin/asistencia");
  revalidatePath("/admin/multas");
  return { ok: true };
}

export async function marcarMultaPagada(formData: FormData) {
  await requerirAdmin();
  const supabase = await crearClienteServidor();
  const id = String(formData.get("id"));
  const pagada = formData.get("pagada") === "si";
  const { data: multa } = await supabase
    .from("multas")
    .update(pagada ? { pagada: true, pagada_en: hoyColombia() } : { pagada: false, pagada_en: null })
    .eq("id", id)
    .select("asociado_id, monto")
    .maybeSingle();
  if (multa && pagada) {
    await enviarPush([multa.asociado_id], {
      titulo: "Tu multa quedó pagada",
      cuerpo: `Registramos el pago de tu multa de ${pesos(Number(multa.monto))}. Gracias.`,
      url: "/",
      tag: "multa",
    }).catch(() => 0);
  }
  revalidatePath("/admin/multas");
  revalidatePath("/admin/pagos");
  revalidatePath("/");
}

// Bingos: en cada reunión se juegan varios (3) y a cada ganador se le paga un premio (9.500) con comprobante.
// Lo que sobra del recaudo de juegos queda en el fondo.
export async function registrarPremioBingo(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const admin = await requerirAdmin();
  const reunionId = String(formData.get("reunion_id") ?? "");
  const ganadorId = String(formData.get("ganador_id") ?? "");
  const monto = montoDe(formData.get("monto"));
  const archivo = formData.get("archivo");

  if (!reunionId || !ganadorId) return { error: "Elige al ganador." };
  if (!monto) return { error: "Escribe el valor del premio." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Adjunta el comprobante del pago del premio." };
  if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen (pantallazo o foto del comprobante)." };
  if (archivo.size > 8 * 1024 * 1024) return { error: "La imagen pesa más de 8 MB." };

  const db = clienteAdmin();
  const [{ data: previos }, { data: param }] = await Promise.all([
    db.from("premios_bingo").select("id").eq("reunion_id", reunionId),
    db.from("parametros").select("valor").eq("clave", "bingos_por_reunion").maybeSingle(),
  ]);
  const maximo = Number(param?.valor ?? 3);
  if ((previos ?? []).length >= maximo) return { error: `Ya están los ${maximo} premios de esta reunión.` };

  const ruta = `bingos/${reunionId}/${Date.now()}.jpg`;
  const { error: errorSubida } = await db.storage.from("comprobantes-pago").upload(ruta, archivo);
  if (errorSubida) return { error: "No se pudo subir la imagen." };

  const { error } = await db
    .from("premios_bingo")
    .insert({ reunion_id: reunionId, ganador_id: ganadorId, monto, ruta_comprobante: ruta, registrado_por: admin.id });
  if (error) {
    await db.storage.from("comprobantes-pago").remove([ruta]);
    return { error: "No se pudo registrar el premio." };
  }
  revalidatePath("/admin/juegos");
  revalidatePath("/admin/capturas");
  return { ok: true };
}

export async function eliminarPremioBingo(id: string): Promise<EstadoForm> {
  await requerirAdmin();
  const db = clienteAdmin();
  const { data: premio } = await db.from("premios_bingo").select("ruta_comprobante").eq("id", id).maybeSingle();
  const { error } = await db.from("premios_bingo").delete().eq("id", id);
  if (error) return { error: "No se pudo eliminar." };
  if (premio?.ruta_comprobante) await db.storage.from("comprobantes-pago").remove([premio.ruta_comprobante]);
  revalidatePath("/admin/juegos");
  revalidatePath("/admin/capturas");
  return { ok: true };
}

// Un administrador sube por el deudor el comprobante de un pago de préstamo (queda "por revisar").
export async function subirPagoPrestamoAdmin(_: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const admin = await requerirAdmin();
  const prestamoId = String(formData.get("prestamo_id") ?? "");
  const interes = montoDe(formData.get("interes"));
  const mora = montoDe(formData.get("mora"));
  const capital = montoDe(formData.get("capital"));
  const archivo = formData.get("archivo");

  if (interes + mora + capital <= 0) return { error: "Escribe cuánto se pagó (interés, mora o abono a capital)." };
  if (!(archivo instanceof File) || archivo.size === 0) return { error: "Adjunta la captura del pago." };
  if (!archivo.type.startsWith("image/")) return { error: "El archivo debe ser una imagen." };
  if (archivo.size > 8 * 1024 * 1024) return { error: "La imagen pesa más de 8 MB." };

  const db = clienteAdmin();
  const [{ data: prestamo }, { data: movs }] = await Promise.all([
    db.from("prestamos").select("id, asociado_id, estado, cobrar_4x1000").eq("id", prestamoId).maybeSingle(),
    db.from("movimientos_prestamo").select("tipo, monto, fecha").eq("prestamo_id", prestamoId),
  ]);
  if (!prestamo || prestamo.estado !== "vigente") return { error: "Ese préstamo no está vigente." };
  const gmf = Math.min(interes, gmfPorPagar(prestamo.cobrar_4x1000, movs ?? []));
  const saldo = (movs ?? []).reduce(
    (s, m) => s + (m.tipo === "desembolso" ? Number(m.monto) : m.tipo === "abono_capital" ? -Number(m.monto) : 0),
    0,
  );
  if (capital > saldo) return { error: "El abono a capital supera el saldo del préstamo." };

  const ruta = `${prestamo.asociado_id}/prestamo-${prestamoId}-${Date.now()}.jpg`;
  const { error: errorSubida } = await db.storage.from("comprobantes-pago").upload(ruta, archivo);
  if (errorSubida) return { error: "No se pudo subir la imagen." };

  const { error } = await db.from("pagos_prestamo").insert({
    prestamo_id: prestamoId,
    asociado_id: prestamo.asociado_id,
    monto_interes: interes - gmf,
    monto_4x1000: gmf,
    monto_mora: mora,
    monto_capital: capital,
    ruta_archivo: ruta,
    subido_por: admin.id,
  });
  if (error) {
    await db.storage.from("comprobantes-pago").remove([ruta]);
    return { error: "No se pudo registrar el pago." };
  }
  const { data: deudor } = await db.from("perfiles").select("nombre").eq("id", prestamo.asociado_id).maybeSingle();
  await avisarAdminsPago("Comprobante por revisar", `${admin.nombre} subió un pago de préstamo de ${deudor?.nombre ?? "un asociado"} por ${pesos(interes + mora + capital)}.`, "/admin/pagos?tipo=prestamo");
  revalidatePath("/admin/pagos");
  revalidatePath("/admin/prestamos");
  return { ok: true };
}

// Marca que el usuario ya vio el tutorial de su panel (si la columna aún no existe, no pasa nada).
export async function marcarTutorialVisto(panel: "asociado" | "admin") {
  const perfil = await requerirPerfil();
  if (panel === "admin" && perfil.rol === "asociado") return;
  await clienteAdmin()
    .from("perfiles")
    .update(panel === "admin" ? { tutorial_admin: true } : { tutorial_asociado: true })
    .eq("id", perfil.id);
}

// ───────── Notificaciones push ─────────
// Envía una notificación de prueba al propio celular. Devuelve cuántos dispositivos la recibieron.
export async function enviarNotificacionPrueba(): Promise<number> {
  const perfil = await requerirPerfil();
  return enviarPush([perfil.id], {
    titulo: "Notificación de prueba",
    cuerpo: "Si ves esto, las notificaciones funcionan en tu celular.",
    url: "/",
    tag: "prueba",
  });
}

export async function guardarSuscripcionPush(sub: { endpoint: string; p256dh: string; auth: string }): Promise<EstadoForm> {
  const perfil = await requerirPerfil();
  if (!sub.endpoint.startsWith("https://") || !sub.p256dh || !sub.auth) return { error: "Suscripción no válida." };
  const { error } = await clienteAdmin()
    .from("push_suscripciones")
    .upsert({ asociado_id: perfil.id, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth }, { onConflict: "endpoint" });
  if (error) return { error: "No se pudo activar las notificaciones." };
  return { ok: true };
}

export async function quitarSuscripcionPush(endpoint: string) {
  const perfil = await requerirPerfil();
  await clienteAdmin().from("push_suscripciones").delete().eq("endpoint", endpoint).eq("asociado_id", perfil.id);
}

// ───────── Foto de perfil y Recuerdos ─────────
// La foto ya la subió el navegador (comprimida) a «fotos-perfil/<id>/…»; aquí solo se guarda la ruta.
export async function guardarFotoPerfil(ruta: string): Promise<EstadoForm> {
  const perfil = await requerirSesionPerfil();
  if (!ruta.startsWith(`${perfil.id}/`) || ruta.includes("..")) return { error: "Foto no válida." };
  const db = clienteAdmin();
  const { data: previo } = await db.from("perfiles").select("foto_ruta").eq("id", perfil.id).maybeSingle();
  const { error } = await db.from("perfiles").update({ foto_ruta: ruta }).eq("id", perfil.id);
  if (error) return { error: "No se pudo guardar la foto." };
  if (previo?.foto_ruta && previo.foto_ruta !== ruta) await db.storage.from("fotos-perfil").remove([previo.foto_ruta]);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function quitarFotoPerfil(): Promise<EstadoForm> {
  const perfil = await requerirSesionPerfil();
  const db = clienteAdmin();
  const { data: previo } = await db.from("perfiles").select("foto_ruta").eq("id", perfil.id).maybeSingle();
  await db.from("perfiles").update({ foto_ruta: null }).eq("id", perfil.id);
  if (previo?.foto_ruta) await db.storage.from("fotos-perfil").remove([previo.foto_ruta]);
  revalidatePath("/", "layout");
  return { ok: true };
}

// Registra las fotos de recuerdo que el navegador ya subió (comprimidas) a «recuerdos/<id>/<reunión>/…». Máximo 5 por persona.
export async function registrarRecuerdos(reunionId: string, fotos: { ruta: string; mini: string }[]): Promise<EstadoForm> {
  const perfil = await requerirPerfil();
  const prefijo = `${perfil.id}/${reunionId}/`;
  const db = clienteAdmin();
  const limpiar = () => db.storage.from("recuerdos").remove(fotos.flatMap((f) => [f.ruta, f.mini]));

  if (fotos.length === 0 || fotos.some((f) => !f.ruta.startsWith(prefijo) || !f.mini.startsWith(prefijo) || f.ruta.includes(".."))) {
    await limpiar();
    return { error: "Fotos no válidas." };
  }
  const supabase = await crearClienteServidor();
  const [{ data: reunion }, { count }] = await Promise.all([
    supabase.from("reuniones").select("fecha, hora").eq("id", reunionId).maybeSingle(),
    supabase.from("recuerdos").select("id", { count: "exact", head: true }).eq("reunion_id", reunionId).eq("asociado_id", perfil.id),
  ]);
  if (!reunion || !albumAbierto(reunion.fecha, reunion.hora)) {
    await limpiar();
    return { error: "El álbum se habilita una hora antes de la reunión." };
  }
  if ((count ?? 0) + fotos.length > 5) {
    await limpiar();
    return { error: "Puedes subir máximo 5 fotos por reunión." };
  }
  const { error } = await supabase
    .from("recuerdos")
    .insert(fotos.map((f) => ({ reunion_id: reunionId, asociado_id: perfil.id, ruta: f.ruta, ruta_mini: f.mini })));
  if (error) {
    await limpiar();
    return { error: "No se pudieron guardar las fotos." };
  }
  revalidatePath("/recuerdos", "layout");
  return { ok: true };
}

export async function eliminarRecuerdo(id: string): Promise<EstadoForm> {
  const perfil = await requerirPerfil();
  const db = clienteAdmin();
  const { data: r } = await db.from("recuerdos").select("asociado_id, ruta, ruta_mini").eq("id", id).maybeSingle();
  if (!r) return { ok: true };
  if (r.asociado_id !== perfil.id && perfil.rol === "asociado") return { error: "Solo puedes borrar tus fotos." };
  await db.from("recuerdos").delete().eq("id", id);
  await db.storage.from("recuerdos").remove([r.ruta, r.ruta_mini]);
  revalidatePath("/recuerdos", "layout");
  return { ok: true };
}

// Marca como leídos todos los avisos de la bandeja del usuario.
// Últimos avisos y cantidad sin leer: la campana lo consulta cada rato para actualizarse sola.
export async function avisosRecientes() {
  const perfil = await requerirPerfil();
  const supabase = await crearClienteServidor();
  const [{ data }, { count }] = await Promise.all([
    supabase.from("avisos").select("id, titulo, cuerpo, url, leido, creado_en").eq("asociado_id", perfil.id).order("creado_en", { ascending: false }).limit(8),
    supabase.from("avisos").select("id", { count: "exact", head: true }).eq("asociado_id", perfil.id).eq("leido", false),
  ]);
  return { avisos: data ?? [], sinLeer: count ?? 0 };
}

export async function marcarAvisosLeidos() {
  const perfil = await requerirPerfil();
  const supabase = await crearClienteServidor();
  await supabase.from("avisos").update({ leido: true }).eq("asociado_id", perfil.id).eq("leido", false);
  revalidatePath("/", "layout");
}
