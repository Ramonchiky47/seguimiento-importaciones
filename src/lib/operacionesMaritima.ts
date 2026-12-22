import { loginCargolink, type CargolinkBooking, type CargolinkSession } from "@/lib/cargolink";

const BASE_URL = "https://fwd.cargolink.mx";

// Mismo mapeo que ~/Agentes/operaciones_maritima/transform.py (la carga
// programada) — si cambia uno, cambiar el otro.
export type OperacionMaritimaRow = Record<string, unknown> & { id_booking: number };

function soloFecha(v: unknown): string | null {
  const s = typeof v === "string" ? v : "";
  if (!s || s.startsWith("0000")) return null;
  const m = s.match(/^\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : null;
}

function fechaHora(v: unknown): string | null {
  const s = typeof v === "string" ? v : "";
  if (!s || s.startsWith("0000")) return null;
  return /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s) ? s : null;
}

function entero(v: unknown): number | null {
  const n = Number(v);
  return v === null || v === undefined || v === "" || Number.isNaN(n) ? null : Math.trunc(n);
}

function texto(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

const VACIOS = new Set(["", "0000-00-00", "0000-00-00 00:00:00"]);

export function mapOperacionMaritima(x: CargolinkBooking): OperacionMaritimaRow {
  const datos: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(x)) {
    if (k.endsWith("_color") || v === null || (typeof v === "string" && VACIOS.has(v))) continue;
    datos[k] = v;
  }
  const noBooking = typeof x.no_booking === "string" ? x.no_booking : "";
  return {
    id_booking: Number(x.id_booking),
    no_booking: noBooking,
    type: noBooking.slice(10) || null,
    fecha: soloFecha(x.fecha),
    fecha_creacion: fechaHora(x.fecha_creacion),
    folio_int: texto(x.folio_int),
    mbl: texto(x.no_control),
    id_cliente: entero(x.id_cliente),
    cliente: texto(x.razonsocial),
    ejecutivo: texto(x.ejecutivo),
    servicio: texto(x.servicio),
    modo_transportacion: texto(x.modo_transportacion),
    pod: texto(x.sitios),
    origen: texto(x.sitioOrigenNombre),
    destino: texto(x.sitioDestinoNombre),
    consignatario: texto(x.consignatario),
    shipper: texto(x.shipper),
    agente_extranjero: texto(x.nameAgenExt),
    incoterm: texto(x.intercom),
    mercancia: texto(x.mercancia),
    seguro: x.seguro === "SI",
    contenedores: texto(x.noContenedores),
    status_booking: texto(x.status_booking),
    etd_atd: soloFecha(x.fecha_atd),
    eta: soloFecha(x.buque_eta),
    ata: soloFecha(x.fecha_ata),
    revalidacion: soloFecha(x.fecha_revalidacion),
    telex_house_bl: soloFecha(x.fecha_telex_house_bl),
    telex_master_bl: soloFecha(x.fecha_telex_master_bl),
    // "Fecha de regreso de vacío" de la etapa REGRESO DE VACIO en Cargolink
    // (fecha_maniobra_vacio es la cita de maniobra, que este flujo no usa).
    regreso_vacio: soloFecha(x.fecha_maniobra_entrega),
    solicitud_garantia: soloFecha(x.fecha_solicitud_garantia),
    regreso_garantia: soloFecha(x.fecha_regreso_garantia),
    // En Cargolink "dias_demora" son los días libres pactados, no la demora acumulada.
    dias_libres_demora: entero(x.dias_demora),
    ultimo_movimiento_fecha: fechaHora(x.ultimo_movimiento_fecha),
    datos,
  };
}

// Pagina de Operaciones Importacion > Servicios maritimos (40 registros,
// de la mas reciente a la mas antigua). El token del Concentrado que regresa
// loginCargolink tambien sirve para este endpoint.
async function consultarPaginaMaritima(
  session: CargolinkSession,
  pagina: number,
): Promise<{ valores: CargolinkBooking[]; total: number }> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=consultaBookingConcentrado&limit=${pagina}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: session.cookie },
    body: JSON.stringify({ archivadoOperaciones: "0" }),
  });
  if (!res.ok) {
    throw new Error(`Cargolink respondió con error ${res.status} al consultar Servicios marítimos.`);
  }
  const data = await res.json();
  return { valores: data?.valores ?? [], total: Number(data?.total) || 0 };
}

