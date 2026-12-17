"use client";

// Descargar PDF (diálogo de impresión del navegador) el reporte de TEU tal como se ve con sus filtros.
export function BotonImprimir() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
    >
      Descargar PDF
    </button>
  );
}
