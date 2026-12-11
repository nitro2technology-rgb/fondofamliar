# CONTINUAR AQUÍ — Bitácora del proyecto

> Actualizar al final de cada sesión.

## Resumen del proyecto
Web privada (PWA, mobile-first) para ~19 asociados del Fondo de Ahorro Familiar. Solo registra y consulta; no mueve dinero. Desarrollador y Fiscal: Nicolás Pérez. Plazo: 1 mes desde 2026-10-27.

## Archivos
- `Especificaciones de uso.md` — reglas del fondo, roles, funciones, flujos
- `Especificaciones tecnicas.md` — stack, modelo de datos, seguridad, plan por fases
- `Estatutos/` — estatuto (fuente de las reglas)
- `Pantallazos/` — referencias de diseño (oscuro, tarjetas, barra inferior flotante, calendario)
- `Listado general/Listado General.pdf` — turnos y fechas de la cadena (19)
- Todo está dentro de la carpeta `Instrucciones/`

## Decisiones tomadas
- Stack: Next.js + TypeScript, Vercel (gratis), Supabase (Postgres + Auth + Storage, gratis), correo con Resend, dominio propio.
- Cada asociado solo ve lo suyo (RLS). Solo los 3 directivos votan préstamos.
- Sin pagos en la app; avisos por correo; uso principalmente móvil.
- Datos iniciales: migrar el Excel actual (pendiente: aún no lo entregan).
- Interés de préstamo: 4% mensual FIJO sobre el capital inicial, sin plazo; abonos no lo reducen.
- Votación: mayoría 2 de 3 administradores. Los 19 incluyen a los 3 admins, que acceden a panel de usuario y de administración con el mismo login.
- Fecha límite de pago = día de la reunión. Al cierre del ciclo se reparte todo, en una reunión de liquidación; los préstamos deben estar pagos antes.
- Cadena: quien recibe el turno no paga su parte de cadena ($40.000) pero sí ahorro y juegos; recibe 18 × $40.000 = $720.000.
- Utilidades al cierre: partes iguales entre los 19.
- Mora: se implementa provisionalmente 4% mensual sobre el interés no pagado (parametrizable); pendiente de confirmar.
- Dominio: fondofamiliar.nitro2tech.com

## Sesión 1 — 2026-10-27
**Hecho**
- Creadas y completadas ambas especificaciones (v1) a partir del estatuto, pantallazos y respuestas.

**Pendiente / próximo paso**
1. Usuario: entregar Excel actual; confirmar con los admins la fórmula de mora (provisional en uso §11).
2. Crear proyecto Next.js + Supabase, esquema SQL con RLS (Semana 1 del plan); inicializar git.
3. Crear subdominio en DNS y conectarlo a Vercel.

## Sesión 2 — 2026-10-27
**Hecho**
- Resueltos puntos pendientes: interés fijo, mayoría 2/3, 19 incluye admins con doble panel, fecha límite = reunión, dominio.
- Leído Listado General (cadena de 19 turnos, nov-2026 a may-2028) e incorporado al §12 de uso y al modelo de datos.
- Archivos movidos por el usuario a `Instrucciones/`; actualizados ahí.

**Preguntas abiertas**
- Fórmula exacta del interés sobre interés en mora (provisional).
- Posible choque del 4% mensual / anatocismo con la tasa de usura colombiana (decisión de reglamento).

## Sesión 3 — 2026-10-28 (Semana 1)
**Decisiones de diseño (del usuario)**
- Tema oscuro por defecto con botón para cambiar a claro; acento morado.
- Inicio del asociado: tarjeta principal = su préstamo vigente y cuánto puede pedir (mín. entre tope $1.000.000 y caja disponible para préstamos); debajo, resumen del resto (ahorro, cuota, cadena, reunión, multas).
- Admins eligen panel (Mi cuenta / Administración) en un selector tras iniciar sesión.

**Hecho**
- Proyecto Next.js 16 + Tailwind en `fondo-familiar/` (compila y pasa lint). Instaladas dependencias de Supabase y lucide-react.
- Pantallas maqueta con datos de ejemplo (`src/lib/mock.ts`): login, elegir-panel, Inicio, Préstamos, Calendario, Perfil, Admin; barra inferior flotante; ThemeToggle.
- Esquema SQL con RLS y auditoría: `fondo-familiar/supabase/migrations/0001_esquema_base.sql`.
- Usuario se encarga de git.

**Próximo paso**
1. Usuario crea proyecto en Supabase y pasa URL + anon key (+ service role en `.env.local`, ver `.env.example`); aplicar la migración.
2. Conectar login real (Supabase Auth), proteger rutas por rol, reemplazar mock por datos reales.
3. Cargar los 19 turnos de cadena y perfiles. Luego Semana 2 (cuotas, estado de cuenta, Excel, captura NU).
4. Pendiente: Excel del fondo; confirmar fórmula de mora con admins.

## Sesión 4 — Login con Supabase
**Hecho**
- Migración 0001 ya aplicada por el usuario; conexión verificada (tablas accesibles, RLS devuelve vacío a anónimos).
- Login real con Supabase Auth (correo + contraseña): `proxy.ts` (refresca sesión y redirige a /login), `lib/supabase/{server,client}.ts`, `lib/auth.ts` (requerirPerfil / requerirAdmin), cierre de sesión, selector de panel solo para admins, Inicio/Perfil con nombre real.
- Migración `0002_perfil_automatico.sql`: crea el perfil al crearse un usuario (rol asociado por defecto).

**Pendiente del usuario**
1. Ejecutar 0002 en el SQL Editor de Supabase.
2. Crear su usuario en Authentication → Users y asignarse rol `fiscal` (SQL al final de 0002).
3. Desactivar registro público (Authentication → Sign In / Providers → Email → desactivar "Allow new users to sign up").

**Próximo paso**
- Panel admin para crear los 19 usuarios (usa service role en servidor), cargar cadena de turnos y luego Semana 2 (cuotas, estado de cuenta real, Excel, captura NU).

## Sesión 4 (cierre) — Despliegue en producción
**Hecho**
- Repo GitHub `nitro2technology-rgb/fondofamliar` (raíz = carpeta `Fondo famliar`, la app está en `fondo-familiar/`).
- Vercel: Root Directory = `fondo-familiar`, Framework = Next.js, dominio `fondofamiliar.nitro2tech.com`. **Login funcionando en producción.**
- Variables en Vercel: `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` tipo Config; `SUPABASE_SERVICE_ROLE_KEY` tipo Sensitive (solo servidor).

**Notas**
- Si Vercel muestra 404 tras un deploy "Ready": revisar Root Directory, que el deploy sea Production/Current y el dominio asignado.
- Las variables nuevas requieren Redeploy para aplicarse.

**Próximo paso**
- Panel admin: crear los 19 usuarios (service role en servidor) y cargar turnos de cadena; luego Semana 2 (cuotas, estado de cuenta real, Excel, captura NU).

## Sesión 5 — Primer ingreso por celular y panel de asociados
**Decisiones**
- Primer ingreso solo con celular (sin contraseña): botón "Primer ingreso" en el login -> celular -> "Hola, <nombre>" -> la persona escribe su correo real y crea contraseña -> desde ahí entra con correo + contraseña. Se aceptó el riesgo (hay confianza en el fondo).
- Las cuentas se crean con un correo interno provisional (`socio<turno>@fondofamiliar.nitro2tech.com`) y contraseña aleatoria que nadie conoce; el celular identifica a la persona hasta completar la cuenta.
- Celular y ciudad editables en el panel de administración (`/admin/asociados`); allí también "Permitir nuevo primer ingreso" (si alguien olvida su contraseña).

**Hecho (código)**
- Migración `0003_celular_primer_ingreso.sql` (columnas `celular` y `primer_ingreso_completo`).
- Páginas `/primer-ingreso`, `/completar-cuenta`, `/admin/asociados`; acciones en `lib/acciones.ts`; `lib/supabase/admin.ts` (service role, solo servidor); `proxy.ts` permite rutas públicas `/login` y `/primer-ingreso`.
- Excel `Instrucciones/Listado general/Asociados - celulares.xlsx` (excluido de git): 17 de 19 celulares; faltan Freddy Yamá y Gianni Obando (se agregan en el panel).
- Script de carga (fuera del repo) listo para crear los 19 usuarios + `cadena_turnos`.

**Pendiente**
1. Usuario ejecuta `0003` en el SQL Editor de Supabase.
2. Ejecutar el script de carga (crea 19 usuarios, perfiles con rol/ciudad/celular y los 19 turnos de la cadena).
3. Subir a GitHub (deploy en Vercel) y probar Primer ingreso en producción.
3. Agregar celulares de Freddy y Gianni en `/admin/asociados`.
5. Nota: la cuenta de administrador previa del usuario (correo propio) ya no se necesita; Nicolás entra por Primer ingreso como fiscal.

## Sesión 5 (cierre) — Primer ingreso funcionando en producción
**Hecho**
- Cargados los 19 usuarios, perfiles (rol, ciudad, celular) y los 19 turnos de la cadena en Supabase.
- Primer ingreso por celular funcionando en `fondofamiliar.nitro2tech.com`.

**Lecciones (despliegue)**
- `SUPABASE_SERVICE_ROLE_KEY` en Vercel es tipo Sensitive: el valor nunca se vuelve a mostrar (el candado es normal). Si falla, borrar la variable y recrearla pegando el valor directo desde `.env.local` (sin comillas ni espacios) y hacer Redeploy.
- Con la clave pública en lugar de la secreta, las consultas devuelven vacío sin error ("celular no registrado"). Con la clave mal pegada devuelven error ("Error del servidor al verificar tu celular").
- Cada cambio de variable requiere un Redeploy.
- `acciones.ts` incluye diagnóstico de clave de servidor (mensaje claro si la clave no es de administrador); ya está subido.

**Pendiente**
1. Agregar celulares de Freddy Yamá y Gianni Obando en `/admin/asociados`.
2. Avisar a los 19 que activen su cuenta con "Primer ingreso".
3. Siguiente fase (Semana 2): cuotas/aportes con registro por tesorero y contador, estado de cuenta real en Inicio, migración del Excel del fondo, captura mensual de la cuenta NU.

## Sesión 6 — Semana 2 (cuotas, estado de cuenta, captura NU)
**Hecho (código, sin subir aún)**
- Migración `0004_cuotas_y_capturas.sql`: crea las reuniones desde la cadena, función `generar_cuotas()` (19 meses × 19 asociados; el mes de su turno la cadena queda en 0, `select generar_cuotas()` ya se ejecuta al final) y bucket privado `capturas-nu` con políticas solo admin.
- Inicio con datos reales (`lib/cuentas.ts`): cuota pendiente/en mora (vence = día de reunión), ahorro acumulado, turno de cadena, próxima reunión, multas. Préstamo/caja siguen en mock (Semana 3).
- Admin: `/admin/cuotas` (registrar/deshacer pago por mes), `/admin/aportes` (inicial y tecnológico), `/admin/capturas` (subir captura NU + saldo declarado).

**Supuestos a confirmar**
- Ahorro acumulado = ahorro de cuotas pagadas + aporte inicial.
- "En mora" se calcula al vuelo (cuota impaga con reunión ya pasada); el cobro de interés de mora es de Semana 3.

