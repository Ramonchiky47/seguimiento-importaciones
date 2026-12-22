// Etapas de Servicios marítimos que la app puede escribir en Cargolink, tal
// como las guarda la pantalla de Cargolink (templates/b_importacion):
// misma función del web service, mismo desdeEtapa y mismos campos. Ninguna
// acción notifica al cliente: los avisos se finalizan con "Finalizar"
// (status NO) y no con "Notificar y finalizar".

export type CampoEtapa = {
  key: string; // campo del booking de Cargolink
  label: string;
  // number = entero (días); decimal = importe; select = lista (opciones fijas
  // o un catálogo de Cargolink).
  // textarea = texto largo que se captura en una ventana emergente.
  tipo: "date" | "number" | "decimal" | "text" | "select" | "textarea";
  requerido: boolean;
  // Columna de operaciones_maritima_vista (o datos.<key>) con el valor actual.
  actual: string;
  opciones?: { valor: string; label: string }[];
  catalogo?: "aseguradoras" | "incoterms" | "bancos" | "bancosUSD";
  // Cargolink cambia los acentos al guardar textos largos: no se compara
  // contra lo releído.
  sinVerificar?: boolean;
  // Texto que propone Cargolink cuando el campo está vacío.
  porDefecto?: "instrucciones_revalidacion";
  // Si no está capturado en Cargolink, el título de la etapa va en rojo.
  marcarSiFalta?: boolean;
  // Sin valor capturado, se precarga una propuesta por historial (marcada
  // como propuesta hasta guardar).
  propuesta?: "dias_libres";
  // Encabezado para agrupar campos en el formulario.
  grupo?: string;
  // "origen" = el valor vive en el registro de origen (consultaOrigen), no en
  // el booking.
  fuente?: "origen" | "carga"; // carga: se guarda en la fila de la tabla de carga
};

export type AccionEtapa = {
  status: string; // ?status= del web service
  label: string;
  // his_mov_* esperado en Cargolink después de guardar.
  resultado: "EDICION" | "FINALIZADO" | "NO_APLICA";
};

export type EtapaCargolink = {
  key: string;
  label: string;
  fn: string;
  desdeEtapa?: string;
  mov: string; // his_mov_* de la etapa
  // Segunda llamada con el mismo booking y status (Seguro: registraHistorialDocs
  // y luego registraSeguro, como la pantalla de Cargolink).
  fn2?: string;
  // Origen: se guarda con registraOrigen mandando {alta: origen, booking}.
  guardado?: "origen" | "carga";
  campos: CampoEtapa[];
  acciones: AccionEtapa[];
  // Etapa de filas (Transbordo): columnas de cada fila; se guarda con su
  // propio web service, no con los campos del booking.
  filas?: { key: string; label: string; tipo: "date" | "text"; requerido: boolean }[];
  // Nombre en Operaciones > Liberación > Liberar etapas: si la etapa está
  // finalizada y hay que cambiarla, se reabre antes de guardar. Los avisos no
  // se liberan (volverían a notificar al cliente).
  tablaLiberar?: string;
};

const GUARDAR: AccionEtapa = { status: "EDICION", label: "Guardar", resultado: "EDICION" };
const FINALIZAR: AccionEtapa = { status: "FINALIZADO", label: "Guardar y finalizar", resultado: "FINALIZADO" };
const NO_APLICA: AccionEtapa = { status: "NO_APLICA", label: "No aplica", resultado: "NO_APLICA" };
const FINALIZAR_AVISO: AccionEtapa = { status: "NO", label: "Finalizar (sin notificar)", resultado: "FINALIZADO" };
// En los avisos Cargolink no guarda NO_APLICA: "No aplica" deja la etapa
// FINALIZADO (confirmado el 2026-10-09 con 2609-4329-FCLI).
const NO_APLICA_AVISO: AccionEtapa = { status: "NO_APLICA", label: "No aplica", resultado: "FINALIZADO" };

// Mismas listas que la pantalla de Seguro de Cargolink.
const ASEGURADO_POR = ["CONTENEDOR", "MERCANCIA", "AMBOS"].map((v) => ({ valor: v, label: v }));
const MONEDAS = ["USD", "MXN", "EUR"].map((v) => ({ valor: v, label: v }));
const IDIOMAS = [
  { valor: "ESP", label: "Español" },
  { valor: "ING", label: "Inglés" },
];

