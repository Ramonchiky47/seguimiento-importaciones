"use client";

// Operaciones Terrestre Internacional: tablero por estatus (las que están en curso),
// tabla con filtros y ventana de detalle con edición, historial y comentarios.

import { useEffect, useMemo, useState, useTransition } from "react";
import { borrarOperacion, comentarOperacion, eventosOperacion, guardarOperacion } from "./actions";
import {
  CAMPO_TXT,
  CERRADOS,
  CHECKS,
  ETAPAS,
  ESTATUS,
  TIPOS_SERVICIO,
  enCurso,
  type EventoTerrestre,
  type OperacionTerrestre,
} from "./tipos";

const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fc = (d: string | null) => {
  if (!d) return "—";
  const [y, m, dd] = d.slice(0, 10).split("-");
  return `${Number(dd)} ${MES[Number(m) - 1]} ${y.slice(2)}`;
};
const fh = (ts: string) =>
  new Date(ts).toLocaleString("es-MX", { timeZone: "America/Mexico_City", day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });
const quien = (email: string) => email.split("@")[0];
const valorTxt = (v: unknown) => (v === true ? "Sí" : v === false ? "No" : v === null || v === "" ? "—" : String(v));

const pillEstatus = (s: string) =>
  s === "LISTO"
    ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
    : s === "CANCELADO"
      ? "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
      : s === "DAÑADA" || s === "REVISAR ASAP"
        ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
        : s === "SIN COMENZAR"
          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
          : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300";

const campo =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";
const etiqueta = "grid gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300";
const boton =
  "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
const botonOscuro = "rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900";

type Vista = "tablero" | "tabla";
type Filtro = "curso" | "facturar" | "recolectar" | "listo" | "cancelado" | "todas";
const FILTROS: { k: Filtro; t: string; f: (o: OperacionTerrestre) => boolean }[] = [
  { k: "curso", t: "En curso", f: enCurso },
  { k: "recolectar", t: "Por recolectar", f: (o) => enCurso(o) && !o.recolectado && o.status !== "CANCELADO" },
  { k: "facturar", t: "Por facturar", f: (o) => !o.facturacion && o.status !== "CANCELADO" },
  { k: "listo", t: "Listas", f: (o) => o.status === "LISTO" },
  { k: "cancelado", t: "Canceladas", f: (o) => o.status === "CANCELADO" },
  { k: "todas", t: "Todas", f: () => true },
];
const POR_PAGINA = 100;