**Pendiente**
1. Usuario ejecuta `0004` en el SQL Editor y sube a GitHub.
2. Probar: registrar un pago en `/admin/cuotas` y verlo en Inicio.
3. Excel del fondo (migración de pagos históricos), exportar estado de cuenta, conciliación NU vs. saldo calculado.
4. Semana 3: préstamos, votación, intereses, mora, multas/asistencia.

## Sesión 6 (cont.) — Semana 3: préstamos
**Hecho (código)**
- Migración `0005_prestamos.sql`: `caja_disponible()`, `posicion_cola()`, trigger que decide la votación con 2 votos iguales, votos inmutables, índice único (un préstamo en curso por asociado).
- `lib/prestamos.ts`: capital, interés fijo 4% sobre capital inicial (vence cada reunión posterior al desembolso), mora provisional.
- Asociado: `/prestamos` (solicitar con externo opcional, posición en cola, saldo, movimientos, historial). Inicio ahora usa préstamo/caja reales y muestra "Mis cuotas" (historial mes a mes).
- Admin: `/admin/prestamos` (votar aprobar/rechazar, desembolsar, registrar interés/mora/capital; al abonar todo el capital pasa a "pagado").

**Supuestos**
- Caja prestable = ahorro de cuotas pagadas + aporte inicial + intereses y abonos − desembolsos − aprobados sin desembolsar. Cadena y juegos no se prestan.
- Se puede radicar aunque no haya caja (queda en cola); el desembolso exige caja >= 0.
- Solo se radica estando al día (cuotas vencidas y multas).

**Pendiente**
1. Usuario ejecuta `0005` en Supabase y sube a GitHub.
2. Semana 3 restante: asistencia, multas y juegos; pago de la cadena al receptor del turno; conciliación NU.
3. Pendiente confirmar fórmula de mora.

## Sesión 6 (cont.) — Semana 3: asistencia, multas y juegos
**Hecho (código, sin migración nueva; usa tablas de 0001)**
- `/admin/asistencia`: elegir reunión, marcar puntual/tarde/ausente/justificada por asociado. Al guardar se generan multas: tarde = $5.000; ausente = $8.000 solo si la ciudad es Pasto (las ya pagadas no se tocan; las impagas de esa reunión se regeneran).
- Juegos en la misma pantalla: recaudo sugerido = suma de la parte de juegos de las cuotas pagadas del mes (editable); 50% premios / 50% utilidad.
- `/admin/multas`: lista, total pendiente, marcar pagada/deshacer. El Inicio del asociado ya suma sus multas pendientes y le bloquea nuevos préstamos.

**Supuestos**
- "Sin juegos de esa reunión" para ausentes no se descuenta del recaudo automáticamente (el admin ajusta el monto).
- Ausencias de residentes fuera de Pasto no generan multa.

**Pendiente**
1. Subir a GitHub y probar. Falta pagar la cadena al receptor del turno y la conciliación NU (necesita el saldo calculado completo).
2. Semana 4: calendario real, correos/recordatorios, reportes PDF, pruebas.
3. Confirmar fórmula de mora y, con el Excel, migrar datos históricos.

## Sesión 6 (cont.) — Cadena y conciliación NU (cierra Semana 3)
**Hecho (código)**
- Migración `0006_cadena_conciliacion.sql`: tabla `entregas_cadena`, columna `multas.pagada_en`, función `saldo_calculado(hasta)` (solo admins).
- `/admin/cadena`: recaudo de cadena por turno y "Registrar entrega" al receptor.
- `/admin/capturas`: cada captura muestra saldo NU vs saldo de la app a fin de mes y "Cuadra" / diferencia.

**Fórmula del saldo de la app**: cuotas pagadas (ahorro+cadena+juegos) + aportes únicos + intereses/mora/abonos + multas pagadas − desembolsos − entregas de cadena − premios de juegos (se asume que se pagan en la reunión).

**Pendiente**
1. Ejecutar `0006` en Supabase y subir a GitHub.
2. Semana 4: calendario real, correos/recordatorios (Resend), reportes PDF, pruebas, cierre de ciclo.

## (Histórico) Estado al cierre de la sesión 6 — superado por el ESTADO ACTUAL del final
**Semanas 1–3 completas en código y subidas a GitHub** (último commit `38a678d`). Producción: `fondofamiliar.nitro2tech.com` (Vercel despliega al hacer push).

**Migraciones SQL (carpeta `fondo-familiar/supabase/migrations/`)**
- 0001–0005: ejecutadas en Supabase por el usuario (0004 confirmado; 0005 se pidió correr).
- **0006: pendiente de ejecutar** (entregas de cadena, `multas.pagada_en`, `saldo_calculado`). Sin ella fallan `/admin/cadena` y la conciliación en `/admin/capturas`.

**Pantallas del asociado**: Inicio (préstamo/caja reales, resumen, "Mis cuotas"), Préstamos (solicitar, cola, saldo, movimientos), Calendario y Perfil (aún maqueta/mock), Primer ingreso, Completar cuenta.
**Pantallas admin** (`/admin`): Préstamos (votar, desembolsar, interés/mora/capital), Cuotas, Cadena, Asistencia y juegos, Multas, Aportes únicos, Captura NU (con conciliación), Asociados, Descargar cuotas (CSV).

**Cada asociado solo ve lo suyo**: los pagos registrados a otra persona se ven en `/admin/cuotas`, no en el Inicio del admin.

**Supuestos pendientes de confirmar con los directivos**
1. Mora: 4% mensual sobre cada interés vencido y no pagado, por cada reunión transcurrida (provisional, `lib/prestamos.ts`).
2. Ahorro acumulado = ahorro de cuotas pagadas + aporte inicial.
3. Caja prestable = ahorro pagado + aporte inicial + intereses/abonos − desembolsos − aprobados sin desembolsar (cadena y juegos no se prestan).
4. Premios de juegos se pagan en la reunión; ausentes no pagan multa si no viven en Pasto; ausentes no descuentan su parte del recaudo de juegos.
5. Posible choque del 4% mensual con la tasa de usura (decisión del reglamento).

**Pendiente (orden sugerido)**
1. Usuario: ejecutar 0006 (y confirmar 0005) en el SQL Editor; probar el flujo completo: pago de cuota → Inicio, solicitud → votación 2/3 → desembolso → interés/abono, asistencia → multa, cadena, captura NU.
2. Usuario: entregar el Excel del fondo (migrar pagos históricos) y avisar a los 19 asociados que activen su cuenta con "Primer ingreso" cuando todo esté listo.
3. **Semana 4**: Calendario real (cuotas, reuniones, turno de cadena, vencimientos); correos y recordatorios con Resend (confirmar que el dominio esté verificado) y crons; reportes/PDF por asociado; cierre de ciclo (liquidación, utilidades en partes iguales entre los 19); pruebas; Perfil real.
4. Notas técnicas: en Windows el `git push` a veces tarda >2 min (reintentar); el usuario ya aprobó commit/push directo en esta sesión.

## Sesión 7 — Pagos con comprobante, asistencia ágil, capturas editables
**Hecho (código, sin subir aún; compila y pasa lint)**
- Migración `0007_pagos_reportados.sql`: tabla `pagos_reportados` (tipo fondo/cadena, estado pendiente/aprobado/rechazado), bucket privado `comprobantes-pago`, índice único de multa por (reunión, asociado), política para borrar capturas NU.
- Asociado: `/pagos` ("Registrar pago y captura", botón en Inicio): sube comprobante del pago al fondo (ahorro+juegos) y de la cadena (a quien tiene el turno); puede reemplazarlo si lo rechazan.
- Admin: `/admin/pagos` (por mes, lista de quién envió, Ver/Aprobar/Rechazar/Deshacer). Cuando fondo (+ cadena si aplica) están aprobados, la cuota pasa a "pagada" sola.
- Asistencia: todos arrancan "Puntual"; botones Puntual/Tarde/Ausente/Excusa; guardado optimista, botón deshabilitado, idempotente (no duplica multas).
- Capturas NU: editar saldo/imagen, eliminar, visor flotante con X, compresión automática (JPEG, máx. 2000 px). Misma compresión en comprobantes de pago.
- `BotonEnvio` (anti doble clic) en cuotas, multas, cadena y juegos.

**Pendiente**
1. Ejecutar `0007` en Supabase (proyecto correcto) y subir a GitHub.
2. Decidir contabilidad de la cadena: si se paga directo al receptor, no pasa por la cuenta NU y `saldo_calculado` (0006) debe dejar de contarla.

## Sesión 7 (cont.) — Cuenta de pagos y cron anti-pausa
**Hecho (código)**
- Migración `0008_cuenta_pago.sql`: `perfiles.cuenta_pago` y función `beneficiario_cadena(periodo)` (entrega nombre y cuenta de quien tiene el turno solo a quien tiene cuota ese mes o a un admin).
- "Completar cuenta" pide "Cuenta o llave para que te hagan los pagos"; editable en Perfil y por admins en `/admin/asociados`; banner en Inicio si falta. `/pagos` muestra la cuenta del beneficiario en la tarjeta de cadena.
- Cron diario `vercel.json` -> `/api/mantener-activo` (consulta mínima a Supabase para que no se pause). Opcional: variable `CRON_SECRET` en Vercel (si existe, el endpoint la exige).

**Pendiente**
1. Ejecutar `0007` y `0008` en Supabase ANTES de usar el despliegue (sin `0008` falla "Completar cuenta" y el guardado de asociados).
2. Los 19 deben registrar su cuenta (Perfil). Definir control de entrega de cadena (propuesta pendiente de decisión) y ajustar `saldo_calculado` si la cadena va directa al receptor.

## Sesión 7 (cont.) — Cadena directa y confirmación del receptor (sin subir aún)
**Decisiones**
- La cadena se paga directo a quien tiene el turno (comprobantes también van al grupo de WhatsApp). Ya no pasa por la cuenta NU.
- El pago de cadena queda confirmado por UNA de las partes: el receptor ("Recibí") o un admin ("Aprobar"). El pago al fondo lo aprueba solo un admin. Cuando ambos están aprobados, la cuota pasa a pagada.
- El receptor ve `/recibos` desde el día 1 de su mes hasta confirmar todos; al completar, la ventana desaparece (los admins la siguen viendo). Ventana emergente al entrar si le faltan por confirmar (una vez por sesión del navegador).

**Hecho (código)**
- Migración `0009_cadena_directa.sql`: `saldo_calculado` ya no cuenta la cadena ni las entregas. Se eliminó `/admin/cadena` y sus acciones (tabla `entregas_cadena` queda sin uso).
- `/recibos` (receptor), `lib/recibos.ts`, acción `confirmarRecepcion`, `AvisoConfirmar`, botón "Pagar y subir comprobantes" arriba en Inicio, "Pagos del mes" destacado en Admin con contador, "Copiar lista de pendientes" (texto para WhatsApp) y "Confirmado por X" en `/admin/pagos`.

**Pendiente**: ejecutar `0009` en Supabase, commit y push.

