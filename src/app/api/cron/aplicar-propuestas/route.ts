import { createAdminClient } from "@/lib/supabase/admin";
import { ESTATUS_TRACK, estatusBooking, periodoAtd } from "@/lib/track";
import { SISTEMA, guardarEtapaCon, guardarTransbordosCon, type ResultadoEtapa } from "@/lib/escrituraCargolink";
import { detalleNaviera, regresoVacioSegunNaviera, zarpeSegunNaviera } from "@/lib/detalleNaviera";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Aplicación automática de las propuestas de Track > Propuestas con confianza
// alta (las mismas que la pantalla deja marcadas), a las 8:00 y 14:00 desde la
// Mac (com.ramon.aplicar-propuestas). En la bitácora quedan como "Aplicación por
// sistema". Cada guardado en Cargolink tarda unos segundos: se aplica lo que
// quepa en el tiempo y se regresa cuántas faltan para volver a llamar.
// ETA con la etapa ya finalizada en Cargolink (eta_naviera_info): se libera la
// etapa (Liberar etapas) y se guarda la de la naviera, solo si difiere 30 días
// o menos de la de Cargolink, o si la de Cargolink no puede ser real (igual o
// anterior al zarpe, o anterior a un transbordo que reporta la naviera: se
// capturó mal). Las demás diferencias mayores se revisan a mano.
// ATA finalizada que la naviera contradice con su arribo real
// (ata_naviera_info con ATA de la naviera): se libera y se guarda finalizada
// con la de la naviera, si difiere 30 días o menos. La ATA anticipada (la
// naviera aún no arriba) no se puede dejar vacía: sigue a mano.
const PRESUPUESTO_MS = 260_000;
// Indicación de Ramón (6 nov): la Aplicación por sistema solo guarda (EDICION), nunca "Guardar y finalizar".
// Por eso "eta_finalizar" (solo finalizaba la ETA) ya no se aplica sola: queda para el operativo.
// Ramón (17 dic 2026): "Solo guarda información respaldada". En automático solo va lo que reporta la
// naviera en su rastreo (y, en aplicar-correos, lo que dice un correo). Las propuestas estadísticas
// ("dias": días libres de otros bookings; "eta": ATD + tránsito típico; "transbordo": historial de la
// ruta) se quedan como propuesta en Track para que el operativo decida.
const TIPOS = ["eta_naviera", "ata_naviera", "eta_naviera_info", "ata_naviera_info"];
const MAX_DIAS_LIBERAR = 30;

type Propuesta = {
  id_booking: number;
  no_booking: string;
  tipo: string;
  valor: string;
  confianza: string;
  eta_cargolink?: string | null;
  ata_cargolink?: string | null;
  nav_ata?: string | null;
};

const diasEntre = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86400000);
// limite: zarpe o último transbordo de la naviera, lo más tardío.
const liberable = (p: Propuesta, limite: string | undefined) => {
  if (!p.eta_cargolink || !p.valor) return false;
  if (Math.abs(diasEntre(p.eta_cargolink, p.valor)) <= MAX_DIAS_LIBERAR) return true;
  return Boolean(limite && p.eta_cargolink.slice(0, 10) <= limite.slice(0, 10));
};
const ataCorregible = (p: Propuesta) =>
  Boolean(p.nav_ata && p.valor && p.nav_ata.slice(0, 10) === p.valor.slice(0, 10)) &&
  (!p.ata_cargolink || Math.abs(diasEntre(p.ata_cargolink, p.valor)) <= MAX_DIAS_LIBERAR);

// De dónde salió cada propuesta, para la bitácora ("Origen del cambio").
const FUENTE: Record<string, string> = {
  eta_naviera: "rastreo de la naviera (ETA)",
  eta_naviera_info: "rastreo de la naviera (ETA; se liberó la etapa)",
  ata_naviera: "rastreo de la naviera (arribo)",
  ata_naviera_info: "rastreo de la naviera (arribo; se liberó la etapa)",
  eta: "ATD + tránsito típico de la naviera (regla de Track)",
  eta_finalizar: "ya arribó o la naviera confirma la misma ETA",
  dias: "días libres del booking (regla de Track)",
  atd_naviera: "rastreo de la naviera (zarpe)",
  vacio_naviera: "rastreo de la naviera (regreso de vacío)",
};

