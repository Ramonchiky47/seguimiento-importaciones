// Resumen de Operación sin IA (Ramón, 17 dic 2026: "no puedo encarecer el producto").
// Se arma al abrir la ventana con datos respaldados: Cargolink (operaciones_maritima_vista,
// track_embarques, bitácora), lo extraído de los correos (info_correos.cambios) y el rastreo
// de la naviera (tracking_naviera). Cada hito dice de dónde salió.

export type Fuente = "Cargolink" | "Correo" | "Naviera";
export type Hito = { fecha: string; texto: string; fuente: Fuente; clave: boolean };
export type ResumenArmado = { pocasPalabras: string; hitos: Hito[]; hoy: string[] };

type J = Record<string, unknown>;
const txt = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const iso = (v: unknown) => {
  const m = txt(v).match(/^(\d{4}-\d{2}-\d{2})/);
  return m && !m[1].startsWith("0000") ? m[1] : null;
};
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const fechaCorta = (f: string | null) => {
  if (!f) return "";
  const [a, m, d] = f.slice(0, 10).split("-").map(Number);
  const anio = new Date().getFullYear();
  return `${d} ${MESES[m - 1]}${a !== anio ? ` ${a}` : ""}`;
};
const titulo = (s: string) => s.toLowerCase().replace(/(^|[\s,(/-])\p{L}/gu, (x) => x.toUpperCase());

// Lo que se extrae de los correos (info_correos.datos.cambios).
const CAMPOS: Record<string, { label: string; clave: boolean }> = {
  etd: { label: "ETD (salida estimada)", clave: false },
  atd: { label: "Zarpe (ATD)", clave: true },
  eta: { label: "ETA", clave: true },
  portador: { label: "Naviera", clave: false },
  buque: { label: "Buque", clave: false },
  mbl: { label: "MBL", clave: false },
  hbl: { label: "HBL", clave: false },
  contenedores: { label: "Contenedor", clave: false },
  dias_libres: { label: "Días libres", clave: true },
  mbl_estatus: { label: "MBL", clave: true },
  hbl_estatus: { label: "HBL", clave: true },
  telex_mbl: { label: "Telex MBL", clave: true },
  telex_hbl: { label: "Telex HBL", clave: true },
  revalidacion: { label: "Revalidación", clave: true },
  pol: { label: "Origen", clave: false },
  pod: { label: "Destino", clave: false },
};

// Lo que se guardó en Cargolink (bitácora), por etapa.
const ETAPAS: Record<string, string> = {
  atd: "Zarpe (ATD)",
  eta: "ETA",
  ata: "Arribo (ATA)",
  origen: "Datos de origen",
  hbl: "Telex HBL",
  mbl: "Telex MBL",
  rev: "Revalidación",
  transbordo: "Transbordo",
};
const CAMPOS_BITACORA: Record<string, string> = {
  fecha_atd: "ATD",
  buque_eta: "ETA",
  fecha_ata: "ATA",
  dias_demora: "días libres",
  buque: "buque",
  no_viaje: "viaje",
  mbl: "MBL",
  no_agentes: "HBL",
};

export type DatosResumen = {
  op: J;
  track: J | null;
  info: J | null;
  naviera: J | null;
  bitacora: J[];
  correos: { fecha: string | null; de: string | null; asunto: string | null; texto?: string | null }[];
  referencias: J[];
};

const valorBitacora = (k: string, v: unknown) => {
  const s = txt(v);
  if (!s) return "vacío";
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? fechaCorta(s) : s;
};

export function armarResumen(d: DatosResumen): ResumenArmado {
  const { op, track, info, naviera } = d;
  const lcl = /LCL/i.test(txt(op.type) || txt(op.no_booking));
  const datos = (op.datos ?? {}) as J;
  const infoDatos = ((info?.datos ?? {}) as J) || {};
  const hoyIso = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });

  // En pocas palabras
  const nombreNaviera = txt(naviera?.naviera) || txt(infoDatos.portador);
  const contenedor = txt(op.contenedores) || d.referencias.filter((r) => r.tipo === "contenedor").map((r) => txt(r.valor))[0] || "";
  const mercancia = txt(op.mercancia).replace(/^[.\-\s]+$/, "");
  const partes = [
    `${lcl ? "LCL" : "FCL"}${contenedor ? ` (contenedor ${contenedor})` : ""}${mercancia ? ` de ${titulo(mercancia)}` : ""}`,
    txt(op.cliente) ? `para ${titulo(txt(op.cliente))}` : "",
  ].filter(Boolean);
  const ruta = [txt(op.origen) || txt(infoDatos.pol), txt(op.destino) || txt(op.pod) || txt(infoDatos.pod)].filter(Boolean).map(titulo);
  const quien = [
    nombreNaviera ? `Naviera ${nombreNaviera.toUpperCase()}` : "",
    txt(op.shipper) ? `shipper ${titulo(txt(op.shipper))}` : "",
    txt(op.agente_extranjero) || txt(infoDatos.agente_correo) ? `agente ${titulo(txt(op.agente_extranjero) || txt(infoDatos.agente_correo))}` : "",
    txt(op.ejecutivo) ? `ejecutivo ${titulo(txt(op.ejecutivo))}` : "",
  ].filter(Boolean);
  const pocasPalabras = [
    `${partes.join(" ")}${ruta.length === 2 ? `, de ${ruta[0]} → ${ruta[1]}` : ""}${txt(op.incoterm) ? ` (${txt(op.incoterm)})` : ""}.`,
    quien.length ? `${quien.join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  // Hitos
  const hitos: Hito[] = [];
  const vistos = new Set<string>();
  const agregar = (h: Hito, llave?: string) => {
    if (!h.fecha) return;
    const k = llave ?? `${h.fecha}|${h.texto}`;
    if (vistos.has(k)) return;
    vistos.add(k);
    hitos.push(h);
  };
  const alta = iso(op.fecha);
  if (alta) agregar({ fecha: alta, texto: "Alta del booking en Cargolink", fuente: "Cargolink", clave: true });
  const primero = d.correos[0];
  if (primero?.fecha) {
    agregar({
      fecha: primero.fecha.slice(0, 10),
      texto: `Primer correo: «${txt(primero.asunto).slice(0, 90)}»${primero.de ? ` (${txt(primero.de).replace(/\s*<.*$/, "")})` : ""}`,
      fuente: "Correo",
      clave: false,
    });
  }
  for (const c of (infoDatos.cambios as J[] | undefined) ?? []) {
    const campo = CAMPOS[txt(c.campo)];
    const fecha = iso(c.fecha);
    if (!campo || !fecha) continue;
    if (lcl && txt(c.campo) === "dias_libres") continue;
    const antes = txt(c.antes);
    const despues = txt(c.despues);
    if (!despues) continue;
    agregar({
      fecha,
      texto: antes && antes !== despues ? `${campo.label}: cambia de ${antes} a ${despues}` : `${campo.label}: ${despues}`,
      fuente: "Correo",
      clave: campo.clave,
    });
  }
  for (const b of d.bitacora) {
    if (!b.ok) continue;
    const fecha = iso(b.created_at);
    const valores = (b.valores ?? {}) as J;
    const antes = (b.valores_antes ?? {}) as J;
    const cambios = Object.keys(valores)
      .filter((k) => CAMPOS_BITACORA[k] && txt(antes[k]) !== txt(valores[k]))
      .map((k) => `${CAMPOS_BITACORA[k]} ${valorBitacora(k, antes[k])} → ${valorBitacora(k, valores[k])}`);
    if (!fecha || !cambios.length) continue;
    if (lcl && Object.keys(valores).every((k) => k === "dias_demora")) continue;
    agregar({
      fecha,
      texto: `Se guardó en Cargolink ${ETAPAS[txt(b.etapa)] ? `(${ETAPAS[txt(b.etapa)]}) ` : ""}${cambios.join(", ")}${txt(b.usuario_nombre) ? ` · ${txt(b.usuario_nombre)}` : ""}`,
      fuente: "Cargolink",
      clave: false,
    });
  }
  const atd = iso(op.etd_atd);
  if (atd) agregar({ fecha: atd, texto: "Zarpó (ATD)", fuente: "Cargolink", clave: true }, `atd|${atd}`);
  // La ATA no cuenta como arribo mientras la naviera diga que el buque sigue en camino (23 dic 2026).
  const enCamino = op.naviera_en_camino === true;
  const ata = enCamino ? null : iso(op.ata);
  if (ata && ata <= hoyIso) agregar({ fecha: ata, texto: "Arribó a destino (ATA)", fuente: "Cargolink", clave: true }, `ata|${ata}`);
  const vacio = iso(op.regreso_vacio);
  if (!lcl && vacio) agregar({ fecha: vacio, texto: "Regreso del contenedor vacío", fuente: "Cargolink", clave: true }, `vacio|${vacio}`);
  const evento = txt(naviera?.ultimo_evento);
  const fEvento = iso(naviera?.ultimo_evento_fecha);
  if (evento && fEvento && fEvento <= hoyIso) {
    agregar({ fecha: fEvento, texto: `${(nombreNaviera || "La naviera").toUpperCase()} reporta: ${evento}`, fuente: "Naviera", clave: true });
  }
  const ultimo = d.correos[d.correos.length - 1];
  if (ultimo?.fecha && d.correos.length > 1) {
    agregar({
      fecha: ultimo.fecha.slice(0, 10),
      texto: `Último correo: «${txt(ultimo.asunto).slice(0, 90)}»${ultimo.de ? ` (${txt(ultimo.de).replace(/\s*<.*$/, "")})` : ""}`,
      fuente: "Correo",
      clave: true,
    });
  }
  hitos.sort((a, b) => a.fecha.localeCompare(b.fecha));

  // Dónde está hoy
  const hoy: string[] = [];
  const etapa = txt(track?.etapa);
  const eta = iso(op.eta);
  const etaNav = iso(naviera?.eta_naviera);
  if (etapa) hoy.push(`Etapa: ${etapa}${txt(track?.semaforo) === "atrasado" ? " (con atraso)" : ""}.`);
  // Días libres en FCL: aviso si el correo dice otra cosa que Cargolink (también en tránsito).
  if (!lcl) {
    const dias = Number(op.dias_libres_demora ?? 0);
    // Días libres según el último correo que los menciona (para avisar si no cuadran con Cargolink).
    const enCorreo = [...((infoDatos.cambios as J[] | undefined) ?? [])]
      .reverse()
      .map((c) => (txt(c.campo) === "dias_libres" || txt(c.campo) === "dias_libres_n" ? Number(txt(c.despues).match(/\d{1,2}/)?.[0] ?? NaN) : NaN))
      .find((n) => Number.isInteger(n) && n > 0) ?? Number(txt(infoDatos.dias_libres_n) || NaN);
    // Si no viene en lo extraído, la mención más reciente en el texto de los correos
    // ("10 días libres de demoras", "FREE TIME: 14Day").
    const enTexto = (() => {
      const re = /(\d{1,2})\s*(?:free\s*)?(?:days?|d[ií]as)\s*(?:libres|free|of\s*free|de\s*libres|demurrage|combined)|(?:free\s*(?:time|days?)|d[ií]as\s*libres)[^0-9\n]{0,25}(\d{1,2})/i;
      for (const c of [...d.correos].reverse()) {
        const m = txt(c.texto).match(re);
        const n = m ? Number(m[1] ?? m[2]) : NaN;
        if (n >= 1 && n <= 60) return n;
      }
      return NaN;
    })();
    const referida = Number.isInteger(enCorreo) && enCorreo > 0 ? enCorreo : enTexto;
    if (Number.isInteger(referida) && referida > 0 && referida !== dias) {
      hoy.push(`Ojo: el correo dice ${referida} días libres y Cargolink tiene ${dias || "vacío"}. Confirmar el negociado.`);
    }
  }
  if (!(ata && ata <= hoyIso)) {
    if (eta && etaNav && eta !== etaNav) hoy.push(`ETA en Cargolink ${fechaCorta(eta)}; la naviera reporta ${fechaCorta(etaNav)}: hay que conciliarla.`);
    else if (eta || etaNav) hoy.push(`Llega a destino el ${fechaCorta(eta || etaNav)} (estimado${etaNav && eta === etaNav ? ", confirmado por la naviera" : ""}).`);
    if (enCamino) hoy.push(`Cargolink tiene ATA ${fechaCorta(iso(op.ata))}, pero la naviera dice que el buque sigue en camino: no cuenta como arribo.`);
    if (!atd) hoy.push("Falta capturar el zarpe (ATD).");
  } else if (!lcl) {
    const dias = Number(op.dias_libres_demora ?? 0);
    const ultimoLibre = iso(op.ultimo_dia_libre_demoras);
    if (dias > 0) {
      const demora = Number(op.dias_demora ?? 0);
      hoy.push(
        `Días libres: ${dias}${ultimoLibre ? ` (último día libre ${fechaCorta(ultimoLibre)})` : ""}${demora > 0 ? ` · lleva ${demora} días en demora` : ""}.`,
      );
    } else {
      hoy.push(`Arribó el ${fechaCorta(ata)} y no hay días libres capturados: confirmarlos con la naviera o el agente.`);
    }
  }
  if (!lcl && ata && ata <= hoyIso && !vacio) hoy.push("Falta el regreso de vacío (contenedor sin devolver o sin capturar).");
  if (!txt(op.mbl)) hoy.push("Falta el MBL en Cargolink.");
  if (!lcl && !txt(op.contenedores)) hoy.push(contenedor ? `Falta el contenedor en Cargolink (el correo dice ${contenedor}).` : "Falta el contenedor en Cargolink.");
  const sig = txt(track?.siguiente_hito);
  if (sig) {
    const atraso = Number(track?.max_dias_atraso ?? 0);
    // El sistema solo guarda (no finaliza): si el dato ya está, lo que falta es finalizar la etapa.
    const capturado = (sig === "ATD" && atd) || (sig === "ETA" && eta) || (sig === "ATA" && ata && ata <= hoyIso);
    hoy.push(`Siguiente paso: ${capturado ? `finalizar ${sig} en Cargolink (ya está capturado)` : sig}${iso(track?.siguiente_fecha) ? ` (desde ${fechaCorta(iso(track?.siguiente_fecha))})` : ""}${atraso > 0 ? ` · ${atraso} días de atraso` : ""}.`);
  }
  return { pocasPalabras, hitos, hoy };
}