## Sesión 7 (cierre) — Sin comprobante no hay confirmación
**Decisión**: una cuota solo queda pagada con comprobante aprobado (fondo, y cadena si aplica). Se quitó el registro manual de pagos en `/admin/cuotas` (ahora es solo consulta). Si un asociado no sabe subirlo, el admin lo sube por él en `/admin/pagos` ("Subir comprobante de fondo/cadena"); queda anotado "Comprobante cargado por X".
- Migración `0010_comprobante_cargado_por.sql` (`pagos_reportados.subido_por`).
- Errores claros al subir: falta imagen, archivo no es imagen, imagen muy pesada; ayuda "¿No logras subirlo? Envíaselo a un administrador".
- Para el receptor, una cuota pagada sin comprobante NO cuenta como confirmada.
- Migraciones ejecutadas por el usuario: 0007, 0008, 0009. **Falta 0010.** Al migrar el Excel histórico habrá que cargar esos pagos sin comprobante de otra forma.

## (Histórico) Estado al cierre de la sesión 7 — superado por la sesión 8

**Producción**: `fondofamiliar.nitro2tech.com` (Vercel despliega con cada push a `main`). Último commit subido: `5d7e4d3`. Las especificaciones de uso y técnicas (v2) están al día con todo lo construido.

**Qué hay construido**
- Semanas 1–3 completas: login (primer ingreso por celular), cuotas, estado de cuenta, aportes únicos, captura NU con conciliación, préstamos (cola, votación 2/3, desembolso, interés fijo 4%, mora provisional), asistencia (todos "puntual" por defecto), multas, juegos.
- Sesión 7: pagos con comprobante (fondo y cadena), aprobación de admins, confirmación del receptor de la cadena (`/recibos` + ventana emergente), cuenta o llave para recibir pagos, capturas NU editables con visor flotante y compresión, botones anti doble clic, cron diario anti-pausa de Supabase, "Copiar lista de pendientes" para WhatsApp.
- Reglas vigentes: la cadena se paga directo al receptor (fuera de la cuenta NU); una cuota solo queda pagada con comprobantes aprobados (fondo + cadena si aplica); el pago de cadena lo confirma el receptor **o** un admin; si alguien no sabe subir, el admin carga el comprobante; `/admin/cuotas` es solo consulta.

**Migraciones SQL**: 0001–0010 ejecutadas por el usuario (0010 confirmada al cierre de la sesión 7).

**Pendiente — usuario (antes de seguir)**
1. Variable `CRON_SECRET` en Vercel (texto largo aleatorio) + Redeploy, para proteger el cron `/api/mantener-activo` (opcional pero recomendado).
2. Probar de punta a punta en producción: subir comprobantes como asociado → aprobar en `/admin/pagos` → confirmar como receptor en `/recibos` → ver la cuota pagada en Inicio; asistencia/multas; captura NU y conciliación; préstamo completo (solicitud → votos → desembolso → interés/abono). Revertir a mano en el SQL Editor lo que sea de prueba (cuotas marcadas a mano antes quedan pagadas sin comprobante).
4. Agregar celulares de Freddy Yamá y Gianni Obando en `/admin/asociados`; pedir a los 19 que activen su cuenta con "Primer ingreso" y registren su cuenta o llave de pagos.
4. Entregar el Excel del fondo (migración de pagos históricos; esos meses no tendrán comprobantes, hay que decidir cómo cargarlos).
5. Confirmar con los directivos: fórmula de mora (provisional, 4% mensual sobre cada interés vencido y no pagado), definición de ahorro acumulado y caja prestable, premios de juegos pagados en la reunión, multa de ausencia solo en Pasto, y el riesgo de usura del 4% mensual.

**Pendiente — desarrollo (Semana 4, orden sugerido)**
1. Calendario real (cuotas, reuniones, turno de cadena, vencimientos) y Perfil completo (hoy Calendario es maqueta).
2. Correos y recordatorios con Resend (verificar dominio) + crons: cuota próxima/mora, nuevas solicitudes de préstamo, recordatorio de reunión.
3. Cobro automático de interés de mora y causación mensual de intereses si se decide automatizar (hoy el admin registra pagos).
4. Reportes: estado de cuenta en PDF por asociado, cartera vigente y en mora, historial.
5. Cierre de ciclo: reunión de liquidación (último turno 12-may-2028), bloqueo mientras haya préstamos vigentes, liquidación por asociado = ahorro + utilidades ÷ 19.
6. Respaldo: exportación periódica de la base (Supabase gratis no trae respaldos diarios).
7. Limpieza: la tabla `entregas_cadena` quedó en desuso; las pruebas end-to-end y pulido móvil/PWA (instalable).

