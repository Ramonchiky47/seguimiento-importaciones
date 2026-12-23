import { exigirAccesoCompleto } from "@/lib/accesoTrack";
import { MultiSelectFilter } from "@/components/MultiSelectFilter";
import { createClient } from "@/lib/supabase/server";
import { TrackEjecutivoFilter } from "@/components/TrackEjecutivoFilter";
import { FilaOperacion } from "@/components/OperacionDetalleModal";
import { FechaAta } from "@/components/FechaAta";
import {
  EJECUTIVO_TODOS,
  SIN_EJECUTIVO,
  ESTADOS,
  ESTATUS_OPCIONES,
  ESTATUS_TRACK,
  claseFilaEstatus,
  ejecutivosTrack,
  estatusBooking,
  periodoAtd,
  PERIODO_ATD_OPCIONES,
  fechaCorta,
  type EstadoHito,
} from "@/lib/track";

export const dynamic = "force-dynamic";

// Por naviera (Ramón, 15 dic 2026): bookings agrupados por la naviera de Cargolink,
// del más viejo al más nuevo, con el resultado del último rastreo. Las navieras sin
// rastreo automático van primero: sus bookings se capturan a mano.

type Fila = {
  id_booking: number;
  no_booking: string;
  type: string | null;
  fecha: string | null;
  cliente: string | null;
  ejecutivo: string | null;
  etapa: string;
  etd_atd: string | null;
  eta: string | null;
  ata: string | null;
  naviera_en_camino: boolean | null;
  pendientes: number;
  semaforo: EstadoHito;
  max_dias_atraso: number | null;
  siguiente_hito: string | null;
  siguiente_fecha: string | null;
  status_booking: string | null;
  naviera: string;
  rastreo_naviera: string | null;
  rastreo_ok: boolean | null;
  rastreo_error: string | null;
  rastreo_fecha: string | null;
  rastreo_evento: string | null;
};

