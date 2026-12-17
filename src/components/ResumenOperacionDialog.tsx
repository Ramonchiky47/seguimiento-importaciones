"use client";

// Botón "Resumen de Operación" del detalle del booking (Ramón, 17 dic 2026). Sin IA y sin costo:
// el resumen se arma al abrir la ventana con datos respaldados (Cargolink, correos, naviera; ver
// lib/resumenOperacion.ts). Al final, plegados, los correos de respaldo guardados antes de
// eliminarlos de Outlook (correos_booking).

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { armarResumen, fechaCorta, type Fuente, type ResumenArmado } from "@/lib/resumenOperacion";

type Correo = { id: number; fecha: string | null; de: string | null; para: string | null; asunto: string | null; texto: string | null };

const fechaHora = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "—";

const COLOR: Record<Fuente, string> = {
  Cargolink: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  Correo: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  Naviera: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
};

export function ResumenOperacionDialog({ idBooking, noBooking, onClose }: { idBooking: number; noBooking: string; onClose: () => void }) {
  const [resumen, setResumen] = useState<ResumenArmado | null>(null);
  const [correos, setCorreos] = useState<Correo[] | null>(null);
  const [todos, setTodos] = useState(false);
  const [abierto, setAbierto] = useState<number | null>(null);

  useEffect(() => {
    const supabase = createClient();
    void Promise.all([
      supabase.from("operaciones_maritima_vista").select("*").eq("id_booking", idBooking).maybeSingle(),
      supabase.from("track_embarques").select("etapa, semaforo, siguiente_hito, siguiente_fecha, max_dias_atraso").eq("id_booking", idBooking).maybeSingle(),
      supabase.from("info_correos").select("datos").eq("id_booking", idBooking).order("fecha_correo", { ascending: false }).limit(1).maybeSingle(),
      supabase
        .from("tracking_naviera")
        .select("naviera, eta_naviera, ata_naviera, ultimo_evento, ultimo_evento_fecha, consultado_at")
        .eq("id_booking", idBooking)
        .eq("ok", true)
        .order("consultado_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("bitacora_cargolink")
        .select("etapa, ok, valores, valores_antes, usuario_nombre, created_at")
        .eq("id_booking", idBooking)
        .order("created_at", { ascending: true }),
      supabase.from("referencias_rastreo").select("tipo, valor, confirmado").eq("id_booking", idBooking).eq("activo", true).neq("confirmado", false),
      supabase.from("correos_booking").select("id, fecha, de, para, asunto, texto").eq("id_booking", idBooking).order("fecha", { ascending: true }),
    ]).then(([op, track, info, nav, bit, refs, c]) => {
      const lista = (c.data as Correo[] | null) ?? [];
      setCorreos(lista);
      if (op.data) {
        setResumen(
          armarResumen({
            op: op.data as Record<string, unknown>,
            track: (track.data as Record<string, unknown> | null) ?? null,
            info: (info.data as Record<string, unknown> | null) ?? null,
            naviera: (nav.data as Record<string, unknown> | null) ?? null,
            bitacora: (bit.data as Record<string, unknown>[] | null) ?? [],
            referencias: (refs.data as Record<string, unknown>[] | null) ?? [],
            correos: lista,
          }),
        );
      }
    });
  }, [idBooking]);

  const hitos = resumen ? (todos ? resumen.hitos : resumen.hitos.filter((h) => h.clave)) : [];

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label={`Resumen de Operación ${noBooking}`}
        className="my-6 w-full max-w-3xl rounded-lg bg-white shadow-xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Resumen de Operación · {noBooking}</h2>
            <p className="mt-0.5 text-xs text-slate-500">Armado con Cargolink, los correos y el rastreo de la naviera. Cada dato dice de dónde salió.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div className="space-y-5 p-5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
          {correos === null ? (
            <p className="text-slate-500">Cargando…</p>
          ) : !resumen ? (
            <p className="text-slate-500">No se encontró el booking.</p>
          ) : (
            <>
              <section>
                <h3 className="mb-1 text-base font-bold text-slate-900 dark:text-slate-100">En pocas palabras</h3>
                <p>{resumen.pocasPalabras}</p>
              </section>

              <section>
                <div className="mb-1 flex items-center justify-between gap-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{todos ? "Todos los hitos" : "Hitos clave"}</h3>
                  {resumen.hitos.length > hitos.length || todos ? (
                    <button type="button" onClick={() => setTodos(!todos)} className="text-xs font-semibold text-sky-700 hover:underline dark:text-sky-400">
                      {todos ? "Ver solo los clave" : `Ver todos (${resumen.hitos.length})`}
                    </button>
                  ) : null}
                </div>
                {hitos.length ? (
                  <ul className="space-y-1.5">
                    {hitos.map((h, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="w-16 shrink-0 font-semibold tabular-nums">{fechaCorta(h.fecha)}</span>
                        <span className="min-w-0 flex-1">{h.texto}</span>
                        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold ${COLOR[h.fuente]}`}>{h.fuente}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-500">Sin hitos registrados todavía.</p>
                )}
              </section>

              <section>
                <h3 className="mb-1 text-base font-bold text-slate-900 dark:text-slate-100">Dónde está hoy</h3>
                <ul className="ml-5 list-disc space-y-1">
                  {resumen.hoy.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </section>
            </>
          )}

          {correos && correos.length > 0 && (
            <details>
              <summary className="cursor-pointer font-bold text-slate-700 dark:text-slate-300">Correos de respaldo ({correos.length})</summary>
              <ol className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {correos.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setAbierto(abierto === c.id ? null : c.id)}
                      className="flex w-full items-start gap-3 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <span className="w-36 shrink-0 text-xs tabular-nums text-slate-500">{fechaHora(c.fecha)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{c.asunto || "(sin asunto)"}</span>
                        <span className="block truncate text-xs text-slate-500">{c.de}</span>
                      </span>
                    </button>
                    {abierto === c.id && (
                      <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
                        {c.para && <p className="mb-1 text-xs text-slate-500">Para: {c.para}</p>}
                        <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap font-sans text-slate-700 dark:text-slate-300">{c.texto || "(sin texto)"}</pre>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