**Notas técnicas**
- La app está en `fondo-familiar/` (Next.js 16, `cacheComponents`, `proxy.ts`); las especificaciones y esta bitácora en `Instrucciones/`. En Windows el `git push` a veces tarda >2 min (reintentar). Los archivos del repo usan CRLF en parte; al editar con scripts conservar los saltos de línea.
- Si falla algo tras un deploy: ¿se ejecutó la migración correspondiente en el proyecto correcto de Supabase? ¿Se hizo Redeploy tras cambiar variables?
- Commits: terminan con la línea `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. El usuario pide el commit/push explícitamente cada vez.


## Sesión 8 (2026-11-11) — Semana 4 casi completa (superado: leer «ESTADO ACTUAL» al final del archivo)

**Hecho (todo en producción salvo lo marcado)**
- Calendario real (`/calendario`) y Perfil completo (celular, ciudad, turno).
- Correos con Resend (`lib/correo.ts`): recordatorios de cuota, aviso a directivos de nuevas solicitudes y de pagos de préstamo. Probado el envío (dominio verificado, clave válida).
- Cobro de intereses: `/api/recordatorios` avisa al deudor (3 días antes, el día y mora semanal), resumen a directivos el día de la reunión, bloque "Por cobrar" en `/admin/prestamos`. La mora es estimada (fórmula provisional) y el pago lo sigue registrando/aprobando un admin.
- Reportes PDF (`pdf-lib`): `/estado-cuenta` y `/admin/cartera-pdf`.
- Carga inicial `0011` ejecutada: 38 aportes (inicial y tecnológico) y 6 préstamos vigentes del Excel `Creditos Fondo.xlsx` ($1.800.000; el 4x1000 lo asume el usuario). La solicitud de prueba quedó como `rechazado`.
- Rediseño estilo Revolut (carpeta `Instrucciones/Diseño`): degradado y cifra grande en Inicio, botones circulares de acción, barra inferior plana con etiquetas, tarjetas oscuras muy redondeadas, botones blancos en píldora, tarjeta del préstamo con aspecto de tarjeta física (`components/TarjetaPrestamo.tsx`), botón "Seleccionar archivo" global (CSS).
- Pagos de préstamo (`0012` ejecutada): `/pagos` ahora pregunta "¿Qué deseas pagar?" (Cuota o Préstamo). Cuota: solo la inmediata con su fecha + resumen de pagadas y por pagar. Préstamo: interés del mes, abono a capital o pago total, con comprobante; el admin aprueba en `/admin/pagos` (no se deshace). Botón "Abonar o pagar interés" en `/prestamos`.

**Reglas confirmadas esta sesión**
- Un solo préstamo en curso por asociado (estatuto): para pedir otro hay que cancelar el anterior por completo.
- El interés se paga cada reunión hasta cancelar todo el capital; se puede abonar a capital cuando se quiera, por cualquier valor.
- El aporte tecnológico ($20.000) y el inicial ($100.000) ya los pagaron los 19.

**Pendiente — usuario**
1. Ejecutar el SQL de limpieza de pruebas (cuotas de noviembre marcadas pagadas de Nicolás, Camilo y Andrés; multa y asistencia de prueba; entrega de cadena de prueba). Ver el SQL en la conversación o rehacerlo: cuotas `pagada` de 2026-11-01 -> `pendiente`; borrar la multa de $5.000, la asistencia `tarde` de la reunión 255c3aae... y `entregas_cadena`.
2. En Vercel: `RESEND_API_KEY` (y `CRON_SECRET`) + Redeploy.
3. Avisar a los 19 que activen su cuenta con "Primer ingreso" y registren su cuenta de pagos (hasta entonces nadie recibe correos: tienen correo provisional).
4. Subir la captura NU de octubre (la conciliación debe dar $480.000 = $2.280.000 de aportes menos $1.800.000 desembolsados).
5. Confirmar con los directivos: fórmula de mora, definición de ahorro acumulado y caja prestable, premios de juegos, multa de ausencia solo en Pasto, riesgo de usura del 4% y si se permite más de un préstamo a la vez.

**Pendiente — desarrollo**
1. Rediseño del panel de administración (el usuario lo pidió; falta definir qué cambiar).
2. Extender el estilo nuevo (títulos grandes, botones en píldora) a las pantallas internas y a admin.
3. Cierre de ciclo: reunión de liquidación (12-may-2028), bloqueo con préstamos vigentes, liquidación = ahorro + utilidades ÷ 19.
4. Respaldo periódico de la base (Supabase gratis no trae respaldos diarios).
5. Mensaje en `/prestamos` ya explica el límite de un préstamo; pendiente PWA instalable, splash con logo y pruebas de punta a punta.
6. Limpieza: tabla `entregas_cadena` en desuso.

**Notas técnicas**
- Si el shell falla con heredocs largos, escribir los archivos con la herramienta de escritura. Consultas con relaciones de PostgREST: usar el nombre de la FK (`perfiles!cuotas_asociado_id_fkey`, `perfiles!prestamos_asociado_id_fkey`) porque hay varias FK a `perfiles`.
- `votos_prestamo` y `movimientos_prestamo` son de solo inserción (trigger `bloquear_cambios`): no se borran; se corrigen con estados o contramovimientos.
- Commits terminan con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Sesión 9 (2026-11-12) — Panel admin estilo usuario y cierre de ciclo (sin subir aún; compila y pasa lint)
**Hecho**
- Panel admin rediseñado igual al del asociado: barra inferior (Resumen · Pagos · Préstamos · Más), degradado, cifra grande "Disponible para prestar", botones circulares, "Siguiente en recibir" (cadena), tarjeta de préstamos activos + lista por deudor. Menú restante en `/admin/mas`. Archivos: `components/AdminNav.tsx`, `admin/layout.tsx`, `admin/page.tsx`, `admin/mas`, `lib/fondo.ts`.
- Cierre de ciclo: `/admin/cierre` (deudas por cancelar, utilidades = intereses + mora + multas pagadas + utilidad de juegos, liquidación por asociado = ahorro + utilidades ÷ 19) y PDF `/admin/liquidacion-pdf`. Plazo de devolución = un minuto antes de la hora de la última reunión (7:30 p. m. -> 7:29; 7:00 -> 6:59); pasado el plazo, `reportarPagoPrestamo` rechaza nuevos pagos de préstamo (`lib/cierre.ts`).
- Migración `0013_limpiar_entregas_cadena.sql` (borra la tabla en desuso). **Falta ejecutarla.**

**Pendiente**: ejecutar 0013, commit/push, avisar a los 19, captura NU de octubre (en `/admin/capturas`), confirmar mora, respaldo periódico, PWA instalable, estilo en pantallas internas de admin.

## Sesión 9 (cont.) — Pagos, detalle de socio, préstamos, captura NU, asistencia (sin subir; compila y pasa lint)
- Componente `SelectorArchivo` (zona de carga con vista previa, cambiar/quitar) usado en todos los formularios de imagen; `Avatar` (inicial con color por nombre); `SelectorMes` (lista desplegable).
- Pagos > Préstamos: el admin puede subir el comprobante por el deudor (`subirPagoPrestamoAdmin`, queda "por revisar"). Mismo botón en el detalle del socio.
- Detalle de socio `/admin/socio/[id]`: cuotas mes a mes, aportes, multas, asistencia y cada préstamo (solicitud, desembolso, intereses/abonos/movimientos, saldo y mora). Se llega tocando el nombre en Pagos, Préstamos y Resumen.
- `/admin/prestamos`: pestañas Cola (cadena de solicitudes numerada, votos de los 3 directivos, aprobar/rechazar, aviso si no alcanza la caja, desembolso) / Vigentes / Historial.
- `/admin/capturas`: solo subir (mes en lista desplegable), historial mes a mes con miniatura, editar y eliminar; meses sin captura aparecen para subirlas. Botón "Captura NU" en el Resumen y aviso si falta la del mes anterior.
- Asistencia: muestra la multa de cada tarde/ausente, resumen del total por cobrar y sección "Multas de esta reunión" con botón Cobrar.

## Sesión 9 (cont. 2) — Cuotas informativas, bloqueo por multas, captura ligada a la reunión (sin subir)
- `/admin/cuotas`: lista desplegable de mes, resumen "x/19 han pagado" con recaudado/por recaudar, listas Faltan/Ya pagaron (cada nombre abre el detalle) y botón "Cobrar a N que deben" -> `/admin/pagos` filtrado.
- Multas: el asociado ve en Inicio una tarjeta roja con sus multas y en `/prestamos` la solicitud queda bloqueada mientras deba multas o tenga la cuota en mora (el servidor ya lo exigía). Se desbloquea cuando el admin marca la multa como cobrada. Pendiente (no hecho): impedir también el desembolso de una solicitud ya radicada si el deudor tiene multas.
- Captura NU: el mes se elige por reunión (`lib/capturas.ts`: octubre 2026 como cierre + cada mes cuya reunión ya llegó); lista desplegable para consultar; conciliación con corte al día de la reunión. Botones "Ver" y "Editar" ahora son botones (píldora), no texto subrayado.

## Sesión 9 (cont. 3) — Capturas por ronda y solicitud rápida (sin subir)
- Captura NU: el desplegable lista octubre 2026 (cierre) y TODAS las rondas del ciclo ("Ronda N · mes · reunión fecha"), se pueden subir por adelantado; las futuras no se concilian. El aviso del Resumen solo marca las rondas cuya reunión ya llegó.
- `components/SolicitudRapida.tsx`: en Inicio (y arriba en /prestamos) tarjeta "Hay $X disponible para prestar" con "Solicitar $X ahora" (el menor entre tope y caja) o "Pedir otro monto"; sin saldo permite solicitar igual y queda en cola. No aparece si ya tiene préstamo, multas o cuota en mora. Solicitud para externo quedó en un desplegable en /prestamos.

## Sesión 9 (cont. 4) — Tutorial de bienvenida (sin subir)
- `components/Tutorial.tsx` + contenido en `lib/tutorial.ts` (8 pasos para asociados, 7 para el panel admin). Se abre solo la primera vez en Inicio y en el Resumen admin; se repite desde Perfil y desde Admin -> Más ("Ver tutorial de la plataforma"). Al cerrar/omitir se guarda con `marcarTutorialVisto`.
- Migración `0014_tutorial_visto.sql` (`perfiles.tutorial_asociado` / `tutorial_admin`). **Falta ejecutarla**; mientras no exista la columna, el tutorial no se abre solo (no rompe nada). Al ejecutarla, todos los usuarios lo verán una vez.
- Para cambiar el texto del tutorial: editar `lib/tutorial.ts`.

## Sesión 9 (cont. 5) — Tutorial sobre la pantalla y primer ingreso en 2 pasos (sin subir)
- Tutorial reescrito como recorrido guiado: resalta cada elemento (atributos `data-tour` en Inicio, Resumen admin y barras inferiores) y muestra burbujas con flecha que explican qué hacer. Pasos en `lib/tutorial.ts` (campo `objetivo` = nombres `data-tour`); componente `components/Tutorial.tsx`. Se abre solo la primera vez o con `/?tutorial=1` y `/admin?tutorial=1` (botones en Perfil y Admin -> Más). Si un elemento no existe en pantalla, la burbuja sale centrada.
- `/completar-cuenta` ahora es un asistente de 2 pasos antes de entrar: (1) correo + contraseña nueva, (2) banco/billetera (Nu, Nequi, Daviplata, Bancolombia, Davivienda, Otro) y número o llave donde recibirá los pagos. Se guarda como "Nu · número" en `perfiles.cuenta_pago`.
- Flujo de un asociado nuevo: Primer ingreso (celular) -> Completar cuenta (2 pasos) -> Inicio con el recorrido guiado.

---
# (Superado por el estado de la sesión 10, al final de este archivo) ESTADO al cierre de la sesión 9, 2026-11-12
**En producción** (`fondofamiliar.nitro2tech.com`, último commit de código `bc8a44d`). Migraciones 0001–0014 ejecutadas. Variables de Vercel (Supabase, Resend, CRON_SECRET) listas.

**Construido en la sesión 9**: panel admin estilo usuario (Resumen · Pagos · Préstamos · Más), Pagos con pestañas Cuota/Préstamos, filtros Deben/Pagaron y subida manual de comprobantes (también de préstamos), detalle de cada socio (`/admin/socio/[id]`), cola de préstamos con votos y desembolso, cuotas informativas con botón de cobro, captura NU por rondas (se sube por adelantado) con historial, asistencia con multas cobrables y bloqueo de préstamo por multas/mora, solicitud rápida de préstamo en Inicio, cierre de ciclo con liquidación y PDF (plazo = un minuto antes de la última reunión), selector de archivos con vista previa, tutorial guiado en pantalla (asociado y admin), primer ingreso en 2 pasos (correo+contraseña, cuenta de pagos), limpieza de `entregas_cadena`.

## Qué falta
**Usuario**
1. Probar en el celular lo nuevo: primer ingreso (2 pasos), tutorial guiado, panel admin, Pagos, cola de préstamos, captura NU.
2. Avisar a los 19 que activen su cuenta con «Primer ingreso» (hasta entonces nadie recibe correos).
3. Agregar celulares de Freddy Yamá y Gianni Obando en Más → Asociados.
4. Subir la captura NU de octubre (la conciliación debe dar $480.000) y las de cada ronda en su reunión.
5. Entregar el Excel histórico si se quiere migrar pagos de cuotas pasados (la carga 0011 solo trajo aportes únicos y 6 préstamos vigentes). Decidir cómo cargar pagos sin comprobante.
6. Confirmar con los directivos: fórmula de mora (provisional, 4 % mensual sobre cada interés vencido y no pagado), definición de ahorro acumulado y caja prestable, premios de juegos pagados en la reunión, multa de ausencia solo en Pasto, riesgo de usura del 4 % y si se permite más de un préstamo a la vez.

**Desarrollo**
1. Pruebas de punta a punta con datos reales (pago de cuota -> aprobación -> confirmación del receptor; préstamo completo; asistencia -> multa -> cobro -> desbloqueo; cierre). Revertir en SQL lo que sea de prueba.
2. PWA instalable (manifest, ícono, splash con logo).
3. Respaldo periódico de la base (Supabase gratis no trae respaldos diarios): exportación automática o script.
4. Bloquear el desembolso de una solicitud ya radicada si el deudor tiene multas pendientes (hoy solo se bloquea radicar).
5. «Registrar pago recibido» en `/admin/prestamos` no exige comprobante, a diferencia de la regla de cuotas; decidir si se deja o se elimina.
6. Rediseño pendiente (mismo estilo píldora/tarjetas) de Multas, Aportes únicos y Asociados.
7. Cierre de ciclo: hoy solo informa y genera PDF; faltan avisos por correo a deudores al acercarse la última reunión y, si se quiere, una acción de «cerrar ciclo» que bloquee nuevos préstamos.
8. Actualizar `Especificaciones de uso.md` y `Especificaciones tecnicas.md` a v3 (siguen en v2 de la sesión 7).
9. Limpieza menor: `lib/mock.ts` sin uso real; unificar saltos de línea (mezcla CRLF/LF).

**Notas técnicas nuevas**
- Páginas admin usan `requerirAdmin()` y consultas con RLS; las que necesitan cartera/vigentes usan `lib/cartera.ts` (service role, solo servidor).
- Tutorial: texto en `lib/tutorial.ts`, elementos señalados con `data-tour="..."`; se repite con `/?tutorial=1` o `/admin?tutorial=1`.
- Con `cacheComponents`, los componentes cliente que usan `usePathname`/`useSearchParams` deben ir dentro de `<Suspense>` (por eso `AdminNav` está envuelto en `admin/layout.tsx`).
- Para editar archivos con CRLF desde scripts Python usar `newline=""` y respetar el salto de línea del archivo.

## Sesión 10 (2026-11-13) — PWA y bloqueo por multas (sin subir; compila y pasa lint)
- PWA instalable: `src/app/manifest.ts`, íconos provisionales (morado con "F") en `public/icons/` y `src/app/apple-icon.png`, `appleWebApp` en el layout; el proxy deja pasar `manifest.webmanifest`. Falta: ícono/logo definitivo y splash.
- `desembolsarPrestamo` ya no desembolsa si el deudor tiene multas pendientes (el botón no avisa; pendiente mostrar aviso en la cola).
- Celulares de Freddy y Gianni ya cargados por el usuario.
- Rediseño estilo píldora/tarjetas de `/admin/multas` (Por cobrar/Cobradas, botón Cobrar), `/admin/aportes` (resumen x/19) y `/admin/asociados` (tarjeta desplegable con Avatar y progreso de cuentas activas); enlaces "← Más". Aviso rojo y botón desactivado en la cola de préstamos si el deudor tiene multas (`BotonEnvio` ahora acepta `disabled`).
- Decisión pendiente: si «Registrar pago recibido» en `/admin/prestamos` debe exigir comprobante (recomendado). Respaldo periódico de la base: se deja para después.
- DECIDIDO: todo pago queda con soporte. Se eliminó `registrarMovimientoPrestamo` y el formulario «Registrar pago recibido»; en `/admin/prestamos` (Vigentes) ahora el botón lleva a `/admin/pagos?tipo=prestamo` (el admin sube el comprobante por el deudor).
- Creado `Instrucciones/Instrucciones logo - Claude Design.md` (encargo del logo, paleta libre). Al recibir el logo: integrarlo en íconos PWA, favicon, splash y tarjeta del préstamo.

## Sesión 10 (cont.) — 4x1000, día de pago mensual y notificaciones push (sin subir; compila y pasa lint)
- **Interés del préstamo**: ahora vence cada MES el mismo día del desembolso (`desembolsado_en`), ya no en reuniones (`lib/prestamos.ts`: `sumarMeses`, `proximoPago`, `ultimoVencimiento`; se quitó el parámetro `reuniones`). Mora: por cada mes de retraso.
- **4x1000**: 0,4 % del capital, se suma una sola vez a la PRIMERA cuota de interés (`interesProximo`, `primeraCuotaPendiente`). Solo aplica a préstamos con `prestamos.cobrar_4x1000 = true` (se marca al desembolsar); los 6 cargados del Excel quedan en false. Se muestra en Pagos y Préstamos.
- **Push**: `public/sw.js`, `lib/push.ts` (web-push, borra suscripciones caducadas), `components/ActivarNotificaciones.tsx` (aviso en Inicio y interruptor en Perfil), acciones `guardarSuscripcionPush`/`quitarSuscripcionPush`. Avisos: nueva solicitud y pago por revisar (admins), solicitud aprobada/rechazada, desembolso y pago aprobado/rechazado (deudor), y el cron diario: cuota (3 días antes/día/mora), interés del préstamo (3 días antes/día/mora semanal) y «Hay $X disponibles para prestar» a todos una vez al día. En iPhone solo funcionan con la app instalada.
- **Migración `0015_4x1000_y_push.sql`** (columna `cobrar_4x1000` + tabla `push_suscripciones`). **Falta ejecutarla.**
- **Variables en Vercel (obligatorias para push)**: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (Sensitive) y `VAPID_ASUNTO` (valores en `.env.local`); luego Redeploy. Sin ellas la app funciona pero no envía push.
- Revisar: los 6 préstamos del Excel ahora pagan el día del mes de su fecha de desembolso; confirmar que esas fechas sean correctas.
- **4x1000 en la contabilidad (ajuste)**: la cuenta NU NO es exenta, así que siempre se cobra 0,4 % del desembolso. El reembolso es un movimiento propio `reembolso_4x1000` (migración 0015; `pagos_prestamo.monto_4x1000`): NO suma a la caja prestable ni a las utilidades del cierre. Lo que se paga como interés cubre primero el 4x1000 pendiente. Se debe desde el primer vencimiento y aparece en la deuda del deudor (`interesPendiente` = interés + 4x1000 vencido; `gmfPendiente`, `interesSoloPendiente`). `saldo_calculado` descuenta el impuesto pagado al banco al desembolsar y suma el reembolso (la conciliación NU cuadra). Si el `alter type ... add value` falla en el SQL Editor, ejecutar esa línea sola primero.

## Sesión 10 (cont.) — Logo «Brote F» y login con memoria (sin subir; compila y pasa lint)
- Logo en `Instrucciones/Logo/FondoFamiliar-Logo/` (LEEME.txt con concepto y paleta). Integrado: íconos PWA (`public/icons`), `apple-icon.png`, `favicon.ico`, `public/logo/*`, componente `components/Logo.tsx` (`Logo` cambia según tema; `Simbolo` en línea).
- **Paleta nueva (verde)** en `globals.css`: Brote #2BD9A0 / Bosque #0B7A57 (acento), Ámbar #FFB547 (`--amber`), fondo Noche #0A0E0D, tarjetas #141B19; tema claro Niebla #F4F7F6. Degradado de tarjetas #0B7A57 -> #0E3B2E; avatares, correos, PDFs y manifest actualizados. Variante Tailwind `light:` para elementos solo del tema claro.
- Logo en login, primer ingreso, completar cuenta, elegir panel y tarjeta del préstamo.
- Login recuerda a la última persona (correo + nombre en localStorage, nunca la contraseña): «Hola de nuevo, X» y solo pide la contraseña; «No soy yo» lo olvida. La sesión de Supabase ya persistía por cookies.
- Falta (opcional): splash de iOS (`public/logo/splash.png` está disponible).
- Colores del logo en TODA la app (asociado y admin): botones principales y pestañas activas en verde (`bg-accent text-accent-fg`), navegación activa verde, estados pendientes/por revisar en ámbar (`bg-amber/15 text-amber`), chip de la tarjeta dorado, avatares en verde/ámbar, `--ok` = verde de marca. Ya no queda ningún morado ni azul.

## Sesión 10 (cont.) — Foto de perfil y Recuerdos (sin subir; compila, pasa lint y build)
- **Foto de perfil (opcional)**: `components/SubirFotoPerfil.tsx` (recorta cuadrado 512 px y comprime en el navegador, sube directo a Supabase Storage). Se pide como paso 3 («Omitir y entrar») del asistente `/completar-cuenta`, se puede poner/cambiar/quitar en Perfil, y en Inicio sale un aviso cerrable (`AvisoFoto`) a quien no tiene. `Avatar` acepta `foto`; se muestra en Inicio, panel admin, Perfil, Asociados, detalle de socio y Recuerdos (en otras listas aún salen las iniciales). `lib/fotos.ts` (URL pública) y `lib/fotos-servidor.ts` (`fotosPerfil`, tolera que falte la columna).
- **Recuerdos** (`/recuerdos`, nuevo ítem en la barra inferior): lista de reuniones ya realizadas (con portada y conteo) y galería por reunión `/recuerdos/[id]` con cuadrícula, visor con flechas, y «Subir fotos» (hasta 5 por persona por reunión; cada una se comprime a 1600 px y se crea miniatura de 480 px). Cada quien borra las suyas; los admins pueden borrar cualquiera. Archivos privados con enlaces firmados de 1 hora.
- **Migración `0016_fotos_y_recuerdos.sql`** (columna `perfiles.foto_ruta`, buckets `fotos-perfil` público y `recuerdos` privado, tabla `recuerdos` con RLS y trigger de máximo 5). **Falta ejecutarla** (junto con 0015).
- Nota: el layout de `(app)` envuelve `BottomNav` en `<Suspense>` (necesario para rutas dinámicas con `cacheComponents`).

## Sesión 10 (cont. 2) — Fotos en listas, splash iPhone, bandeja de avisos, limpieza (sin subir; compila, pasa lint y build)
- Fotos de perfil en todas las listas del admin: `components/AvatarSocio.tsx` (busca la foto por nombre, una consulta por petición) y `fotos` en `FormularioAsistencia`.
- Splash de iPhone: `public/splash/*` (11 tamaños, generados desde `public/logo/splash.png`) y `lib/splash-ios.ts` conectado en `appleWebApp.startupImage`.
- Notificaciones en todos los dispositivos: `ActivarNotificaciones` ahora explica la causa (sin clave VAPID en el servidor, iPhone sin instalar, navegador no compatible). Si en el iPhone dice «todavía no están configuradas», faltan las variables VAPID en Vercel (son de build: requieren Redeploy). Además, **bandeja de avisos**: tabla `avisos` (migración **0017**, falta ejecutarla), `/avisos`, campana con contador en Inicio y panel admin; `enviarPush` guarda cada aviso en la bandeja aunque el dispositivo no soporte push.
- Celular/iPhone: `viewportFit: cover` + relleno superior por la barra de estado (app instalada) y letra de 16 px en campos para evitar el zoom automático de iOS.
- Tutorial: pasos nuevos de campana de avisos y Recuerdos; Perfil menciona foto y notificaciones. Especificaciones de uso y técnicas actualizadas a v3. Se eliminó `lib/mock.ts`; `.gitattributes` fija saltos de línea LF.
- `Instrucciones/Mensaje para directivos.md`: texto corto para copiar y pegar con las 5 reglas por confirmar.
- Pendiente de código: respaldo periódico de la base; avisos de cierre de ciclo y acción «cerrar ciclo»; pruebas de punta a punta.
- Campana de avisos convertida en pestañita desplegable (`components/PanelAvisos.tsx` + `CampanaAvisos.tsx`): al tocarla en Inicio o en el Resumen admin se abre un panel con los últimos 8 avisos (resalta los nuevos, se marcan leídos al abrir) y «Ver todos los avisos» (`/avisos`). (sin subir)

## Sesión 10 (cont. 3) — Respaldo de la base (sin subir; compila, pasa lint y build)
- `lib/respaldo.ts`: exporta todas las tablas (paginado de 1000) a un JSON comprimido (gzip). El cron diario `/api/mantener-activo` lo ejecuta **los domingos** (hora Colombia): lo guarda en el bucket privado `respaldos` (se conservan los últimos 12) y lo envía por correo (adjunto, Resend) al fiscal. Un fallo no afecta el cron. No se agregó un tercer cron (límite del plan Hobby).
- Descarga manual: Admin > Más > Reportes > «Respaldo de la base» (`/admin/respaldo`, solo directivos). Las fotos de Storage no se incluyen.
- **Migración `0018_respaldos.sql`** (bucket privado `respaldos`): **falta ejecutarla**.
- Pendiente de código: avisos de cierre de ciclo y acción «cerrar ciclo»; pruebas de punta a punta.

## Sesión 10 (cont. 4) — Cerrar ciclo (compila, pasa lint y build)
- Parámetro `ciclo_cerrado` (migración **0019_cierre_de_ciclo.sql**, falta ejecutarla). En `/admin/cierre`: botón «Cerrar ciclo y avisar a todos» (solo habilitado sin préstamos por cancelar) y «Reabrir ciclo». Cerrado: `solicitarPrestamo` y `desembolsarPrestamo` se bloquean y el cron deja de avisar «hay dinero disponible». Al cerrar se envía push/aviso a todos.
- El cron diario avisa por correo + push + bandeja a todos 30, 7 y 1 día antes de la reunión de liquidación (última fecha de la cadena).
- Pendiente de código: ninguno grande; quedan las pruebas de punta a punta (las haces tú).

## Sesión 10 (cont. 5) — Menú inferior fijo, visor de fotos y especificaciones (compila, pasa lint y build)
- Menú inferior: ya no es `position: fixed`. Nuevo `components/Cascaron.tsx` (usado por `(app)/layout.tsx` y `admin/layout.tsx`): pantalla completa con zona de desplazamiento interna y el menú como parte de la columna, así siempre queda al borde de abajo en todas las secciones. El tutorial desplaza esa zona (`[data-scroll]`).
- Visor de fotos: la X y el título respetan la barra de estado; abajo hay un botón grande «Cerrar» (Recuerdos y visor de comprobantes).
- Especificaciones de uso y técnicas actualizadas (respaldo, cierre de ciclo, avisos de liquidación, migraciones 0018-0019).

## Sesión 10 (cont. 6) — Campana en vivo y menú más abajo (compila, pasa lint y build)
- Campana en vivo: `PanelAvisos` consulta `avisosRecientes()` (acción de servidor) cada 20 s con la app visible y al volver a ella; el contador y la lista se actualizan solos.
- Menú inferior: relleno inferior reducido a `max(0.25rem, safe-area - 1.25rem)` para que quede en el borde (en el pantallazo sobraban ~60 pt bajo las etiquetas). Si queda muy pegado al indicador de inicio del iPhone, subir el 1.25rem en `BottomNav.tsx` y `AdminNav.tsx`.

## Sesión 10 (cont. 7) — Avisos reforzados, pago en efectivo/grupal y multas en el pago (compila, pasa lint y build)
- Avisos: reunión (push diario la semana previa, correo a 7 y 1 día), interés de préstamo (push diario la semana previa; correo 7 días, 1 día y el día), multas pendientes (push + correo cada 7 días y push al generarse).
- **Pago en efectivo / de varios** (Admin > Pagos > Cuota > «Registrar pago en efectivo / de varios»): un solo pantallazo se copia en cada asociado marcado, con descripción libre (por defecto «Pago dividido en N») y quién recolectó (cualquier asociado). Cada pago queda pendiente de aprobar y muestra «Efectivo recolectado por X · descripción». Migración **0020_pago_grupal.sql** (`pagos_reportados.descripcion`, `recolector_id`): falta ejecutarla.
- **Multas en el pago**: en cada tarjeta de Admin > Pagos aparece «Debe la multa» con el botón «Venía en este pago» (la marca cobrada y avisa al asociado) o se deja pendiente. En Admin > Multas las pendientes dicen «Debe la multa».
- Pendiente: pagos de préstamo en efectivo/grupales (hoy se suben uno por uno con `SubirPagoPrestamoAdmin`).

## Sesión 10 (cont. 8) — 4x1000 en préstamos vigentes y menú al borde
- Migración **0021_4x1000_prestamos_vigentes.sql**: marca `cobrar_4x1000 = true` en los préstamos vigentes que no lo tenían (los del Excel); el 4x1000 aparece en su primera cuota y se reembolsa una sola vez con el primer interés. Falta ejecutarla.
- Menú inferior: relleno inferior reducido a `max(0, safe-area - 1.75rem)` (≈ 6 pt en iPhone con barra de inicio) en `BottomNav.tsx` y `AdminNav.tsx`; el fondo de la barra llega al borde.

## Sesión 10 (cont. 9) — Menú al borde en Safari instalada
- Diagnóstico en iPhone: en Safari (app instalada) `innerHeight` = 797 y la pantalla 844 (faltan 47 px = barra de estado); en Chrome coincide (844). `Cascaron.tsx` ahora es cliente y, con la app instalada y en vertical, usa `max(innerHeight, screen.height)` como alto. «Información de pantalla» en Perfil se conserva para diagnóstico.

## Sesión 10 (cont. 10) — Menú arriba
- En Safari con la app instalada la ventana mide 47 px menos que la pantalla (franja inferior fuera de la página, no se puede dibujar). El intento de forzar el alto real recortó el menú. Decisión del usuario: el menú de navegación va **arriba**, bajo la barra de estado (`Cascaron.tsx`, `BottomNav.tsx`, `AdminNav.tsx`); el panel de la campana baja para no taparlo.

## Sesión 10 (cont. 11) — Menú superior translúcido
- Menú arriba, translúcido (`bg-background/30` + desenfoque) y superpuesto: la zona de contenido ocupa toda la pantalla y se desplaza debajo. El degradado verde pasó a `Cascaron.tsx` (todas las pantallas, detrás de la barra de estado y del menú); se quitó de Inicio y Resumen admin. El relleno superior del contenido lo ponen `(app)/layout.tsx` y `admin/layout.tsx`.

## 2026-11-13 — Lanzamiento a los asociados
- Excel y 4x1000 confirmados por el usuario; respaldo funciona. Usura descartada (el fondo no es una entidad financiera). Pendiente de respuesta de los directivos: mora (fórmula), caja prestable (ahorro + inicial + intereses) y préstamos simultáneos (hoy: uno a la vez). Pendiente: confirmar correo del respaldo el primer domingo.

- Respuesta del contador (Freddy, audio): mora = 4 % sobre monto + interés pendiente (coincide con lo implementado), tope $1.000.000 y un solo préstamo activo por persona (ya implementado). Sin cambios de código.

- Notificaciones al ingresar: el primer ingreso (`/completar-cuenta`) ahora tiene 4 pasos (correo y contraseña, cuenta de pagos, **notificaciones**, foto). Con la app instalada, `ActivarNotificaciones modo="burbuja"` (en `(app)/layout.tsx` y `admin/layout.tsx`) muestra una ventana centrada «Activa las notificaciones» a quien no las tiene activas, en cada apertura de la app («Ahora no» la oculta hasta la próxima apertura). Instalación como app: se explica en un video del usuario. Mora, tope $1.000.000 y un préstamo activo por persona: respuesta definitiva de los directivos (sin cambios).

- Préstamos: descripción opcional al aprobar/rechazar (`votos_prestamo.comentario`; la ve el solicitante en su historial y en el aviso) y nota interna editable (`prestamos.nota`, `NotaPrestamo.tsx`, solo directivos). Migración **0022_notas_prestamos.sql**: falta ejecutarla. Se pidió borrar la solicitud de prueba de $300.000 de Nicolás (id 0c5059ef-0f47-45bb-93f7-89b5222f66df), rechazada.

- Correo de bienvenida al completar la cuenta (`plantillaBienvenida` en `lib/correo.ts`, enviado desde `completarCuenta`): encabezado con el logo (`public/logo/logo-correo.png`, PNG porque Gmail/Outlook no muestran SVG), resumen de lo que pueden hacer y botón a la app. No incluye la contraseña.

---

# ESTADO ACTUAL (cierre sesión 10, 2026-11-13) — LEER ESTO PRIMERO

**La app está en producción y ya se envió a los 19 asociados** (fondofamiliar.nitro2tech.com). Último commit subido: `8c7cd59` (correo de bienvenida). Migraciones ejecutadas por el usuario: 0001–0022. Próxima: 0023. No quedan datos de prueba en la base (se verificó: solo los 6 préstamos vigentes del Excel; se borraron la solicitud de prueba y los avisos de prueba).

**Construido en la sesión 10 (resumen)**: PWA instalable, logo «Brote F» y paleta verde/ámbar en todo, 4x1000 (primera cuota, también en los 6 préstamos del Excel), interés mensual el día del desembolso, push + bandeja de avisos (campana desplegable en vivo, botón «Probar»), fotos de perfil y Recuerdos, splash de iPhone, respaldo semanal (domingos, bucket `respaldos` + correo al fiscal + descarga manual), cerrar/reabrir ciclo con avisos a 30/7/1 días, avisos reforzados (reunión y préstamo 7 días antes con correo a 7 y 1 día y el día del pago de préstamo; multas cada semana), pago en efectivo/de varios con un solo comprobante y multas verificadas dentro del pago, descripción al aprobar/rechazar préstamos + nota interna del préstamo, primer ingreso con paso de notificaciones y ventana central «Activa las notificaciones» con la app instalada, correo de bienvenida con logo, estructura de pantalla móvil (`Cascaron.tsx`: menú de navegación **arriba**, translúcido, contenido debajo).

**Decisiones del usuario/directivos**: mora = 4 % sobre monto + interés pendiente (ya implementado); tope $1.000.000; un solo préstamo activo por persona; la usura no aplica (fondo familiar); los pagos de préstamo siempre son por transferencia (no hay flujo de efectivo grupal para préstamos); el menú va arriba porque en Safari instalado la ventana mide 47 px menos que la pantalla (franja inferior inutilizable).

**Pendiente para la próxima sesión (no urgente)**
1. Vigilar el lanzamiento: fallas que reporten los asociados (pedir pantallazo/mensaje de error); confirmar que el primer ingreso y el correo de bienvenida funcionan en celulares de otros; confirmar el cron de mañana 14-nov a las 7 a. m. y el correo del respaldo del primer domingo (15-nov).
2. Mejoras propuestas (en orden): aviso a directivos si falla el cron/respaldo; lista en Asociados de quién activó cuenta y notificaciones; reporte mensual por correo al fiscal; pantalla de bitácora de auditoría; pruebas automáticas de las cuentas de préstamo (interés, mora, 4x1000, cierre); notificaciones por tipo; mostrar la descripción de un préstamo aprobado mientras espera desembolso.
3. Registrar los pagos de la reunión del 13-nov en Admin → Pagos (si no se hizo).

## Sesión 11 (2026-11-16) — Pago por varios, préstamo manual y recibos del mes (subido: `19ceba5`, `0e42985`)
**Contexto**: el lanzamiento funcionó bien; el problema era que algunas personas pagan por otras y se descuadraba el control.

**Hecho (sin migración nueva)**
- **Pagar por varios (asociado)**: en `/pagos`, con cuota pendiente, dos botones arriba: «Registrar pago solo para mí» (flujo de siempre) y «Registrar pago para mí y más usuarios» (`ModoPago.tsx`, `PagoPorVarios.tsx`). Se elige fondo o cadena, se marcan las personas (con mes y monto de cada una y el total que debe sumar la transferencia), nota opcional y UN comprobante. Acción `subirPagoPorVarios` (`lib/acciones.ts`): lo registra en la cuota pendiente más antigua de cada persona, con `subido_por` y `recolector_id` = quien paga; omite quienes ya estén aprobados o no deban esa parte; avisa por push a los directivos. También aparece cuando quien paga está al día.
- **Admin > Pagos**: cada persona queda con su pago pendiente (mismo comprobante) para aprobar uno por uno. La etiqueta «Efectivo recolectado por» pasó a «Pago agrupado, transferido por X».
- **Préstamo manual (admin)**: botón «Registrar préstamo manual» en Admin > Préstamos (`PrestamoManual.tsx`, acción `registrarPrestamoManual`). Crea el préstamo ya `vigente` con fecha de desembolso elegida (define el día de pago mensual), movimiento de desembolso, externo y nota opcionales, interruptor de 4x1000 (activo por defecto). Sin votación. Solo se listan asociados sin otro préstamo en curso. Avisa al asociado por push.
- **Recibos de la cadena**: quien tiene el turno ve `/recibos` durante todo su mes aunque ya haya confirmado todo (antes desaparecía), solo con los comprobantes de ese mes, para llevar control. Si el mes termina con pagos sin confirmar, sigue visible hasta confirmarlos (`turnoPorConfirmar` en `lib/recibos.ts`). La tarjeta de Inicio cambia el texto cuando todo está confirmado.

**Pendiente**
- Probar en local/producción: pago por varios (asociado) -> aprobación en Admin > Pagos; préstamo manual; recibos del receptor.
- Informar a los 19 de las novedades (pagar por varios y vista de recibos del mes).
- Pendientes anteriores (ver «ESTADO ACTUAL»): vigilar lanzamiento, mejoras propuestas, registrar pagos de la reunión del 13-nov.

**Sesión 11 (cont.) — 4x1000 en la caja, vista de ejemplo y usuario de prueba**
- Migración **0023_caja_con_4x1000.sql** (ejecutada): `caja_disponible()` descuenta el 4x1000 al desembolsar (0,4 %, préstamos con `cobrar_4x1000`), lo devuelve al registrarse el `reembolso_4x1000` y reserva el de los aprobados sin desembolsar. Tras ejecutarla la caja dio $852.800. Próxima migración: 0024.
- `/recibos` para directivos sin turno: vista de ejemplo en solo lectura de lo que ve quien recibe este mes (`receptorDelMes` en `lib/recibos.ts`; prop `soloLectura` en `FilaRecibo`).
- **Usuario de prueba** (existe en la base compartida con producción): `prueba@fondofamiliar.nitro2tech.com`, asociado activo, sin cuotas ni turno. Su id está en `.env.local` como `PRUEBA_TURNO_ID`: SOLO en desarrollo (`NODE_ENV=development`) `esSimulacionTurno` le muestra Inicio y `/recibos` como si tuviera el turno del mes, en solo lectura. **ELIMINADO el 2026-11-16** (ya no existe en la base ni en `.env.local`). Para volver a crearlo: desde `fondo-familiar/` ejecutar `node scripts/usuario-prueba.mjs crear` (genera clave nueva, guarda `PRUEBA_TURNO_ID` en `.env.local` y se reinicia `npm run dev`); para quitarlo otra vez: `node scripts/usuario-prueba.mjs eliminar`.

- **Cuenta del fondo en Pagar**: tarjeta «Paga a esta cuenta» (`components/CuentaFondo.tsx`) arriba de `/pagos` (cuota, préstamo y pago por varios) con el QR de Nu (`public/qr-fondo.png`, descargable), llave, cuenta de ahorros Nu y C.C. del fondo, cada una con botón «Copiar». Aclara que la cadena se paga a quien tiene el turno. Pendiente: verificar escaneando el QR; si no lee bien, reemplazar por el original.

## Sesión 11 (cont. 2) — Bingos (juegos)
- Regla: del pago al fondo ($43.000) son $40.000 de ahorro y $3.000 de juegos = bingos. En cada reunión se juegan 3 bingos y a cada ganador se le pagan $9.500 (con comprobante); lo que sobra del recaudo queda en el fondo.
- Migración **0024_bingos.sql** (falta ejecutarla; próxima: 0025): parámetros `bingos_por_reunion` (3) y `premio_bingo` (9500), tabla `premios_bingo` (ganador, monto, comprobante en `comprobantes-pago/bingos/...`), `saldo_calculado` ahora resta los premios de `premios_bingo` (la tabla `juegos` quedó en desuso, estaba vacía).
- Admin > Más > Asistencia y juegos: sección Bingos (`BingosReunion.tsx`, acciones `registrarPremioBingo` / `eliminarPremioBingo`; se quitó `guardarJuegos`), resumen de la reunión y tarjeta «Total de juegos en el ciclo» (`lib/juegos.ts`). La utilidad de juegos del cierre = recaudado (juegos de cuotas pagadas) − premios pagados (`lib/cierre.ts`).
- Pendiente: si se quiere, mostrar el total de juegos a los asociados.

- **Juegos separado de Asistencia**: nueva pantalla `/admin/juegos` (total del ciclo, selector de reunión y bingos con comprobante); `/admin/asistencia` queda solo con asistencia y multas. Botón circular «Juegos» en el Resumen admin y entradas separadas en Admin > Más.

---

# ESTADO ACTUAL (cierre sesión 11, 2026-11-16) — LEER ESTO PRIMERO

**En producción** (fondofamiliar.nitro2tech.com). Último commit de código subido: `30d6f2f`. Migraciones ejecutadas: 0001–0024 (próxima: 0025). Usuario de prueba eliminado (se recrea con `node scripts/usuario-prueba.mjs crear`, ver la nota de la sesión 11).

**Hecho en la sesión 11**: pago de cuota por varios con un solo comprobante (asociado), registro manual de préstamos (admin), recibos de la cadena siempre visibles en el mes del turno (con vista de ejemplo para directivos), 4x1000 reflejado en la caja disponible (0023), tarjeta «Paga a esta cuenta» con QR/llave/cuenta/C.C. copiables, bingos con premios y comprobantes + total recaudado en juegos (0024), Juegos como pantalla propia con acceso rápido en el Resumen, separado de Asistencia.

**PENDIENTE PRINCIPAL — datos del Excel (Freddy)**
1. Freddy debe enviar el **Excel actualizado con los préstamos y todo lo demás** para ajustar la aplicación y sus datos: al parecer los datos cargados **no cuadran bien** con los suyos.
2. Al recibirlo: comparar contra la base (préstamos vigentes y fechas de desembolso, aportes únicos, pagos de cuotas, saldo NU vs. `saldo_calculado`, caja disponible) y corregir con SQL/migración. Cuidar: los 6 préstamos de la carga 0011 tienen `cobrar_4x1000 = true` desde 0021 (descuentan 0,4 % de la caja hasta que se reembolsa) y su día de pago mensual sale de `desembolsado_en`; los pagos históricos de cuotas no están migrados y no tendrán comprobante.
3. Contrastar con la captura NU de octubre (debía dar $480.000 antes del 4x1000 de esos desembolsos).

**Otros pendientes**
- Verificar escaneando que el QR recortado (`public/qr-fondo.png`) se lea bien; si no, reemplazarlo por el original.
- Registrar en Admin > Juegos los premios de los bingos de la reunión del 13-nov (con comprobantes) y los pagos de esa reunión en Admin > Pagos, si no se ha hecho.
- Avisar a los 19 de las novedades (pagar por varios, recibos del mes del turno, cuenta del fondo en Pagar).
- Probar en el celular lo nuevo y revisar los 5 botones del Resumen admin.
- Decidir si los asociados ven el total recaudado en juegos (hoy solo directivos).
- Mejoras propuestas de la sesión 10 (aviso si falla el cron/respaldo, lista de quién activó cuenta, reporte mensual al fiscal, bitácora de auditoría, pruebas automáticas de cuentas de préstamo).
- **Sin commit**: esta bitácora, `fondo-familiar/scripts/usuario-prueba.mjs` y el cambio de la carpeta `Pantallazos` (el pantallazo del QR tiene datos personales: no subirlo al repo).

## Sesión 12 (2026-11-16) — Varios préstamos a la vez (sin subir; compila y pasa lint)
- **Nueva regla (usuario)**: cada asociado puede tener varios préstamos simultáneos; el tope de $1.000.000 aplica al TOTAL (capital pendiente de los vigentes + solicitudes radicadas/aprobadas). Ej.: pidió $200.000 -> aún puede pedir $800.000. Cada préstamo es independiente y paga su interés el día del mes de su propio desembolso.
- Migración **0025_varios_prestamos.sql** (elimina el índice único `un_prestamo_en_curso`): ejecutada en Supabase el 2026-12-10 (próxima: 0029) (sin ella la segunda solicitud falla).
- Código: `resumenPrestamo` (lib/cuentas.ts) ahora devuelve `prestamos[]`, `comprometido`, `cupo`, `puedePedir`; `solicitarPrestamo` valida contra `cupo`; `registrarPrestamoManual` ya no bloquea; `reportarPagoPrestamo` recibe `prestamo_id`. Pantallas: Inicio (una tarjeta por préstamo), `/prestamos` (sección por préstamo con su botón de abono y movimientos), `/pagos` (si hay varios vigentes pregunta cuál; `?pago=prestamo&id=`), estado de cuenta PDF (una sección por préstamo), Admin > Préstamos (manual para cualquier asociado). Especificaciones y tutorial actualizados.
- Pendiente: ejecutar 0025, commit/push, probar con una solicitud adicional; el desembolso no revalida el tope (se validó al radicar). El mensaje a directivos (`Mensaje para directivos.md`, punto 5) quedó desactualizado.
- **Saldo esperado en Nu corregido**: el aporte tecnológico ($20.000 x 19 = $380.000) fue un extra para el desarrollador de la app; NUNCA estuvo en la cuenta Nu ni es del fondo. Migración **0026_saldo_sin_aporte_tecnologico.sql** (`saldo_calculado` solo suma el aporte inicial): **falta ejecutarla en el proyecto correcto**. Con los datos del 2026-11-16: esperado $178.500 vs. real $178.414,57 (dif. $85,43, quizá 4x1000 de premios de bingo y rendimientos). Disponible para prestar $150.000 (cuadra). Nota: la cifra "$480.000" de la conciliación de octubre que figura arriba incluía por error el tecnológico (aportes iniciales $1.900.000 - $1.800.000 = $100.000). Los juegos sobrantes ($28.500) están en el saldo Nu pero no en lo prestable (son utilidad del cierre). La 0026 también resta el 4x1000 (0,4 %) de cada premio de bingo: esperado $178.386 vs. real $178.414,57 (sobran $28,57, probablemente rendimientos de Nu).
- **Regla (usuario, 2026-11-16)**: todo lo que esté en la cuenta Nu se presta; las utilidades (intereses, mora, multas, sobrante de juegos) se reparten al final. Migración **0027_caja_con_juegos_y_multas.sql** (falta ejecutarla): `caja_disponible()` ahora suma juegos recaudados y multas cobradas y resta premios de bingo con su 4x1000. Con los datos del 2026-11-16 pasa de $150.000 a $178.386 (= saldo esperado en Nu). La cadena sigue fuera (se paga directo al receptor). El tecnológico nunca entra.
- **Pago por varios**: la casilla del propio usuario va siempre marcada y bloqueada (el total = su parte + la de los demás; solo falta si no le toca pagar esa parte, p. ej. su mes de cadena o ya pagó). Commit `cfe1569`.

---

# ESTADO ACTUAL (cierre sesión 12, 2026-11-16) — LEER ESTO PRIMERO (reemplaza al de la sesión 11)

**En producción** (fondofamiliar.nitro2tech.com). Último commit de código: `cfe1569`. Migraciones ejecutadas: 0001–0027 (próxima: 0028). Ojo: el usuario ejecutó una vez una migración en un proyecto de Supabase equivocado; verificar siempre que sea el de `NEXT_PUBLIC_SUPABASE_URL`.

**Hecho en la sesión 12**
- **Varios préstamos a la vez** por asociado (0025): el tope de $1.000.000 aplica al total (capital pendiente + solicitudes); cada préstamo paga su interés el día de su propio desembolso. Pantallas, pagos y PDF adaptados.
- **Contabilidad** (0026, 0027): el aporte tecnológico ($380.000) nunca estuvo en Nu ni es del fondo (fuera del saldo); el 4x1000 de los premios de bingo se resta; `caja_disponible()` = todo lo que hay en la cuenta (ahorro + inicial + juegos sobrantes + multas + intereses/mora/abonos/reembolso 4x1000 - desembolsos - su 4x1000 - premios - aprobados). Con los datos del 16-nov: disponible $178.386 y saldo Nu real $178.414,57 (dif. $28,57, probablemente rendimientos). Cadena fuera (se paga directo al receptor).
- Pago por varios con el propio pago siempre incluido.

**Pendiente**
1. Freddy: enviar el Excel actualizado para comparar contra la base (préstamos, fechas, pagos de cuotas, saldo NU).
2. Verificar que el Resumen admin muestre $178.386 y la conciliación de la captura Nu dé una diferencia de unos $28.
3. El desembolso no revalida el tope por persona (solo se valida al radicar).
4. Verificar el QR de `public/qr-fondo.png`; registrar bingos y pagos de la reunión del 13-nov; avisar a los 19 de las novedades (varios préstamos, pagar por varios, recibos, cuenta del fondo).
5. Decidir si los asociados ven el total de juegos. Mejoras de la sesión 10 (aviso si falla el cron, quién activó cuenta, reporte mensual, bitácora de auditoría, pruebas automáticas de cuentas de préstamo).
6. Sin commit a propósito: cambios en `Instrucciones/Pantallazos` (el pantallazo del QR tiene datos personales) y `fondo-familiar/scripts/usuario-prueba.mjs`.


## Sesión 13 (2026-11-17) — Cola que no se bloquea y cuenta al desembolsar
- Regla nueva: la cola ya no es estricta. Se recorre por orden de radicación y la solicitud que no alcanza con la caja (monto + 4x1000) espera sin bloquear a las siguientes (`lib/cola.ts`, usada en Admin > Préstamos y en `desembolsarPrestamo`). Sin migración.
- Admin > Préstamos > Cola: en una solicitud aprobada se ve «Cuenta donde registró recibir el dinero» (`perfiles.cuenta_pago`) antes de «Registrar desembolso»; si falta, avisa. Tutorial y especificaciones actualizados.

- Desembolso con comprobante: «Registrar desembolso» ya no descuenta de una vez. Abre un paso con la cuenta del beneficiario, pide el comprobante de la transferencia (`FormularioDesembolso.tsx`) y solo al confirmar registra el movimiento, pasa el préstamo a vigente y descuenta de la caja. El comprobante queda en `comprobantes-pago/desembolsos/<id>.jpg` (sin migración).

- Perfil del socio: cada préstamo desembolsado con comprobante muestra «Ver comprobante» del desembolso (los anteriores no lo tienen).

---

# ESTADO ACTUAL (cierre sesión 13, 2026-11-17) — LEER ESTO PRIMERO (reemplaza al de la sesión 12)

**En producción** (fondofamiliar.nitro2tech.com). Último commit de código: `ca3b094`. Migraciones ejecutadas: 0001–0027 (próxima: 0028). Esta sesión no creó migraciones.

**Hecho en la sesión 13**
- **Cola de préstamos sin bloqueo** (`lib/cola.ts`): se recorre por orden de radicación y la solicitud que no alcanza con la caja (monto + 4x1000) espera sin frenar a las siguientes; las menores que sí alcancen se desembolsan antes. Aplica en Admin > Préstamos > Cola y en `desembolsarPrestamo`. Tutorial y especificaciones actualizados.
- **Cuenta del beneficiario**: visible en la cola (solicitud aprobada) y en el perfil del socio (`/admin/socio/[id]`, «Cuenta o llave donde registró recibir pagos»).
- **Desembolso en dos pasos** (`FormularioDesembolso.tsx`): muestra la cuenta, pide el comprobante de la transferencia y solo al confirmar registra el movimiento, pasa el préstamo a vigente y descuenta de la caja. Comprobante en `comprobantes-pago/desembolsos/<id>.jpg`.
- **Perfil del socio**: botón «Ver comprobante» del desembolso por préstamo (los 6 del Excel, los anteriores y los manuales no lo tienen).

**Pendiente**
1. Probar en producción: cola con una solicitud grande y otra pequeña, desembolso con comprobante y su visualización en el perfil.
2. Freddy: Excel actualizado para comparar contra la base (préstamos, fechas, pagos de cuotas, saldo Nu).
3. Verificar que el Resumen admin muestre $178.386 y que la conciliación Nu dé una diferencia de unos $28.
4. Verificar el QR de `public/qr-fondo.png`; registrar bingos y pagos de la reunión del 13-nov; avisar a los 19 de las novedades (varios préstamos, pagar por varios, recibos, cuenta del fondo, nueva regla de la cola).
5. Decidir si el préstamo manual debe pedir comprobante de desembolso y si los asociados ven el total de juegos.
6. Mejoras de la sesión 10 (aviso si falla el cron, quién activó cuenta, reporte mensual, bitácora de auditoría, pruebas automáticas de cuentas de préstamo).
7. Sin commit a propósito: `Instrucciones/Pantallazos` (el pantallazo del QR tiene datos personales) y `fondo-familiar/scripts/usuario-prueba.mjs`. Esta bitácora quedó sin subir.

## Sesión 14 (2026-11-24) — Recordatorios que nunca salían y comprobantes visibles (subido: `727ad2b`, `09abca6`)
- **Fallo corregido**: `proxy.ts` redirigía `/api/recordatorios` a /login, así que el cron diario de avisos **nunca se había ejecutado** (reunión, mora, préstamos, multas, caja disponible, liquidación). Toda ruta nueva de `vercel.json` debe agregarse a `CRONS` en `proxy.ts`. Verificado en producción: responde 401 sin clave.
- **Interés pagado por adelantado**: se descuenta de la próxima cuota (`interesProximo` en `lib/prestamos.ts`), para no cobrar por aviso lo ya pagado.
- **Fechas verificadas**: los préstamos del Excel coinciden con `Creditos Fondo.xlsx` (desembolso 25-oct y 27-oct; vencen el 25 y 27 de cada mes).
- **Comprobantes**: el perfil del socio (`/admin/socio/[id]`) muestra los de cada préstamo y de cada cuota (fondo/cadena); Admin > Préstamos (Vigentes e Historial) muestra los de cada préstamo. Los pagos de préstamo pendientes se aprueban o rechazan desde ahí (`lib/comprobantes-prestamo.ts`, `admin/pagos/ComprobantesPrestamo.tsx`). Sin migración.

---

# ESTADO ACTUAL (cierre sesión 14, 2026-11-24) — LEER ESTO PRIMERO (reemplaza al de la sesión 13)

**En producción** (fondofamiliar.nitro2tech.com). Último commit de código: `09abca6` (subido a `main`). Migraciones ejecutadas: 0001–0027 (próxima: 0028).

**Verificar primero**
1. El 25-nov después de las 7 a. m.: que el cron haya dejado avisos en la bandeja (primera ejecución real): préstamos que vencen y «Hay $X disponibles».
2. Aprobar el pago de préstamo de Nicolás (reportado el 24-nov en la noche; estaba pendiente). Los de Freddy y María Eugenia ya estaban aprobados.
3. Probar en el celular los comprobantes en el perfil del socio y en Admin > Préstamos.

**Cuándo se marca el atraso**
- Interés de préstamo: desde el día del vencimiento el panel dice «Debe»; el cron avisa «en mora» desde el día siguiente (cada 7 días); «En mora» en la app y el recargo del 4 % solo al cumplirse un mes.
- Cuota: «En mora» desde el día siguiente a la reunión.
- Un comprobante sin aprobar sigue contando como deuda.

**Pendiente por decidir / corregir**
1. **Fallo en la mora** (`cuentasPrestamo`): se recalcula según lo que falta hoy, no según la fecha de pago. Pagar solo el interés atrasado borra la mora, y una mora ya pagada se descuenta de moras futuras. Corregir antes del 25-dic (primera mora posible).
2. ¿El interés atrasado debe bloquear nuevos préstamos? (hoy solo bloquean cuotas en mora y multas).
3. Textos distintos de «mora» entre el aviso del cron y la app.
4. El asociado que pagó por adelantado sigue viendo esa fecha como «Próximo pago».
5. ¿Poner un monto mínimo al aviso diario de «dinero disponible»?
6. Next.js recomienda una actualización de seguridad (`next upgrade --agent=security`, aparece al compilar): sin ejecutar; hacerla aparte.

**Pendientes anteriores**: Excel actualizado de Freddy para comparar con la base; verificar saldo disponible y conciliación Nu; verificar el QR `public/qr-fondo.png`; bingos y pagos de la reunión del 13-nov (las 19 cuotas de noviembre ya figuran pagadas); avisar a los 19 de las novedades; probar cola y desembolso con comprobante; decidir comprobante en préstamo manual y total de juegos visible; mejoras de la sesión 10 (el aviso si falla el cron es ahora prioritario). No subir `Instrucciones/Pantallazos` (datos personales).

## Sesión 15 (2026-12-10) — Avisos de comprobantes y cola visible (sin subir; compila y pasa lint)
- Subir un comprobante de cuota no avisaba a nadie. Ahora toda subida (asociado o directivo) avisa a los directivos (`avisarAdminsPago` en `lib/acciones.ts`): campana y push; correo solo a quien no tiene push. Sin `tag`, para que cada aviso suene.
- Cola de préstamos visible para todos (`components/ColaPrestamos.tsx`) en /prestamos y en Inicio (si hay alguien). Sin migración.
- Gianni (tesorero) no tiene ningún dispositivo con notificaciones activas.
- Sigue pendiente: fallo de la mora (antes del 25-dic) y actualización de seguridad de Next.js.

- Anuncio de Recuerdos (víspera y día de reunión): panfleto emergente (`AnuncioRecuerdos` / `PanfletoRecuerdos`, en los dos paneles) y push (`lib/avisos-recuerdos.ts`): víspera 7 a. m. (`/api/recordatorios`) y 8 p. m., reunión 7 p. m. (`/api/recuerdos/[momento]`), día siguiente 7 a. m. Sin migración. El 10-dic la de las 8 p. m. se envió a mano.

- Recuerdos muestra los 19 meses; cada álbum se habilita una hora antes de la reunión (`lib/recuerdos.ts`). Sin migración.

- Mora corregida (`lib/prestamos.ts`): se calcula según la fecha de cada pago de interés. Migración `0028_fecha_real_de_pago.sql` (la fecha del pago es la del comprobante, no la de aprobación): **falta ejecutarla en Supabase**. Fórmula aún por confirmar con los directivos.

---

# ESTADO ACTUAL (cierre sesión 15, 2026-12-10) — LEER ESTO PRIMERO (reemplaza al de la sesión 14)

**En producción** (fondofamiliar.nitro2tech.com). Último commit de código: `867c06f`. Migraciones ejecutadas: 0001–0028 (próxima: 0029).

**Hecho en la sesión 15**
- Aviso a los directivos por cada comprobante subido (campana y push; correo a quien no tiene push, salvo pagos de préstamo que van a todos).
- Cola de préstamos visible para todos en Préstamos e Inicio.
- Recuerdos: los 19 meses visibles, cada álbum abre una hora antes de la reunión; panfleto la víspera y el día; notificaciones víspera 7 a. m. y 8 p. m., reunión 7 p. m., día siguiente 7 a. m. (Vercel gratis: hasta 59 min de variación).
- Mora calculada según la fecha de cada pago; la fecha es la del comprobante (migración 0028).

**Verificar**
1. 11-dic: álbum de diciembre abierto a las 6:30 p. m. y notificación de fotos entre 7:00 y 7:59 p. m. (primera ejecución sola).
2. 12-dic hacia las 7 a. m.: notificación «Ver los recuerdos de la reunión de diciembre».
3. Subir un comprobante de cuota y confirmar que el aviso llega a los directivos.
4. Probar en el celular el panfleto, los álbumes bloqueados y la cola (no se vieron en pantalla).

**Pendiente por decidir / corregir**
1. Confirmar con los directivos la fórmula de mora (4 % mensual sobre el interés atrasado, por mes completo).
2. Gianni (tesorero) no tiene notificaciones activas; el 10-dic solo 10 de 19 personas tenían push.
3. Actualización de seguridad de Next.js (`next upgrade --agent=security`): sin ejecutar; el primer `npm run build` se detiene con el aviso y al repetirlo pasa.
4. ¿El interés atrasado debe bloquear nuevos préstamos?
5. Textos distintos de «mora» entre el aviso del cron y la app (la app habla de mora al mes; el cron, desde el día siguiente).
6. El asociado que pagó por adelantado sigue viendo esa fecha como «Próximo pago».
7. ¿Monto mínimo para el aviso diario de «dinero disponible»?
8. Anteriores: Excel de Freddy para comparar con la base; conciliación Nu; verificar `public/qr-fondo.png`; aviso si falla el cron.

**Notas técnicas**
- Toda ruta nueva de `vercel.json` debe agregarse a `CRONS` en `src/proxy.ts`.
- Si el push falla con 403 (Git toma la cuenta `LatinRentCars`): `git -c credential.username=nitro2technology-rgb push origin main`.
- No subir `Instrucciones/Pantallazos` (datos personales).
