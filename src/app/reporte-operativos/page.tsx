// Reporte directivo de operaciones por operativo (Ramón, 18 dic 2026), Track › Reportes.
// Cartera vigente, clientes, servicios del periodo, pendientes, críticos y cuánto hace ya el sistema.
// Datos: rpc reporte_operativos (track_embarques, track_hitos, bitácoras de Cargolink).
import Link from "next/link";
import { redirect } from "next/navigation";
import { accesoReporteDirectivo } from "@/lib/accesoTrack";
import { createAdminClient } from "@/lib/supabase/admin";
import { BotonImprimir } from "../reporte-pricing/teu/BotonImprimir";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Op = {
  ej: string;
  vigentes: number;
  fcl: number;
  lcl: number;
  por_zarpar: number;
  transito: number;
  puerto: number;
  demora: number;
  sin_dias: number;
  clientes_n: number;
  clientes: { cliente: string | null; n: number }[];
  atrasados: number;
  rezago: number;
  hoy: number;
  pronto: number;
  max_atraso: number;
  pend_por_hito: { hito: string; n: number }[];
  criticos: number;
  periodo_fcl: number;
  periodo_lcl: number;
  mov_total: number;
  mov_sistema: number;
  mov_app: number;
  mov_cargolink: number;
};
type Puntualidad = {
  ej: string;
  total: number;
  a_tiempo: number;
  tarde: number;
  vencido: number;
  prom_tarde: number;
  por_hito: { hito: string; tarde: number; vencido: number }[];
};
type Atraso = { ej: string; no_booking: string; cliente: string | null; hito: string; fecha_plan: string; dias: number; regla: string | null; eta: string | null; ata: string | null };
type Estatus = {
  ej: string;
  vigentes: number;
  en_tiempo: number;
  pronto: number;
  hoy: number;
  atrasado: number;
  falta_dato: number;
  demora: number;
  dias_demora: number;
  vencen_7: number;
  sin_dias: number;
  max_atraso: number;
  ultima_captura: string | null;
  por_dia: { dia: string; n: number; b: number }[];
};
type Cartera = {
  ej: string;
  no_booking: string;
  cliente: string | null;
  etapa: string | null;
  semaforo: string | null;
  etd: string | null;
  eta: string | null;
  ata: string | null;
  ultimo_libre: string | null;
  dias_demora: number | null;
  sin_dias: boolean | null;
  siguiente: string | null;
  siguiente_fecha: string | null;
  atraso: number | null;
  pendientes: number | null;
};
type DatosEstatus = { dias: string[]; estatus: Estatus[]; cartera: Cartera[] };
type Datos = {
  puntualidad: Puntualidad[];
  atrasos: Atraso[];
  opciones: { operativos: string[]; clientes: string[] };
  resumen: Record<string, number>;
  automatizacion: { etapa: string; total: number; sistema: number; app: number; cargolink: number }[];
  criticos: { ej: string; no_booking: string; cliente: string | null; hito: string; dias: number }[];
  operativos: Op[];
};

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const valida = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
const n0 = (n: number) => (n ?? 0).toLocaleString("es-MX");
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
const fechaLarga = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${d} ${MESES[m - 1]} ${y}`;
};
const corta = (s: string | null | undefined) => {
  if (!s) return "—";
  const [, m, d] = s.split("-").map(Number);
  return `${d} ${MESES[m - 1]}`;
};
const DIAS_SEM = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const diaSem = (s: string) => DIAS_SEM[new Date(`${s}T12:00:00`).getDay()];
const SEMAFORO: Record<string, { color: string; label: string }> = {
  atrasado: { color: "bg-red-500", label: "Atrasado" },
  hoy: { color: "bg-orange-400", label: "Vence hoy" },
  falta_dato: { color: "bg-slate-400", label: "Falta dato" },
  pronto: { color: "bg-amber-300", label: "Vence pronto" },
  en_tiempo: { color: "bg-emerald-500", label: "Al día" },
};
// Estatus general: proporción de embarques atrasados y embarques en demora.
function estatusGeneral(e: Estatus): { label: string; clase: string; motivo: string } {
  const pa = pct(e.atrasado, e.vigentes);
  if (pa >= 50 || e.demora >= 15)
    return { label: "Crítico", clase: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200", motivo: `${pa}% de su cartera atrasada${e.demora ? ` · ${e.demora} en demora` : ""}` };
  if (pa >= 30 || e.demora >= 5)
    return { label: "Atención", clase: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200", motivo: `${pa}% atrasada${e.demora ? ` · ${e.demora} en demora` : ""}` };
  return { label: "Al día", clase: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200", motivo: `${pa}% atrasada` };
}
const titulo = (s: string | null | undefined) =>
  (s ?? "—")
    .toLowerCase()
    .split(" ")
    .map((w) => (w.length > 2 || w === "de" ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ")
    .replace(/\bDe\b/g, "de");

function Kpi({ label, valor, nota, tono = "slate" }: { label: string; valor: string; nota?: string; tono?: "slate" | "rojo" | "ambar" | "verde" | "azul" }) {
  const color = { slate: "text-slate-900 dark:text-slate-50", rojo: "text-red-700", ambar: "text-amber-700", verde: "text-emerald-700", azul: "text-blue-700" }[tono];
  return (
    <div className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold tabular-nums ${color}`}>{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-slate-500">{nota}</p>}
    </div>
  );
}