// Rastreo de cada booking: al día (≤ 2 días), viejo, con error o sin rastreo.
type Rastreo = "ok" | "viejo" | "error" | "sin";
const RASTREO: Record<Rastreo, { label: string; clase: string }> = {
  ok: { label: "Rastreo al día", clase: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300" },
  viejo: { label: "Rastreo sin actualizar", clase: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300" },
  error: { label: "Rastreo con error", clase: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
  sin: { label: "Sin rastreo · captura manual", clase: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
};

function rastreoDe(f: Fila, limite: number): Rastreo {
  if (!f.rastreo_naviera) return "sin";
  if (!f.rastreo_ok) return "error";
  return f.rastreo_fecha && new Date(f.rastreo_fecha).getTime() >= limite ? "ok" : "viejo";
}

const fechaHora = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
    : "";

export default async function PorNavieraPage({
  searchParams,
}: {
  searchParams: Promise<{ ejecutivo?: string | string[]; estatus?: string | string[]; atd?: string | string[]; q?: string }>;
}) {
  await exigirAccesoCompleto();
  const { ejecutivo, estatus, atd, q } = await searchParams;
  const supabase = await createClient();
  const { filtro: ejecutivoRaw, enUrl: ejecutivoEnUrl } = ejecutivosTrack(ejecutivo);
  const estatusSel = estatusBooking(estatus, ESTATUS_TRACK);
  const atdSel = periodoAtd(atd);
  const [{ data, error }, { data: ejecutivosData }] = await Promise.all([
    supabase.rpc("track_por_naviera", {
      p_ejecutivos: ejecutivoRaw.length > 0 ? ejecutivoRaw : null,
      p_estatus: estatusSel.codigos,
      p_atd: atdSel.codigos,
    }),
    supabase.rpc("operaciones_maritima_ejecutivos", { p_anio: null, p_types: null, p_q: null, p_tarjeta: null, p_hoy: null }),
  ]);
  const term = (q ?? "").trim().toLowerCase();
  const todas = ((data ?? []) as Fila[]).filter(
    (f) => !term || [f.no_booking, f.cliente, f.ejecutivo, f.naviera].some((v) => (v ?? "").toLowerCase().includes(term)),
  );
  const limite = Date.now() - 2 * 24 * 3600 * 1000;

  // Agrupa por naviera; las filas ya vienen del más viejo al más nuevo.
  const grupos = new Map<string, Fila[]>();
  for (const f of todas) grupos.set(f.naviera, [...(grupos.get(f.naviera) ?? []), f]);
  const lista = [...grupos.entries()].map(([naviera, filas]) => {
    const cuenta: Record<Rastreo, number> = { ok: 0, viejo: 0, error: 0, sin: 0 };
    for (const f of filas) cuenta[rastreoDe(f, limite)]++;
    const atrasados = filas.filter((f) => f.semaforo === "atrasado").length;
    // Sin rastreo automático: ninguno de sus bookings está al día con la naviera.
    const manual = cuenta.ok === 0;
    return { naviera, filas, cuenta, atrasados, manual };
  });
  lista.sort((a, b) => Number(b.manual) - Number(a.manual) || b.filas.length - a.filas.length);
  const manuales = lista.filter((g) => g.manual);
  // Primero FCL y luego LCL (Ramón, 15 dic 2026): cada modalidad con sus navieras.
  const modalidad = (f: Fila) => ((f.type ?? "").toUpperCase().startsWith("LCL") ? "LCL" : "FCL");
  const secciones = (["FCL", "LCL"] as const)
    .map((m) => ({
      m,
      grupos: lista
        .map((g) => ({ ...g, filas: g.filas.filter((f) => modalidad(f) === m) }))
        .filter((g) => g.filas.length > 0)
        .map((g) => {
          const cuenta: Record<Rastreo, number> = { ok: 0, viejo: 0, error: 0, sin: 0 };
          for (const f of g.filas) cuenta[rastreoDe(f, limite)]++;
          return { ...g, cuenta, atrasados: g.filas.filter((f) => f.semaforo === "atrasado").length, manual: cuenta.ok === 0 };
        })
        .sort((a, b) => Number(b.manual) - Number(a.manual) || b.filas.length - a.filas.length),
    }))
    .filter((x) => x.grupos.length > 0);

  const availableEjecutivos = Array.from(
    new Set([SIN_EJECUTIVO, ...((ejecutivosData ?? []) as { ejecutivo: string }[]).map((x) => x.ejecutivo), ...ejecutivoRaw]),
  ).sort((a, b) => (a === SIN_EJECUTIVO ? -1 : b === SIN_EJECUTIVO ? 1 : a.localeCompare(b, "es")));

  return (
    <main className="mx-auto max-w-7xl space-y-4 px-6 py-6">
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Bookings por naviera, del más viejo al más nuevo. Primero van las navieras <b>sin rastreo automático</b>: sus fechas solo se cargan si el operativo las
        captura. {manuales.length > 0 && <>Hoy son {manuales.length} navieras con {manuales.reduce((a, g) => a + g.filas.length, 0)} bookings.</>}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <form className="flex gap-2">
          {estatusSel.enUrl.map((v) => (
            <input key={v} type="hidden" name="estatus" value={v} />
          ))}
          {atdSel.enUrl.map((v) => (
            <input key={v} type="hidden" name="atd" value={v} />
          ))}
          {ejecutivoEnUrl.map((v) => (
            <input key={v} type="hidden" name="ejecutivo" value={v} />
          ))}
          <label htmlFor="buscar-naviera" className="sr-only">
            Buscar
          </label>
          <input
            id="buscar-naviera"
            name="q"
            defaultValue={q ?? ""}
            placeholder="Buscar naviera, booking, cliente o ejecutivo..."
            className="w-80 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="submit"
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Buscar
          </button>
        </form>
        <MultiSelectFilter paramName="atd" label="ATD real" options={PERIODO_ATD_OPCIONES} current={atdSel.seleccion} />
        <MultiSelectFilter paramName="estatus" label="Estatus" options={ESTATUS_OPCIONES} current={estatusSel.seleccion} />
        <TrackEjecutivoFilter
          options={availableEjecutivos}
          filtro={ejecutivoRaw}
          hrefTodos={`?${new URLSearchParams([
            ...(q ? [["q", q]] : []),
            ...estatusSel.enUrl.map((v) => ["estatus", v]),
            ...atdSel.enUrl.map((v) => ["atd", v]),
            ["ejecutivo", EJECUTIVO_TODOS],
          ]).toString()}`}
        />
      </div>

      {error && (
        <p className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">Error al cargar los datos: {error.message}</p>
      )}

      {secciones.map(({ m, grupos }) => (
      <section key={m} className="space-y-3">
        <h2 className="pt-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
          {m === "FCL" ? "FCL · contenedor completo" : "LCL · carga consolidada"}{" "}
          <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
            {grupos.reduce((a, g) => a + g.filas.length, 0)} bookings en {grupos.length} navieras
          </span>
        </h2>
        {grupos.map((g) => (
          <details
            key={m + g.naviera}
            open={g.manual}
            className="group rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <span className="text-slate-400 transition-transform group-open:rotate-90" aria-hidden>
                ▸
              </span>
              <span className="font-semibold text-slate-900 dark:text-slate-100">{g.naviera}</span>
              <span className="text-sm text-slate-500 dark:text-slate-400">
                {g.filas.length} booking{g.filas.length === 1 ? "" : "s"}
              </span>
              {g.manual ? (
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${RASTREO.sin.clase}`}>Sin rastreo automático · captura manual</span>
              ) : (
                <span className="flex flex-wrap gap-1.5">
                  {(["ok", "viejo", "error", "sin"] as Rastreo[])
                    .filter((k) => g.cuenta[k] > 0)
                    .map((k) => (
                      <span key={k} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${RASTREO[k].clase}`}>
                        {RASTREO[k].label}: {g.cuenta[k]}
                      </span>
                    ))}
                </span>
              )}
              {g.atrasados > 0 && (
                <span className="ml-auto rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800 dark:bg-red-950 dark:text-red-300">
                  {g.atrasados} con hitos atrasados
                </span>
              )}
            </summary>
            <div className="overflow-x-auto border-t border-slate-200 dark:border-slate-800">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {["Booking", "Fecha", "Cliente", "Ejecutivo", "Etapa", "ATD", "ETA", "ATA", "Rastreo de la naviera", "Siguiente hito", "Semáforo"].map((h) => (
                      <th key={h} scope="col" className="whitespace-nowrap bg-slate-50 px-3 py-2 font-semibold dark:bg-slate-800">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {g.filas.map((f) => {
                    const r = rastreoDe(f, limite);
                    const s = ESTADOS[f.semaforo] ?? ESTADOS.en_tiempo;
                    return (
                      <FilaOperacion
                        key={f.id_booking}
                        idBooking={f.id_booking}
                        className={`hover:bg-blue-50 dark:hover:bg-slate-800 ${claseFilaEstatus(f.status_booking)}`}
                      >
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-[13px] font-semibold text-slate-900 dark:text-slate-100">{f.no_booking}</td>
                        <td className="whitespace-nowrap px-3 py-2">{fechaCorta(f.fecha)}</td>
                        <td className="max-w-56 truncate px-3 py-2" title={f.cliente ?? ""}>
                          {f.cliente ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">{f.ejecutivo ?? "Sin ejecutivo"}</td>
                        <td className="whitespace-nowrap px-3 py-2">{f.etapa}</td>
                        <td className="whitespace-nowrap px-3 py-2">{fechaCorta(f.etd_atd) || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-2">{fechaCorta(f.eta) || "—"}</td>
                        <td className="whitespace-nowrap px-3 py-2"><FechaAta ata={f.ata} enCamino={f.naviera_en_camino} /></td>
                        <td className="px-3 py-2">
                          <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${RASTREO[r].clase}`}>{RASTREO[r].label}</span>
                          {f.rastreo_fecha && <span className="ml-1.5 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">{fechaHora(f.rastreo_fecha)}</span>}
                          {r === "error" && f.rastreo_error && (
                            <span className="block max-w-72 truncate text-xs text-red-700 dark:text-red-400" title={f.rastreo_error}>
                              {f.rastreo_error}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {f.siguiente_hito ? `${f.siguiente_hito}${f.siguiente_fecha ? ` · ${fechaCorta(f.siguiente_fecha)}` : ""}` : "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.pill}`}>
                            {s.label}
                            {f.semaforo === "atrasado" && f.max_dias_atraso ? ` · ${f.max_dias_atraso} d` : ""}
                          </span>
                        </td>
                      </FilaOperacion>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        ))}
      </section>
      ))}
      <div>
        {!error && lista.length === 0 && (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">No hay bookings con estos filtros.</p>
        )}
      </div>
    </main>
  );
}
