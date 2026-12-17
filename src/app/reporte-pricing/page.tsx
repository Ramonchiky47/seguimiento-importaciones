import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions, obtenerUsuario } from "@/lib/permissions";
import { HorizontalBarChart } from "@/components/HorizontalBarChart";
import { MonthFilter } from "@/components/MonthFilter";
import { MultiSelectFilter } from "@/components/MultiSelectFilter";
import { logout } from "@/app/login/actions";

export const dynamic = "force-dynamic";

type Row = {
  booking: string | null;
  naviera: string | null;
  agente: string | null;
  pod: string | null;
  pol: string | null;
  oficina: string | null;
  fecha: string | null;
  estatus: string;
  type: string | null;
  contenedor: string | null;
  cantidad_contenedores_tipo: string | null;
};

function topGroups(rows: Row[], field: keyof Row, limit: number) {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const key = r[field]?.toString().trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

export default async function ReportePricingPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; pol?: string | string[]; pod?: string | string[] }>;
}) {
  const myPermissions = await getMyPermissions();
  if (!myPermissions.es_admin && !myPermissions.puede_pricing) {
    redirect("/inicio");
  }

  const { mes, pol, pod } = await searchParams;
  const polRaw = pol ? (Array.isArray(pol) ? pol : [pol]) : [];
  const podRaw = pod ? (Array.isArray(pod) ? pod : [pod]) : [];
  const supabase = await createClient();
  const user = await obtenerUsuario();

  // PostgREST recorta cada select a 1000 filas por default — se pagina igual
  // que en /dashboard para no truncar los totales.
  const allRows: Row[] = [];
  {
    const TAM_PAGINA = 500;
    let desde = 0;
    while (true) {
      const { data } = await supabase
        .from("seguimiento_importaciones")
        .select("booking, naviera, agente, pod, pol, oficina, fecha, estatus, type, contenedor, cantidad_contenedores_tipo")
        .range(desde, desde + TAM_PAGINA - 1);
      const pagina = (data ?? []) as Row[];
      allRows.push(...pagina);
      if (pagina.length < TAM_PAGINA) break;
      desde += TAM_PAGINA;
    }
  }

  const availableMonths = Array.from(
    new Set(allRows.map((r) => r.fecha?.slice(0, 7)).filter((m): m is string => Boolean(m))),
  ).sort((a, b) => b.localeCompare(a));
  const availablePol = Array.from(
    new Set(allRows.map((r) => r.pol?.trim()).filter((v): v is string => Boolean(v))),
  ).sort();
  const availablePod = Array.from(
    new Set(allRows.map((r) => r.pod?.trim()).filter((v): v is string => Boolean(v))),
  ).sort();

  const filteredRows = allRows.filter((r) => {
    if (mes && !r.fecha?.startsWith(mes)) return false;
    if (polRaw.length > 0 && !polRaw.includes(r.pol?.trim() ?? "")) return false;
    if (podRaw.length > 0 && !podRaw.includes(r.pod?.trim() ?? "")) return false;
    return true;
  });

  const byPlaza = topGroups(filteredRows, "oficina", 8);

  const detailHref = (dim: string) => {
    const params = new URLSearchParams();
    if (mes) params.set("mes", mes);
    for (const v of polRaw) params.append("pol", v);
    for (const v of podRaw) params.append("pod", v);
    const query = params.toString();
    return `/dashboard/detalle/${dim}${query ? `?${query}` : ""}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="bg-[#16232f] text-slate-300 shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-8 py-3.5">
          <Link href="/inicio" className="flex shrink-0 items-center gap-2.5">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#c65a1f" strokeWidth="1.6">
              <circle cx="12" cy="12" r="9" />
              <path d="M15.5 8.5 11 11 8.5 15.5 13 13Z" fill="#c65a1f" stroke="none" />
            </svg>
            <span className="text-[15px] font-bold text-white">TrackAv2</span>
          </Link>
          <span className="text-sm font-medium text-slate-300">Reporte de Pricing</span>
          <a
            href={`/api/sso/pricing?next=${encodeURIComponent("/pricing?panel=pricing")}`}
            className="text-[13px] font-medium text-slate-300 hover:text-white"
          >
            ← Regresar a Pricing
          </a>
          <div className="ml-auto flex items-center gap-5">
            {user?.email && <span className="hidden text-xs text-slate-400 md:inline">{user.email}</span>}
            <form action={logout}>
              <button type="submit" className="text-[13px] font-medium text-slate-300 hover:text-white">
                Cerrar sesión
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Estos filtros afectan la gráfica de embarques por plaza.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <MonthFilter months={availableMonths} />
            <MultiSelectFilter paramName="pol" label="POL" options={availablePol} current={polRaw} />
            <MultiSelectFilter paramName="pod" label="POD" options={availablePod} current={podRaw} />
          </div>
        </div>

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

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <HorizontalBarChart title="Embarques por plaza" data={byPlaza} href={detailHref("plaza")} />
        </div>

      </main>
    </div>
  );
}