function Barra({ partes, total }: { partes: { n: number; color: string; label: string }[]; total: number }) {
  return (
    <div className="flex h-3 w-full overflow-hidden rounded bg-slate-100 dark:bg-slate-800" style={{ printColorAdjust: "exact" }}>
      {partes.map((p) =>
        p.n > 0 ? <div key={p.label} title={`${p.label}: ${n0(p.n)}`} className={p.color} style={{ width: `${(100 * p.n) / Math.max(1, total)}%` }} /> : null,
      )}
    </div>
  );
}

function Seccion({ titulo, children, nota }: { titulo: string; children: React.ReactNode; nota?: string }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">{titulo}</h2>
        {nota && <p className="text-xs text-slate-500">{nota}</p>}
      </div>
      {children}
    </section>
  );
}

const SERVICIOS = [
  { valor: "FCLI", label: "FCL (contenedor completo)" },
  { valor: "LCLI", label: "LCL (consolidado)" },
];

export default async function ReporteOperativosPage({
  searchParams,
}: {
  searchParams: Promise<{ desde?: string; hasta?: string; operativo?: string; cliente?: string; servicio?: string }>;
}) {
  if (!(await accesoReporteDirectivo())) redirect("/track/mi-dia");
  const sp = await searchParams;
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  const hace30 = new Date(Date.parse(hoy) - 30 * 86400000).toISOString().slice(0, 10);
  let desde = valida(sp.desde) ?? hace30;
  let hasta = valida(sp.hasta) ?? hoy;
  if (desde > hasta) [desde, hasta] = [hasta, desde];

  const supabase = createAdminClient();
  const operativo = sp.operativo?.trim().toUpperCase() || null;
  const cliente = sp.cliente?.trim() || null;
  const servicio = SERVICIOS.some((x) => x.valor === sp.servicio) ? (sp.servicio as string) : null;
  const [{ data, error }, { data: dataEst, error: errorEst }] = await Promise.all([
    supabase.rpc("reporte_operativos", {
      p_desde: desde,
      p_hasta: hasta,
      p_ejecutivo: operativo,
      p_cliente: cliente,
      p_servicio: servicio,
    }),
    supabase.rpc("reporte_operativos_estatus", { p_ejecutivo: operativo, p_cliente: cliente, p_servicio: servicio }),
  ]);
  if (error || !data || errorEst || !dataEst) {
    return <p className="p-8 text-sm text-red-700">No se pudo generar el reporte: {(error ?? errorEst)?.message}</p>;
  }
  const d = data as Datos;
  const est = dataEst as DatosEstatus;
  const estatus = est.estatus.filter((e) => e.vigentes > 0);
  const maxDia = Math.max(1, ...estatus.flatMap((e) => e.por_dia.map((p) => p.n)));
  const ayer = est.dias[est.dias.length - 1];
  const diasSinCaptura = (e: Estatus) => (e.ultima_captura ? est.dias.filter((x) => x > e.ultima_captura!).length : est.dias.length);
  const r = d.resumen;
  const filtros = [
    operativo && `Operativo: ${titulo(operativo)}`,
    cliente && `Cliente: ${titulo(cliente)}`,
    servicio && `Servicio: ${SERVICIOS.find((x) => x.valor === servicio)!.label}`,
  ].filter(Boolean) as string[];
  const ops = d.operativos.filter((o) => o.vigentes > 0 || o.periodo_fcl + o.periodo_lcl > 0);
  const movTot = d.automatizacion.reduce((s, a) => s + a.total, 0);
  const movSis = d.automatizacion.reduce((s, a) => s + a.sistema, 0);
  const pendientes = (o: Op) => o.atrasados + o.hoy;
  const carga = (o: Op) => (o.vigentes ? (10 * pendientes(o)) / o.vigentes : 0);

  // Lectura para Dirección: hechos calculados, sin estimaciones.
  const masCartera = [...ops].sort((a, b) => b.vigentes - a.vigentes)[0];
  const masAtraso = [...ops].filter((o) => o.vigentes >= 10).sort((a, b) => carga(b) - carga(a))[0];
  const menosAtraso = [...ops].filter((o) => o.vigentes >= 10).sort((a, b) => carga(a) - carga(b))[0];
  const criticosTop = [...ops].sort((a, b) => b.criticos - a.criticos)[0];
  const promedio = ops.length ? r.vigentes / ops.length : 0;
  const hitosTot = new Map<string, number>();
  for (const o of ops) for (const p of o.pend_por_hito) hitosTot.set(p.hito, (hitosTot.get(p.hito) ?? 0) + p.n);
  const hitoTop = [...hitosTot.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const lectura: string[] = [];
  if (masCartera)
    lectura.push(
      `${titulo(masCartera.ej)} lleva ${n0(masCartera.vigentes)} embarques vigentes (${pct(masCartera.vigentes, r.vigentes)}% del total); el promedio por operativo es ${n0(Math.round(promedio))}.`,
    );
  if (masAtraso && menosAtraso && masAtraso.ej !== menosAtraso.ej)
    lectura.push(
      `Por cada 10 embarques, ${titulo(masAtraso.ej)} tiene ${carga(masAtraso).toFixed(1)} tareas vencidas o de hoy; ${titulo(menosAtraso.ej)} tiene ${carga(menosAtraso).toFixed(1)}. La diferencia no es el volumen sino el seguimiento.`,
    );
  if (criticosTop?.criticos)
    lectura.push(
      `${n0(r.criticos)} críticos (telex o revalidación pendientes con el buque ya arribado: ya corren demoras). ${titulo(criticosTop.ej)} concentra ${n0(criticosTop.criticos)} (${pct(criticosTop.criticos, r.criticos)}%).`,
    );
  if (hitoTop.length)
    lectura.push(`Lo que más se atrasa: ${hitoTop.map(([h, n]) => `${h} (${n0(n)})`).join(", ")}.`);
  lectura.push(
    `En el periodo, el sistema hizo ${n0(movSis)} de ${n0(movTot)} movimientos de etapa en Cargolink (${pct(movSis, movTot)}%). El 18 dic se activó el cierre automático de salida, ETA, ATA, transbordo, vacío y aviso de zarpe, así que este porcentaje sube desde ahora.`,
  );
  const punt = d.puntualidad.filter((p) => p.ej !== "SIN EJECUTIVO" && p.total >= 20);
  const aTiempo = (p: Puntualidad) => pct(p.a_tiempo, p.total);
  const peorPunt = [...punt].sort((a, b) => aTiempo(a) - aTiempo(b))[0];
  const mejorPunt = [...punt].sort((a, b) => aTiempo(b) - aTiempo(a))[0];
  if (peorPunt && mejorPunt && peorPunt.ej !== mejorPunt.ej)
    lectura.unshift(
      `Puntualidad del periodo: ${titulo(mejorPunt.ej)} cumple ${aTiempo(mejorPunt)}% de sus tareas a tiempo; ${titulo(peorPunt.ej)} solo ${aTiempo(peorPunt)}% (${n0(peorPunt.vencido)} siguen vencidas y las que cierra tarde llevan ${peorPunt.prom_tarde} días de retraso en promedio).`,
    );
  const criticosOp = estatus.filter((e) => e.ej !== "SIN EJECUTIVO" && estatusGeneral(e).label === "Crítico");
  if (criticosOp.length)
    lectura.unshift(
      `En estatus crítico: ${criticosOp.map((e) => `${titulo(e.ej)} (${pct(e.atrasado, e.vigentes)}% de ${n0(e.vigentes)} embarques atrasados, ${n0(e.demora)} en demora con ${n0(e.dias_demora)} días acumulados)`).join("; ")}.`,
    );
  const sinCaptura = estatus.filter((e) => e.ej !== "SIN EJECUTIVO" && diasSinCaptura(e) >= 2);
  if (sinCaptura.length)
    lectura.push(`Sin mover etapas en Cargolink en los últimos días hábiles: ${sinCaptura.map((e) => `${titulo(e.ej)} (${diasSinCaptura(e)} días)`).join(", ")}.`);
  if (r.sin_ejecutivo) lectura.push(`${n0(r.sin_ejecutivo)} embarques vigentes no tienen ejecutivo asignado en Cargolink.`);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 print:bg-white">
      <header className="bg-[#16232f] text-slate-300 shadow-sm print:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-8 py-3.5">
          <span className="text-[15px] font-bold text-white">TrackAv2</span>
          <span className="text-sm font-medium text-slate-300">Reporte directivo de operaciones</span>
          <Link href="/track/reportes" className="text-[13px] font-medium text-slate-300 hover:text-white">
            ← Regresar a Reportes
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-6 py-8 print:max-w-none print:space-y-6 print:px-0 print:py-0">
        <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900 print:hidden">
          <label className="flex flex-col gap-1 font-medium text-slate-600">
            Fecha inicio
            <input type="date" name="desde" defaultValue={desde} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </label>
          <label className="flex flex-col gap-1 font-medium text-slate-600">
            Fecha fin
            <input type="date" name="hasta" defaultValue={hasta} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </label>
          <label className="flex flex-col gap-1 font-medium text-slate-600">
            Operativo
            <select name="operativo" defaultValue={operativo ?? ""} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800">
              <option value="">Todos</option>
              {d.opciones.operativos.map((o) => (
                <option key={o} value={o}>
                  {titulo(o)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 font-medium text-slate-600">
            Servicio
            <select name="servicio" defaultValue={servicio ?? ""} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800">
              <option value="">Todos</option>
              {SERVICIOS.map((x) => (
                <option key={x.valor} value={x.valor}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-64 flex-col gap-1 font-medium text-slate-600">
            Cliente
            <input
              name="cliente"
              list="clientes-reporte"
              defaultValue={cliente ?? ""}
              placeholder="Todos · escribe para buscar"
              className="rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <datalist id="clientes-reporte">
              {d.opciones.clientes.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <button type="submit" className="rounded-md bg-[#16232f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#22344a]">
            Actualizar
          </button>
          {filtros.length > 0 && (
            <Link href={`/reporte-operativos?desde=${desde}&hasta=${hasta}`} className="py-2 text-sm font-semibold text-blue-700 hover:underline">
              Quitar filtros
            </Link>
          )}
          <span className="ml-auto">
            <BotonImprimir />
          </span>
        </form>

        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#c2703d]">AV2 Logistics · Importación marítima</p>
          <h1 className="text-2xl font-extrabold">Reporte directivo de operaciones</h1>
          <p className="text-sm text-slate-500">
            Cartera y pendientes al {fechaLarga(hoy)} · servicios y movimientos del {fechaLarga(desde)} al {fechaLarga(hasta)}
          </p>
          {filtros.length > 0 && <p className="mt-1 text-sm font-semibold text-[#c2703d]">{filtros.join(" · ")}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Embarques vigentes" valor={n0(r.vigentes)} nota={`${n0(r.fcl)} FCL · ${n0(r.lcl)} LCL · ${n0(r.clientes)} clientes`} />
          <Kpi label="Servicios nuevos del periodo" valor={n0(r.periodo_fcl + r.periodo_lcl)} nota={`${n0(r.periodo_fcl)} FCL · ${n0(r.periodo_lcl)} LCL`} tono="azul" />
          <Kpi label="Tareas vencidas + hoy" valor={n0(r.atrasados + r.hoy)} nota={`${n0(r.atrasados)} vencidas · ${n0(r.hoy)} de hoy · ${n0(r.rezago)} rezago (+30 días)`} tono="ambar" />
          <Kpi label="Críticos" valor={n0(r.criticos)} nota="Telex o revalidación pendiente con el buque arribado" tono="rojo" />
          <Kpi label="En demora" valor={n0(r.en_demora)} nota="Días libres agotados" tono="rojo" />
          <Kpi label="Arribados sin días libres" valor={n0(r.sin_dias)} nota="Sin dato no se puede vigilar la demora" tono="ambar" />
          <Kpi label="Hecho por el sistema" valor={`${pct(movSis, movTot)}%`} nota={`${n0(movSis)} de ${n0(movTot)} movimientos de etapa`} tono="verde" />
          <Kpi label="Operativos" valor={n0(ops.length)} nota={`${n0(Math.round(promedio))} embarques en promedio c/u`} />
        </div>

        <Seccion
          titulo="Estatus por operativo"
          nota="Cómo está hoy la cartera de cada operativo. Semáforo de cada embarque según su siguiente tarea: al día, vence pronto, vence hoy, atrasado o falta un dato. Estatus: Crítico con 50% o más de la cartera atrasada o 15+ embarques en demora; Atención con 30% o 5+ en demora."
        >
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2">Operativo</th>
                  <th className="px-2 py-2">Estatus</th>
                  <th className="px-2 py-2 text-right">Cartera</th>
                  <th className="px-2 py-2">Semáforo de su cartera</th>
                  <th className="px-2 py-2 text-right">Atrasados</th>
                  <th className="px-2 py-2 text-right">Atraso máx.</th>
                  <th className="px-2 py-2 text-right">En demora</th>
                  <th className="px-2 py-2 text-right">Días de demora acumulados</th>
                  <th className="px-2 py-2 text-right">Días libres vencen en 7 días</th>
                  <th className="px-2 py-2 text-right">Arribados sin días libres</th>
                  <th className="px-3 py-2">Última captura</th>
                </tr>
              </thead>
              <tbody>
                {estatus.map((e) => {
                  const g = estatusGeneral(e);
                  const sc = diasSinCaptura(e);
                  return (
                    <tr key={e.ej} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-2 font-semibold">{titulo(e.ej)}</td>
                      <td className="px-2 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${g.clase}`} title={g.motivo}>
                          {g.label}
                        </span>
                        <div className="mt-0.5 text-[10px] text-slate-500">{g.motivo}</div>
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{n0(e.vigentes)}</td>
                      <td className="min-w-44 px-2 py-2">
                        <Barra
                          total={e.vigentes}
                          partes={(["en_tiempo", "pronto", "hoy", "falta_dato", "atrasado"] as const).map((k) => ({ n: e[k], color: SEMAFORO[k].color, label: SEMAFORO[k].label }))}
                        />
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {pct(e.en_tiempo, e.vigentes)}% al día · {n0(e.pronto + e.hoy)} por vencer · {n0(e.falta_dato)} falta dato
                        </div>
                      </td>
                      <td className={`px-2 py-2 text-right font-bold tabular-nums ${e.atrasado ? "text-red-700" : ""}`}>{n0(e.atrasado)}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{e.max_atraso ? `${n0(e.max_atraso)} d` : "—"}</td>
                      <td className={`px-2 py-2 text-right tabular-nums ${e.demora ? "font-bold text-red-700" : ""}`}>{n0(e.demora)}</td>
                      <td className="px-2 py-2 text-right tabular-nums">{n0(e.dias_demora)}</td>
                      <td className={`px-2 py-2 text-right tabular-nums ${e.vencen_7 ? "font-bold text-amber-700" : ""}`}>{n0(e.vencen_7)}</td>
                      <td className={`px-2 py-2 text-right tabular-nums ${e.sin_dias ? "text-amber-700" : ""}`}>{n0(e.sin_dias)}</td>
                      <td className="px-3 py-2">
                        {e.ultima_captura ? corta(e.ultima_captura) : "Sin capturas"}
                        {sc >= 2 && <div className="text-[10px] font-semibold text-red-700">{sc} días hábiles sin capturar</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Seccion>

        <Seccion
          titulo="Actividad de captura · últimos 10 días hábiles"
          nota={`Etapas que el operativo movió en Cargolink cada día (directo o desde Track); no cuenta lo que hizo el sistema. Entre paréntesis, cuántos embarques distintos tocó. Llega hasta el ${corta(ayer)}: Cargolink se concilia cada noche.`}
        >
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2 text-left">Operativo</th>
                  {est.dias.map((x) => (
                    <th key={x} className="px-1 py-2 text-center font-medium normal-case">
                      <div>{diaSem(x)}</div>
                      <div className="text-slate-400">{corta(x)}</div>
                    </th>
                  ))}
                  <th className="px-2 py-2 text-right">Total</th>
                  <th className="px-2 py-2 text-right">Días sin captura</th>
                </tr>
              </thead>
              <tbody>
                {estatus
                  .filter((e) => e.ej !== "SIN EJECUTIVO")
                  .map((e) => {
                    const tot = e.por_dia.reduce((a, p) => a + p.n, 0);
                    const sin = e.por_dia.filter((p) => !p.n).length;
                    return (
                      <tr key={e.ej} className="border-t border-slate-100 dark:border-slate-800">
                        <td className="px-3 py-1.5 font-semibold">{titulo(e.ej)}</td>
                        {e.por_dia.map((p) => {
                          const a = p.n / maxDia;
                          const fondo = !p.n ? "bg-red-50 text-red-400 dark:bg-red-950/40" : a > 0.5 ? "bg-emerald-600 text-white" : a > 0.2 ? "bg-emerald-400 text-white" : "bg-emerald-100 text-emerald-900";
                          return (
                            <td key={p.dia} className="px-0.5 py-1">
                              <div className={`rounded px-1 py-1 text-center tabular-nums ${fondo}`}>
                                {p.n || "0"}
                                {p.n > 0 && <span className="text-[9px] opacity-80"> ({p.b})</span>}
                              </div>
                            </td>
                          );
                        })}
                        <td className="px-2 py-1.5 text-right font-bold tabular-nums">{n0(tot)}</td>
                        <td className={`px-2 py-1.5 text-right tabular-nums ${sin >= 5 ? "font-bold text-red-700" : ""}`}>{sin}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </Seccion>

        <Seccion titulo="Lectura para Dirección">
          <ul className="list-disc space-y-1.5 rounded-xl border border-slate-200 bg-white p-5 pl-9 text-sm leading-relaxed dark:border-slate-800 dark:bg-slate-900">
            {lectura.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </Seccion>

        <Seccion
          titulo="Puntualidad: ¿se cumplen los compromisos?"
          nota="Tareas con fecha compromiso dentro del periodo (aviso de arribo, telex, revalidación, ATA, avisos al cliente, vacío, etc.). A tiempo = se cerró en o antes de su fecha. Ordenado de peor a mejor."
        >
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2">Operativo</th>
                  <th className="px-2 py-2 text-right">Tareas</th>
                  <th className="px-2 py-2">A tiempo</th>
                  <th className="px-2 py-2 text-right">Cerradas tarde</th>
                  <th className="px-2 py-2 text-right">Días tarde (prom.)</th>
                  <th className="px-2 py-2 text-right">Siguen vencidas</th>
                  <th className="px-3 py-2">Dónde se atrasa</th>
                </tr>
              </thead>
              <tbody>
                {[...d.puntualidad]
                  .filter((p) => p.total > 0)
                  .sort((a, b) => pct(a.a_tiempo, a.total) - pct(b.a_tiempo, b.total))
                  .map((p) => {
                    const v = pct(p.a_tiempo, p.total);
                    return (
                      <tr key={p.ej} className="border-t border-slate-100 dark:border-slate-800">
                        <td className="px-3 py-2 font-semibold">{titulo(p.ej)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{n0(p.total)}</td>
                        <td className="px-2 py-2">
                          <div className="flex items-center gap-2">
                            <Barra
                              total={p.total}
                              partes={[
                                { n: p.a_tiempo, color: "bg-emerald-500", label: "A tiempo" },
                                { n: p.tarde, color: "bg-amber-400", label: "Tarde" },
                                { n: p.vencido, color: "bg-red-500", label: "Vencidas" },
                              ]}
                            />
                            <span className={`w-10 shrink-0 text-right font-bold tabular-nums ${v < 60 ? "text-red-700" : v < 80 ? "text-amber-700" : "text-emerald-700"}`}>{v}%</span>
                          </div>
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">{n0(p.tarde)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{p.prom_tarde ? `${p.prom_tarde} d` : "—"}</td>
                        <td className={`px-2 py-2 text-right tabular-nums ${p.vencido ? "font-bold text-red-700" : ""}`}>{n0(p.vencido)}</td>
                        <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                          {p.por_hito
                            .slice(0, 3)
                            .map((h) => `${h.hito} (${h.tarde + h.vencido})`)
                            .join(" · ") || "—"}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            <p className="px-3 py-2 text-[11px] text-slate-500">
              <span className="mr-3 inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> A tiempo</span>
              <span className="mr-3 inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /> Cerrada tarde</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" /> Sigue vencida</span>
            </p>
          </div>
        </Seccion>

        <Seccion
          titulo="Retrasos para revisar con cada operativo"
          nota="Tareas vencidas hoy, de la más antigua a la más reciente, con preguntas concretas para la junta. Los críticos (telex o revalidación con el buque arribado) generan demoras."
        >
          <div className="grid gap-3 md:grid-cols-2">
            {ops
              .filter((o) => d.atrasos.some((a) => a.ej === o.ej))
              .sort((a, b) => d.atrasos.filter((x) => x.ej === b.ej).length - d.atrasos.filter((x) => x.ej === a.ej).length)
              .map((o) => {
                const suyos = d.atrasos.filter((a) => a.ej === o.ej);
                const p = d.puntualidad.find((x) => x.ej === o.ej);
                const hitoPeor = p?.por_hito[0];
                const preguntas = [
                  ...suyos.slice(0, 3).map((a) => `¿Por qué ${a.no_booking} (${titulo(a.cliente)}) lleva ${a.dias} días sin ${a.hito.toLowerCase()}?`),
                  hitoPeor && `En el periodo se atrasó ${hitoPeor.tarde + hitoPeor.vencido} veces en ${hitoPeor.hito.toLowerCase()}: ¿qué le falta para cerrarlo a tiempo?`,
                  o.criticos > 0 && `Tiene ${o.criticos} contenedores arribados con telex o revalidación pendiente: ¿quién está pagando las demoras?`,
                  o.sin_dias > 0 && `${o.sin_dias} embarques arribaron sin días libres capturados: ¿cómo sabe cuándo empiezan las demoras?`,
                ].filter(Boolean) as string[];
                return (
                  <article key={o.ej} className="break-inside-avoid space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-sm font-bold">{titulo(o.ej)}</h3>
                      <span className="text-xs font-semibold text-red-700">
                        {suyos.length} vencidas{p ? ` · ${pct(p.a_tiempo, p.total)}% a tiempo` : ""}
                      </span>
                    </div>
                    <table className="w-full text-[11px]">
                      <thead className="text-left text-slate-500">
                        <tr>
                          <th className="py-1 pr-2">Booking</th>
                          <th className="py-1 pr-2">Cliente</th>
                          <th className="py-1 pr-2">Tarea</th>
                          <th className="py-1 pr-2">Compromiso</th>
                          <th className="py-1 text-right">Días</th>
                        </tr>
                      </thead>
                      <tbody>
                        {suyos.slice(0, 10).map((a) => (
                          <tr key={`${a.no_booking}-${a.hito}`} className="border-t border-slate-100 dark:border-slate-800">
                            <td className="py-1 pr-2 font-mono font-semibold">{a.no_booking}</td>
                            <td className="max-w-40 truncate py-1 pr-2">{titulo(a.cliente)}</td>
                            <td className="py-1 pr-2">{a.hito}</td>
                            <td className="py-1 pr-2 tabular-nums">{fechaLarga(a.fecha_plan)}</td>
                            <td className={`py-1 text-right font-bold tabular-nums ${a.dias > 15 ? "text-red-700" : "text-amber-700"}`}>{a.dias}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {suyos.length > 10 && <p className="text-[11px] text-slate-500">y {suyos.length - 10} vencidas más</p>}
                    <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Preguntas para la junta</p>
                      <ul className="list-disc space-y-0.5 pl-4 text-xs text-slate-700 dark:text-slate-300">
                        {preguntas.map((q) => (
                          <li key={q}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })}
          </div>
        </Seccion>

        <Seccion titulo="Comparativo por operativo" nota="Carga = tareas vencidas o de hoy por cada 10 embarques vigentes. Movimientos = cambios de etapa en Cargolink en el periodo.">
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2">Operativo</th>
                  <th className="px-2 py-2 text-right">Vigentes</th>
                  <th className="px-2 py-2 text-right">FCL / LCL</th>
                  <th className="px-2 py-2 text-right">Clientes</th>
                  <th className="px-2 py-2 text-right">Nuevos periodo</th>
                  <th className="px-2 py-2 text-right">Por zarpar · tránsito · puerto · demora</th>
                  <th className="px-2 py-2 text-right">Vencidas / hoy</th>
                  <th className="px-2 py-2 text-right">Carga</th>
                  <th className="px-2 py-2 text-right">Críticos</th>
                  <th className="px-2 py-2 text-right">Máx. atraso</th>
                  <th className="px-3 py-2">Movimientos (sistema · operativo)</th>
                </tr>
              </thead>
              <tbody>
                {ops.map((o) => (
                  <tr key={o.ej} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-3 py-2 font-semibold">{titulo(o.ej)}</td>
                    <td className="px-2 py-2 text-right tabular-nums font-bold">{n0(o.vigentes)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {n0(o.fcl)} / {n0(o.lcl)}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{n0(o.clientes_n)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{n0(o.periodo_fcl + o.periodo_lcl)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {o.por_zarpar} · {o.transito} · {o.puerto} · <span className={o.demora ? "font-bold text-red-700" : ""}>{o.demora}</span>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {n0(o.atrasados)} / {n0(o.hoy)}
                    </td>
                    <td className={`px-2 py-2 text-right tabular-nums font-bold ${carga(o) >= 4 ? "text-red-700" : carga(o) >= 2 ? "text-amber-700" : "text-emerald-700"}`}>
                      {carga(o).toFixed(1)}
                    </td>
                    <td className={`px-2 py-2 text-right tabular-nums ${o.criticos ? "font-bold text-red-700" : ""}`}>{n0(o.criticos)}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{o.max_atraso ? `${o.max_atraso} d` : "—"}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Barra
                          total={o.mov_total}
                          partes={[
                            { n: o.mov_sistema, color: "bg-emerald-500", label: "Sistema" },
                            { n: o.mov_app + o.mov_cargolink, color: "bg-slate-400", label: "Operativo" },
                          ]}
                        />
                        <span className="w-24 shrink-0 text-right tabular-nums text-slate-600">
                          {n0(o.mov_sistema)} · {n0(o.mov_app + o.mov_cargolink)}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Seccion>

        <Seccion titulo="Ficha por operativo" nota="Clientes con más embarques vigentes y en qué se le acumulan las tareas (vencidas o de hoy).">
          <div className="grid gap-3 md:grid-cols-2">
            {ops.map((o) => {
              const crit = d.criticos.filter((c) => c.ej === o.ej).slice(0, 5);
              return (
                <article key={o.ej} className="break-inside-avoid space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold">{titulo(o.ej)}</h3>
                    <span className="text-xs text-slate-500">
                      {n0(o.vigentes)} vigentes · {n0(o.clientes_n)} clientes
                    </span>
                  </div>
                  <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Clientes principales</p>
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {o.clientes.map((c) => `${titulo(c.cliente)} (${c.n})`).join(" · ") || "—"}
                    </p>
                  </div>
                  <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Pendiente</p>
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {o.pend_por_hito.length ? o.pend_por_hito.map((p) => `${p.hito} (${p.n})`).join(" · ") : "Al día"}
                      {o.pronto ? ` · ${o.pronto} vencen en los próximos 3 días` : ""}
                    </p>
                  </div>
                  {crit.length > 0 && (
                    <div>
                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-red-700">Críticos</p>
                      <ul className="space-y-0.5 text-xs text-slate-700 dark:text-slate-300">
                        {crit.map((c) => (
                          <li key={`${c.no_booking}-${c.hito}`}>
                            <span className="font-mono font-semibold">{c.no_booking}</span> · {titulo(c.cliente)} · {c.hito} · arribó hace {c.dias} días
                          </li>
                        ))}
                        {o.criticos > crit.length && <li className="text-slate-500">y {o.criticos - crit.length} más</li>}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </Seccion>

        <Seccion titulo="¿Quién mueve cada etapa?" nota="Cambios de etapa registrados en Cargolink en el periodo: por el sistema, por el operativo desde Track o directo en Cargolink.">
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            {d.automatizacion.map((a) => (
              <div key={a.etapa} className="flex items-center gap-3 text-xs">
                <span className="w-36 shrink-0 truncate">{a.etapa}</span>
                <Barra
                  total={a.total}
                  partes={[
                    { n: a.sistema, color: "bg-emerald-500", label: "Sistema" },
                    { n: a.app, color: "bg-blue-500", label: "Operativo en Track" },
                    { n: a.cargolink, color: "bg-slate-400", label: "Directo en Cargolink" },
                  ]}
                />
                <span className="w-32 shrink-0 text-right tabular-nums text-slate-600">
                  {pct(a.sistema, a.total)}% sistema · {n0(a.total)}
                </span>
              </div>
            ))}
            <p className="pt-2 text-[11px] text-slate-500">
              <span className="mr-3 inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Sistema</span>
              <span className="mr-3 inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-blue-500" /> Operativo en Track</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-slate-400" /> Directo en Cargolink</span>
            </p>
          </div>
        </Seccion>

        <div className="grid gap-4 md:grid-cols-2">
          <Seccion titulo="De qué ya se pueden despreocupar">
            <ul className="list-disc space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 pl-9 text-xs leading-relaxed dark:border-emerald-900 dark:bg-emerald-950/30">
              <li>Rastreo con las navieras: lunes a viernes 9:00 y 15:00, con ETA, ATA, zarpe, transbordos y regreso de vacío.</li>
              <li>Cierre de la salida (ATD) y del aviso de zarpe en cuanto el buque zarpa.</li>
              <li>Cierre de la ETA cuando ya hay ATA (con la ETA capturada o, si no hay, con la ATA).</li>
              <li>Cierre de la ATA confirmada por la naviera (con días libres capturados) y del transbordo cuando la naviera reporta viaje directo.</li>
              <li>Cierre del regreso de vacío con la fecha ya capturada.</li>
              <li>Lectura de correos 3 veces al día: ATD, ETA, MBL, HBL, contenedores y días libres solo donde Cargolink está vacío.</li>
              <li>Aviso de arribo ya enviado por correo y desconsolidación liberada: se marcan solos.</li>
              <li>Correo de tareas a cada operativo a las 9:30 y reporte de operaciones a Dirección a las 8:45.</li>
            </ul>
          </Seccion>
          <Seccion titulo="Lo que no conviene automatizar">
            <ul className="list-disc space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/60 p-5 pl-9 text-xs leading-relaxed dark:border-amber-900 dark:bg-amber-950/30">
              <li>Alta del booking (registraBooking): define cliente, servicio y tarifa; un error se propaga a todo.</li>
              <li>Días libres sin correo o naviera que los respalde: se negocian caso por caso y un dato falso cuesta demoras.</li>
              <li>Avisos al cliente (arribo, ATA): el sistema solo los cierra cuando AV2 ya los envió; no escribe al cliente.</li>
              <li>Telex y revalidación: dependen de pagos y liberaciones; el correo a veces dice «en espera», no «liberado».</li>
              <li>Facturación, manifiesto, seguro y mercancía: requieren documentos y criterio del operativo.</li>
              <li>Cambios de naviera, buque o ETA que contradicen lo capturado: se avisan, no se sobrescriben.</li>
            </ul>
          </Seccion>
        </div>

        <Seccion
          titulo="Cartera de cada operativo"
          nota="Todos sus embarques vigentes, primero los atrasados. Abre un operativo para ver el detalle; para el PDF de uno solo, fíltralo arriba y saldrá abierto."
        >
          <div className="space-y-2">
            {estatus.map((e) => {
              const filas = est.cartera.filter((c) => c.ej === e.ej);
              return (
                <details key={e.ej} open={!!operativo} className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <summary className="cursor-pointer px-4 py-2.5 text-sm font-semibold">
                    {titulo(e.ej)} · {n0(filas.length)} embarques ·{" "}
                    <span className="text-red-700">{n0(e.atrasado)} atrasados</span> · <span className="text-red-700">{n0(e.demora)} en demora</span>
                  </summary>
                  <div className="overflow-x-auto border-t border-slate-100 dark:border-slate-800">
                    <table className="w-full text-[11px]">
                      <thead className="bg-slate-50 text-left uppercase tracking-wide text-slate-500 dark:bg-slate-800">
                        <tr>
                          <th className="px-3 py-1.5">Booking</th>
                          <th className="px-2 py-1.5">Cliente</th>
                          <th className="px-2 py-1.5">Etapa</th>
                          <th className="px-2 py-1.5">Salida</th>
                          <th className="px-2 py-1.5">ETA</th>
                          <th className="px-2 py-1.5">Arribo (ATA)</th>
                          <th className="px-2 py-1.5">Último día libre</th>
                          <th className="px-2 py-1.5">Siguiente tarea</th>
                          <th className="px-2 py-1.5">Para el</th>
                          <th className="px-2 py-1.5 text-right">Atraso</th>
                          <th className="px-2 py-1.5 text-right">Pend.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filas.map((c) => {
                          const s = SEMAFORO[c.semaforo ?? ""] ?? { color: "bg-slate-300", label: c.semaforo ?? "—" };
                          return (
                            <tr key={c.no_booking} className="border-t border-slate-100 dark:border-slate-800">
                              <td className="whitespace-nowrap px-3 py-1">
                                <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${s.color}`} title={s.label} />
                                {c.no_booking}
                              </td>
                              <td className="max-w-48 truncate px-2 py-1">{titulo(c.cliente)}</td>
                              <td className={`whitespace-nowrap px-2 py-1 ${c.etapa === "En demora" ? "font-bold text-red-700" : ""}`}>
                                {c.etapa ?? "—"}
                                {c.etapa === "En demora" && c.dias_demora ? ` (${c.dias_demora} d)` : ""}
                              </td>
                              <td className="whitespace-nowrap px-2 py-1">{corta(c.etd)}</td>
                              <td className="whitespace-nowrap px-2 py-1">{corta(c.eta)}</td>
                              <td className="whitespace-nowrap px-2 py-1">{corta(c.ata)}</td>
                              <td className="whitespace-nowrap px-2 py-1">{c.ultimo_libre ? corta(c.ultimo_libre) : c.sin_dias && c.ata ? <span className="text-amber-700">Sin dato</span> : "—"}</td>
                              <td className="px-2 py-1">{c.siguiente ?? "—"}</td>
                              <td className="whitespace-nowrap px-2 py-1">{corta(c.siguiente_fecha)}</td>
                              <td className={`px-2 py-1 text-right tabular-nums ${c.semaforo === "atrasado" ? "font-bold text-red-700" : ""}`}>
                                {c.semaforo === "atrasado" && c.atraso ? `${c.atraso} d` : "—"}
                              </td>
                              <td className="px-2 py-1 text-right tabular-nums">{c.pendientes ?? 0}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </details>
              );
            })}
          </div>
        </Seccion>

        <Seccion titulo="Propuesta para Dirección">
          <ol className="list-decimal space-y-2 rounded-xl border border-slate-200 bg-white p-5 pl-9 text-sm leading-relaxed dark:border-slate-800 dark:bg-slate-900">
            <li>
              <b>Meta de «críticos en cero» cada viernes.</b> Hoy son {n0(r.criticos)}; cada uno es un contenedor arribado con telex o revalidación pendiente, es decir, demoras corriendo. Es el
              indicador que más dinero protege y se puede revisar en 5 minutos en este reporte.
            </li>
            <li>
              <b>Medir por «carga» y no por volumen.</b> Las tareas vencidas por cada 10 embarques separan el seguimiento del tamaño de cartera. Con eso se decide a quién reasignar clientes antes de
              contratar.
            </li>
            <li>
              <b>Balancear cartera.</b> {masCartera ? `${titulo(masCartera.ej)} lleva ${pct(masCartera.vigentes, r.vigentes)}% de los embarques vigentes.` : ""} Mover 1 o 2 clientes medianos a
              quien tenga la carga más baja reduce atrasos sin costo.
            </li>
            <li>
              <b>Días libres desde la cotización.</b> {n0(r.sin_dias)} embarques arribaron sin días libres capturados. Si Pricing los deja en el booking desde el alta, se vigila la demora desde el
              primer día.
            </li>
            <li>
              <b>Depurar el rezago.</b> Hay {n0(r.vigentes - r.en_track)} embarques vigentes con zarpe anterior al corte de Track; cerrarlos en Cargolink limpia los indicadores y la facturación pendiente.
            </li>
            <li>
              <b>Revisión mensual de este reporte</b> con cada operativo: su ficha, sus críticos y su porcentaje de etapas hechas por el sistema. El objetivo es que el operativo se dedique al cliente y no
              a capturar fechas.
            </li>
          </ol>
        </Seccion>

        <p className="text-[11px] text-slate-400">
          Generado por TrackAv2 el {fechaLarga(hoy)}. Fuente: Cargolink (Servicios marítimos de importación), rastreo de navieras y bitácoras de Track. Solo embarques FCL y LCL de importación.
        </p>
      </main>
    </div>
  );
}
