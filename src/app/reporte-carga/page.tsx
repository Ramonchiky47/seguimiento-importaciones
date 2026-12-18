// Reporte de carga de trabajo (Ramón, 18 dic 2026), Track › Reportes.
// Servicios marítimos de importación asignados por operativo y mes del año elegido, FCL y LCL por separado.
// Mes = fecha de alta del booking en Cargolink; no cuenta cancelados. Datos: rpc reporte_carga_trabajo.
import Link from "next/link";
import { redirect } from "next/navigation";
import { accesoReporteDirectivo } from "@/lib/accesoTrack";
import { createAdminClient } from "@/lib/supabase/admin";
import { BotonImprimir } from "../reporte-pricing/teu/BotonImprimir";

export const dynamic = "force-dynamic";

type Fila = { ej: string; tipo: "FCL" | "LCL"; mes: number; n: number };
type Datos = { anios: number[]; filas: Fila[]; cancelados: { FCL: number; LCL: number } };

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const n0 = (n: number) => (n ?? 0).toLocaleString("es-MX");
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
const titulo = (s: string) =>
  s
    .toLowerCase()
    .split(" ")
    .map((w) => (w.length > 1 ? w.charAt(0).toUpperCase() + w.slice(1) : w.toUpperCase()))
    .join(" ");