// Descarga las operaciones más recientes hasta agotar el presupuesto de
// tiempo: la lista completa (~9,000) tarda ~10 min, más que el límite de una
// función en Vercel, así que el botón solo refresca la parte reciente y la
// carga programada en la Mac se encarga del resto.
// Con `desde` (YYYY-MM-DD) se detiene al llegar a operaciones anteriores a esa
// fecha (la lista viene de la más reciente a la más antigua) y "completo"
// significa que se cubrió todo el periodo.
export async function descargarOperacionesRecientes(
  presupuestoMs: number,
  desde?: string,
): Promise<{ registros: CargolinkBooking[]; total: number; completo: boolean }> {
  const inicio = Date.now();
  const session = await loginCargolink();
  const registros: CargolinkBooking[] = [];
  let total = 0;

  for (let pagina = 0; Date.now() - inicio < presupuestoMs; pagina++) {
    let respuesta = await consultarPaginaMaritima(session, pagina);
    // Cargolink a veces regresa una página vacía a media lista; un reintento.
    if (respuesta.valores.length === 0 && registros.length < respuesta.total) {
      await new Promise((r) => setTimeout(r, 2000));
      respuesta = await consultarPaginaMaritima(session, pagina);
    }
    total = respuesta.total || total;
    if (respuesta.valores.length === 0) break;
    if (desde) {
      // El orden no es estrictamente por fecha: se para hasta una página
      // completa anterior a `desde`, no en el primer registro viejo.
      const delPeriodo = respuesta.valores.filter((b) => String(b.fecha ?? "") >= desde);
      registros.push(...delPeriodo);
      if (delPeriodo.length === 0) {
        return { registros, total: registros.length, completo: true };
      }
    } else {
      registros.push(...respuesta.valores);
    }
  }

  return { registros, total, completo: total > 0 && registros.length >= total };
}

// Lee un booking de Servicios marítimos tal como lo carga la pantalla de
// Cargolink (el objeto completo que esa pantalla manda al guardar una etapa).
export async function leerBookingMaritimo(
  session: CargolinkSession,
  noBooking: string,
): Promise<CargolinkBooking | null> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=consultaBookingConcentrado&limit=0`;
  // Cargolink a veces regresa la lista vacía aunque el booking exista
  // (2608-4169-FCLI, 21 oct); se reintenta antes de darlo por no encontrado.
  for (let intento = 0; intento < 3; intento++) {
    if (intento > 0) await new Promise((r) => setTimeout(r, 1500 * intento));
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: session.cookie },
      body: JSON.stringify({ archivadoOperaciones: "0", no_booking: noBooking }),
    });
    if (!res.ok) {
      if (intento === 2) throw new Error(`Cargolink respondió con error ${res.status} al leer el booking.`);
      continue;
    }
    const data = await res.json().catch(() => null);
    const valores = (data?.valores ?? []) as CargolinkBooking[];
    const booking = valores.find((b) => b.no_booking === noBooking);
    if (booking) return booking;
  }
  return null;
}

// Guarda una etapa en Cargolink con el mismo web service que su pantalla.
export async function guardarEtapaEnCargolink(
  session: CargolinkSession,
  fn: string,
  status: string,
  booking: CargolinkBooking,
): Promise<Record<string, unknown>> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=${fn}&status=${encodeURIComponent(status)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: session.cookie },
    body: JSON.stringify(booking),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status}.`);
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text.slice(0, 300) };
  }
}

// Reabre (pasa a EDICION) una etapa finalizada, como Operaciones > Liberación >
// Liberar etapas en Cargolink: busca el último movimiento de esa etapa del
// booking (consultaLiberarEtapas) y lo manda a registroLiberarEtapas.
export async function liberarEtapaEnCargolink(session: CargolinkSession, noBooking: string, tabla: string): Promise<boolean> {
  const base = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api2`;
  const headers = { "Content-Type": "application/json", Cookie: session.cookie };
  const res = await fetch(`${base}&fn=consultaLiberarEtapas&limit=0`, {
    method: "POST",
    headers,
    body: JSON.stringify({ no_booking: noBooking }),
  });
  const data = await res.json().catch(() => null);
  const filas = (data?.values ?? []) as Record<string, string | null>[];
  const fila = filas.find((f) => f.tabla === tabla && f.no_booking === noBooking);
  if (!fila?.id) return false;
  const r = await fetch(`${base}&fn=registroLiberarEtapas`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      id_tabla: fila.id_tabla,
      id: fila.id,
      fecha: `${String(fila.fecha ?? "").slice(0, 10)}T06:00:00.000Z`,
      tabla: fila.tabla,
      stage_names: fila.stage_names,
      no_booking: noBooking,
      observaciones: fila.observaciones ?? "",
      movimiento: fila.movimiento,
    }),
  });
  const resp = await r.json().catch(() => null);
  return resp?.status_conexion === "OK";
}

// ---- Transbordos (etapa TRANSBORDO): filas propias, no campos del booking.
export type FilaTransbordo = {
  id_booking_transbordo?: string | number;
  fecha_arribo?: string; // arribo estimado a puerto de transbordo (obligatorio)
  punto?: string;
  fecha_arribo_real?: string;
  fecha_zarpe?: string;
  fecha_zarpe_real?: string;
  [k: string]: unknown;
};

export async function leerTransbordos(session: CargolinkSession, idBooking: number): Promise<FilaTransbordo[]> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=consultaTransbordo&booking=${idBooking}`;
  const res = await fetch(url, { headers: { Cookie: session.cookie } });
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status} al leer transbordos.`);
  const data = await res.json();
  return (data?.valores ?? []) as FilaTransbordo[];
}

// Igual que la pantalla de Cargolink: manda TODAS las filas (las existentes con
// su id_booking_transbordo se actualizan, las nuevas se crean).
export async function guardarTransbordosEnCargolink(
  session: CargolinkSession,
  idBooking: number,
  status: string,
  filas: FilaTransbordo[],
): Promise<Record<string, unknown>> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=registraTransitoTransbordo&status=${encodeURIComponent(status)}&id_booking=${idBooking}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: session.cookie },
    body: JSON.stringify(filas),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status}.`);
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text.slice(0, 300) };
  }
}

