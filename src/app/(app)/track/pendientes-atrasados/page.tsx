import { accesoReporteDirectivo } from "@/lib/accesoTrack";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { RetrasosOperativos, type AtrasoOp, type OpResumen, type PuntualidadOp } from "@/components/RetrasosOperativos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Track › Pendientes atrasados (Ramón, 22 dic 2026): la sección "Retrasos para revisar con cada operativo"
// del reporte directivo. Ramón, administradores, Adriana y Jair ven a todos; cada operativo ve solo lo suyo.
// Clic en un booking abre su detalle para corregir; "ver todas" despliega el resto.
export default async function PendientesAtrasadosPage({ searchParams }: { searchParams: Promise<{ operativo?: string }> }) {
  const todos = await accesoReporteDirectivo();
  const sp = await searchParams;
  let operativo: string | null = null;
  if (!todos) {
    const supabase = await createClient();
    const { data: u } = await supabase.auth.getUser();
    const { data: op } = u.user
      ? await supabase.from("catalogo_operativos").select("nombre_operativo").eq("user_id", u.user.id).maybeSingle()
      : { data: null };
    operativo = (op?.nombre_operativo as string | undefined)?.trim().toUpperCase() ?? null;
    if (!operativo)
      return (
        <main className="mx-auto max-w-7xl px-6 py-6 text-sm text-slate-600 dark:text-slate-300">
          Tu cuenta no está ligada a un operativo; pide a un administrador que la ligue para ver tus pendientes atrasados.
        </main>
      );
  } else {
    operativo = sp.operativo?.trim().toUpperCase() || null;
  }
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  const hace30 = new Date(Date.parse(hoy) - 30 * 86400000).toISOString().slice(0, 10);
  const { data, error } = await createAdminClient().rpc("reporte_operativos", {
    p_desde: hace30,
    p_hasta: hoy,
    p_ejecutivo: operativo,
    p_cliente: null,
    p_servicio: null,
    p_periodo: "desde",
  });
  if (error || !data) return <p className="p-8 text-sm text-red-700">No se pudo cargar: {error?.message}</p>;
  const d = data as { atrasos: AtrasoOp[]; puntualidad: PuntualidadOp[]; operativos: OpResumen[]; opciones: { operativos: string[] } };
  const total = d.atrasos.length;
  const campo = "rounded-md border border-slate-300 px-2 py-1.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100";
  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">Retrasos para revisar con cada operativo</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {total} tareas vencidas hoy, de la más antigua a la más reciente, con preguntas concretas para la junta. Los críticos (telex o revalidación
            con el buque arribado) generan demoras. Embarques con ATD desde el 2 nov 2026 o sin ATD. Clic en un booking para corregirlo.
          </p>
        </div>
        {todos && (
          <form method="get" className="flex items-end gap-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-300">
              Operativo
              <select name="operativo" defaultValue={operativo ?? ""} className={campo}>
                <option value="">Todos</option>
                {(d.opciones?.operativos ?? []).map((o) => (
                  <option key={o} value={o.toUpperCase()}>
                    {o}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="rounded-md bg-[#16232f] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#22344a]">
              Ver
            </button>
          </form>
        )}
      </div>
      <RetrasosOperativos ops={d.operativos} atrasos={d.atrasos} puntualidad={d.puntualidad} />
    </main>
  );
}
