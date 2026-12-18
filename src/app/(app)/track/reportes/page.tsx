import { ReportesFormularios } from "@/components/ReportesFormularios";
import { accesoReporteDirectivo } from "@/lib/accesoTrack";

export const dynamic = "force-dynamic";

// Track › Reportes (18 dic 2026): los mismos reportes de LCL y TEU que están en Reportes (Pricing),
// más el Reporte directivo de operaciones (solo Ramón y administradores).
export default async function TrackReportesPage() {
  const completo = await accesoReporteDirectivo();
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  const hace30 = new Date(Date.parse(hoy) - 30 * 86400000).toISOString().slice(0, 10);
  const anio = Number(hoy.slice(0, 4));
  const campo = "rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100";
  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-6">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Reportes</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Elige el periodo y genera el reporte.</p>
      </div>
      {completo && (
        <form
          action="/reporte-operativos"
          method="get"
          className="flex flex-wrap items-end gap-4 rounded-xl border border-[#c2703d]/40 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mr-auto">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Reporte directivo de operaciones</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Por operativo: clientes, embarques, servicios por tipo, pendientes, críticos, carga de trabajo y lo que ya hace el sistema. Con lectura y propuesta para Dirección.
            </p>
          </div>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Fecha inicio
            <input type="date" name="desde" required defaultValue={hace30} className={campo} />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Fecha fin
            <input type="date" name="hasta" required defaultValue={hoy} className={campo} />
          </label>
          <button type="submit" className="rounded-md bg-[#16232f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#22344a]">
            Ver reporte
          </button>
        </form>
      )}
      {completo && (
        <form
          action="/reporte-carga"
          method="get"
          className="flex flex-wrap items-end gap-4 rounded-xl border border-[#c2703d]/40 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="mr-auto">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Carga de trabajo</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Servicios asignados a cada operativo por mes del año, FCL y LCL por separado.
            </p>
          </div>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
            Año
            <select name="anio" defaultValue={anio} className={campo}>
              {[anio, anio - 1, anio - 2, anio - 3, anio - 4].map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="rounded-md bg-[#16232f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#22344a]">
            Ver reporte
          </button>
        </form>
      )}
      <ReportesFormularios />
    </main>
  );
}
