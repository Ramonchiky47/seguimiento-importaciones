// Reporte de TEU de importación FCL (Ramón, 17 dic 2026), Pricing › Reportes.
// 20' (cualquier modalidad) = 1 TEU, 40' (cualquier modalidad) = 2 TEU. Datos directos de Cargolink.
import Link from "next/link";
import { redirect } from "next/navigation";
import { getMyPermissions } from "@/lib/permissions";
import { BASES, agrupar, leerTeu, totalTeu, type BaseFecha, type ContenedorTeu, type Grupo } from "@/lib/reporteTeu";
import { BotonImprimir } from "./BotonImprimir";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const valida = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
const n0 = (n: number) => n.toLocaleString("es-MX");
const p1 = (a: number, b: number) => (b ? ((100 * a) / b).toLocaleString("es-MX", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : "0.0");
const fechaLarga = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${d} ${MESES[m - 1]} ${y}`;
};
const menosUnAnio = (s: string) => `${Number(s.slice(0, 4)) - 1}${s.slice(4)}`;

const FILTROS = ["naviera", "pais", "origen", "destino", "agente", "tam", "modalidad"] as const;
type Filtro = (typeof FILTROS)[number];
const ETIQUETA: Record<Filtro, string> = {
  naviera: "Naviera",
  pais: "País de origen",
  origen: "Puerto de origen",
  destino: "Puerto de destino",
  agente: "Agente en el extranjero",
  tam: "Tamaño",
  modalidad: "Modalidad",
};

type Params = Partial<Record<"desde" | "hasta" | "base" | Filtro, string>>;

function Variacion({ actual, previo }: { actual: number; previo: number }) {
  if (!previo) return <span className="text-slate-400">sin año previo</span>;
  const v = ((actual - previo) / previo) * 100;
  const sube = v >= 0;
  return (
    <span className={sube ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}>
      {sube ? "▲" : "▼"} {Math.abs(v).toLocaleString("es-MX", { maximumFractionDigits: 1 })}% vs. año anterior ({n0(previo)})
    </span>
  );
}

function Barras({ titulo, grupos, total, max = 12, id }: { titulo: string; grupos: Grupo[]; total: number; max?: number; id: string }) {
  const filas = grupos.slice(0, max);
  const tope = Math.max(1, ...filas.map((g) => g.teu));
  const resto = grupos.slice(max);
  const teuResto = resto.reduce((s, g) => s + g.teu, 0);
  return (
    <section id={id} className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{titulo}</h2>
      {filas.length === 0 ? (
        <p className="text-xs text-slate-400">Sin datos para estos filtros.</p>
      ) : (
        <div className="space-y-1.5">
          {filas.map((g) => (
            <div key={g.clave} className="flex items-center gap-2" title={`${g.clave}: ${n0(g.teu)} TEU · ${n0(g.contenedores)} contenedores (${n0(g.c20)} de 20', ${n0(g.c40)} de 40') · ${n0(g.bookings)} bookings`}>
              <span className="w-40 shrink-0 truncate text-xs text-slate-700 dark:text-slate-200">{g.clave}</span>
              <div className="h-4 flex-1 overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                <div className="h-4 rounded bg-[#2a78d6] print:bg-[#2a78d6]" style={{ width: `${Math.max(2, (g.teu / tope) * 100)}%`, printColorAdjust: "exact" }} />
              </div>
              <span className="w-28 shrink-0 text-right text-xs tabular-nums text-slate-800 dark:text-slate-100">
                <b>{n0(g.teu)}</b> · {p1(g.teu, total)}%
              </span>
            </div>
          ))}
          {resto.length > 0 && (
            <p className="pt-1 text-[11px] text-slate-500">
              Otros {resto.length}: {n0(teuResto)} TEU ({p1(teuResto, total)}%)
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export default async function ReporteTeuPage({ searchParams }: { searchParams: Promise<Params> }) {
  const permisos = await getMyPermissions();
  // También Operaciones: los abre desde Track › Reportes (18 dic 2026).
  if (!permisos.es_admin && !permisos.puede_pricing && !permisos.puede_operaciones) redirect("/inicio");
  const sp = await searchParams;
  const hoy = new Date();
  let desde = valida(sp.desde) ?? `${hoy.getFullYear()}-01-01`;
  let hasta = valida(sp.hasta) ?? iso(hoy);
  if (desde > hasta) [desde, hasta] = [hasta, desde];
  const base: BaseFecha = BASES.some((b) => b.valor === sp.base) ? (sp.base as BaseFecha) : "alta";
  const sel: Partial<Record<Filtro, string>> = {};
  for (const f of FILTROS) if (sp[f]) sel[f] = sp[f];

  const [todosActual, todosPrevio] = await Promise.all([leerTeu(desde, hasta, base), leerTeu(menosUnAnio(desde), menosUnAnio(hasta), base)]);
  const campo = (x: ContenedorTeu, f: Filtro) => (f === "tam" ? `${x.tam}'` : x[f]);
  const pasa = (x: ContenedorTeu) => FILTROS.every((f) => !sel[f] || campo(x, f) === sel[f]);
  const xs = todosActual.filter(pasa);
  const prev = todosPrevio.filter(pasa);
  const opciones = Object.fromEntries(
    FILTROS.map((f) => [f, Array.from(new Set(todosActual.map((x) => campo(x, f)))).sort((a, b) => a.localeCompare(b))]),
  ) as Record<Filtro, string[]>;

  const T = totalTeu(xs);
  const TP = totalTeu(prev);
  const bookings = new Set(xs.map((x) => x.no_booking)).size;
  const c20 = xs.filter((x) => x.tam === "20").length;
  const c40 = xs.length - c20;
  const porNaviera = agrupar(xs, (x) => x.naviera);
  const prevNaviera = new Map(agrupar(prev, (x) => x.naviera).map((g) => [g.clave, g.teu]));
  const porOrigen = agrupar(xs, (x) => x.origen);
  const porPais = agrupar(xs, (x) => x.pais);
  const porDestino = agrupar(xs, (x) => x.destino);
  const porAgente = agrupar(xs, (x) => x.agente);
  const porTipo = agrupar(xs, (x) => `${x.tam}' ${x.modalidad}`);
  const rutas = agrupar(xs, (x) => `${x.origen} → ${x.destino}`).slice(0, 10);

  const meses: string[] = [];
  for (let d = new Date(`${desde.slice(0, 7)}-01T12:00:00`); iso(d).slice(0, 7) <= hasta.slice(0, 7); d.setMonth(d.getMonth() + 1)) meses.push(iso(d).slice(0, 7));
  const porMes = meses.map((m) => ({ m, teu: totalTeu(xs.filter((x) => x.fecha.startsWith(m))), prev: totalTeu(prev.filter((x) => x.fecha.startsWith(menosUnAnio(`${m}-01`).slice(0, 7)))) }));
  const topeMes = Math.max(1, ...porMes.map((x) => Math.max(x.teu, x.prev)));
  const baseLabel = BASES.find((b) => b.valor === base)!.label.toLowerCase();
  const lider = porNaviera[0];
  const puerto = porDestino[0];
  const filtrosActivos = FILTROS.filter((f) => sel[f]).map((f) => `${ETIQUETA[f]}: ${sel[f]}`);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 print:bg-white">
      <header className="bg-[#16232f] text-slate-300 shadow-sm print:hidden">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-8 py-3.5">
          <span className="text-[15px] font-bold text-white">TrackAv2</span>
          <span className="text-sm font-medium text-slate-300">Reporte de TEU · FCL</span>
          <Link href={permisos.es_admin || permisos.puede_pricing ? "/reporte-pricing" : "/track/reportes"} className="text-[13px] font-medium text-slate-300 hover:text-white">
            ← Regresar a Reportes
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-8 print:max-w-none print:px-0 print:py-0">
        <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900 print:hidden">
          <label className="flex flex-col gap-1 font-medium text-slate-600 dark:text-slate-300">
            Fecha inicio
            <input type="date" name="desde" defaultValue={desde} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </label>
          <label className="flex flex-col gap-1 font-medium text-slate-600 dark:text-slate-300">
            Fecha fin
            <input type="date" name="hasta" defaultValue={hasta} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </label>
          <label className="flex flex-col gap-1 font-medium text-slate-600 dark:text-slate-300">
            Contar por
            <select name="base" defaultValue={base} className="rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800">
              {BASES.map((b) => (
                <option key={b.valor} value={b.valor}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
          {FILTROS.map((f) => (
            <label key={f} className="flex flex-col gap-1 font-medium text-slate-600 dark:text-slate-300">
              {ETIQUETA[f]}
              <select name={f} defaultValue={sel[f] ?? ""} className="max-w-48 rounded-md border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="">Todos</option>
                {opciones[f].map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button type="submit" className="rounded-md bg-[#16232f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#22344a]">
            Aplicar
          </button>
          <Link href="/reporte-pricing/teu" className="px-2 py-2 text-sm text-slate-500 hover:underline">
            Limpiar
          </Link>
          <span className="ml-auto">
            <BotonImprimir />
          </span>
        </form>

        <section>
          <h1 className="text-2xl font-semibold">Reporte de TEU · Importación FCL</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Del {fechaLarga(desde)} al {fechaLarga(hasta)}, por fecha de {baseLabel}
            {filtrosActivos.length > 0 && <> · {filtrosActivos.join(" · ")}</>}.
          </p>
          {T > 0 && (
            <p className="mt-3 max-w-4xl text-[15px] leading-relaxed">
              Se movieron <b>{n0(T)} TEU</b> en {n0(xs.length)} contenedores de {n0(bookings)} bookings.{" "}
              {lider && (
                <>
                  <b>{lider.clave}</b> es la naviera con más volumen ({p1(lider.teu, T)}% de los TEU)
                </>
              )}
              {puerto && (
                <>
                  {" "}
                  y <b>{puerto.clave}</b> recibe el {p1(puerto.teu, T)}%.
                </>
              )}
            </p>
          )}
          <p className="mt-2 text-[11px] text-slate-500">
            Regla: contenedor de 20&apos; (estándar, HC, FR u OT) = 1 TEU; contenedor de 40&apos; (estándar, HC, FR u OT) = 2 TEU. Bookings FCLI
            vigentes y finalizados de Cargolink (sin cancelados). Comparativo: mismas fechas y filtros del año anterior.
          </p>
        </section>

        <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { l: "TEU", v: n0(T), s: <Variacion actual={T} previo={TP} /> },
            { l: "Contenedores", v: n0(xs.length), s: <>20&apos;: {n0(c20)} · 40&apos;: {n0(c40)}</> },
            { l: "Bookings FCLI", v: n0(bookings), s: <>{bookings ? (T / bookings).toLocaleString("es-MX", { maximumFractionDigits: 2 }) : "0"} TEU por booking</> },
            { l: "Navieras", v: n0(porNaviera.length), s: <>{n0(porPais.length)} países de origen</> },
          ].map((k) => (
            <div key={k.l} className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">{k.l}</div>
              <div className="mt-1 text-3xl font-semibold tabular-nums">{k.v}</div>
              <div className="mt-1 text-xs tabular-nums text-slate-500">{k.s}</div>
            </div>
          ))}
        </section>

        <section className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">TEU por mes</h2>
          <p className="mb-3 text-[11px] text-slate-500">
            <span className="mr-1 inline-block h-2 w-3 rounded-sm bg-[#2a78d6] align-middle" /> periodo actual
            <span className="ml-3 mr-1 inline-block h-2 w-3 rounded-sm bg-slate-300 align-middle" /> mismo mes del año anterior
          </p>
          <div className="flex h-48 items-end gap-2">
            {porMes.map((x) => (
              <div key={x.m} className="flex min-w-0 flex-1 flex-col items-center gap-1" title={`${x.m}: ${n0(x.teu)} TEU (año anterior ${n0(x.prev)})`}>
                <span className="text-[10px] tabular-nums text-slate-700 dark:text-slate-200">{n0(x.teu)}</span>
                <div className="flex h-36 w-full items-end justify-center gap-0.5">
                  <div className="w-1/3 rounded-t bg-slate-300 dark:bg-slate-600" style={{ height: `${(x.prev / topeMes) * 100}%`, printColorAdjust: "exact" }} />
                  <div className="w-1/2 rounded-t bg-[#2a78d6]" style={{ height: `${(x.teu / topeMes) * 100}%`, printColorAdjust: "exact" }} />
                </div>
                <span className="text-[10px] text-slate-500">
                  {MESES[Number(x.m.slice(5, 7)) - 1]}
                  {meses.length > 12 || x.m.slice(0, 4) !== hasta.slice(0, 4) ? ` ${x.m.slice(2, 4)}` : ""}
                </span>
              </div>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 print:grid-cols-2">
          <Barras id="naviera" titulo="TEU por naviera" grupos={porNaviera} total={T} />
          <Barras id="destino" titulo="TEU por puerto de destino" grupos={porDestino} total={T} max={8} />
          <Barras id="origen" titulo="TEU por puerto de origen" grupos={porOrigen} total={T} />
          <Barras id="agente" titulo="TEU por agente en el extranjero" grupos={porAgente} total={T} />
          <Barras id="pais" titulo="TEU por país de origen" grupos={porPais} total={T} max={8} />
          <Barras id="rutas" titulo="Rutas principales (origen → destino)" grupos={rutas} total={T} max={10} />
        </div>

        <section className="break-inside-avoid overflow-x-auto rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Detalle por naviera</h2>
          <table className="min-w-full text-xs tabular-nums">
            <thead className="text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th className="py-2 text-left font-medium">Naviera</th>
                <th className="py-2 text-right font-medium">Bookings</th>
                <th className="py-2 text-right font-medium">Cont. 20&apos;</th>
                <th className="py-2 text-right font-medium">Cont. 40&apos;</th>
                <th className="py-2 text-right font-medium">TEU</th>
                <th className="py-2 text-right font-medium">% TEU</th>
                <th className="py-2 text-right font-medium">TEU año ant.</th>
                <th className="py-2 text-right font-medium">Variación</th>
              </tr>
            </thead>
            <tbody>
              {porNaviera.map((g) => {
                const pv = prevNaviera.get(g.clave) ?? 0;
                const v = pv ? ((g.teu - pv) / pv) * 100 : null;
                return (
                  <tr key={g.clave} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-1.5 text-left">{g.clave}</td>
                    <td className="py-1.5 text-right">{n0(g.bookings)}</td>
                    <td className="py-1.5 text-right">{n0(g.c20)}</td>
                    <td className="py-1.5 text-right">{n0(g.c40)}</td>
                    <td className="py-1.5 text-right font-semibold">{n0(g.teu)}</td>
                    <td className="py-1.5 text-right">{p1(g.teu, T)}%</td>
                    <td className="py-1.5 text-right text-slate-500">{pv ? n0(pv) : "—"}</td>
                    <td className={`py-1.5 text-right ${v === null ? "text-slate-400" : v >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                      {v === null ? "—" : `${v >= 0 ? "+" : ""}${v.toLocaleString("es-MX", { maximumFractionDigits: 1 })}%`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td className="py-2 text-left">Total</td>
                <td className="py-2 text-right">{n0(bookings)}</td>
                <td className="py-2 text-right">{n0(c20)}</td>
                <td className="py-2 text-right">{n0(c40)}</td>
                <td className="py-2 text-right">{n0(T)}</td>
                <td className="py-2 text-right">100%</td>
                <td className="py-2 text-right text-slate-500">{TP ? n0(TP) : "—"}</td>
                <td className="py-2 text-right">{TP ? `${T >= TP ? "+" : ""}${(((T - TP) / TP) * 100).toLocaleString("es-MX", { maximumFractionDigits: 1 })}%` : "—"}</td>
              </tr>
            </tfoot>
          </table>
        </section>

        <section className="break-inside-avoid rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Contenedores por tipo y modalidad</h2>
          <table className="min-w-full text-xs tabular-nums">
            <thead className="text-slate-500">
              <tr className="border-b border-slate-200 dark:border-slate-700">
                <th className="py-2 text-left font-medium">Tipo</th>
                <th className="py-2 text-right font-medium">Contenedores</th>
                <th className="py-2 text-right font-medium">TEU</th>
                <th className="py-2 text-right font-medium">% TEU</th>
              </tr>
            </thead>
            <tbody>
              {porTipo.map((g) => (
                <tr key={g.clave} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-1.5 text-left">{g.clave}</td>
                  <td className="py-1.5 text-right">{n0(g.contenedores)}</td>
                  <td className="py-1.5 text-right font-semibold">{n0(g.teu)}</td>
                  <td className="py-1.5 text-right">{p1(g.teu, T)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-slate-500">HC = High Cube · FR = Flat Rack · OT = Open Top.</p>
        </section>

        <p className="text-[10px] text-slate-400">SYSMON · Reporte creado por Ing. Ramón Villanueva · Datos de Cargolink al {fechaLarga(iso(hoy))}.</p>
      </main>
    </div>
  );
}