// Mismo texto que propone Cargolink (AV2, empresa 1) al abrir Aviso ATA sin
// instrucciones guardadas.
export function instruccionesRevalidacionPorDefecto(lang: string, diasDemora: string | number | null | undefined): string {
  const dias = diasDemora ?? 0;
  return lang === "ING"
    ? `* BL Instruction: Original \n *Payment: Cash \n *Warranty: Deposit 1,000 usd per container \n *Days free of delays: ${dias} days.`
    : `* Instrucción BL: Original \n *Forma de pago: Contado \n *Garantía: Deposito 1,000 usd por contenedor \n *Días libres de demoras: ${dias} días.`;
}

const EMBALAJES = ["CAJAS", "PALLETS", "TARIMAS", "CRATES", "ATADOS", "BIDONES", "TOTES", "BULTOS", "OTRO"].map((v) => ({ valor: v, label: v }));

export const ETAPAS_CARGOLINK: Record<string, EtapaCargolink> = {
  // Detalle de mercancía (22 dic 2026): como la pantalla de Cargolink, registraDetalleMercancia con
  // {alta: filas de carga, booking}. No se llama registraBooking. Embalaje y total van en la fila de
  // carga (solo si hay una); en FCL el embalaje es el tipo de contenedor y no se cambia desde aquí.
  mercancia: {
    key: "mercancia",
    label: "Detalle de mercancía",
    fn: "registraDetalleMercancia",
    desdeEtapa: "DETALLEMERC",
    mov: "his_mov_mercancia",
    guardado: "carga",
    campos: [
      { key: "mercancia", label: "Mercancía", tipo: "text", requerido: true, actual: "datos.mercancia" },
      { key: "peligroso", label: "Peligroso", tipo: "select", requerido: false, actual: "datos.peligroso", opciones: [{ valor: "NO", label: "NO" }, { valor: "SI", label: "SI" }] },
      { key: "tipo_embalaje", label: "Embalaje (LCL)", tipo: "select", requerido: false, actual: "datos.tipo_embalaje", opciones: EMBALAJES, fuente: "carga" },
      { key: "totalEmbalaje", label: "Total de embalajes", tipo: "number", requerido: false, actual: "datos.totalEmbalaje", fuente: "carga" },
    ],
    acciones: [GUARDAR, FINALIZAR, NO_APLICA],
  },
  atd: {
    key: "atd",
    label: "ATD",
    fn: "registraTransitoAtd",
    mov: "his_mov_atd",
    tablaLiberar: "TRANSITO_ATD",
    campos: [{ key: "fecha_atd", label: "Fecha de zarpe", tipo: "date", requerido: true, actual: "etd_atd" }],
    acciones: [GUARDAR, FINALIZAR, NO_APLICA],
  },
  eta: {
    key: "eta",
    label: "ETA",
    fn: "registraTransitoEta",
    mov: "his_mov_eta",
    tablaLiberar: "TRANSITO_ETA",
    campos: [{ key: "buque_eta", label: "Fecha estimada de arribo", tipo: "date", requerido: true, actual: "eta" }],
    acciones: [GUARDAR, FINALIZAR, NO_APLICA],
  },
  aviso_eta: {
    key: "aviso_eta",
    label: "Aviso de arribo (Aviso ETA)",
    fn: "notificacionBookingCliente",
    desdeEtapa: "TRANSITO_AVISO",
    mov: "his_mov_alertFech",
    campos: [],
    acciones: [GUARDAR, FINALIZAR_AVISO, NO_APLICA_AVISO],
  },
  origen: {
    key: "origen",
    label: "Origen",
    fn: "registraOrigen",
    guardado: "origen",
    mov: "his_mov_origen",
    tablaLiberar: "ORIGEN",
    // registraOrigen también guarda Recepción de documentos; con este valor
    // (el mismo que pone la pantalla de Cargolink) actualiza his_mov_origen.
    desdeEtapa: "SALIDA DE MERCANCIA",
    campos: [
      { key: "contacto", label: "Fecha de contacto", tipo: "date", requerido: false, actual: "datos.contacto", fuente: "origen" },
      { key: "fecha_estimada", label: "Fecha estimada de salida", tipo: "date", requerido: false, actual: "datos.fecha_estimada", fuente: "origen" },
      { key: "no_control", label: "Número de control (MBL / reserva)", tipo: "text", requerido: false, actual: "datos.no_control", fuente: "origen" },
      { key: "no_agentes", label: "Control entre agentes (HBL)", tipo: "text", requerido: false, actual: "datos.no_agentes", fuente: "origen" },
      { key: "no_viaje", label: "Número de viaje", tipo: "text", requerido: false, actual: "datos.no_viaje", fuente: "origen" },
      { key: "buque", label: "Buque", tipo: "text", requerido: false, actual: "datos.buque" },
    ],
    // En Cargolink Origen solo tiene Guardar y Guardar y finalizar.
    acciones: [GUARDAR, FINALIZAR],
  },
  aviso_atd: {
    key: "aviso_atd",
    label: "Aviso ATD",
    fn: "notificacionBookingCliente",
    desdeEtapa: "TRANSITO_AVISO_ATD",
    mov: "his_mov_aviso_atd",
    campos: [],
    // Cargolink: "Finalizar" (NO), "Notificar y finalizar" (SI, no se usa) y No aplica.
    acciones: [FINALIZAR_AVISO, NO_APLICA],
  },
  manifiesto: {
    key: "manifiesto",
    label: "Transmisión de manifiesto",
    fn: "registraHistorialDocs",
    desdeEtapa: "MANIFIESTO",
    mov: "his_mov_manifiesto",
    campos: [
      { key: "fecha_acuse", label: "Fecha del acuse", tipo: "date", requerido: true, actual: "datos.fecha_acuse" },
      { key: "no_acuse", label: "Número del acuse", tipo: "text", requerido: true, actual: "datos.no_acuse" },
    ],
    acciones: [GUARDAR, FINALIZAR, NO_APLICA],
  },
  kpi: {
    key: "kpi",
    label: "KPIs aviso arribo",
    fn: "notificacionBookingCliente",
    desdeEtapa: "AVISO_KPI",
    mov: "his_mov_kpi",
    campos: [],
    acciones: [GUARDAR, FINALIZAR_AVISO],
  },
  demoras: {
    key: "demoras",
    label: "KPI aviso demoras",
    fn: "notificacionBookingCliente",
    desdeEtapa: "AVISO_DEMORAS",
    mov: "his_mov_demoras",
    campos: [],
    acciones: [GUARDAR, FINALIZAR_AVISO, NO_APLICA],
  },
  seguro: {
    key: "seguro",
    label: "Seguro de mercancía",
    fn: "registraHistorialDocs",
    fn2: "registraSeguro",
    desdeEtapa: "SEGURO_MERCANCIA",
    mov: "his_mov_seguro",
    tablaLiberar: "BOOKING_SEGURO",
    campos: [
      { key: "segurar_por", label: "Asegurado por", tipo: "select", requerido: false, actual: "datos.segurar_por", opciones: ASEGURADO_POR, grupo: "Renglón 1" },
      { key: "moneda", label: "Moneda", tipo: "select", requerido: false, actual: "datos.moneda", opciones: MONEDAS, grupo: "Renglón 1" },
      { key: "valor_mercancia", label: "Valor", tipo: "decimal", requerido: false, actual: "datos.valor_mercancia", grupo: "Renglón 1" },
      { key: "intercom", label: "Incoterm", tipo: "select", requerido: false, actual: "datos.intercom", catalogo: "incoterms", grupo: "Renglón 1" },
      { key: "seguro_fecha", label: "Fecha de aseguramiento", tipo: "date", requerido: false, actual: "datos.seguro_fecha", grupo: "Renglón 1" },
      { key: "id_seguradora", label: "Aseguradora", tipo: "select", requerido: false, actual: "datos.id_seguradora", catalogo: "aseguradoras", grupo: "Renglón 1" },
      { key: "segurar_por2", label: "Asegurado por", tipo: "select", requerido: false, actual: "datos.segurar_por2", opciones: ASEGURADO_POR, grupo: "Renglón 2" },
      { key: "moneda2", label: "Moneda", tipo: "select", requerido: false, actual: "datos.moneda2", opciones: MONEDAS, grupo: "Renglón 2" },
      { key: "valor_mercancia2", label: "Valor", tipo: "decimal", requerido: false, actual: "datos.valor_mercancia2", grupo: "Renglón 2" },
      { key: "seguro_fecha2", label: "Fecha de aseguramiento", tipo: "date", requerido: false, actual: "datos.seguro_fecha2", grupo: "Renglón 2" },
      { key: "id_seguradora2", label: "Aseguradora", tipo: "select", requerido: false, actual: "datos.id_seguradora2", catalogo: "aseguradoras", grupo: "Renglón 2" },
      { key: "seguro_alcance", label: "Alcance del seguro", tipo: "text", requerido: false, actual: "datos.seguro_alcance", grupo: "Póliza" },
      { key: "numero_poliza_seguro", label: "Número de póliza", tipo: "text", requerido: false, actual: "datos.numero_poliza_seguro", grupo: "Póliza" },
    ],
    acciones: [GUARDAR, FINALIZAR, NO_APLICA],
  },
  transbordo: {
    key: "transbordo",
    label: "Transbordo",
    fn: "registraTransitoTransbordo",
    mov: "his_mov_transbordo",
    campos: [],
    filas: [
      { key: "fecha_arribo", label: "Arribo estimado a puerto transbordo", tipo: "date", requerido: true },
      { key: "punto", label: "Punto", tipo: "text", requerido: false },
      { key: "fecha_arribo_real", label: "Arribo efectivo a puerto transbordo", tipo: "date", requerido: false },
      { key: "fecha_zarpe", label: "Zarpe estimado de puerto transbordo", tipo: "date", requerido: false },
      { key: "fecha_zarpe_real", label: "Zarpe efectivo de puerto transbordo", tipo: "date", requerido: false },
    ],
    acciones: [GUARDAR, FINALIZAR, NO_APLICA],
  },
  hbl: {
    key: "hbl",
    label: "House BL telex",
    fn: "registraTransitoCheck",
    desdeEtapa: "HOUSE BL TELEX",
    mov: "his_mov_hbl_telex",
    tablaLiberar: "TRANSITO_HOUSE_TELEX",
    campos: [{ key: "fecha_telex_house_bl", label: "Fecha HBL", tipo: "date", requerido: true, actual: "telex_house_bl" }],
    acciones: [GUARDAR, FINALIZAR, NO_APLICA],
  },
  mbl: {
    key: "mbl",
    label: "Master BL telex",
    fn: "registraTransitoCheck",
    desdeEtapa: "MASTER BL TELEX",
    mov: "his_mov_mbl_telex",
    tablaLiberar: "TRANSITO_MASTER_TELEX",
    campos: [{ key: "fecha_telex_master_bl", label: "Fecha MBL", tipo: "date", requerido: true, actual: "telex_master_bl" }],
    acciones: [GUARDAR, FINALIZAR, NO_APLICA],
  },
  rev: {
    key: "rev",
    label: "Revalidación",
    fn: "registraHistorialDocs",
    desdeEtapa: "REVALIDACION",
    mov: "his_mov_rev",
    tablaLiberar: "TRANSITO_REVALIDACION",
    campos: [
      // Sin pre-proforma (decisión del usuario): se manda la que ya tenga el booking.
      { key: "fecha_revalidacion", label: "Fecha de revalidación", tipo: "date", requerido: true, actual: "revalidacion" },
    ],
    acciones: [GUARDAR, FINALIZAR, NO_APLICA],
  },
  ata: {
    key: "ata",
    label: "ATA y días libres",
    fn: "registraTransitoAta",
    mov: "his_mov_ata",
    tablaLiberar: "TRANSITO_ATA",
    campos: [
      { key: "fecha_ata", label: "Fecha de arribo efectivo", tipo: "date", requerido: true, actual: "ata" },
      { key: "dias_demora", label: "Días libres de demora", tipo: "number", requerido: false, actual: "dias_libres_demora", propuesta: "dias_libres" },
    ],
    acciones: [GUARDAR, FINALIZAR],
  },
  aviso_ata: {
    key: "aviso_ata",
    label: "Aviso de ATA",
    fn: "notificacionBookingCliente",
    desdeEtapa: "AVISO_ATA",
    mov: "his_mov_alertAta",
    // Igual que la pantalla de Aviso ATA de Cargolink (transito/aviso.php).
    campos: [
      { key: "lang", label: "Idioma", tipo: "select", requerido: false, actual: "datos.lang", opciones: IDIOMAS },
      { key: "id_banco", label: "Banco", tipo: "select", requerido: false, actual: "datos.id_banco", catalogo: "bancos", marcarSiFalta: true },
      { key: "id_banco_usd", label: "Banco en USD", tipo: "select", requerido: false, actual: "datos.id_banco_usd", catalogo: "bancosUSD" },
      {
        key: "inst_revalidacion",
        label: "Instrucciones de revalidación",
        tipo: "textarea",
        requerido: false,
        actual: "datos.inst_revalidacion",
        sinVerificar: true,
        porDefecto: "instrucciones_revalidacion",
        marcarSiFalta: true,
      },
    ],
    acciones: [GUARDAR, FINALIZAR_AVISO, NO_APLICA_AVISO],
  },
  vacio: {
    key: "vacio",
    label: "Regreso de vacío",
    fn: "registraHistorialDocs",
    desdeEtapa: "ENTREGA_VACIO",
    mov: "his_mov_entrega_vacio",
    campos: [
      { key: "fecha_maniobra_entrega", label: "Fecha de regreso de vacío", tipo: "date", requerido: true, actual: "regreso_vacio" },
      // En la pantalla de Cargolink es obligatoria, pero el equipo no siempre
      // la tiene; se manda vacía si no se captura.
      { key: "fecha_solicitud_garantia", label: "Fecha en que se solicitó (garantía)", tipo: "date", requerido: false, actual: "datos.fecha_solicitud_garantia" },
    ],
    acciones: [GUARDAR, FINALIZAR, NO_APLICA],
  },
};

