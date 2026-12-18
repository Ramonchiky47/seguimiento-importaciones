"use client";
// Cuadro de carga de trabajo (Ramón, 18 dic 2026): FCL, LCL y total de servicios por operativo y mes.
// Clic en cualquier número abre una ventana con el detalle de esos servicios.
import { useEffect, useState } from "react";

export type Fila = { ej: string; tipo: "FCL" | "LCL"; mes: number; n: number };
export type Servicio = {
  ej: string;
  tipo: "FCL" | "LCL";
  mes: number;
  nb: string;
  cliente: string | null;
  fecha: string;
  vigente: boolean;
  origen: string | null;
  destino: string | null;
  atd: string | null;
  eta: string | null;
  ata: string | null;
};
type Op = { ej: string; f: number[]; l: number[]; tf: number; tl: number; total: number };

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const n0 = (n: number) => (n ?? 0).toLocaleString("es-MX");
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
const titulo = (s: string | null) =>
  (s ?? "—")
    .toLowerCase()
    .split(" ")
    .map((w) => (w.length > 1 ? w.charAt(0).toUpperCase() + w.slice(1) : w.toUpperCase()))
    .join(" ");
const corta = (s: string | null) => {
  if (!s) return "—";
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return `${d} ${MESES[m - 1].toLowerCase()} ${String(y).slice(2)}`;
};

