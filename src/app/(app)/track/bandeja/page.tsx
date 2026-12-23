import { exigirAccesoCompleto } from "@/lib/accesoTrack";
import Link from "next/link";
import { MultiSelectFilter } from "@/components/MultiSelectFilter";
import { createClient } from "@/lib/supabase/server";
import { TrackEjecutivoFilter } from "@/components/TrackEjecutivoFilter";
import { FilaOperacion } from "@/components/OperacionDetalleModal";
import { FechaAta } from "@/components/FechaAta";
import {
  EJECUTIVO_TODOS,
  SIN_EJECUTIVO,
  ESTATUS_OPCIONES,
  ESTATUS_TRACK,
  claseFilaEstatus,
  ejecutivosTrack,
  estatusBooking,
  periodoAtd,
  PERIODO_ATD_OPCIONES,
  fechaCorta,
} from "@/lib/track";

export const dynamic = "force-dynamic";

// Bandeja por excepción (Ramón, 16 dic 2026): cada booking activo en un grupo. "Se opera
// solo" es de lo que uno se puede desentender; los operativos trabajan "Requiere acción",
// donde cada booking dice por qué está ahí. Reglas en supabase/manual/2026-12-16_track_bandeja.sql.

type Grupo = "accion" | "vigilar" | "solo" | "cerrar";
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
  naviera: string;
  rastreo_naviera: string | null;
  rastreo_fecha: string | null;
  ultimo_correo: string | null;
  status_booking: string | null;
  grupo: Grupo;
  motivos: string[];
  vigilar_por: string[];
  siguiente_hito: string | null;
  siguiente_fecha: string | null;
};

