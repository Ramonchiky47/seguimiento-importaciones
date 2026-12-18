// Reporte LCL por coloader para imprimir/guardar en PDF (Pricing › Reportes, 16 dic 2026).
// Mismo diseño que el PDF para Dirección; el navegador abre el diálogo de impresión al cargar.
import { redirect } from "next/navigation";
import { getMyPermissions } from "@/lib/permissions";
import { contar, fmtM3, leerLcl, M3_MAX, type LclRow } from "@/lib/reporteLcl";
import { ImprimirAlCargar } from "./ImprimirAlCargar";

export const dynamic = "force-dynamic";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

const iso = (d: Date) => d.toISOString().slice(0, 10);
const valida = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);
const largo = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return `${d} de ${MESES_LARGO[m - 1]} de ${y}`;
};
const corta = (s: string | null, anio: string) => {
  if (!s) return "—";
  const [y, m, d] = s.slice(0, 10).split("-");
  return `${d} ${MESES[Number(m) - 1]}${y === anio ? "" : ` ${y.slice(2)}`}`;
};
const pct = (a: number, b: number, dec = 1) => (b ? ((100 * a) / b).toFixed(dec) : "0");
const t = (s: string | null) => {
  const v = (s ?? "").trim();
  if (!v) return "—";
  return v === v.toUpperCase() ? v.toLowerCase().replace(/(^|[\s(/-])(\S)/g, (_, a, b) => a + b.toUpperCase()) : v;
};

export default async function ReporteLclPage({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string }> }) {
  const permisos = await getMyPermissions();
  // También Operaciones: los abre desde Track › Reportes (18 dic 2026).
  if (!permisos.es_admin && !permisos.puede_pricing && !permisos.puede_operaciones) redirect("/inicio");
  const sp = await searchParams;
  const hoy = new Date();
  let desde = valida(sp.desde) ?? `${hoy.getFullYear()}-01-01`;
  let hasta = valida(sp.hasta) ?? iso(hoy);
  if (desde > hasta) [desde, hasta] = [hasta, desde];
  const anio = hasta.slice(0, 4);

  // Los que tienen error de captura en m³ (sin volumen o atípico) se segregan: no entran en ningún conteo.
  const todos = await leerLcl(desde, hasta);
  const rows = todos.filter((r) => r.m3 !== null);
  const errores = todos.filter((r) => r.m3 === null);
  const T = rows.length;
  const activos = (xs: LclRow[]) => xs.filter((x) => x.status_booking === "1").length;
  const porColoader = contar(rows, (r) => r.coloader);
  const top2 = porColoader.slice(0, 2).map(([k]) => k);
  const nTop2 = porColoader.slice(0, 2).reduce((s, [, v]) => s + v, 0);
  const unicos = porColoader.filter(([, v]) => v === 1);
  const principales = porColoader.filter(([, v]) => v > 1);
  const m3 = (xs: LclRow[]) => xs.reduce((s, x) => s + (x.m3 ?? 0), 0);
  const M = m3(rows);
  const conVol = rows.length;
  const impo = rows.filter((r) => r.no_booking.includes("LCLI")).length;

  // Por mes (yyyy-mm) dentro del rango.
  const meses: string[] = [];
  for (let d = new Date(`${desde.slice(0, 7)}-01T12:00:00`); iso(d).slice(0, 7) <= hasta.slice(0, 7); d.setMonth(d.getMonth() + 1)) meses.push(iso(d).slice(0, 7));
  const porMes = meses.map((m) => {
    const xs = rows.filter((r) => r.fecha?.startsWith(m));
    return { m, a: xs.filter((x) => x.coloader === top2[0]).length, b: xs.filter((x) => x.coloader === top2[1]).length, total: xs.length };
  });
  const maxMes = Math.max(1, ...porMes.map((x) => x.total));

  const porRegion = contar(rows, (r) => r.region);
  const porOrigen = contar(rows, (r) => r.o);
  const porDestino = contar(rows, (r) => r.d);
  const rutas = contar(rows, (r) => `${r.o} → ${r.d}`).slice(0, 10);
  const region = (k: string) => porRegion.find(([n]) => n === k)?.[1] ?? 0;
  const china = rows.filter((r) => r.pais === "China").length;
  const top3o = porOrigen.slice(0, 3);
  const dest1 = porDestino[0];
  const reparto = (xs: LclRow[]) => {
    const a = xs.filter((x) => x.coloader === top2[0]).length;
    const b = xs.filter((x) => x.coloader === top2[1]).length;
    return [a, b, xs.length - a - b];
  };
  const filaOD = (k: string, v: number, max: number, xs: LclRow[], extra?: string) => {
    const [a, b, c] = reparto(xs);
    return (
      <tr key={k}>
        <td>{k}</td>
        {extra !== undefined && <td className="c">{extra}</td>}
        <td className="r b">{v}</td>
        <td className="r">{pct(v, T)} %</td>
        <td className="bar"><span style={{ width: `${(v / max) * 100}%` }} /></td>
        <td className="r">{fmtM3(m3(xs))}</td>
        <td className="r">{a}</td>
        <td className="r">{b}</td>
        <td className="r">{c}</td>
      </tr>
    );
  };
  const corto = (n?: string) => (n ?? "—").split(" ")[0];
  const cabOD = (pri: string, conPais = false) => (
    <thead>
      <tr>
        <th>{pri}</th>
        {conPais && <th>País</th>}
        <th className="r">Emb.</th>
        <th className="r">%</th>
        <th />
        <th className="r">m³</th>
        <th className="r">{corto(top2[0])}</th>
        <th className="r">{corto(top2[1])}</th>
        <th className="r">Otros</th>
      </tr>
    </thead>
  );
  const top15 = porOrigen.slice(0, 15);
  const set15 = new Set(top15.map(([k]) => k));
  const otrosOrigen = rows.filter((r) => !set15.has(r.o));

  return (
    <div className="lcl">
      <ImprimirAlCargar />
      <style>{CSS}</style>
      <div className="acciones no-print">
        <button type="button" id="imprimir">Guardar como PDF / Imprimir</button>
        <span>En el diálogo elige «Guardar como PDF».</span>
      </div>
      <header>
        <div>
          <h1>Embarques LCL por coloader</h1>
          <div className="sub">Importación marítima consolidada · {largo(desde)} al {largo(hasta)}</div>
        </div>
        <div className="sub">AV2 Logistics · Dirección</div>
      </header>

      {T === 0 ? (
        <p>No hay embarques LCL en ese periodo.</p>
      ) : (
        <>
          <div className="grid4 g5">
            <div className="tile"><div className="num">{T}</div><div className="lbl">Embarques LCL en el periodo</div><div className="det">{impo === T ? "Todos de importación" : `${impo} de importación`}; sin cancelados{errores.length > 0 && ` ni ${errores.length} con error de m³`}</div></div>
            <div className="tile"><div className="num">{pct(nTop2, T, 0)} %</div><div className="lbl">Concentrado en {Math.min(2, porColoader.length)} coloaders</div><div className="det">{porColoader.slice(0, 2).map(([k, v]) => `${corto(k)} ${v}`).join(" · ")}</div></div>
            <div className="tile"><div className="num">{activos(rows)}</div><div className="lbl">Embarques activos hoy</div><div className="det">{porColoader.slice(0, 2).map(([k]) => `${corto(k)} ${activos(rows.filter((r) => r.coloader === k))}`).join(" · ")}</div></div>
            <div className="tile"><div className="num">{porColoader.length}</div><div className="lbl">Coloaders utilizados</div><div className="det">{unicos.length} con un solo embarque</div></div>
            <div className="tile"><div className="num">{fmtM3(M)}</div><div className="lbl">m³ movidos</div><div className="det">Promedio {conVol ? (M / conVol).toFixed(1) : "0"} m³ por embarque</div></div>
          </div>

          <h2>Puntos clave</h2>
          <ul>
            <li><b>{porColoader[0][0]}</b> maneja el {pct(porColoader[0][1], T, 0)} % de los embarques ({porColoader[0][1]}) y {activos(rows.filter((r) => r.coloader === porColoader[0][0]))} de los {activos(rows)} activos.</li>
            {porColoader[1] && <li><b>{porColoader[1][0]}</b> es el segundo coloader, con {porColoader[1][1]} embarques ({pct(porColoader[1][1], T, 0)} %).</li>}
            {M > 0 && <li><b>Volumen:</b> {porColoader.slice(0, 2).map(([k]) => `${corto(k)} ${fmtM3(m3(rows.filter((r) => r.coloader === k)))} m³ (${pct(m3(rows.filter((r) => r.coloader === k)), M, 0)} %)`).join(" · ")} de {fmtM3(M)} m³ en total.</li>}
            {porColoader.length > 2 && <li>Los otros {porColoader.length - 2} coloaders suman {T - nTop2} embarques ({pct(T - nTop2, T, 0)} %).</li>}
            {porMes.length > 1 && <li>Mes con más embarques: <b>{(() => { const x = porMes.reduce((a, b) => (b.total > a.total ? b : a)); return `${MESES_LARGO[Number(x.m.slice(5)) - 1]} ${x.m.slice(0, 4)} (${x.total})`; })()}</b>; promedio de {(T / porMes.length).toFixed(0)} al mes.</li>}
          </ul>

          {porMes.length > 1 && (
            <>
              <h2>Embarques por mes</h2>
              <div className="legend">
                <span><i style={{ background: "#2a78d6" }} />{corto(top2[0])}</span>
                {top2[1] && <span><i style={{ background: "#eb6834" }} />{corto(top2[1])}</span>}
                <span><i style={{ background: "#b9bbb6" }} />Otros coloaders</span>
              </div>
              <div className="chart">
                {porMes.map((x) => (
                  <div className="col" key={x.m}>
                    <div className="v">{x.total}</div>
                    <div className="stk" style={{ height: `${(x.total / maxMes) * 150}px` }}>
                      <span style={{ flex: x.total - x.a - x.b, background: "#b9bbb6" }} />
                      <span style={{ flex: x.b, background: "#eb6834" }} />
                      <span style={{ flex: x.a, background: "#2a78d6" }} />
                    </div>
                    <div className="mes">{MESES[Number(x.m.slice(5)) - 1]}{x.m.slice(0, 4) !== anio ? ` ${x.m.slice(2, 4)}` : ""}</div>
                  </div>
                ))}
              </div>
            </>
          )}

          <h2 className="pag">Detalle por coloader</h2>
          <table>
            <thead><tr><th /><th>Coloader</th><th className="r">Embarques</th><th className="r">% del total</th><th /><th className="r">m³</th><th className="r">% m³</th><th className="r">m³ prom.</th><th className="r">Activos</th><th className="r">Cerrados</th><th className="c">Primero</th><th className="c">Último</th></tr></thead>
            <tbody>
              {principales.map(([k, v], i) => {
                const xs = rows.filter((r) => r.coloader === k);
                const fechas = xs.map((x) => x.fecha ?? "").filter(Boolean).sort();
                return (
                  <tr key={k} className={i < 2 ? "top" : ""}>
                    <td className="n">{i + 1}</td><td>{k}</td><td className="r b">{v}</td><td className="r">{pct(v, T)} %</td>
                    <td className="bar"><span style={{ width: `${(v / porColoader[0][1]) * 100}%` }} /></td>
                    <td className="r b">{fmtM3(m3(xs))}</td><td className="r">{pct(m3(xs), M)} %</td><td className="r">{(() => { const n = xs.filter((x) => x.m3 !== null).length; return n ? (m3(xs) / n).toFixed(1) : "—"; })()}</td>
                    <td className="r">{activos(xs)}</td><td className="r">{v - activos(xs)}</td>
                    <td className="c">{corta(fechas[0] ?? null, anio)}</td><td className="c">{corta(fechas[fechas.length - 1] ?? null, anio)}</td>
                  </tr>
                );
              })}
              {unicos.length > 0 && (() => {
                const xs = rows.filter((r) => unicos.some(([k]) => k === r.coloader));
                return (
                  <tr><td /><td>Otros {unicos.length} coloaders (1 embarque c/u)¹</td><td className="r b">{unicos.length}</td><td className="r">{pct(unicos.length, T)} %</td><td className="bar"><span style={{ width: `${(unicos.length / porColoader[0][1]) * 100}%` }} /></td><td className="r b">{fmtM3(m3(xs))}</td><td className="r">{pct(m3(xs), M)} %</td><td className="r">—</td><td className="r">{activos(xs)}</td><td className="r">{unicos.length - activos(xs)}</td><td className="c">—</td><td className="c">—</td></tr>
                );
              })()}
            </tbody>
            <tfoot><tr><td /><td>Total</td><td className="r">{T}</td><td className="r">100 %</td><td /><td className="r">{fmtM3(M)}</td><td className="r">100 %</td><td className="r">{conVol ? (M / conVol).toFixed(1) : "—"}</td><td className="r">{activos(rows)}</td><td className="r">{T - activos(rows)}</td><td /><td /></tr></tfoot>
          </table>
          {unicos.length > 0 && <div className="nota">¹ {unicos.map(([k]) => k).join(", ")}.</div>}
          <div className="nota">m³: volumen de la carga capturada en Cargolink.{errores.length > 0 && ` No incluye ${errores.length} embarque${errores.length !== 1 ? "s" : ""} con error de captura en m³ (ver la última sección).`}</div>

          <h2 className="pag">Orígenes y destinos</h2>
          <div className="grid4">
            <div className="tile"><div className="num">{pct(region("Asia"), T, 0)} %</div><div className="lbl">Desde Asia</div><div className="det">China {china} embarques ({pct(china, T, 0)} %)</div></div>
            <div className="tile"><div className="num">{pct(region("Europa"), T, 0)} %</div><div className="lbl">Desde Europa</div><div className="det">{region("Europa")} embarques</div></div>
            <div className="tile"><div className="num">{pct(region("Sudamérica"), T, 0)} %</div><div className="lbl">Desde Sudamérica</div><div className="det">{region("Sudamérica")} embarques</div></div>
            <div className="tile"><div className="num">{pct(dest1[1], T, 0)} %</div><div className="lbl">Llegan a {dest1[0]}</div><div className="det">{porDestino[1] ? `${porDestino[1][0]} ${pct(porDestino[1][1], T, 0)} %` : ""}</div></div>
          </div>
          <ul>
            <li><b>Los 3 principales orígenes suman el {pct(top3o.reduce((s, [, v]) => s + v, 0), T, 0)} %:</b> {top3o.map(([k, v]) => `${k} ${v}`).join(", ")}.</li>
            <li><b>{porOrigen.length} orígenes en {new Set(rows.map((r) => r.pais)).size} países;</b> los 10 principales suman el {pct(porOrigen.slice(0, 10).reduce((s, [, v]) => s + v, 0), T, 0)} %.</li>
          </ul>
          <div className="cols">
            <div>
              <h3>Por región de origen</h3>
              <table className="od">{cabOD("Región")}<tbody>{porRegion.map(([k, v]) => filaOD(k, v, porRegion[0][1], rows.filter((r) => r.region === k)))}</tbody></table>
              <h3>Destino</h3>
              <table className="od">{cabOD("Puerto de destino")}<tbody>{porDestino.map(([k, v]) => filaOD(k, v, porDestino[0][1], rows.filter((r) => r.d === k)))}</tbody></table>
            </div>
            <div>
              <h3>Principales orígenes</h3>
              <table className="od">
                {cabOD("Puerto", true)}
                <tbody>
                  {top15.map(([k, v]) => {
                    const xs = rows.filter((r) => r.o === k);
                    return filaOD(k, v, top15[0][1], xs, new Set(xs.map((x) => x.pais)).size === 1 ? xs[0].pais : "Varios");
                  })}
                  {otrosOrigen.length > 0 && filaOD(`Otros ${porOrigen.length - top15.length} orígenes`, otrosOrigen.length, top15[0][1], otrosOrigen, "Varios")}
                </tbody>
              </table>
            </div>
          </div>
          <h3>Principales rutas</h3>
          <table className="od">
            <thead><tr><th /><th>Origen → Destino</th><th className="r">Embarques</th><th className="r">%</th><th className="r">m³</th></tr></thead>
            <tbody>{rutas.map(([k, v], i) => <tr key={k}><td className="n">{i + 1}</td><td>{k}</td><td className="r b">{v}</td><td className="r">{pct(v, T)} %</td><td className="r">{fmtM3(m3(rows.filter((r) => `${r.o} → ${r.d}` === k)))}</td></tr>)}</tbody>
          </table>
          <div className="nota">Orígenes y destinos como se capturan en Cargolink, unificando nombres del mismo puerto.</div>

          <div className="anexo">
            <h2 className="pag">Anexo · Detalle de embarques por coloader</h2>
            <div className="sub">Los {T} embarques del periodo, agrupados por coloader y ordenados por fecha de alta. ETD/ATD: salida estimada o real; ETA: llegada estimada; ATA: llegada real.</div>
            {porColoader.map(([k, v]) => {
              const xs = rows.filter((r) => r.coloader === k).sort((a, b) => (a.fecha ?? "").localeCompare(b.fecha ?? "") || a.no_booking.localeCompare(b.no_booking));
              const act = activos(xs);
              return (
                <section className="co" key={k}>
                  <h3>{k} <span>{v} embarque{v !== 1 ? "s" : ""} · {fmtM3(m3(xs))} m³ · {act} activo{act !== 1 ? "s" : ""}</span></h3>
                  <table className="det">
                    <thead><tr><th /><th>Booking</th><th>Alta</th><th>Cliente</th><th>Origen → Destino</th><th>ETD/ATD</th><th>ETA</th><th>ATA</th><th className="r">m³</th><th>Ejecutivo</th><th>Estatus</th></tr></thead>
                    <tbody>
                      {xs.map((x, i) => (
                        <tr key={x.no_booking}>
                          <td className="n">{i + 1}</td><td className="bk">{x.no_booking}</td><td>{corta(x.fecha, anio)}</td><td>{t(x.cliente)}</td>
                          <td>{t(x.origen)} → {t(x.destino)}</td><td>{corta(x.etd_atd, anio)}</td><td>{corta(x.eta, anio)}</td><td>{corta(x.ata, anio)}</td>
                          <td className="r">{(x.m3 ?? 0).toFixed(2)}</td><td>{t(x.ejecutivo)}</td><td className={x.status_booking === "1" ? "ea" : "ec"}>{x.status_booking === "1" ? "Activo" : "Cerrado"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              );
            })}
          </div>
          {errores.length > 0 && (
            <section className="co">
              <h2 className="pag">Embarques segregados por error de captura en m³</h2>
              <div className="sub">No se cuentan en ninguna cifra del reporte. Corregir el volumen en Cargolink (Booking › Carga) para que entren en el siguiente reporte.</div>
              <table className="det seg">
                <thead><tr><th /><th>Booking</th><th>Alta</th><th>Cliente</th><th>Coloader</th><th>Ejecutivo</th><th>m³ capturado</th><th>Error</th></tr></thead>
                <tbody>
                  {errores.map((x, i) => (
                    <tr key={x.no_booking}>
                      <td className="n">{i + 1}</td><td className="bk">{x.no_booking}</td><td>{corta(x.fecha, anio)}</td><td>{t(x.cliente)}</td><td>{x.coloader}</td><td>{t(x.ejecutivo)}</td>
                      <td className="r">{x.m3Atipico !== null ? x.m3Atipico.toLocaleString("es-MX") : "0"}</td>
                      <td>{x.m3Atipico !== null ? `Más de ${M3_MAX} m³ (no es consolidado)` : "Sin volumen capturado"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
          <div className="nota">Fuente: bookings capturados en Cargolink (coloader = proveedor del booking; fecha = alta del booking). Activos: embarques abiertos a la fecha del reporte.</div>
        </>
      )}
      <div className="pie-pantalla no-print"><b>SYSMON</b> · Reporte creado por Ing. Ramón Villanueva</div>
    </div>
  );
}

const CSS = `
@page { size: letter; margin: 12mm 12mm 14mm;
  @bottom-left { content: "SYSMON · Reporte creado por Ing. Ramón Villanueva"; font: 6.5pt Helvetica, Arial, sans-serif; color: #8a8a86; }
  @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 6.5pt Helvetica, Arial, sans-serif; color: #8a8a86; } }
html, body { background: #fff !important; color-scheme: light; }
.lcl { max-width: 980px; margin: 0 auto; padding: 16px; color: #0b0b0b; font: 10pt/1.45 -apple-system, "Helvetica Neue", Arial, sans-serif; background: #fff; }
.lcl *{box-sizing:border-box}
.lcl header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #16232f;padding-bottom:8px;margin-bottom:14px}
.lcl h1{margin:0;font-size:20pt;color:#16232f;font-weight:700} .lcl .sub{color:#52514e;font-size:9pt}
.lcl h2{font-size:12pt;color:#16232f;margin:18px 0 6px;font-weight:700} .lcl h3{font-size:10.5pt;color:#16232f;margin:12px 0 4px;font-weight:700}
.lcl .grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:10px} .lcl .tile{background:#f5f6f4;border-radius:10px;padding:10px 12px}
.lcl .tile .num{font-size:22pt;font-weight:700;line-height:1.05} .lcl .tile .lbl{font-size:9pt;color:#52514e} .lcl .tile .det{font-size:8pt;color:#7a7974;margin-top:4px}
.lcl table{width:100%;border-collapse:collapse;font-size:8.8pt} .lcl th{text-align:left;color:#52514e;font-weight:600;border-bottom:1.5px solid #16232f;padding:4px 5px}
.lcl td{padding:3.5px 5px;border-bottom:1px solid #e3e5e1} .lcl .r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap} .lcl .c{text-align:center;color:#52514e} .lcl .b{font-weight:700}
.lcl .n{color:#7a7974;width:18px} .lcl tr.top td{background:#eef4fc} .lcl tfoot td{font-weight:700;border-top:1.5px solid #16232f;border-bottom:none}
.lcl td.bar{width:110px} .lcl td.bar span{display:block;height:9px;background:#2a78d6;border-radius:0 3px 3px 0}
.lcl .chart{display:flex;align-items:flex-end;gap:8px;height:190px;padding-top:6px} .lcl .col{flex:1;text-align:center}
.lcl .stk{display:flex;flex-direction:column;border-radius:4px 4px 0 0;overflow:hidden;gap:1px} .lcl .v,.lcl .mes{font-size:8pt;color:#52514e} .lcl .mes{margin-top:3px}
.lcl .legend{display:flex;gap:14px;font-size:8.5pt;color:#52514e;margin:4px 0} .lcl .legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;vertical-align:-1px}
.lcl ul{margin:4px 0;padding-left:18px;list-style:disc} .lcl li{margin:3px 0} .lcl .nota{font-size:7.8pt;color:#7a7974;margin-top:10px}
.lcl .cols{display:grid;grid-template-columns:1fr 1fr;gap:16px} .lcl table.od{font-size:8.3pt} .lcl table.od td.bar{width:60px}
.lcl table.det{font-size:7.3pt;table-layout:fixed} .lcl table.det th{font-size:7.3pt;padding:3px} .lcl table.det td{padding:2px 3px;border-bottom:1px solid #eceee9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lcl table.det thead{display:table-header-group} .lcl table.det tr{break-inside:avoid}
.lcl table.det th:nth-child(1){width:22px} .lcl table.det th:nth-child(2){width:78px} .lcl table.det th:nth-child(3){width:44px} .lcl table.det th:nth-child(4){width:135px}
.lcl table.det th:nth-child(5){width:135px} .lcl table.det th:nth-child(6),.lcl table.det th:nth-child(7),.lcl table.det th:nth-child(8){width:44px} .lcl table.det th:nth-child(9){width:40px} .lcl table.det th:nth-child(10){width:84px} .lcl table.det th:nth-child(11){width:42px}
.lcl table.seg{table-layout:auto} .lcl table.seg th{width:auto !important} .lcl .grid4.g5{grid-template-columns:repeat(5,1fr)} .lcl .g5 .tile .num{font-size:19pt}
.lcl .bk{font-weight:600} .lcl .ea{color:#1b7a52;font-weight:600} .lcl .ec{color:#7a7974} .lcl .co h3 span{font-weight:400;color:#52514e;font-size:8.5pt;margin-left:6px}
.lcl .acciones{display:flex;gap:12px;align-items:center;margin-bottom:12px;font-size:9pt;color:#52514e}
.lcl .acciones button{background:#16232f;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:600;cursor:pointer}
.lcl .pie-pantalla{margin-top:24px;font-size:7.5pt;color:#8a8a86;border-top:1px solid #e3e5e1;padding-top:6px}
@media print { .no-print{display:none !important} .lcl{padding:0;max-width:none} .lcl .pag{break-before:page} .lcl h2,.lcl h3{break-after:avoid} .lcl .tile{break-inside:avoid} }
`;