export function OperacionesTerrestre({ operaciones, hoy }: { operaciones: OperacionTerrestre[]; hoy: string }) {
  const [vista, setVista] = useState<Vista>("tablero");
  const [filtro, setFiltro] = useState<Filtro>("curso");
  const [buscar, setBuscar] = useState("");
  const [ts, setTs] = useState("");
  const [pagina, setPagina] = useState(0);
  const [abierta, setAbierta] = useState<number | "nueva" | null>(null);

  const opciones = useMemo(() => {
    const juntar = (k: keyof OperacionTerrestre) =>
      [...new Set(operaciones.map((o) => String(o[k] ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
    return { cliente: juntar("cliente"), transportista: juntar("transportista"), origen: juntar("origen"), destino: juntar("destino"), cruce: juntar("cruce"), carrier: juntar("carrier") };
  }, [operaciones]);

  const cuenta = useMemo(() => Object.fromEntries(FILTROS.map((f) => [f.k, operaciones.filter(f.f).length])) as Record<Filtro, number>, [operaciones]);

  const lista = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    const f = vista === "tablero" ? enCurso : FILTROS.find((x) => x.k === filtro)!.f;
    return operaciones.filter(
      (o) =>
        f(o) &&
        (!ts || o.ts === ts) &&
        (!q || `${o.booking} ${o.cliente} ${o.transportista} ${o.carrier} ${o.origen} ${o.destino} ${o.cruce} ${o.datos_unidad} ${o.cantidad}`.toLowerCase().includes(q)),
    );
  }, [operaciones, vista, filtro, ts, buscar]);

  useEffect(() => setPagina(0), [vista, filtro, ts, buscar]);

  const seleccion = typeof abierta === "number" ? (operaciones.find((o) => o.id === abierta) ?? null) : null;
  const columnas = useMemo(() => {
    const extra = [...new Set(lista.map((o) => o.status))].filter((s) => !ETAPAS.includes(s));
    return [...ETAPAS, ...extra].map((s) => ({ s, ops: lista.filter((o) => o.status === s) }));
  }, [lista]);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-2 text-base font-semibold text-slate-900 dark:text-slate-50">Operaciones Terrestre Internacional</h2>
        <div className="flex rounded-lg bg-slate-200 p-0.5 dark:bg-slate-800" role="group" aria-label="Vista">
          {(["tablero", "tabla"] as Vista[]).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={vista === v}
              onClick={() => setVista(v)}
              className={`rounded-md px-3 py-1 text-sm font-semibold ${vista === v ? "bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100" : "text-slate-600 dark:text-slate-400"}`}
            >
              {v === "tablero" ? "Tablero" : "Tabla"}
            </button>
          ))}
        </div>
        <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar booking, cliente, unidad…" aria-label="Buscar operaciones" className={`${campo} ml-auto max-w-64`} />
        <select value={ts} onChange={(e) => setTs(e.target.value)} aria-label="Tipo de servicio" className={`${campo} w-auto`}>
          <option value="">Todos los TS</option>
          {TIPOS_SERVICIO.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button type="button" className={botonOscuro} onClick={() => setAbierta("nueva")}>
          + Nueva operación
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([
          ["En curso", cuenta.curso, "curso"],
          ["Por recolectar", cuenta.recolectar, "recolectar"],
          ["Por facturar", cuenta.facturar, "facturar"],
          ["Total registradas", cuenta.todas, "todas"],
        ] as [string, number, Filtro][]).map(([t, n, k]) => (
          <button
            key={k}
            type="button"
            onClick={() => (setVista("tabla"), setFiltro(k))}
            className="rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t}</div>
            <div className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">{n.toLocaleString("es-MX")}</div>
          </button>
        ))}
      </div>

      {vista === "tablero" ? (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {columnas.map(({ s, ops }) => (
            <section key={s} className="flex w-64 shrink-0 flex-col rounded-xl bg-slate-100 p-2 dark:bg-slate-900">
              <h3 className="flex items-center justify-between px-1 pb-2 text-xs font-bold tracking-wide text-slate-600 uppercase dark:text-slate-300">
                <span className={`rounded-full px-2 py-0.5 ${pillEstatus(s)}`}>{s}</span>
                <span className="tabular-nums">{ops.length}</span>
              </h3>
              <div className="grid gap-2">
                {ops.length === 0 && <p className="px-1 py-3 text-center text-xs text-slate-400">Sin operaciones</p>}
                {ops.map((o) => (
                  <Tarjeta key={o.id} o={o} hoy={hoy} onAbrir={() => setAbierta(o.id)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {FILTROS.map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setFiltro(f.k)}
                aria-pressed={filtro === f.k}
                className={`rounded-full px-3 py-1 text-sm font-semibold ${
                  filtro === f.k ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700"
                }`}
              >
                {f.t} <span className="tabular-nums opacity-70">{cuenta[f.k]}</span>
              </button>
            ))}
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            <table className="w-full min-w-[1000px] text-sm">
              <thead className="border-b border-slate-200 text-left text-[11px] tracking-wider text-slate-500 uppercase dark:border-slate-700 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2.5">Booking</th>
                  <th className="px-3 py-2.5">TS</th>
                  <th className="px-3 py-2.5">Cliente</th>
                  <th className="px-3 py-2.5">Transportista</th>
                  <th className="px-3 py-2.5">Ruta</th>
                  <th className="px-3 py-2.5">Pick up</th>
                  <th className="px-3 py-2.5">ETA</th>
                  <th className="px-3 py-2.5">Estatus</th>
                  <th className="px-3 py-2.5">Rec · CI · Fact · Fin</th>
                </tr>
              </thead>
              <tbody>
                {lista.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-3 py-8 text-center text-slate-500">
                      No hay operaciones con este filtro.
                    </td>
                  </tr>
                )}
                {lista.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA).map((o) => (
                  <tr key={o.id} onClick={() => setAbierta(o.id)} className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                    <td className="px-3 py-2 font-semibold whitespace-nowrap text-slate-900 dark:text-slate-100">{o.booking || "Sin booking"}</td>
                    <td className="px-3 py-2">{o.ts}</td>
                    <td className="px-3 py-2">{o.cliente}</td>
                    <td className="px-3 py-2">{o.transportista || o.carrier}</td>
                    <td className="px-3 py-2">
                      {o.origen || "—"} → {o.destino || "—"}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{fc(o.pick_up)}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{fc(o.eta)}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${pillEstatus(o.status)}`}>{o.status}</span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {[o.recolectado, o.ci, o.facturacion, o.finalizado].map((v, i) => (
                        <span key={i} className={`mr-1 inline-block size-2.5 rounded-full ${v ? "bg-green-600" : "bg-slate-300 dark:bg-slate-600"}`} title={["Recolectado", "CI", "Facturación", "Finalizado"][i] + (v ? ": sí" : ": no")} />
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {lista.length > POR_PAGINA && (
            <div className="flex items-center justify-end gap-2 text-sm text-slate-600 dark:text-slate-300">
              <span className="tabular-nums">
                {pagina * POR_PAGINA + 1}–{Math.min((pagina + 1) * POR_PAGINA, lista.length)} de {lista.length.toLocaleString("es-MX")}
              </span>
              <button type="button" className={boton} disabled={pagina === 0} onClick={() => setPagina((p) => p - 1)}>
                Anterior
              </button>
              <button type="button" className={boton} disabled={(pagina + 1) * POR_PAGINA >= lista.length} onClick={() => setPagina((p) => p + 1)}>
                Siguiente
              </button>
            </div>
          )}
        </>
      )}

      {abierta !== null && (
        <Detalle key={abierta} o={seleccion} opciones={opciones} onCerrar={() => setAbierta(null)} onCreada={(id) => setAbierta(id)} />
      )}
    </div>
  );
}

function Tarjeta({ o, hoy, onAbrir }: { o: OperacionTerrestre; hoy: string; onAbrir: () => void }) {
  const tarde = o.pick_up && o.pick_up < hoy && !o.recolectado && o.status === "SIN COMENZAR";
  return (
    <button type="button" onClick={onAbrir} className="grid gap-1 rounded-lg border border-slate-200 bg-white p-2.5 text-left text-xs shadow-sm hover:border-slate-400 dark:border-slate-700 dark:bg-slate-950">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{o.booking || "Sin booking"}</span>
        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">{o.ts}</span>
      </div>
      <div className="font-semibold text-slate-700 dark:text-slate-200">{o.cliente}</div>
      <div className="text-slate-500 dark:text-slate-400">
        {o.origen || "—"} → {o.destino || "—"}
      </div>
      <div className="flex flex-wrap gap-x-2 text-slate-500 dark:text-slate-400">
        <span className={tarde ? "font-semibold text-red-700 dark:text-red-400" : ""}>Pick up {fc(o.pick_up)}</span>
        {o.eta && <span>ETA {fc(o.eta)}</span>}
      </div>
      {(o.transportista || o.datos_unidad) && (
        <div className="truncate text-slate-500 dark:text-slate-400">
          {o.transportista}
          {o.datos_unidad ? ` · ${o.datos_unidad}` : ""}
        </div>
      )}
    </button>
  );
}

type Opciones = Record<"cliente" | "transportista" | "origen" | "destino" | "cruce" | "carrier", string[]>;
const VACIA: Partial<OperacionTerrestre> = { status: "SIN COMENZAR", ts: "FTLI" };

function Detalle({ o, opciones, onCerrar, onCreada }: { o: OperacionTerrestre | null; opciones: Opciones; onCerrar: () => void; onCreada: (id: number) => void }) {
  const [f, setF] = useState<Partial<OperacionTerrestre>>(o ?? VACIA);
  const [eventos, setEventos] = useState<EventoTerrestre[]>([]);
  const [comentario, setComentario] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pendiente, start] = useTransition();

  useEffect(() => {
    if (o) eventosOperacion(o.id).then(setEventos);
  }, [o]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onCerrar]);

  const set = (k: keyof OperacionTerrestre, v: unknown) => setF((x) => ({ ...x, [k]: v }));
  const cambios = o ? Object.fromEntries(Object.entries(f).filter(([k, v]) => k in CAMPO_TXT && (o as Record<string, unknown>)[k] !== v)) : f;
  const hayCambios = Object.keys(cambios).length > 0;

  const guardar = () =>
    start(async () => {
      const r = await guardarOperacion(o?.id ?? null, cambios);
      if (r.error) return setMsg(r.error);
      setMsg("Guardado.");
      if (!o && r.ok) onCreada(r.ok);
      else if (o) setEventos(await eventosOperacion(o.id));
    });
  const comentar = () =>
    start(async () => {
      if (!o) return;
      const r = await comentarOperacion(o.id, comentario);
      if (r.error) return setMsg(r.error);
      setComentario("");
      setEventos(await eventosOperacion(o.id));
    });
  const borrar = () => {
    if (!o || !confirm(`¿Borrar la operación ${o.booking || "sin booking"}? Se puede recuperar después.`)) return;
    start(async () => {
      const r = await borrarOperacion(o.id);
      if (r.error) setMsg(r.error);
      else onCerrar();
    });
  };

  const texto = (k: keyof OperacionTerrestre, lista?: string[]) => (
    <label className={etiqueta}>
      {CAMPO_TXT[k]}
      <input className={campo} value={String(f[k] ?? "")} list={lista ? `ot-${k}` : undefined} onChange={(e) => set(k, e.target.value)} />
      {lista && (
        <datalist id={`ot-${k}`}>
          {lista.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      )}
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onCerrar}>
      <aside
        role="dialog"
        aria-label={o ? `Operación ${o.booking}` : "Nueva operación"}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-2xl flex-col overflow-y-auto bg-white shadow-xl dark:bg-slate-950"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-950">
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">{o ? o.booking || "Sin booking" : "Nueva operación"}</h3>
            {o && (
              <p className="text-xs text-slate-500">
                {o.actualizado_por ? `Última edición: ${quien(o.actualizado_por)} · ${fh(o.actualizado_en)}` : "Importada de Notion"}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {msg && <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{msg}</span>}
            <button type="button" className={botonOscuro} disabled={pendiente || !hayCambios} onClick={guardar}>
              {pendiente ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" className={boton} onClick={onCerrar} aria-label="Cerrar">
              ✕
            </button>
          </div>
        </header>

        <div className="grid gap-4 p-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {texto("booking")}
            <label className={etiqueta}>
              TS
              <select className={campo} value={f.ts ?? ""} onChange={(e) => set("ts", e.target.value)}>
                <option value="">—</option>
                {[...new Set([...TIPOS_SERVICIO, f.ts ?? ""])].filter(Boolean).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className={etiqueta}>
              Estatus
              <select className={campo} value={f.status ?? ""} onChange={(e) => set("status", e.target.value)}>
                {[...new Set([...ESTATUS, f.status ?? ""])].filter(Boolean).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            {texto("cliente", opciones.cliente)}
            {texto("transportista", opciones.transportista)}
            {texto("carrier", opciones.carrier)}
            {texto("origen", opciones.origen)}
            {texto("destino", opciones.destino)}
            {texto("cruce", opciones.cruce)}
            <label className={etiqueta}>
              Pick up
              <input type="date" className={campo} value={f.pick_up ?? ""} onChange={(e) => set("pick_up", e.target.value || null)} />
            </label>
            <label className={etiqueta}>
              ETA
              <input type="date" className={campo} value={f.eta ?? ""} onChange={(e) => set("eta", e.target.value || null)} />
            </label>
            {texto("cantidad")}
          </div>
          {texto("datos_unidad")}
          {texto("nota_update")}

          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Control</legend>
            {CHECKS.map(({ k, t }) => (
              <label
                key={k}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-semibold ${
                  f[k] ? "border-green-600 bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-300" : "border-slate-300 text-slate-600 dark:border-slate-600 dark:text-slate-300"
                }`}
              >
                <input type="checkbox" checked={f[k] === true} onChange={(e) => set(k, e.target.checked)} className="size-4" />
                {t}
              </label>
            ))}
          </fieldset>

          {o && o.archivos.length > 0 && (
            <div className="rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
              <div className="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Archivos adjuntos en Notion</div>
              <ul className="list-inside list-disc text-slate-700 dark:text-slate-300">
                {o.archivos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          )}

          {o && (
            <section className="grid gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Historial y comentarios</h4>
              <ol className="grid gap-2">
                <li className="text-xs text-slate-500">Importada del tablero de Notion “5 - TERRESTRE INTERNACIONAL”.</li>
                {eventos.map((e) => (
                  <li key={e.id} className="rounded-lg bg-slate-50 p-2.5 text-sm dark:bg-slate-900">
                    <div className="text-xs text-slate-500">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{quien(e.usuario)}</span> · {fh(e.creado_en)}
                    </div>
                    {e.tipo === "comentario" && <p className="whitespace-pre-wrap text-slate-800 dark:text-slate-200">{e.texto}</p>}
                    {e.tipo === "creacion" && <p className="text-slate-700 dark:text-slate-300">Creó la operación.</p>}
                    {e.tipo === "borrado" && <p className="text-slate-700 dark:text-slate-300">Borró la operación.</p>}
                    {e.tipo === "cambio" && e.detalle && (
                      <ul className="text-slate-700 dark:text-slate-300">
                        {Object.entries(e.detalle).map(([k, d]) => (
                          <li key={k}>
                            <span className="font-semibold">{CAMPO_TXT[k] ?? k}:</span> {valorTxt(d.antes)} → {valorTxt(d.despues)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
              <div className="flex gap-2">
                <textarea value={comentario} onChange={(e) => setComentario(e.target.value)} rows={2} placeholder="Escribe un comentario…" aria-label="Comentario" className={campo} />
                <button type="button" className={boton} disabled={pendiente || !comentario.trim()} onClick={comentar}>
                  Enviar
                </button>
              </div>
              <div className="pt-2">
                <button type="button" onClick={borrar} disabled={pendiente} className="text-xs font-semibold text-red-700 hover:underline dark:text-red-400">
                  Borrar operación
                </button>
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