// ATD de la naviera (Ramón, 17 dic 2026): con el ATD vacío en Cargolink se guarda el zarpe que
// reporta la naviera (zarpeSegunNaviera). No se usa si aún no ocurre, si es de otro viaje (más de
// 15 días antes del alta del booking) o si no es anterior a la ETA capturada.
async function atdsDeNaviera(supabase: ReturnType<typeof createAdminClient>, estatus: string[] | null, hoy: string): Promise<Propuesta[]> {
  type Op = { id_booking: number; no_booking: string; fecha: string | null; eta: string | null };
  const ops: Op[] = [];
  for (let desde = 0; ; desde += 1000) {
    let q = supabase.from("operaciones_maritima").select("id_booking, no_booking, fecha, eta").is("etd_atd", null);
    if (estatus) q = q.in("status_booking", estatus);
    const { data } = await q.range(desde, desde + 999);
    ops.push(...((data ?? []) as Op[]));
    if (!data || data.length < 1000) break;
  }
  const props: Propuesta[] = [];
  for (let i = 0; i < ops.length; i += 100) {
    const lote = new Map(ops.slice(i, i + 100).map((o) => [o.id_booking, o]));
    const { data: t } = await supabase
      .from("tracking_naviera")
      .select("id_booking, naviera, respuesta, consultado_at")
      .eq("ok", true)
      .in("id_booking", [...lote.keys()])
      .order("consultado_at", { ascending: false });
    const vistos = new Set<number>();
    for (const x of (t ?? []) as { id_booking: number; naviera: string; respuesta: unknown }[]) {
      if (vistos.has(x.id_booking)) continue;
      vistos.add(x.id_booking);
      const o = lote.get(x.id_booking)!;
      const z = zarpeSegunNaviera(detalleNaviera(x.naviera, x.respuesta)?.eventos ?? []);
      if (!z || z > hoy) continue;
      const alta = o.fecha?.slice(0, 10);
      if (alta && Date.parse(z) < Date.parse(alta) - 15 * 86400000) continue;
      if (o.eta && z >= String(o.eta).slice(0, 10)) continue;
      props.push({ id_booking: o.id_booking, no_booking: o.no_booking, tipo: "atd_naviera", valor: z, confianza: "alta" });
    }
  }
  return props;
}

// Regreso de vacío de la naviera (Ramón, 17 dic 2026): FCL arribados sin regreso de vacío en
// Cargolink cuya naviera ya reporta la devolución del contenedor (regresoVacioSegunNaviera).
async function vaciosDeNaviera(supabase: ReturnType<typeof createAdminClient>, estatus: string[] | null, hoy: string): Promise<Propuesta[]> {
  type Op = { id_booking: number; no_booking: string; ata: string; mov: string | null };
  const ops: Op[] = [];
  for (let desde = 0; ; desde += 1000) {
    let q = supabase
      .from("operaciones_maritima")
      .select("id_booking, no_booking, ata, mov:his_mov_entrega_vacio")
      .like("no_booking", "%FCL%")
      .is("regreso_vacio", null)
      .not("ata", "is", null)
      .lte("ata", hoy)
      .gte("ata", new Date(Date.parse(hoy) - 120 * 86400000).toISOString().slice(0, 10));
    if (estatus) q = q.in("status_booking", estatus);
    const { data } = await q.range(desde, desde + 999);
    ops.push(...((data ?? []) as Op[]).filter((o) => !["FINALIZADO", "NO_APLICA"].includes(o.mov ?? "")));
    if (!data || data.length < 1000) break;
  }
  const props: Propuesta[] = [];
  for (let i = 0; i < ops.length; i += 100) {
    const lote = new Map(ops.slice(i, i + 100).map((o) => [o.id_booking, o]));
    const { data: t } = await supabase
      .from("tracking_naviera")
      .select("id_booking, naviera, respuesta, consultado_at")
      .eq("ok", true)
      .in("id_booking", [...lote.keys()])
      .order("consultado_at", { ascending: false });
    const vistos = new Set<number>();
    for (const x of (t ?? []) as { id_booking: number; naviera: string; respuesta: unknown }[]) {
      if (vistos.has(x.id_booking)) continue;
      vistos.add(x.id_booking);
      const o = lote.get(x.id_booking)!;
      const f = regresoVacioSegunNaviera(detalleNaviera(x.naviera, x.respuesta)?.eventos ?? [], o.ata);
      if (f) props.push({ id_booking: o.id_booking, no_booking: o.no_booking, tipo: "vacio_naviera", valor: f, confianza: "alta" });
    }
  }
  return props;
}