const GRUPOS: Record<Grupo, { titulo: string; texto: string; tab: string; pill: string }> = {
  accion: {
    titulo: "Requiere acción",
    texto: "Tienen algo concreto por hacer: un pendiente vencido, demora, un dato faltante o erróneo, o no hay información de ninguna fuente.",
    tab: "border-red-500 text-red-700 dark:text-red-300",
    pill: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  },
  vigilar: {
    titulo: "Vigilar",
    texto: "Nada vencido, pero dependen del correo, de una naviera con captcha o sesión, del coloader, o tienen un pendiente que vence en 3 días o menos.",
    tab: "border-amber-500 text-amber-800 dark:text-amber-300",
    pill: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  },
  solo: {
    titulo: "Se opera solo",
    texto:
      "En tránsito o por zarpar, la naviera responde sola (sin captcha) desde hace 3 días o menos, sin pendientes por vencer ni datos faltantes. Puedes desentenderte: si algo cambia, el booking pasa solo a Vigilar o Requiere acción.",
    tab: "border-green-600 text-green-800 dark:text-green-300",
    pill: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  },
  cerrar: {
    titulo: "Para cerrar",
    texto: "En demora y zarparon antes del 2 nov. Se revisan y se cierran una sola vez.",
    tab: "border-slate-500 text-slate-700 dark:text-slate-300",
    pill: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
};
const ORDEN: Grupo[] = ["accion", "vigilar", "solo", "cerrar"];

// "Telex HBL · 12 d" -> "Telex HBL" para contar por tipo de motivo.
const tipoMotivo = (m: string) => m.replace(/\s·.*$/, "");
const fechaHora = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

export default async function BandejaPage({
  searchParams,
}: {
  searchParams: Promise<{ ejecutivo?: string | string[]; estatus?: string | string[]; atd?: string | string[]; q?: string; grupo?: string; motivo?: string }>;
}) {
  await exigirAccesoCompleto();
  const { ejecutivo, estatus, atd, q, grupo, motivo } = await searchParams;
  const supabase = await createClient();
  const { filtro: ejecutivoRaw, enUrl: ejecutivoEnUrl } = ejecutivosTrack(ejecutivo);
  const estatusSel = estatusBooking(estatus, ESTATUS_TRACK);
  const atdSel = periodoAtd(atd);
  const [{ data, error }, { data: ejecutivosData }] = await Promise.all([
    supabase.rpc("track_bandeja", {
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
  const sel: Grupo = ORDEN.includes(grupo as Grupo) ? (grupo as Grupo) : "accion";
  const cuenta = Object.fromEntries(ORDEN.map((g) => [g, todas.filter((f) => f.grupo === g).length])) as Record<Grupo, number>;
  const delGrupo = todas.filter((f) => f.grupo === sel);

  // Motivos más frecuentes del grupo (clic = filtrar por ese motivo).
  const porMotivo = new Map<string, number>();
  for (const f of delGrupo) {
    const lista = sel === "vigilar" ? f.vigilar_por.map((v) => v.replace(/:.*$/, "")) : f.motivos.map(tipoMotivo);
    for (const m of new Set(lista)) porMotivo.set(m, (porMotivo.get(m) ?? 0) + 1);
  }
  const motivos = [...porMotivo.entries()].sort((a, b) => b[1] - a[1]);
  const filas = motivo
    ? delGrupo.filter((f) => (sel === "vigilar" ? f.vigilar_por.map((v) => v.replace(/:.*$/, "")) : f.motivos.map(tipoMotivo)).includes(motivo))
    : delGrupo;

  // Requiere acción por ejecutivo (para repartir el trabajo).
  const porEjecutivo = new Map<string, number>();
  if (sel === "accion") for (const f of delGrupo) porEjecutivo.set(f.ejecutivo ?? "Sin ejecutivo", (porEjecutivo.get(f.ejecutivo ?? "Sin ejecutivo") ?? 0) + 1);

  const base = (extra: [string, string][]) =>
    `?${new URLSearchParams([
      ...(q ? [["q", q]] : []),
      ...estatusSel.enUrl.map((v) => ["estatus", v]),
      ...atdSel.enUrl.map((v) => ["atd", v]),
      ...ejecutivoEnUrl.map((v) => ["ejecutivo", v]),
      ...extra,
    ] as [string, string][]).toString()}`;

  const availableEjecutivos = Array.from(
    new Set([SIN_EJECUTIVO, ...((ejecutivosData ?? []) as { ejecutivo: string }[]).map((x) => x.ejecutivo), ...ejecutivoRaw]),
  ).sort((a, b) => (a === SIN_EJECUTIVO ? -1 : b === SIN_EJECUTIVO ? 1 : a.localeCompare(b, "es")));

  return (
    <main className="mx-auto max-w-7xl space-y-4 px-6 py-6">
      <div className="flex flex-wrap items-center gap-2">
        <form className="flex gap-2">
          <input type="hidden" name="grupo" value={sel} />
          {estatusSel.enUrl.map((v) => (
            <input key={v} type="hidden" name="estatus" value={v} />
          ))}
          {atdSel.enUrl.map((v) => (
            <input key={v} type="hidden" name="atd" value={v} />
          ))}
          {ejecutivoEnUrl.map((v) => (
            <input key={v} type="hidden" name="ejecutivo" value={v} />
          ))}
          <label htmlFor="buscar-bandeja" className="sr-only">
            Buscar
          </label>
          <input
            id="buscar-bandeja"
            name="q"
            defaultValue={q ?? ""}
            placeholder="Buscar booking, cliente, ejecutivo o naviera..."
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
            ["grupo", sel],
            ...estatusSel.enUrl.map((v) => ["estatus", v]),
            ...atdSel.enUrl.map((v) => ["atd", v]),
            ["ejecutivo", EJECUTIVO_TODOS],
          ]).toString()}`}
        />
      </div>

      {error && (
        <p className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">Error al cargar los datos: {error.message}</p>
      )}

      <nav className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Grupos de la bandeja">
        {ORDEN.map((g) => (
          <Link
            key={g}
            href={base([["grupo", g]])}
            aria-current={g === sel ? "page" : undefined}
            className={`rounded-lg border-2 bg-white px-4 py-3 shadow-sm transition hover:shadow dark:bg-slate-900 ${
              g === sel ? GRUPOS[g].tab : "border-transparent text-slate-600 dark:text-slate-300"
            }`}
          >
            <span className="block text-sm font-semibold">{GRUPOS[g].titulo}</span>
            <span className="block text-3xl font-bold tabular-nums">{cuenta[g]}</span>
          </Link>
        ))}
      </nav>

      <p className="text-sm text-slate-600 dark:text-slate-300">{GRUPOS[sel].texto}</p>

      {motivos.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{sel === "vigilar" ? "Por qué se vigila" : "Motivos"}:</span>
          {motivo && (
            <Link href={base([["grupo", sel]])} className="rounded-full border border-slate-300 px-2.5 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
              Todos ✕
            </Link>
          )}
          {motivos.map(([m, n]) => (
            <Link
              key={m}
              href={base([["grupo", sel], ["motivo", m]])}
              aria-current={m === motivo ? "true" : undefined}
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${m === motivo ? "ring-2 ring-slate-500" : ""} ${GRUPOS[sel].pill}`}
            >
              {m}: {n}
            </Link>
          ))}
        </div>
      )}

      {porEjecutivo.size > 1 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Por ejecutivo:{" "}
          {[...porEjecutivo.entries()]
            .sort((a, b) => b[1] - a[1])
            .map(([e, n]) => `${e} ${n}`)
            .join(" · ")}
        </p>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {["Booking", "Cliente", "Ejecutivo", "Naviera", "Etapa", "ATD", "ETA", "ATA", sel === "vigilar" ? "Por qué se vigila" : sel === "solo" ? "Fuente" : "Motivo y qué hacer"].map(
                (h) => (
                  <th key={h} scope="col" className="whitespace-nowrap bg-slate-50 px-3 py-2 font-semibold dark:bg-slate-800">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {filas.map((f) => (
              <FilaOperacion key={f.id_booking} idBooking={f.id_booking} className={`hover:bg-blue-50 dark:hover:bg-slate-800 ${claseFilaEstatus(f.status_booking)}`}>
                <td className="whitespace-nowrap px-3 py-2 font-mono text-[13px] font-semibold text-slate-900 dark:text-slate-100">{f.no_booking}</td>
                <td className="max-w-52 truncate px-3 py-2" title={f.cliente ?? ""}>
                  {f.cliente ?? "—"}
                </td>
                <td className="whitespace-nowrap px-3 py-2">{f.ejecutivo ?? "Sin ejecutivo"}</td>
                <td className="max-w-40 truncate px-3 py-2" title={f.naviera}>
                  {f.naviera}
                </td>
                <td className="whitespace-nowrap px-3 py-2">{f.etapa}</td>
                <td className="whitespace-nowrap px-3 py-2">{fechaCorta(f.etd_atd) || "—"}</td>
                <td className="whitespace-nowrap px-3 py-2">{fechaCorta(f.eta) || "—"}</td>
                <td className="whitespace-nowrap px-3 py-2"><FechaAta ata={f.ata} enCamino={f.naviera_en_camino} /></td>
                <td className="px-3 py-2">
                  {sel === "solo" ? (
                    <span className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                      {f.rastreo_naviera} · {fechaHora(f.rastreo_fecha)}
                    </span>
                  ) : (
                    <span className="flex flex-wrap gap-1">
                      {(sel === "vigilar" ? f.vigilar_por : f.motivos).map((m) => (
                        <span key={m} className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${GRUPOS[sel].pill}`}>
                          {m}
                        </span>
                      ))}
                    </span>
                  )}
                </td>
              </FilaOperacion>
            ))}
          </tbody>
        </table>
        {!error && filas.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">No hay bookings en este grupo con estos filtros.</p>}
      </div>
    </main>
  );
}