export function TablaCarga({ filas, servicios, meses, anio }: { filas: Fila[]; servicios: Servicio[]; meses: number; anio: number }) {
  const [sel, setSel] = useState<{ ej: string | null; mes: number | null } | null>(null);
  const [tipo, setTipo] = useState<"todos" | "FCL" | "LCL">("todos");
  useEffect(() => {
    if (!sel) return;
    const cerrar = (e: KeyboardEvent) => e.key === "Escape" && setSel(null);
    window.addEventListener("keydown", cerrar);
    return () => window.removeEventListener("keydown", cerrar);
  }, [sel]);

  const ops = new Map<string, Op>();
  for (const x of filas) {
    if (!ops.has(x.ej)) ops.set(x.ej, { ej: x.ej, f: Array(12).fill(0), l: Array(12).fill(0), tf: 0, tl: 0, total: 0 });
    const o = ops.get(x.ej)!;
    if (x.tipo === "FCL") {
      o.f[x.mes - 1] += x.n;
      o.tf += x.n;
    } else {
      o.l[x.mes - 1] += x.n;
      o.tl += x.n;
    }
    o.total += x.n;
  }
  const lista = [...ops.values()].sort((a, b) => b.total - a.total);
  const tot: Op = { ej: "TOTAL", f: Array(12).fill(0), l: Array(12).fill(0), tf: 0, tl: 0, total: 0 };
  for (const o of lista) {
    for (let i = 0; i < 12; i++) {
      tot.f[i] += o.f[i];
      tot.l[i] += o.l[i];
    }
    tot.tf += o.tf;
    tot.tl += o.tl;
    tot.total += o.total;
  }
  const max = Math.max(1, ...lista.flatMap((o) => o.f.map((n, i) => n + o.l[i])));
  const fondo = (n: number) => {
    if (!n) return "text-slate-300 dark:text-slate-600";
    const a = n / max;
    return a > 0.66 ? "bg-[#16232f] text-white" : a > 0.33 ? "bg-[#16232f]/55 text-white" : "bg-[#16232f]/10";
  };
  const abrir = (ej: string | null, mes: number | null) => {
    setTipo("todos");
    setSel({ ej, mes });
  };
  const celda = (f: number, l: number, clase: string, ej: string | null, mes: number | null) => (
    <button
      type="button"
      disabled={!(f + l)}
      onClick={() => abrir(ej, mes)}
      title={f + l ? "Ver detalle" : undefined}
      className={`w-full rounded px-1 py-1 text-center leading-tight tabular-nums enabled:cursor-pointer enabled:hover:ring-2 enabled:hover:ring-[#c2703d] ${clase}`}
    >
      <span className="block text-[13px] font-bold">{f + l || "·"}</span>
      {f + l > 0 && (
        <span className="block text-[9px] opacity-80">
          {f} F · {l} L
        </span>
      )}
    </button>
  );
  const numero = (n: number, ej: string | null, negrita = false) => (
    <button type="button" disabled={!n} onClick={() => abrir(ej, null)} className={`tabular-nums enabled:hover:text-[#c2703d] enabled:hover:underline ${negrita ? "font-bold" : ""}`}>
      {n0(n)}
    </button>
  );
  const fila = (o: Op, total = false) => (
    <tr key={o.ej} className={total ? "border-t-2 border-slate-300 bg-slate-50 font-bold dark:border-slate-600 dark:bg-slate-800" : "border-t border-slate-100 dark:border-slate-800"}>
      <td className="whitespace-nowrap px-3 py-1.5 font-semibold">{total ? "Total" : titulo(o.ej)}</td>
      {o.f.map((n, i) => (
        <td key={i} className="px-0.5 py-1">
          {celda(n, o.l[i], total ? "" : fondo(n + o.l[i]), total ? null : o.ej, i + 1)}
        </td>
      ))}
      <td className="border-l border-slate-200 px-2 py-1.5 text-right tabular-nums dark:border-slate-700">{n0(o.tf)}</td>
      <td className="px-2 py-1.5 text-right tabular-nums">{n0(o.tl)}</td>
      <td className="px-2 py-1.5 text-right">{numero(o.total, total ? null : o.ej, true)}</td>
      <td className="px-2 py-1.5 text-right tabular-nums">{total ? "100" : pct(o.total, tot.total)}%</td>
      <td className="px-3 py-1.5 text-right tabular-nums">{(o.total / meses).toFixed(1)}</td>
    </tr>
  );

  if (lista.length === 0)
    return <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Sin servicios en este año.</p>;

  const detalle = sel ? servicios.filter((x) => (sel.ej === null || x.ej === sel.ej) && (sel.mes === null || x.mes === sel.mes)) : [];
  const visibles = tipo === "todos" ? detalle : detalle.filter((x) => x.tipo === tipo);
  const df = detalle.filter((x) => x.tipo === "FCL").length;
  const vig = detalle.filter((x) => x.vigente).length;

  return (
    <section className="space-y-2">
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
              <th className="border-l border-slate-200 px-2 py-2 text-right dark:border-slate-700">FCL</th>
              <th className="px-2 py-2 text-right">LCL</th>
              <th className="px-2 py-2 text-right">Total</th>
              <th className="px-2 py-2 text-right">% del año</th>
              <th className="px-3 py-2 text-right">Prom. / mes</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((o) => fila(o))}
            {fila(tot, true)}
          </tbody>
        </table>
      </div>

      {sel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 print:hidden" onClick={() => setSel(null)}>
          <div
            role="dialog"
            aria-modal="true"
            className="flex max-h-[85vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div className="mr-auto">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#c2703d]">Detalle de servicios asignados</p>
                <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-50">
                  {sel.ej ? titulo(sel.ej) : "Todos los operativos"} · {sel.mes ? `${MESES_LARGO[sel.mes - 1]} ${anio}` : `todo ${anio}`}
                </h3>
                <p className="text-sm text-slate-500">
                  {n0(detalle.length)} servicios dados de alta · {n0(df)} FCL · {n0(detalle.length - df)} LCL · {n0(vig)} vigentes · {n0(detalle.length - vig)} cerrados
                </p>
              </div>
              <div className="flex rounded-md border border-slate-300 text-xs font-semibold dark:border-slate-700">
                {(["todos", "FCL", "LCL"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTipo(t)}
                    className={`px-3 py-1.5 ${tipo === t ? "bg-[#16232f] text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
                  >
                    {t === "todos" ? "Todos" : t}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setSel(null)} className="rounded-md px-2 text-xl leading-none text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Cerrar">
                ×
              </button>
            </div>
            <div className="overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800">
                  <tr>
                    <th className="px-4 py-2">Booking</th>
                    <th className="px-2 py-2">Tipo</th>
                    <th className="px-2 py-2">Alta</th>
                    <th className="px-2 py-2">Cliente</th>
                    {!sel.ej && <th className="px-2 py-2">Operativo</th>}
                    <th className="px-2 py-2">Origen → destino</th>
                    <th className="px-2 py-2">Salida</th>
                    <th className="px-2 py-2">ETA</th>
                    <th className="px-2 py-2">Arribo</th>
                    <th className="px-4 py-2">Estatus</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((x) => (
                    <tr key={x.nb} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="whitespace-nowrap px-4 py-1.5 font-semibold">{x.nb}</td>
                      <td className="px-2 py-1.5">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold text-white ${x.tipo === "FCL" ? "bg-[#16232f]" : "bg-[#c2703d]"}`}>{x.tipo}</span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5">{corta(x.fecha)}</td>
                      <td className="max-w-56 truncate px-2 py-1.5" title={x.cliente ?? ""}>
                        {titulo(x.cliente)}
                      </td>
                      {!sel.ej && <td className="whitespace-nowrap px-2 py-1.5">{titulo(x.ej)}</td>}
                      <td className="max-w-56 truncate px-2 py-1.5" title={`${x.origen ?? ""} → ${x.destino ?? ""}`}>
                        {titulo(x.origen)} → {titulo(x.destino)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-1.5">{corta(x.atd)}</td>
                      <td className="whitespace-nowrap px-2 py-1.5">{corta(x.eta)}</td>
                      <td className="whitespace-nowrap px-2 py-1.5">{corta(x.ata)}</td>
                      <td className="px-4 py-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${x.vigente ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                          {x.vigente ? "Vigente" : "Cerrado"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
