import { ReportesFormularios } from "@/components/ReportesFormularios";

export const dynamic = "force-dynamic";

// Track › Reportes (18 dic 2026): los mismos reportes de LCL y TEU que están en Reportes (Pricing).
export default function TrackReportesPage() {
  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-6">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">Reportes</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Elige el periodo y genera el reporte.</p>
      </div>
      <ReportesFormularios />
    </main>
  );
}
