// Formularios del Reporte LCL por coloader (PDF) y del Reporte de TEU FCL.
// Se usan en Reportes (Pricing) y en Track › Reportes.
export function ReportesFormularios() {
  return (
    <>
      {/* Reporte LCL por coloader en PDF (16 dic 2026). */}
      <form
        action="/reporte-pricing/lcl"
        method="get"
        target="_blank"
        className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mr-auto">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Reporte LCL por coloader (PDF)</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Embarques LCL por coloader, por mes, orígenes y destinos, con el detalle de cada embarque.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
          Fecha inicio
          <input
            type="date"
            name="desde"
            required
            defaultValue={`${new Date().getFullYear()}-01-01`}
            className="rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
          Fecha fin
          <input
            type="date"
            name="hasta"
            required
            defaultValue={new Date().toISOString().slice(0, 10)}
            className="rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </label>
        <button
          type="submit"
          className="rounded-md bg-[#16232f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#22344a]"
        >
          Generar PDF
        </button>
      </form>


      {/* Reporte de TEU FCL (17 dic 2026): reemplaza las gráficas de embarques por naviera, agente, POD y POL
          y la tabla de TEU que salían de seguimiento_importaciones; este sale directo de Cargolink. */}
      <form
        action="/reporte-pricing/teu"
        method="get"
        className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mr-auto">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Reporte de TEU FCL</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            TEU de importación FCL por naviera, origen, destino, agente y tipo de contenedor, con comparativo contra el año anterior.
            20&apos; = 1 TEU · 40&apos; = 2 TEU.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
          Fecha inicio
          <input
            type="date"
            name="desde"
            required
            defaultValue={`${new Date().getFullYear()}-01-01`}
            className="rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
          Fecha fin
          <input
            type="date"
            name="hasta"
            required
            defaultValue={new Date().toISOString().slice(0, 10)}
            className="rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </label>
        <button
          type="submit"
          className="rounded-md bg-[#16232f] px-4 py-2 text-sm font-semibold text-white hover:bg-[#22344a]"
        >
          Ver reporte
        </button>
      </form>
    </>
  );
}
