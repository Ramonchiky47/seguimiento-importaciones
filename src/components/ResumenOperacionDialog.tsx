"use client";

// Botón "Resumen de Operación" del detalle del booking (Ramón, 17 dic 2026): arriba el resumen
// corto que redacta Claude con los correos (resumen_operacion.py); la cronología detallada solo
// se redacta si la piden (/api/resumen-operacion/detalle); al final, plegados, los correos de
// respaldo guardados antes de eliminarlos de Outlook (correos_booking).

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";

type Resumen = { resumen: string; correos_usados: number; generado_at: string; detalle: string | null; detalle_at: string | null };
type Correo = { id: number; fecha: string | null; de: string | null; para: string | null; asunto: string | null; texto: string | null };

const fechaHora = (s: string | null) =>
  s
    ? new Date(s).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "—";

// Markdown sencillo del resumen: **negritas**, *cursivas*, viñetas "- " y párrafos.
function enLinea(t: string): ReactNode[] {
  return t.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? (
      <strong key={i}>{p.slice(2, -2)}</strong>
    ) : p.startsWith("*") && p.endsWith("*") && p.length > 2 ? (
      <em key={i}>{p.slice(1, -1)}</em>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    ),
  );
}

function Markdown({ texto }: { texto: string }) {
  const bloques: ReactNode[] = [];
  let lista: string[] = [];
  const cerrarLista = () => {
    if (lista.length) {
      bloques.push(
        <ul key={`l${bloques.length}`} className="ml-5 list-disc space-y-1.5">
          {lista.map((x, i) => (
            <li key={i}>{enLinea(x)}</li>
          ))}
        </ul>,
      );
      lista = [];
    }
  };
  for (const linea of texto.split("\n")) {
    const l = linea.trim();
    if (/^[-*•]\s+/.test(l)) {
      lista.push(l.replace(/^[-*•]\s+/, ""));
      continue;
    }
    cerrarLista();
    if (!l) continue;
    const h = l.match(/^#{1,4}\s+(.*)$/);
    bloques.push(
      h || /^\*\*[^*]+\*\*$/.test(l) ? (
        <h3 key={`h${bloques.length}`} className="pt-2 text-base font-bold text-slate-900 dark:text-slate-100">
          {(h ? h[1] : l).replace(/\*\*/g, "")}
        </h3>
      ) : (
        <p key={`p${bloques.length}`}>{enLinea(l)}</p>
      ),
    );
  }
  cerrarLista();
  return <div className="space-y-3 text-sm leading-relaxed text-slate-800 dark:text-slate-200">{bloques}</div>;
}

export function ResumenOperacionDialog({ idBooking, noBooking, onClose }: { idBooking: number; noBooking: string; onClose: () => void }) {
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [correos, setCorreos] = useState<Correo[] | null>(null);
  const [abierto, setAbierto] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<{ texto: string; at: string | null } | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  const [errorDetalle, setErrorDetalle] = useState<string | null>(null);

  const pedirDetalle = async () => {
    setPidiendo(true);
    setErrorDetalle(null);
    try {
      const r = await fetch("/api/resumen-operacion/detalle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idBooking }),
      });
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; detalle?: string; generado_at?: string; error?: string };
      if (d.ok && d.detalle) setDetalle({ texto: d.detalle, at: d.generado_at ?? null });
      else setErrorDetalle(d.error ?? "No se pudo redactar la cronología.");
    } catch {
      setErrorDetalle("No se pudo conectar; intenta de nuevo.");
    } finally {
      setPidiendo(false);
    }
  };

  useEffect(() => {
    const supabase = createClient();
    void Promise.all([
      supabase.from("resumen_operacion").select("resumen, correos_usados, generado_at, detalle, detalle_at").eq("id_booking", idBooking).maybeSingle(),
      supabase.from("correos_booking").select("id, fecha, de, para, asunto, texto").eq("id_booking", idBooking).order("fecha", { ascending: true }),
    ]).then(([r, c]) => {
      const res = (r.data as Resumen | null) ?? null;
      setResumen(res?.resumen ? res : null);
      if (res?.detalle) setDetalle({ texto: res.detalle, at: res.detalle_at });
      setCorreos((c.data as Correo[] | null) ?? []);
    });
  }, [idBooking]);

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
            <p className="mt-0.5 text-xs text-slate-500">
              {resumen
                ? `Redactado con ${resumen.correos_usados} correos · ${fechaHora(resumen.generado_at)}`
                : "Armado con los correos de Outlook del booking"}
            </p>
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

        <div className="space-y-5 p-5">
          {correos === null ? (
            <p className="text-sm text-slate-500">Cargando…</p>
          ) : resumen ? (
            <Markdown texto={resumen.resumen} />
          ) : (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
              {correos.length
                ? "El resumen corto de este booking aún no se redacta. Puedes pedir la cronología detallada o revisar los correos de respaldo."
                : "No hay correos guardados de este booking."}
            </p>
          )}

          {correos && correos.length > 0 && (
            <section className="rounded-md border border-slate-200 p-3 dark:border-slate-700">
              {detalle ? (
                <>
                  <h3 className="mb-2 text-sm font-bold text-slate-900 dark:text-slate-100">Cronología detallada</h3>
                  <Markdown texto={detalle.texto} />
                  {detalle.at && <p className="mt-2 text-xs text-slate-500">Redactada {fechaHora(detalle.at)}</p>}
                </>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={pedirDetalle}
                    disabled={pidiendo}
                    className="flex min-h-10 items-center gap-2 rounded-md bg-[#16232f] px-3 text-sm font-semibold text-white hover:bg-[#22364a] disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900"
                  >
                    {pidiendo ? "Redactando… (puede tardar un minuto)" : "Ver cronología detallada"}
                  </button>
                  <span className="text-xs text-slate-500">Fecha por fecha: cotizaciones, montos, cambios y quién hizo qué.</span>
                </div>
              )}
              {errorDetalle && <p className="mt-2 text-sm text-red-600">{errorDetalle}</p>}
            </section>
          )}

          {correos && correos.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-bold text-slate-700 dark:text-slate-300">Correos de respaldo ({correos.length})</summary>
              <div className="mt-2">
              <ol className="divide-y divide-slate-100 rounded-md border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
                {correos.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setAbierto(abierto === c.id ? null : c.id)}
                      className="flex w-full items-start gap-3 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <span className="w-36 shrink-0 text-xs tabular-nums text-slate-500">{fechaHora(c.fecha)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-200">{c.asunto || "(sin asunto)"}</span>
                        <span className="block truncate text-xs text-slate-500">{c.de}</span>
                      </span>
                    </button>
                    {abierto === c.id && (
                      <div className="border-t border-slate-100 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
                        {c.para && <p className="mb-1 text-xs text-slate-500">Para: {c.para}</p>}
                        <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300">{c.texto || "(sin texto)"}</pre>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
              </div>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