// Hito de Track (orden en track_hitos) → etapa de Cargolink que lo resuelve.
export const ETAPA_POR_HITO: Record<number, string> = {
  1: "atd",
  2: "eta",
  3: "aviso_eta",
  4: "hbl",
  5: "mbl",
  6: "rev",
  7: "ata",
  8: "aviso_ata",
  9: "ata",
  10: "vacio",
  11: "transbordo",
};

// ---- Instrucciones de revalidación.

// Cargolink guarda los acentos como "?" (p. ej. "D?as libres"); se reparan
// con las palabras que se usan en las instrucciones.
const PALABRAS_CON_ACENTO = [
  "Instrucción", "Instrucciones", "Crédito", "Días", "Día", "Garantía", "Depósito", "Revalidación", "Marítimo",
  "Aéreo", "Número", "Información", "Notificación", "Liberación", "Atención", "Más", "Según", "También",
  "Después", "Inglés", "Español", "Operación", "Facturación", "Cotización", "Dirección", "Teléfono",
  "Electrónico", "Válido", "Mínimo", "Máximo", "Período", "Póliza", "Código", "Condición", "Condiciones",
];

function sinAcentos(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Palabras que suelen capturarse sin acento y se corrigen completas (se
// excluyen las que también existen sin acento, como "mas" o "periodo").
const SIN_ACENTO_AMBIGUAS = new Set(["mas", "periodo", "valido"]);
const CORRECCION_SIN_ACENTO = new Map(
  PALABRAS_CON_ACENTO.filter((p) => !SIN_ACENTO_AMBIGUAS.has(sinAcentos(p).toLowerCase())).map((p) => [sinAcentos(p).toLowerCase(), p]),
);

function conMayusculas(original: string, palabra: string): string {
  if (original === original.toUpperCase()) return palabra.toUpperCase();
  return original[0] === original[0].toLowerCase() ? palabra.toLowerCase() : palabra;
}

export function repararAcentos(texto: string): string {
  // Palabras completas escritas sin acento ("Credito" → "Crédito").
  const conAcentos = texto.replace(/[A-Za-z]+/g, (w) => {
    const p = CORRECCION_SIN_ACENTO.get(w.toLowerCase());
    return p && sinAcentos(p) !== p ? conMayusculas(w, p) : w;
  });
  if (!conAcentos.includes("?")) return conAcentos;
  return conAcentos.replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]*\?[A-Za-zÁÉÍÓÚÜÑáéíóúüñ?]*/g, (token) => {
    const patron = new RegExp(`^${token.split("?").map((t) => sinAcentos(t)).join(".")}$`, "i");
    const palabra = PALABRAS_CON_ACENTO.find((p) => patron.test(sinAcentos(p)) && p.length === token.length);
    if (!palabra) return token;
    // Respeta mayúscula inicial / todo en mayúsculas del original.
    return conMayusculas(token, palabra);
  });
}

// Cada renglón "*Etiqueta: valor"; el valor es opcional. Un renglón sin ":"
// queda como texto libre (etiqueta vacía).
export type RenglonInstruccion = { etiqueta: string; valor: string };

export function separarInstrucciones(texto: string): RenglonInstruccion[] {
  return repararAcentos(texto)
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^\*\s*/, ""))
    .filter((l) => l)
    .map((l) => {
      const i = l.indexOf(":");
      return i < 0 ? { etiqueta: "", valor: l } : { etiqueta: l.slice(0, i).trim(), valor: l.slice(i + 1).trim() };
    });
}

// Mismo formato que Cargolink ("* Etiqueta: valor \n *Etiqueta: valor").
// Los renglones sin valor no se incluyen.
export function unirInstrucciones(renglones: RenglonInstruccion[]): string {
  return renglones
    .filter((r) => r.valor.trim())
    .map((r, i) => `${i === 0 ? "* " : " *"}${r.etiqueta.trim() ? `${r.etiqueta.trim()}: ` : ""}${r.valor.trim()}`)
    .join(" \n");
}