function Kpi({ label, valor, nota, color = "text-slate-900 dark:text-slate-50" }: { label: string; valor: string; nota?: string; color?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-extrabold tabular-nums ${color}`}>{valor}</p>
      {nota && <p className="mt-0.5 text-xs text-slate-500">{nota}</p>}
    </div>
  );
}

// Clases completas (Tailwind no genera clases armadas al vuelo).
const PALETA = {
  FCL: { fuerte: "bg-[#16232f] text-white font-bold", medio: "bg-[#16232f]/60 text-white font-semibold", suave: "bg-[#16232f]/15", barra: "bg-[#16232f]" },
  LCL: { fuerte: "bg-[#c2703d] text-white font-bold", medio: "bg-[#c2703d]/60 text-white font-semibold", suave: "bg-[#c2703d]/15", barra: "bg-[#c2703d]" },
};

function Tabla({ tipo, filas, meses }: { tipo: "FCL" | "LCL"; filas: Fila[]; meses: number }) {
  const pal = PALETA[tipo];
  const mias = filas.filter((f) => f.tipo === tipo);
  const ops = new Map<string, number[]>();
  for (const f of mias) {
    if (!ops.has(f.ej)) ops.set(f.ej, Array(12).fill(0));
    ops.get(f.ej)![f.mes - 1] += f.n;
  }
  const lista = [...ops.entries()].map(([ej, m]) => ({ ej, m, total: m.reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total);
  const porMes = Array.from({ length: 12 }, (_, i) => lista.reduce((a, o) => a + o.m[i], 0));
  const total = porMes.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...lista.flatMap((o) => o.m));
  const maxMes = Math.max(1, ...porMes);
  const fondo = (n: number) => {
    if (!n) return "text-slate-300 dark:text-slate-600";
    const a = n / max;
    return a > 0.66 ? pal.fuerte : a > 0.33 ? pal.medio : pal.suave;
  };
  return (
    <section className="space-y-2 break-inside-avoid">
      <div className="flex items-baseline gap-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">{tipo === "FCL" ? "FCL · contenedor completo" : "LCL · carga consolidada"}</h2>
        <span className="text-sm text-slate-500">
          {n0(total)} servicios · {n0(lista.length)} operativos
        </span>
      </div>
      {lista.length === 0 ? (
        <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Sin servicios {tipo} en este año.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800">
              <tr>
                <th className="px-3 py-2 text-left">Operativo</th>
                {MESES.map((m) => (
                  <th key={m} className="px-1 py-2 text-center">
                    {m}
                  </th>
                ))}
                <th className="px-2 py-2 text-right">Total</th>
                <th className="px-2 py-2 text-right">% del año</th>
                <th className="px-3 py-2 text-right">Prom. / mes</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((o) => (
                <tr key={o.ej} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="whitespace-nowrap px-3 py-1.5 font-semibold">{titulo(o.ej)}</td>
                  {o.m.map((n, i) => (
                    <td key={i} className="px-0.5 py-1">
                      <div className={`rounded px-1 py-1 text-center tabular-nums ${fondo(n)}`}>{n || "·"}</div>
                    </td>
                  ))}
                  <td className="px-2 py-1.5 text-right font-bold tabular-nums">{n0(o.total)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{pct(o.total, total)}%</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{(o.total / meses).toFixed(1)}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold dark:border-slate-600 dark:bg-slate-800">
                <td className="px-3 py-2">Total</td>
                {porMes.map((n, i) => (
                  <td key={i} className="px-0.5 py-2 text-center tabular-nums">
                    {n || "·"}
                  </td>
                ))}
                <td className="px-2 py-2 text-right tabular-nums">{n0(total)}</td>
                <td className="px-2 py-2 text-right">100%</td>
                <td className="px-3 py-2 text-right tabular-nums">{(total / meses).toFixed(1)}</td>
              </tr>
              <tr>
                <td className="px-3 pb-2 pt-1 text-[10px] uppercase tracking-wide text-slate-400">Volumen del mes</td>
                {porMes.map((n, i) => (
                  <td key={i} className="px-1 pb-2 pt-1 align-bottom">
                    <div className="flex h-10 items-end justify-center">
                      <div className={`w-4 rounded-t ${pal.barra}`} style={{ height: `${Math.max(n ? 6 : 0, (100 * n) / maxMes)}%` }} title={`${MESES_LARGO[i]}: ${n}`} />
                    </div>
                  </td>
                ))}
                <td colSpan={3} />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default async function ReporteCargaPage({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  if (!(await accesoReporteDirectivo())) redirect("/track/mi-dia");
  const sp = await searchParams;
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  const anioActual = Number(hoy.slice(0, 4));
  const anio = /^\d{4}$/.test(sp.anio ?? "") ? Number(sp.anio) : anioActual;
  const { data, error } = await createAdminClient().rpc("reporte_carga_trabajo", { p_anio: anio });
  if (error || !data) return <p className="p-8 text-sm text-red-700">No se pudo generar el reporte: {error?.message}</p>;
  const d = data as Datos;
  // Meses transcurridos: en el año en curso, hasta el mes actual (para el promedio mensual).
  const meses = anio === anioActual ? Number(hoy.slice(5, 7)) : 12;
  const fcl = d.filas.filter((f) => f.tipo === "FCL").reduce((a, f) => a + f.n, 0);
  const lcl = d.filas.filter((f) => f.tipo === "LCL").reduce((a, f) => a + f.n, 0);
  const total = fcl + lcl;
  const operativos = new Set(d.filas.filter((f) => f.ej !== "SIN EJECUTIVO").map((f) => f.ej)).size;
  const porMes = Array.from({ length: 12 }, (_, i) => d.filas.filter((f) => f.mes === i + 1).reduce((a, f) => a + f.n, 0));
  const mesTop = porMes.indexOf(Math.max(...porMes));
  const porOp = new Map<string, number>();
  for (const f of d.filas) if (f.ej !== "SIN EJECUTIVO") porOp.set(f.ej, (porOp.get(f.ej) ?? 0) + f.n);
  const opTop = [...porOp.entries()].sort((a, b) => b[1] - a[1])[0];
  const anios = d.anios.length ? d.anios : [anioActual];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 print:bg-white">
      <header className="bg-[#16232f] text-slate-300 shadow-sm print:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-8 py-3.5">
          <span className="text-[15px] font-bold text-white">TrackAv2</span>
          <span className="text-sm font-medium text-slate-300">Carga de trabajo</span>
          <Link href="/track/reportes" className="text-[13px] font-medium text-slate-300 hover:text-white">
            ← Regresar a Reportes
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-8 px-6 py-8 print:max-w-none print:space-y-6 print:px-0 print:py-0">
        <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900 print:hidden">
          <label className="flex flex-col gap-1 font-medium text-slate-600">
            Año
            <select name="anio" defaultValue={anio} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800">
              {anios.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded-md bg-[#16232f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#22344a]">
            Actualizar
          </button>
          <span className="ml-auto">
            <BotonImprimir />
          </span>
        </form>

        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#c2703d]">AV2 Logistics · Importación marítima</p>
          <h1 className="text-2xl font-extrabold">Carga de trabajo {anio}</h1>
          <p className="text-sm text-slate-500">
            Servicios asignados a cada operativo por mes (fecha de alta del booking en Cargolink){anio === anioActual ? `, de enero a ${MESES_LARGO[meses - 1]}` : ""}. No incluye cancelados ({n0(d.cancelados.FCL)} FCL ·{" "}
            {n0(d.cancelados.LCL)} LCL).
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Servicios del año" valor={n0(total)} nota={`${n0(fcl)} FCL · ${n0(lcl)} LCL (${pct(lcl, total)}% LCL)`} />
          <Kpi label="Promedio por mes" valor={n0(Math.round(total / meses))} nota={`${n0(Math.round(fcl / meses))} FCL · ${n0(Math.round(lcl / meses))} LCL`} color="text-blue-700" />
          <Kpi
            label="Promedio por operativo al mes"
            valor={operativos ? (total / operativos / meses).toFixed(1) : "0"}
            nota={`${n0(operativos)} operativos con servicios`}
            color="text-[#c2703d]"
          />
          <Kpi
            label="Mes con más servicios"
            valor={total ? MESES_LARGO[mesTop].replace(/^./, (c) => c.toUpperCase()) : "—"}
            nota={total ? `${n0(porMes[mesTop])} servicios${opTop ? ` · más carga: ${titulo(opTop[0])} (${n0(opTop[1])})` : ""}` : undefined}
            color="text-emerald-700"
          />
        </div>

        <Tabla tipo="FCL" filas={d.filas} meses={meses} />
        <Tabla tipo="LCL" filas={d.filas} meses={meses} />
      </main>
    </div>
  );
}