function aplicar(p: Propuesta): Promise<ResultadoEtapa> {
  const esc = { supabase: createAdminClient(), ...SISTEMA };
  // "Fuente: " para que la bitácora lo muestre en "Origen del cambio".
  // Si la etapa ya estaba finalizada, se corrige la fecha y se vuelve a finalizar.
  const op = { fuente: `Fuente: ${FUENTE[p.tipo] ?? "propuesta automática de Track"}`, conservarFinalizada: true };
  // Igual que "Revisar y confirmar" en la pantalla.
  // Solo si el ATD sigue vacío en Cargolink; nunca libera una etapa finalizada.
  // Regreso de vacío (FCL): solo si está vacío en Cargolink; nunca libera ni finaliza.
  if (p.tipo === "vacio_naviera")
    return guardarEtapaCon(esc, p.id_booking, "vacio", "EDICION", { fecha_maniobra_entrega: p.valor }, { ...op, soloVacios: true });
  if (p.tipo === "atd_naviera") return guardarEtapaCon(esc, p.id_booking, "atd", "EDICION", { fecha_atd: p.valor }, { ...op, soloVacios: true });
  if (p.tipo === "eta_naviera_info") return guardarEtapaCon(esc, p.id_booking, "eta", "EDICION", { buque_eta: p.valor }, op);
  if (p.tipo === "ata_naviera_info") return guardarEtapaCon(esc, p.id_booking, "ata", "EDICION", { fecha_ata: p.valor }, op);
  if (p.tipo === "eta_naviera" || p.tipo === "eta") return guardarEtapaCon(esc, p.id_booking, "eta", "EDICION", { buque_eta: p.valor }, op);
  if (p.tipo === "ata_naviera") return guardarEtapaCon(esc, p.id_booking, "ata", "EDICION", { fecha_ata: p.valor }, op);
  if (p.tipo === "eta_finalizar") return guardarEtapaCon(esc, p.id_booking, "eta", "EDICION", { buque_eta: p.valor }, op);
  if (p.tipo === "transbordo") return guardarTransbordosCon(esc, p.id_booking, "NO_APLICA", []);
  return guardarEtapaCon(esc, p.id_booking, "ata", "EDICION", { dias_demora: p.valor }, op);
}

