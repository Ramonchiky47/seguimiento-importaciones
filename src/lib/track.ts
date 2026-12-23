// Track: seguimiento por hitos sobre operaciones_maritima (vistas
// track_hitos / track_embarques y función track_resumen en Supabase).

export type EstadoHito =
  | "atrasado"
  | "hoy"
  | "pronto"
  | "falta_dato"
  | "en_tiempo"
  | "hecho"
  | "no_aplica"
  | "sin_fecha";

export const ESTADOS: Record<EstadoHito, { label: string; pill: string; barra: string }> = {
  atrasado: { label: "Atrasado", pill: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300", barra: "bg-red-700" },
  hoy: { label: "Vence hoy", pill: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300", barra: "bg-amber-600" },
  pronto: { label: "Próximos 3 días", pill: "bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-300", barra: "bg-blue-700" },
  falta_dato: { label: "Falta dato", pill: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-300", barra: "bg-violet-700" },
  en_tiempo: { label: "En tiempo", pill: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300", barra: "bg-slate-400" },
  hecho: { label: "Hecho", pill: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300", barra: "bg-green-700" },
  no_aplica: { label: "No aplica", pill: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400", barra: "bg-slate-300" },
  sin_fecha: { label: "Sin fecha", pill: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400", barra: "bg-slate-300" },
};

// Atrasos de más de estos días son "rezago": casi siempre una etapa que no
// se marcó en Cargolink, no un pendiente real del día.
export const DIAS_REZAGO = 30;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d || !MESES[Number(m) - 1]) return "—";
  return `${d} ${MESES[Number(m) - 1]}`;
}

export function hoyMexico(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date());
}

// Arribo real: la ETA es estimada; solo el ATA capturado cuenta como arribo, y solo si su
// fecha ya llegó (Cargolink deja el ATA igual a la ETA a futuro). Ramón, 14 dic 2026.
export function ataReal(v: unknown, hoy = hoyMexico()): string | null {
  const s = typeof v === "string" ? v.slice(0, 10) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !s.startsWith("0000") && s <= hoy ? s : null;
}

// Arribo real del booking: además de lo anterior, la ATA no cuenta mientras la naviera diga que
// el buque sigue en camino. La regla vive en la base (operaciones_maritima_vista.naviera_en_camino,
// supabase/manual/2026-12-23_naviera_en_camino.sql). Ramón, 23 dic 2026.
export function arriboReal(op: Record<string, unknown>, hoy = hoyMexico()): string | null {
  return op.naviera_en_camino === true ? null : ataReal(op.ata, hoy);
}

// Estilo de tarjeta-filtro (igual que Operaciones Marítima / Pricing).
export const TONO_TARJETA = {
  neutro: "bg-white border-slate-200",
  rojo: "bg-linear-to-b from-[#fee2e2] to-white to-70% border-[#fca5a5]",
  ambar: "bg-linear-to-b from-[#fef3de] to-white to-70% border-[#f5c58a]",
  azul: "bg-linear-to-b from-[#dbeafe] to-white to-70% border-[#93c5fd]",
  violeta: "bg-linear-to-b from-[#ede9fe] to-white to-70% border-[#c4b5fd]",
  gris: "bg-linear-to-b from-[#f1f5f9] to-white to-70% border-[#cbd5e1]",
};

export function claseTarjeta(activa: boolean, tono: string = TONO_TARJETA.neutro): string {
  return `flex min-w-0 flex-col justify-between gap-1 rounded-[10px] border px-3 py-2.5 transition-shadow hover:shadow-[0_4px_12px_rgba(15,23,42,0.08)] dark:border-slate-700 dark:bg-none dark:bg-slate-900 ${tono} ${
    activa ? "border-blue-700! ring-2 ring-blue-700/20" : ""
  }`;
}

export const ETIQUETA_TARJETA =
  "text-[10px] font-bold uppercase leading-tight tracking-wide text-slate-500 dark:text-slate-400";
export const VALOR_TARJETA = "text-[22px] font-extrabold tabular-nums text-slate-900 dark:text-slate-50";

// Track está en prueba acotado a los clientes asignados (función
// track_clientes_prueba en Supabase), así que sin parámetro en la URL no se
// filtra por ejecutivo. "Todos" se conserva como elección explícita.
export const EJECUTIVO_TODOS = "Todos";
// Opción del filtro para los bookings sin ejecutivo en Cargolink.
export const SIN_EJECUTIVO = "Sin ejecutivo";

export function ejecutivosTrack(
  param: string | string[] | undefined,
): {
  // Ejecutivos por los que se filtra (vacío = todos).
  filtro: string[];
  // Valores a conservar en los enlaces para no perder la elección.
  enUrl: string[];
} {
  const raw = param ? (Array.isArray(param) ? param : [param]) : [];
  if (raw.length === 0) return { filtro: [], enUrl: [] };
  if (raw.includes(EJECUTIVO_TODOS)) return { filtro: [], enUrl: [EJECUTIVO_TODOS] };
  return { filtro: raw, enUrl: raw };
}

// Estatus del booking en Cargolink (status_booking): 1 = Vigente (abierto),
// 2 = Finalizado, 0 = Cancelado. Selección múltiple (casillas); sin parámetro
// en la URL se usa porDefecto (Operaciones Marítima: Vigente y Finalizado;
// Track: ESTATUS_TRACK, solo Vigente).
export const ESTATUS_BOOKING = [
  { label: "Vigente", codigo: "1" },
  { label: "Finalizado", codigo: "2" },
  { label: "Cancelado", codigo: "0" },
] as const;
// Ramón (22 dic 2026): en la app no deben aparecer los cancelados ni los eliminados en Cargolink
// (la sincronización marca los eliminados como cancelados). "Cancelado" ya no se puede elegir.
export const ESTATUS_OPCIONES: string[] = ESTATUS_BOOKING.filter((e) => e.codigo !== "0").map((e) => e.label);
const ESTATUS_POR_DEFECTO = ["Vigente", "Finalizado"];
export const ESTATUS_TRACK = ["Vigente"];

export function estatusBooking(
  param: string | string[] | undefined,
  porDefecto: string[] = ESTATUS_POR_DEFECTO,
): {
  // Estatus marcados (para las casillas).
  seleccion: string[];
  // status_booking a filtrar (nunca incluye 0 = cancelado).
  codigos: string[] | null;
  // Valores a conservar en los enlaces (vacío = el default).
  enUrl: string[];
} {
  const raw = param ? (Array.isArray(param) ? param : [param]) : [];
  const validos = ESTATUS_OPCIONES.filter((o) => raw.includes(o));
  const seleccion = validos.length > 0 ? validos : porDefecto;
  // Siempre la lista explícita (nunca "todos"), para que los cancelados no entren.
  const codigos: string[] = ESTATUS_BOOKING.filter((e) => e.codigo !== "0" && seleccion.includes(e.label)).map((e) => e.codigo);
  return { seleccion, codigos, enUrl: validos };
}

// Fila de un booking finalizado (verde) o cancelado (atenuada).
export function claseFilaEstatus(statusBooking: unknown): string {
  if (String(statusBooking) === "2") return "bg-green-100 dark:bg-green-950/50";
  if (String(statusBooking) === "0") return "bg-slate-100 text-slate-500 dark:bg-slate-900 dark:text-slate-500";
  return "";
}

// ¿El ejecutivo de Cargolink es el mismo operativo? Compara sin acentos ni
// mayúsculas y por palabras: "ADRIANA ÁVILA" coincide con "Adriana del
// Rosario Avila" (todas las palabras de uno están en el otro).
export function mismoNombre(a: string | null | undefined, b: string | null | undefined): boolean {
  const palabras = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .split(/[^A-Z0-9]+/)
      .filter((w) => w.length > 2);
  if (!a || !b) return false;
  const pa = palabras(a);
  const pb = palabras(b);
  if (pa.length === 0 || pb.length === 0) return false;
  return pa.every((w) => pb.includes(w)) || pb.every((w) => pa.includes(w));
}

// Corte de Track por ATD real (vista track_embarques.periodo_atd): "desde" =
// ATD real desde el 2 nov 2026 (antes 15 sep; Ramón, 17 dic 2026) o sin ATD capturado; "antes" = ATD real
// anterior. Sin parámetro en la URL solo "desde".
export const PERIODO_ATD = [
  { label: "ATD desde 2 nov 2026 o sin ATD", codigo: "desde" },
  { label: "ATD antes del 2 nov 2026", codigo: "antes" },
] as const;
export const PERIODO_ATD_OPCIONES: string[] = PERIODO_ATD.map((p) => p.label);

export function periodoAtd(param: string | string[] | undefined): {
  seleccion: string[];
  // periodo_atd a filtrar; null = todos.
  codigos: string[] | null;
  enUrl: string[];
} {
  const raw = param ? (Array.isArray(param) ? param : [param]) : [];
  const validos = PERIODO_ATD_OPCIONES.filter((o) => raw.includes(o));
  const seleccion = validos.length > 0 ? validos : [PERIODO_ATD[0].label];
  const codigos =
    seleccion.length === PERIODO_ATD.length
      ? null
      : PERIODO_ATD.filter((p) => seleccion.includes(p.label)).map((p) => p.codigo);
  return { seleccion, codigos, enUrl: validos };
}

// Tarjeta compacta (dos filas de 7 en Mi día y Tablero).
export function claseTarjetaCompacta(activa: boolean, tono: string = TONO_TARJETA.neutro): string {
  return `flex min-w-0 flex-col gap-0.5 rounded-lg border px-2.5 py-2 transition-shadow hover:shadow-[0_4px_12px_rgba(15,23,42,0.08)] dark:border-slate-700 dark:bg-none dark:bg-slate-900 ${tono} ${
    activa ? "border-blue-700! ring-2 ring-blue-700/20" : ""
  }`;
}
export const ETIQUETA_COMPACTA =
  "text-[10px] font-bold uppercase leading-tight tracking-wide text-slate-500 dark:text-slate-400";
export const VALOR_COMPACTO = "text-lg font-extrabold leading-tight tabular-nums text-slate-900 dark:text-slate-50";

// Filtros de Embarques por embarque (tarjetas de Mi día y Tablero, igual que
// las de Operaciones Marítima).
export const VER_EMBARQUES: Record<string, string> = {
  sin_eta: "Sin ETA capturada",
  aviso_arribo: "Aviso de arribo (ETA ≤ 7 días)",
  sin_dias_libres: "Sin días libres de demora",
  por_vencer: "Por vencer demoras (1–4 días)",
  sin_dias_arribo: "Ya arribó y no tiene días libres",
  sin_eta_zarpo: "Ya zarpó y no tiene ETA",
};

export type ConteosTrack = {
  embarques: number;
  por_asignar: number;
  por_zarpar: number;
  en_transito: number;
  en_puerto: number;
  en_demora: number;
  sin_eta: number;
  aviso_arribo: number;
  sin_dias_libres: number;
  por_vencer: number;
  por_corregir: number;
  sin_eta_zarpo?: number;
  sin_dias_arribo?: number;
};

// Bookings (de una lista) con cambio comercial pendiente de revisar: la foto
// de resumen_comercial_base difiere, o Cargolink marca aviso_servicio_pendiente.
export async function cambiosComerciales(
  supabase: { from: (t: string) => any }, // eslint-disable-line @typescript-eslint/no-explicit-any
  ids: number[],
): Promise<Map<number, string>> {
  const r = new Map<number, string>();
  if (ids.length === 0) return r;
  const [{ data: base }, { data: aviso }] = await Promise.all([
    supabase.from("resumen_comercial_base").select("id_booking").in("id_booking", ids).eq("cambio_pendiente", true),
    supabase.from("operaciones_maritima_vista").select("id_booking").in("id_booking", ids).eq("datos->>aviso_servicio_pendiente", "1"),
  ]);
  for (const x of (aviso ?? []) as { id_booking: number }[]) r.set(x.id_booking, "Cargolink: cambio de servicio sin revisar");
  for (const x of (base ?? []) as { id_booking: number }[]) r.set(x.id_booking, "Comercial cambió conceptos o costos después de la revisión");
  return r;
}

// Texto de dónde sale la propuesta de días libres (función propuesta_dias_libres).
export function explicarPropuestaDias(p: { dias: number; nivel: number; coinciden: number; muestra: number; ultimo: string | null }): string {
  const base = p.nivel === 1 ? "de este cliente con la misma naviera" : p.nivel === 2 ? "de este cliente" : "de esta naviera";
  return `Según ${p.coinciden} de ${p.muestra} ${p.muestra === 1 ? "booking" : "bookings"} ${base}${p.ultimo ? ` (último: ${p.ultimo})` : ""}.`;
}