export async function eliminarTransbordoEnCargolink(session: CargolinkSession, idTransbordo: string | number) {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api2&fn=eliminarTransbordo&id=${encodeURIComponent(String(idTransbordo))}`;
  const res = await fetch(url, { method: "POST", headers: { Cookie: session.cookie } });
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status} al eliminar el transbordo.`);
}

// Catálogos de la pantalla de Seguro (consultaAseguradoras / consultaIncoterm).
export async function leerCatalogosSeguro(session: CargolinkSession): Promise<{
  aseguradoras: { valor: string; label: string }[];
  incoterms: { valor: string; label: string }[];
  bancos: { valor: string; label: string }[];
  bancosUSD: { valor: string; label: string }[];
}> {
  const get = async (fn: string) => {
    const res = await fetch(`${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=${fn}`, {
      headers: { Cookie: session.cookie },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data?.valores ?? []) as Record<string, string>[];
  };
  // Bancos propios (Aviso ATA): todos y solo los de USD.
  const [aseg, inco, bancos, bancosUSD] = await Promise.all([
    get("consultaAseguradoras"),
    get("consultaIncoterm"),
    get("consultaBanco&tipo=Propios"),
    get("consultaBanco&tipo=Propios&moneda=USD"),
  ]);
  const banco = (b: Record<string, string>) => ({ valor: String(b.id_banco), label: b.nombre_banco });
  return {
    aseguradoras: aseg.map((a) => ({ valor: String(a.id_aseguradora), label: a.nombre })),
    incoterms: inco.map((i) => ({ valor: i.tipo, label: i.tipo })),
    bancos: bancos.map(banco),
    bancosUSD: bancosUSD.map(banco),
  };
}

// Registro de origen del booking (consultaOrigen): contacto, fecha estimada de
// salida, número de control (MBL), control entre agentes (HBL), viaje.
// Filas de la tabla de carga del booking (Detalle de mercancía en Cargolink).
export async function leerCarga(session: CargolinkSession, idBooking: number): Promise<Record<string, unknown>[]> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=consultaBookingCarga&booking=${idBooking}`;
  const res = await fetch(url, { headers: { Cookie: session.cookie } });
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status} al leer la carga.`);
  const data = await res.json();
  return (data?.valores ?? []) as Record<string, unknown>[];
}

export async function leerOrigen(session: CargolinkSession, idBooking: number): Promise<Record<string, unknown>> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=consultaOrigen&booking=${idBooking}`;
  const res = await fetch(url, { headers: { Cookie: session.cookie } });
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status} al leer el origen.`);
  const data = await res.json();
  const valores = (data?.valores ?? []) as Record<string, unknown>[];
  return valores[0] ?? {};
}

// ---- Documentos del booking (expediente "BOOKING" de Cargolink). Cada tipo
// de documento configurado (MANIFIESTO, ACUSE, …) admite un archivo.
export type DocumentoCargolink = Record<string, string | null>;

export async function listarDocumentosBooking(session: CargolinkSession, idBooking: number): Promise<DocumentoCargolink[]> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=consultaDocumentos&tabla=BOOKING&id_cliente=${idBooking}`;
  const res = await fetch(url, { headers: { Cookie: session.cookie } });
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status} al leer documentos.`);
  const data = await res.json();
  return (data?.valores ?? []) as DocumentoCargolink[];
}

