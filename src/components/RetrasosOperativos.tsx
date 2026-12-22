import { TablaVencidas } from "@/components/TablaVencidas";

// "Retrasos para revisar con cada operativo": reporte directivo y Track › Pendientes atrasados (22 dic 2026).
export type AtrasoOp = { ej: string; id_booking: number; no_booking: string; cliente: string | null; hito: string; fecha_plan: string; dias: number };
export type PuntualidadOp = { ej: string; total: number; a_tiempo: number; tarde: number; vencido: number; por_hito: { hito: string; tarde: number; vencido: number }[] };
export type OpResumen = { ej: string; criticos: number; sin_dias: number };

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fechaLarga = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${d} ${MESES[m - 1]} ${y}`;
};
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
const titulo = (s: string | null | undefined) =>
  (s ?? "—")
    .toLowerCase()
    .split(" ")
    .map((w) => (w.length > 2 || w === "de" ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ")
    .replace(/\bDe\b/g, "de");

export function RetrasosOperativos({ ops, atrasos, puntualidad }: { ops: OpResumen[]; atrasos: AtrasoOp[]; puntualidad: PuntualidadOp[] }) {
  const lista = ops
    .filter((o) => atrasos.some((a) => a.ej === o.ej))
    .sort((a, b) => atrasos.filter((x) => x.ej === b.ej).length - atrasos.filter((x) => x.ej === a.ej).length);
  if (lista.length === 0) return <p className="text-sm text-green-700 dark:text-green-400">✓ Sin tareas vencidas.</p>;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {lista.map((o) => {
        const suyos = atrasos.filter((a) => a.ej === o.ej);
        const p = puntualidad.find((x) => x.ej === o.ej);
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
            <TablaVencidas
              filas={suyos.map((a) => ({
                id: a.id_booking,
                booking: a.no_booking,
                cliente: titulo(a.cliente),
                tarea: a.hito,
                compromiso: fechaLarga(a.fecha_plan),
                dias: a.dias,
              }))}
            />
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
  );
}
