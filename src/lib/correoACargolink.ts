// Datos del correo (Track › Info correos) que se pasan solos a Cargolink
// (indicación de Ramón, 31 oct 2026). Tiene que ser 100 % seguro, así que:
// - Solo se llena lo que en Cargolink está vacío: nunca se sobrescribe ni se
//   finaliza (Guardar = EDICION); lo distinto se queda como "Propuesto" en ámbar.
// - Cada dato pasa reglas estrictas; ante cualquier duda no se pasa y se dice por qué.
// - Zarpe y buque además tienen que coincidir con lo que reporta la naviera: al
//   comparar con Cargolink, 1 de cada 3 correos traía otra fecha (un ETD que luego
//   se movió) u otro buque (el feeder en vez del buque madre).
// ATA no viene en los correos (es de la naviera) y los contenedores no tienen
// etapa con la que guardarlos en Cargolink: ninguno de los dos se pasa.
// 17 nov 2026 (Ramón: "lo encontrado en los correos aplícalo, guárdalo sin
// finalizar"): también ETD (Origen › fecha estimada de salida) y días libres
// (etapa ATA, solo con arribo ya capturado); el buque ya no espera a que la
// naviera lo confirme, pero si la naviera reporta otro buque no se pasa.

export type CorreoInfo = {
  id_booking: number;
  no_booking: string;
  fecha_correo: string | null;
  asunto: string | null;
  datos: Record<string, unknown>;
};
export type OperacionCl = {
  id_booking: number;
  fecha: string | null;
  etd_atd: string | null;
  eta: string | null;
  mbl: string | null;
  buque: string | null;
  no_viaje: string | null;
  hbl: string | null;
  mov_atd: string | null;
  mov_eta: string | null;
  mov_origen: string | null;
  fecha_estimada: string | null;
  ata: string | null;
  // La naviera da una ETA posterior a la ATA: el buque sigue en camino (operaciones_maritima_vista).
  naviera_en_camino?: boolean | null;
  dias_libres_demora: number | string | null;
  mov_ata: string | null;
  type: string | null;
  telex_house_bl: string | null;
  telex_master_bl: string | null;
  revalidacion: string | null;
  mov_hbl: string | null;
  mov_mbl: string | null;
  mov_rev: string | null;
};
// Lo que reporta la naviera (tracking_naviera, ya leído con detalleNaviera).
export type NavieraConfirma = { naviera: string; eta: string | null; zarpes: string[]; buque: string | null; referencia?: string | null } | null;
// "C237045767 --Pending for Telex", "ALSZ26100364 (WAITING TELEX)" -> solo el número.
export const limpiarBl = (v: unknown) =>
  (typeof v === "string" ? v : "").toUpperCase().replace(/\s*-*\s*\(?\s*(PENDING|WAITING)\b.*$/, "").trim();
export type Cambio = { etapa: "atd" | "eta" | "origen" | "ata" | "hbl" | "mbl" | "rev"; valores: Record<string, string>; detalle: string };
export type Rechazo = { campo: string; valor: string; motivo: string };

const MESES: Record<string, number> = {
  JAN: 1, ENE: 1, FEB: 2, MAR: 3, APR: 4, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, AGO: 8,
  SEP: 9, SET: 9, OCT: 10, NOV: 11, DEC: 12, DIC: 12,
};
const iso = (y: number, m: number, d: number) => {
  const f = new Date(Date.UTC(y, m - 1, d));
  return f.getUTCFullYear() === y && f.getUTCMonth() === m - 1 && f.getUTCDate() === d
    ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
    : null;
};
const sumarDias = (f: string, n: number) => new Date(Date.parse(f) + n * 86400000).toISOString().slice(0, 10);

// Fechas posibles del texto tal como viene en el correo. Solo con año escrito;
// "10.1", "20/10" o "22 OCTUBRE" no bastan. Si día y mes se pueden leer de dos
// formas (04/11/2026) regresa las dos.
export function lecturas(texto: string): string[] {
  const t = texto.trim().toUpperCase().replace(/\s*\(.*$/, "").trim();
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return [iso(+m[1], +m[2], +m[3])].filter(Boolean) as string[];
  m = t.match(/^(\d{1,2})[-/ ]([A-Z]{3})[A-Z]*[-/ ,]+(\d{4})$/);
  if (m && MESES[m[2]]) return [iso(+m[3], MESES[m[2]], +m[1])].filter(Boolean) as string[];
  m = t.match(/^([A-Z]{3})[A-Z]*[-/ ](\d{1,2})[-/ ,]+(\d{4})$/);
  if (m && MESES[m[1]]) return [iso(+m[3], MESES[m[1]], +m[2])].filter(Boolean) as string[];
  m = t.match(/^(\d{4})[-/ ]([A-Z]{3})[A-Z]*[-/ ](\d{1,2})$/);
  if (m && MESES[m[2]]) return [iso(+m[1], MESES[m[2]], +m[3])].filter(Boolean) as string[];
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return [...new Set([iso(+m[3], +m[2], +m[1]), iso(+m[3], +m[1], +m[2])].filter(Boolean) as string[])];
  return [];
}

// Sin año pero con el mes en letras ("28 NOVIEMBRE", "24/NOV", "25 de diciembre",
// "December 6"): los coloaders lo escriben así (Ramón, 16 dic 2026). El año es el que
// deja la fecha a 120 días o menos de la fecha del correo. Solo numérica ("08/12") no.
export function lecturaSinAnio(texto: string, fechaCorreo: string | null | undefined): string | null {
  if (!fechaCorreo) return null;
  const t = texto.trim().toUpperCase().replace(/\s+/g, " ");
  let dia: number, mes: number | undefined;
  let m = t.match(/^(\d{1,2})(?: DE |[-/ ])([A-Z]{3})[A-Z]*\.?$/);
  if (m) { dia = +m[1]; mes = MESES[m[2]]; }
  else if ((m = t.match(/^([A-Z]{3})[A-Z]*\.? (\d{1,2})$/))) { dia = +m[2]; mes = MESES[m[1]]; }
  else return null;
  if (!mes) return null;
  const ref = fechaCorreo.slice(0, 10);
  const y = +ref.slice(0, 4);
  const cerca = [y - 1, y, y + 1]
    .map((a) => iso(a, mes!, dia))
    .filter((f): f is string => !!f && Math.abs(Date.parse(f) - Date.parse(ref)) <= 120 * 86400000);
  return cerca.length === 1 ? cerca[0] : null;
}

// Un campo que en la misma cadena de correos va y viene (A → B → A) no es confiable.
function inestable(datos: Record<string, unknown>, campo: string): boolean {
  const cambios = (datos.cambios as { campo: string; despues: unknown }[] | undefined) ?? [];
  const vistos = new Set<string>();
  for (const c of cambios.filter((x) => x.campo === campo)) {
    const v = String(c.despues ?? "");
    if (vistos.has(v)) return true;
    vistos.add(v);
  }
  return false;
}

const vacio = (v: string | null | undefined) => !v || !v.trim() || v.startsWith("0000");
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

// MBL de la naviera (prefijo SCAC); los de consolidadoras (SXZLC…, SZTS…, ESL…) no
// son el BL de la naviera. Solo números: únicamente los de Maersk (9 dígitos) con
// buque o naviera Maersk; los demás (741650…) no se pueden confirmar.
const MBL = /^((MEDU|MSCU|MAEU|SUDU|MRKU|COSU|ZIMU|EGLV|ONEY|HLCU|HDMU|CMDU|YMJA|OOLU|WHLC|PCIU|EMIV|SMLM|KMTU|SNKO)[A-Z0-9]{6,14}|\d{9})$/;
const MAERSK = /MAERSK|\bMCC\b|SEALAND|SEA-LAND/;
const nombre = (b: string) => b.toUpperCase().replace(/[^A-Z]/g, "");
const HBL = /^[A-Z]{2,7}\d{6,14}[A-Z]?$/;
// Nombre del buque (solo letras) y viaje (con algún número): "TS NANSHA 2609E",
// "MSC ANTONIA/QM639A", "WAN HAI A12 V.E012" no (el nombre trae número).
const BUQUE = /^([A-Z][A-Z .'-]*[A-Z])\s*(?:\/\s*|\s+)(?:V\.?\s*)?([A-Z0-9-]*\d[A-Z0-9-]*)$/;
const NO_BUQUE = /\b(ETD|ETA|DEL|TBA|TBC|TBN|PENDING|POR CONFIRMAR|CONFIRM)\b/;

export function cambiosDesdeCorreo(
  c: CorreoInfo,
  op: OperacionCl,
  nav: NavieraConfirma,
  usados: { mbl: Set<string>; hbl: Set<string> },
  hoy: string,
): { cambios: Cambio[]; rechazos: Rechazo[] } {
  const d = c.datos;
  const cambios: Cambio[] = [];
  const rechazos: Rechazo[] = [];
  const no = (campo: string, valor: string, motivo: string) => rechazos.push({ campo, valor, motivo });

  // Zarpe (ATD): ya pasó, no antes del booking ni de hace más de 120 días.
  let atd: string | null = null;
  const atdTxt = texto(d.atd);
  if (atdTxt && vacio(op.etd_atd)) {
    const minimo = [op.fecha?.slice(0, 10) ?? "", sumarDias(hoy, -120)].sort().at(-1)!;
    const sinAnio = lecturas(atdTxt).length ? null : lecturaSinAnio(atdTxt, c.fecha_correo);
    const validas = (sinAnio ? [sinAnio] : lecturas(atdTxt)).filter((f) => f <= hoy && f >= minimo);
    if (op.mov_atd === "FINALIZADO") no("ATD", atdTxt, "La etapa ya está finalizada en Cargolink.");
    else if (inestable(d, "atd")) no("ATD", atdTxt, "La fecha cambia de ida y vuelta en la cadena de correos.");
    else if (validas.length !== 1) {
      no("ATD", atdTxt, lecturas(atdTxt).some((f) => f > hoy) ? "Fecha futura: es un ETD, aún no zarpa." : "Sin fecha completa (día, mes y año) o se puede leer de dos formas.");
    } else if (validas[0] !== texto(d.atd_iso) && !(sinAnio && !texto(d.atd_iso))) no("ATD", atdTxt, "No coincide con la fecha que leyó el agente.");
    // Ramón (16 dic 2026): en LCL el aviso de zarpe del coloader es la fuente del zarpe (la naviera casi
    // nunca rastrea el consolidado). Si la naviera sí reporta un zarpe distinto, manda la naviera.
    else if (!nav?.zarpes.length && /^LCL/i.test(String(op.type ?? ""))) {
      atd = validas[0];
      cambios.push({ etapa: "atd", valores: { fecha_atd: atd }, detalle: `ATD ${atd} (aviso del coloader: "${atdTxt}")` });
    }
    else if (!nav?.zarpes.length) no("ATD", atdTxt, "La naviera aún no confirma el zarpe.");
    else if (!nav.zarpes.includes(validas[0])) no("ATD", atdTxt, `La naviera reporta otro zarpe (${nav.zarpes.join(", ")}).`);
    else {
      atd = validas[0];
      cambios.push({ etapa: "atd", valores: { fecha_atd: atd }, detalle: `ATD ${atd} (correo: "${atdTxt}")` });
    }
  }

  // ETA: después del zarpe y a 75 días o menos; si la naviera da otra, manda la naviera.
  // Ramón (17 dic 2026): sin zarpe todavía, la ETA del correo se guarda (sin finalizar) validándola
  // contra el ETD (Cargolink o el mismo correo); debe ser futura.
  const etaTxt = texto(d.eta);
  if (etaTxt && vacio(op.eta)) {
    const etdIso = /^\d{4}-\d{2}-\d{2}$/.test(texto(d.etd_iso)) ? texto(d.etd_iso) : null;
    const etdBase = (op.fecha_estimada && /^\d{4}-\d{2}-\d{2}/.test(op.fecha_estimada) ? op.fecha_estimada.slice(0, 10) : null) ?? etdIso;
    const sinZarpe = !op.etd_atd && !atd;
    const base = op.etd_atd?.slice(0, 10) ?? atd ?? (etdBase && etdBase < hoy ? etdBase : hoy);
    const etaSinAnio = lecturas(etaTxt).length ? null : lecturaSinAnio(etaTxt, c.fecha_correo);
    const validas = (etaSinAnio ? [etaSinAnio] : lecturas(etaTxt)).filter(
      (f) => base && f > base && f <= sumarDias(base, 75) && (!sinZarpe || (f > hoy && (!etdBase || f > etdBase))),
    );
    const atdCorreo = texto(d.atd_iso);
    if (!base) no("ETA", etaTxt, "Sin fecha para validar.");
    else if (op.etd_atd && /^\d{4}-\d{2}-\d{2}$/.test(atdCorreo) && atdCorreo !== op.etd_atd.slice(0, 10)) {
      no("ETA", etaTxt, `El correo trae otro zarpe (${atdCorreo}) que Cargolink (${op.etd_atd.slice(0, 10)}).`);
    }
    else if (op.mov_eta === "FINALIZADO") no("ETA", etaTxt, "La etapa ya está finalizada en Cargolink.");
    else if (inestable(d, "eta")) no("ETA", etaTxt, "La fecha cambia de ida y vuelta en la cadena de correos.");
    else if (validas.length !== 1) no("ETA", etaTxt, "Sin fecha completa, fuera de rango o se puede leer de dos formas.");
    else if (validas[0] !== texto(d.eta_iso) && !(etaSinAnio && !texto(d.eta_iso))) no("ETA", etaTxt, "No coincide con la fecha que leyó el agente.");
    else if (nav?.eta && nav.eta.slice(0, 10) !== validas[0]) no("ETA", etaTxt, `La naviera da otra ETA (${nav.eta.slice(0, 10)}).`);
    else cambios.push({ etapa: "eta", valores: { buque_eta: validas[0] }, detalle: `ETA ${validas[0]} (correo: "${etaTxt}")` });
  }

  // Origen: buque y viaje, MBL y HBL en un solo guardado.
  const origen: Record<string, string> = {};
  const det: string[] = [];
  if (op.mov_origen === "FINALIZADO") {
    if (texto(d.buque) || texto(d.mbl) || texto(d.hbl)) no("Origen", "", "La etapa Origen ya está finalizada en Cargolink.");
  } else {
    const buqueTxt = texto(d.buque).toUpperCase();
    if (buqueTxt && vacio(op.buque)) {
      const m = buqueTxt.match(BUQUE);
      if (!m || NO_BUQUE.test(buqueTxt)) no("Buque", buqueTxt, "No se distingue con claridad el nombre del buque y el viaje.");
      else if (inestable(d, "buque")) no("Buque", buqueTxt, "Cambia de ida y vuelta en la cadena de correos.");
      else if (nav?.buque && !nombre(nav.buque).startsWith(nombre(m[1]))) no("Buque", buqueTxt, `La naviera reporta otro buque (${nav.buque}).`);
      else {
        origen.buque = m[1].replace(/\s+/g, " ");
        if (vacio(op.no_viaje)) origen.no_viaje = m[2];
        det.push(`Buque ${origen.buque}${origen.no_viaje ? ` viaje ${origen.no_viaje}` : ""} (correo: "${buqueTxt}")`);
      }
    }
    // ETD (fecha estimada de salida): una sola lectura con año, igual a la del agente,
    // no antes de 30 días del booking ni a más de 120 días de hoy.
    const etdTxt = texto(d.etd);
    if (etdTxt && vacio(op.fecha_estimada)) {
      const minimo = sumarDias(op.fecha?.slice(0, 10) || hoy, -30);
      const etdSinAnio = lecturas(etdTxt).length ? null : lecturaSinAnio(etdTxt, c.fecha_correo);
      const validas = (etdSinAnio ? [etdSinAnio] : lecturas(etdTxt)).filter((f) => f >= minimo && f <= sumarDias(hoy, 120));
      if (inestable(d, "etd")) no("ETD", etdTxt, "La fecha cambia de ida y vuelta en la cadena de correos.");
      else if (validas.length !== 1) no("ETD", etdTxt, "Sin fecha completa (día, mes y año), fuera de rango o se puede leer de dos formas.");
      else if (validas[0] !== texto(d.etd_iso) && !(etdSinAnio && !texto(d.etd_iso))) no("ETD", etdTxt, "No coincide con la fecha que leyó el agente.");
      else {
        origen.fecha_estimada = validas[0];
        det.push(`ETD ${validas[0]} (correo: "${etdTxt}")`);
      }
    }
    const mbl = limpiarBl(d.mbl);
    // Ramón (16 dic 2026): un MBL sin prefijo de naviera vale si la naviera ya rastreó ese mismo número con éxito.
    const rastreado = !!mbl && !!nav?.referencia && nav.referencia.toUpperCase().replace(/[^A-Z0-9]/g, "") === mbl.replace(/[^A-Z0-9]/g, "");
    if (mbl && vacio(op.mbl)) {
      if (rastreado && !usados.mbl.has(mbl) && !inestable(d, "mbl")) {
        origen.no_control = mbl;
        det.push(`MBL ${mbl} (confirmado por el rastreo de ${nav?.naviera})`);
      } else if (!MBL.test(mbl)) no("MBL", mbl, "No es un BL de naviera (trae varios, texto o es de consolidadora).");
      else if (/^\d+$/.test(mbl) && !MAERSK.test(`${nav?.naviera ?? ""} ${nav?.buque ?? ""} ${texto(d.buque)} ${op.buque ?? ""}`.toUpperCase())) {
        no("MBL", mbl, "Número sin prefijo de naviera y el buque no es de Maersk: no se puede confirmar.");
      } else if (usados.mbl.has(mbl)) no("MBL", mbl, "Ese MBL ya está en otro booking de Cargolink.");
      else if (inestable(d, "mbl")) no("MBL", mbl, "Cambia de ida y vuelta en la cadena de correos.");
      else {
        origen.no_control = mbl;
        det.push(`MBL ${mbl}`);
      }
    }
    const hbl = limpiarBl(d.hbl);
    if (hbl && vacio(op.hbl)) {
      if (!HBL.test(hbl)) no("HBL", hbl, "No tiene formato de un solo HBL (o trae varios / texto).");
      else if (hbl === mbl) no("HBL", hbl, "Es igual al MBL.");
      else if (usados.hbl.has(hbl)) no("HBL", hbl, "Ese HBL ya está en otro booking de Cargolink.");
      else if (inestable(d, "hbl")) no("HBL", hbl, "Cambia de ida y vuelta en la cadena de correos.");
      else {
        origen.no_agentes = hbl;
        det.push(`HBL ${hbl}`);
      }
    }
  }
  if (Object.keys(origen).length) cambios.push({ etapa: "origen", valores: origen, detalle: det.join(" · ") });

  // Días libres de demora (etapa ATA): Cargolink los pide con la fecha de arribo,
  // así que solo cuando el ATA ya está capturado y ya pasó.
  const diasTxt = texto(d.dias_libres);
  const n = Number(String(d.dias_libres_n ?? "").trim() || NaN);
  const diasActual = Number(op.dias_libres_demora ?? 0);
  if (diasTxt && !(diasActual > 0)) {
    const ata = op.ata?.slice(0, 10) ?? "";
    if (!Number.isInteger(n) || n < 1 || n > 60) no("Días libres", diasTxt, "No es un número de días claro (1 a 60).");
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(ata) || ata.startsWith("0000") || ata > hoy) no("Días libres", diasTxt, "Aún no hay arribo (ATA) capturado; Cargolink lo pide para guardar los días libres.");
    else if (op.naviera_en_camino) no("Días libres", diasTxt, "La naviera dice que el buque sigue en camino; se guardan cuando llegue.");
    else if (op.mov_ata === "FINALIZADO") no("Días libres", diasTxt, "La etapa ATA ya está finalizada en Cargolink.");
    else if (inestable(d, "dias_libres_n") || inestable(d, "dias_libres")) no("Días libres", diasTxt, "Cambia de ida y vuelta en la cadena de correos.");
    else cambios.push({ etapa: "ata", valores: { dias_demora: String(n) }, detalle: `Días libres ${n} (correo: "${diasTxt}")` });
  }

  // Telex MBL / HBL y revalidación (Ramón, 16 dic 2026): el agente de correos solo los anota
  // cuando el mensaje lo afirma ("tlx MBL receipt", "HBL telex released", "BL revalidado"),
  // con la fecha de ese mensaje. Se guardan sin finalizar y solo si Cargolink no tiene fecha.
  const frase = (k: string) =>
    (texto(d.documentos_txt).split(" | ").find((x) => x.startsWith(`${k}: `)) ?? "").slice(k.length + 2, k.length + 2 + 120);
  const minimoDoc = op.fecha?.slice(0, 10) ?? "";
  const esLcl = (op.type ?? "").toUpperCase().startsWith("LCL");
  const terminada = (mov: string | null) => mov === "FINALIZADO" || mov === "NO_APLICA";
  for (const [k, etapa, campo, actual, mov, nombreDoc] of [
    ["telex_hbl", "hbl", "fecha_telex_house_bl", op.telex_house_bl, op.mov_hbl, "Telex HBL"],
    ["telex_mbl", "mbl", "fecha_telex_master_bl", op.telex_master_bl, op.mov_mbl, "Telex MBL"],
  ] as const) {
    const f = texto(d[k]);
    if (!f || !vacio(actual)) continue;
    if (etapa === "mbl" && esLcl) continue; // En LCL el telex del MBL es del coloader: no aplica.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || f > hoy || f < minimoDoc) no(nombreDoc, f, "Fecha del mensaje fuera de rango (antes del booking o futura).");
    else if (terminada(mov)) no(nombreDoc, f, "La etapa ya está finalizada en Cargolink.");
    else cambios.push({ etapa, valores: { [campo]: f }, detalle: `${nombreDoc} ${f} (correo: "${frase(k)}")` });
  }
  const rev = texto(d.revalidacion);
  if (rev && vacio(op.revalidacion)) {
    const llegada = (op.ata && !op.ata.startsWith("0000") ? op.ata : op.eta)?.slice(0, 10) ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rev) || rev > hoy || rev < minimoDoc) no("Revalidación", rev, "Fecha del mensaje fuera de rango (antes del booking o futura).");
    else if (!llegada) no("Revalidación", rev, "Sin ETA ni ATA para validar la fecha.");
    else if (rev < sumarDias(llegada, -20)) no("Revalidación", rev, `Muy lejos del arribo (${llegada}): puede ser de otro embarque de la cadena.`);
    else if (terminada(op.mov_rev)) no("Revalidación", rev, "La etapa ya está finalizada en Cargolink.");
    else cambios.push({ etapa: "rev", valores: { fecha_revalidacion: rev }, detalle: `Revalidación ${rev} (correo: "${frase("revalidacion")}")` });
  }
  return { cambios, rechazos };
}

// Texto de la bitácora: de qué correo salió.
export function fuenteCorreo(c: CorreoInfo): string {
  const ev = (c.datos.evidencia ?? {}) as { de?: string | null };
  const fecha = c.fecha_correo ? c.fecha_correo.slice(0, 10) : "s/f";
  return `Fuente: correo del ${fecha}${ev.de ? ` de ${ev.de}` : ""}${c.asunto ? ` · "${c.asunto.slice(0, 120)}"` : ""}`;
}
