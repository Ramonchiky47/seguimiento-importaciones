export type OperacionTerrestre = {
  id: number;
  notion_id: string | null;
  booking: string;
  ts: string;
  cliente: string;
  transportista: string;
  carrier: string;
  cantidad: string;
  datos_unidad: string;
  origen: string;
  cruce: string;
  destino: string;
  pick_up: string | null;
  eta: string | null;
  status: string;
  recolectado: boolean;
  ci: boolean;
  ci_enviada: boolean;
  seguro: boolean;
  seg_act: boolean;
  facturacion: boolean;
  finalizado: boolean;
  nota_update: string;
  archivos: string[];
  creado_por: string;
  actualizado_por: string | null;
  actualizado_en: string;
};

export type EventoTerrestre = {
  id: number;
  operacion_id: number;
  tipo: "creacion" | "cambio" | "comentario" | "borrado";
  usuario: string;
  texto: string;
  detalle: Record<string, { antes: unknown; despues: unknown }> | null;
  creado_en: string;
};

// Columnas del tablero, en el orden del recorrido (igual que en Notion).
export const ETAPAS = [
  "SIN COMENZAR",
  "1-2 ON ROUTE - SHIPPER",
  "1-2 ON ROUTE - BROKER",
  "BROKER",
  "EN PATIOS NLD",
  "2-2 ON ROUTE BROKER",
  "2-2 ON ROUTE DELIVERY",
  "2-2 ARRIVED DELIVERY",
  "REVISAR ASAP",
  "DAÑADA",
];
export const CERRADOS = ["LISTO", "CANCELADO"];
export const ESTATUS = [...ETAPAS, ...CERRADOS];
export const TIPOS_SERVICIO = ["FTLI", "FTLE", "LTLI", "LTLE", "FTL", "LTL", "SEGURO"];

export const CHECKS: { k: keyof OperacionTerrestre; t: string }[] = [
  { k: "recolectado", t: "Recolectado" },
  { k: "ci", t: "CI" },
  { k: "ci_enviada", t: "CI enviada" },
  { k: "seguro", t: "Seguro" },
  { k: "seg_act", t: "Seg. act." },
  { k: "facturacion", t: "Facturación" },
  { k: "finalizado", t: "Finalizado" },
];

export const CAMPO_TXT: Record<string, string> = {
  booking: "Booking",
  ts: "TS",
  cliente: "Cliente",
  transportista: "Transportista",
  carrier: "Carrier",
  cantidad: "Cantidad",
  datos_unidad: "Datos de unidad",
  origen: "Origen",
  cruce: "Cruce",
  destino: "Destino",
  pick_up: "Pick up",
  eta: "ETA",
  status: "Estatus",
  recolectado: "Recolectado",
  ci: "CI",
  ci_enviada: "CI enviada",
  seguro: "Seguro",
  seg_act: "Seg. act.",
  facturacion: "Facturación",
  finalizado: "Finalizado",
  nota_update: "Update",
};

// En curso = no finalizada o con estatus distinto de LISTO / CANCELADO.
export const enCurso = (o: OperacionTerrestre) => !o.finalizado || !CERRADOS.includes(o.status);