// Igual que la pantalla de Cargolink: primero registraDocumentos (devuelve el
// id del documento) y luego el archivo a uploadDocGeneral.php.
export async function subirDocumentoBooking(
  session: CargolinkSession,
  idBooking: number,
  idConfig: string,
  idDocExistente: string | null,
  archivo: File,
): Promise<string> {
  const urlRegistro = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=registraDocumentos&id_config=${encodeURIComponent(idConfig)}&id_cliente=${idBooking}&idDoc=${encodeURIComponent(idDocExistente ?? "")}&tabla=BOOKING`;
  const reg = await fetch(urlRegistro, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: session.cookie },
  });
  if (!reg.ok) throw new Error(`Cargolink respondió con error ${reg.status} al registrar el documento.`);
  const datosRegistro = (await reg.json().catch(() => ({}))) as { id?: string | number };
  const insertId = datosRegistro.id;
  if (!insertId) throw new Error("Cargolink no devolvió el id del documento.");

  const form = new FormData();
  form.append("file", archivo, archivo.name);
  const urlSubida = `${BASE_URL}/ws/uploadDocGeneral.php?token=${session.token}&id=${encodeURIComponent(String(insertId))}&cliente=${idBooking}&desde=BOOKING`;
  const sub = await fetch(urlSubida, { method: "POST", headers: { Cookie: session.cookie }, body: form });
  if (!sub.ok) throw new Error(`Cargolink respondió con error ${sub.status} al subir el archivo.`);
  return String(insertId);
}

// ---- Ejecutivo del booking (pantalla Operaciones › Asignar ejecutivos).
export type UsuarioCargolink = { id: string; nombre: string };

export async function listarUsuariosCargolink(session: CargolinkSession): Promise<UsuarioCargolink[]> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api&fn=consultaUsuarios`;
  const res = await fetch(url, { headers: { Cookie: session.cookie } });
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status} al leer usuarios.`);
  const data = await res.json();
  return ((data?.valores ?? []) as Record<string, string>[])
    .filter((u) => u.id_usuario && u.nombre)
    .map((u) => ({ id: String(u.id_usuario), nombre: u.nombre.trim() }));
}

// Igual que "Asignar ejecutivo" (uno por uno) en Cargolink: from=undefined es
// lo que manda su pantalla cuando no es asignación masiva.
export async function asignarEjecutivoEnCargolink(
  session: CargolinkSession,
  idBooking: number,
  idUsuario: string,
  actual: { nombre: string | null; id: string | null },
): Promise<Record<string, unknown>> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=api2&fn=asignarBookingEjecutivo&from=undefined&executiveID=${encodeURIComponent(idUsuario)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: session.cookie },
    body: JSON.stringify({
      id_booking: String(idBooking),
      ejecutivo_actual: actual.nombre,
      id_ejecutivo_actual: actual.id ?? "0",
      id_ejecutivo: idUsuario,
    }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status}.`);
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text.slice(0, 300) };
  }
}

// PDF "NOT arribo" (notificación de arribo) tal como lo genera Cargolink en
// Acciones › PDF NOT arribo: lang ESP o ING, tipo "revalidacion".
export async function descargarNotificacionArribo(
  session: CargolinkSession,
  idBooking: number,
  lang: "ESP" | "ING",
): Promise<ArrayBuffer> {
  const url = `${BASE_URL}/templates/pdfs/notificacion_arribo.php?idb=${idBooking}&lang=${lang}&tipo=revalidacion`;
  const res = await fetch(url, { headers: { Cookie: session.cookie } });
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status} al generar el PDF.`);
  const pdf = await res.arrayBuffer();
  if (new TextDecoder().decode(pdf.slice(0, 5)) !== "%PDF-") {
    throw new Error("Cargolink no regresó un PDF.");
  }
  return pdf;
}

// Cargos del booking (costos y ventas que captura Comercial), igual que la
// pantalla de cargos de Cargolink (consultaBookingCargosRefactorizada).
export async function leerCargosBooking(session: CargolinkSession, idBooking: number): Promise<Record<string, unknown>> {
  const url = `${BASE_URL}/ws/cliente_conexion.php?token=${session.token}&cat=ApiBookingCargos&fn=consultaBookingCargosRefactorizada&tipo=&booking=${idBooking}`;
  const res = await fetch(url, { headers: { Cookie: session.cookie } });
  if (!res.ok) throw new Error(`Cargolink respondió con error ${res.status} al leer los cargos.`);
  return (await res.json()) as Record<string, unknown>;
}