export async function GET(request: Request) {
  // Vercel (CRON_SECRET) o la Mac (clave de servicio de Supabase).
  const auth = request.headers.get("authorization") ?? "";
  const claves = [process.env.CRON_SECRET, process.env.SUPABASE_SERVICE_ROLE_KEY].filter(Boolean);
  if (!claves.some((c) => auth === `Bearer ${c}`)) return Response.json({ ok: false, error: "No autorizado." }, { status: 401 });

  const inicio = Date.now();
  const probar = new URL(request.url).searchParams.get("probar") === "1";
  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("track_propuestas_v2", {
    p_ejecutivos: null,
    p_estatus: estatusBooking(undefined, ESTATUS_TRACK).codigos,
    p_atd: periodoAtd(undefined).codigos,
  });
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  const todas = ((data ?? []) as Propuesta[]).filter((p) => p.confianza === "alta" && TIPOS.includes(p.tipo));
  const ids = todas.filter((p) => p.tipo === "eta_naviera_info").map((p) => p.id_booking);
  const limites = new Map<number, string>();
  if (ids.length) {
    const [{ data: ops }, { data: navs }] = await Promise.all([
      supabase.from("operaciones_maritima").select("id_booking, etd_atd").in("id_booking", ids),
      supabase.from("tracking_naviera").select("id_booking, transbordos").in("id_booking", ids).eq("ok", true),
    ]);
    for (const o of (ops ?? []) as { id_booking: number; etd_atd: string | null }[]) if (o.etd_atd) limites.set(o.id_booking, o.etd_atd);
    for (const n of (navs ?? []) as { id_booking: number; transbordos: { fecha: string | null }[] | null }[]) {
      for (const t of n.transbordos ?? []) {
        if (t.fecha && t.fecha > (limites.get(n.id_booking) ?? "")) limites.set(n.id_booking, t.fecha);
      }
    }
  }
  // Un contenedor reutilizado puede traer otro viaje (2609-4489, 2610-4882, 2609-4486: fechas
  // de mayo en bookings de septiembre): no se aplica una llegada anterior al zarpe por más de 15 días.
  const fechasTipo = ["eta_naviera", "ata_naviera", "eta", "eta_finalizar", "eta_naviera_info", "ata_naviera_info"];
  const idsFecha = [...new Set(todas.filter((p) => fechasTipo.includes(p.tipo)).map((p) => p.id_booking))];
  const zarpe = new Map<number, string>();
  if (idsFecha.length) {
    const { data: ops } = await supabase.from("operaciones_maritima").select("id_booking, etd_atd, fecha").in("id_booking", idsFecha);
    for (const o of (ops ?? []) as { id_booking: number; etd_atd: string | null; fecha: string | null }[]) {
      const base = o.etd_atd ?? o.fecha;
      if (base) zarpe.set(o.id_booking, base.slice(0, 10));
    }
  }
  const deOtroViaje = (p: Propuesta) => {
    const base = zarpe.get(p.id_booking);
    if (!fechasTipo.includes(p.tipo) || !base || !/^\d{4}-\d{2}-\d{2}/.test(p.valor ?? "")) return false;
    return Date.parse(p.valor.slice(0, 10)) < Date.parse(base) - 15 * 86400000;
  };
  // Una ATA solo es arribo si ya pasó: con fecha futura el buque no ha llegado (es una ETA estimada).
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  // Días libres van en la etapa ATA: guardarlos antes del arribo deja la ATA copiada de la
  // ETA (fecha futura) "en edición" como si el buque ya hubiera llegado (14 dic 2026).
  const idsDias = [...new Set(todas.filter((p) => p.tipo === "dias").map((p) => p.id_booking))];
  const ataPorBooking = new Map<number, string>();
  if (idsDias.length) {
    // Tampoco cuenta la ATA que la naviera contradice (sigue en camino; 23 dic 2026).
    const { data: ops } = await supabase.from("operaciones_maritima_vista").select("id_booking, ata, naviera_en_camino").in("id_booking", idsDias);
    for (const o of (ops ?? []) as { id_booking: number; ata: string | null; naviera_en_camino: boolean | null }[])
      if (o.ata && !o.naviera_en_camino) ataPorBooking.set(o.id_booking, String(o.ata).slice(0, 10));
  }
  const sinArribo = (p: Propuesta) => {
    const ata = ataPorBooking.get(p.id_booking);
    return !ata || ata > hoy;
  };
  const lista = todas.filter((p) =>
    deOtroViaje(p) || (p.tipo === "ata_naviera" && p.valor.slice(0, 10) > hoy) || (p.tipo === "dias" && sinArribo(p))
      ? false
      : p.tipo === "eta_naviera_info"
        ? liberable(p, limites.get(p.id_booking))
        : p.tipo === "ata_naviera_info"
          ? ataCorregible(p)
          : true,
  );

  // El ATD va primero: la ETA y el arribo se revisan contra el zarpe.
  const estatus = estatusBooking(undefined, ESTATUS_TRACK).codigos;
  lista.unshift(...(await atdsDeNaviera(supabase, estatus, hoy)));
  lista.push(...(await vaciosDeNaviera(supabase, estatus, hoy)));
  if (probar) return Response.json({ ok: true, probar: true, total: lista.length, lista: lista.map((p) => ({ no_booking: p.no_booking, tipo: p.tipo, valor: p.valor })) });

  let aplicadas = 0;
  const errores: { no_booking: string; tipo: string; mensaje: string }[] = [];
  for (const p of lista) {
    if (Date.now() - inicio > PRESUPUESTO_MS) break;
    const r = await aplicar(p);
    if (r.ok) aplicadas++;
    else errores.push({ no_booking: p.no_booking, tipo: p.tipo, mensaje: r.mensaje });
  }
  const revisadas = aplicadas + errores.length;
  return Response.json({ ok: true, total: lista.length, aplicadas, errores, faltan: lista.length - revisadas });
}
