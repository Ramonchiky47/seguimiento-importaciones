// Reporte de TEU de importación FCL (Ramón, 17 dic 2026), en Pricing › Reportes. Sale directo de
// Cargolink (operaciones_maritima): cada contenedor de tipo_embalaje cuenta 1 TEU si es de 20' y 2 TEU
// si es de 40', en cualquier modalidad (estándar, HC, FR, OT). Reemplaza a las gráficas de embarques
// que salían de seguimiento_importaciones.
import { createAdminClient } from "@/lib/supabase/admin";
import { origen } from "@/lib/reporteLcl";

export type BaseFecha = "alta" | "atd" | "ata";
export const BASES: { valor: BaseFecha; label: string }[] = [
  { valor: "alta", label: "Alta del booking" },
  { valor: "atd", label: "Zarpe (ATD)" },
  { valor: "ata", label: "Arribo (ATA)" },
];
const COLUMNA: Record<BaseFecha, string> = { alta: "fecha", atd: "etd_atd", ata: "ata" };

/** Un contenedor de un booking FCLI. */
export type ContenedorTeu = {
  no_booking: string;
  fecha: string; // fecha según la base elegida (yyyy-mm-dd)
  naviera: string;
  agente: string;
  origen: string;
  pais: string;
  destino: string;
  tam: "20" | "40";
  modalidad: string; // Estándar, HC, FR, OT
  teu: 1 | 2;
};

const NAVIERAS: [RegExp, string][] = [
  [/MEDITERRANEAN/, "MSC"],
  [/COSCO/, "COSCO"],
  [/MAERSK|HAMBURG|SEALAND/, "Maersk"],
  [/CMA/, "CMA CGM"],
  [/EVERGREEN/, "Evergreen"],
  [/ORIENT OVERSEAS/, "OOCL"],
  [/\bZIM\b/, "ZIM"],
  [/WAN HAI/, "Wan Hai"],
  [/PACIFIC INTERNATIONAL/, "PIL"],
  [/HAPAG/, "Hapag-Lloyd"],
  [/YANG MING/, "Yang Ming"],
  [/NAVEGACION DEL PACIFICO/, "Agencia Marítima Nav. del Pacífico"],
  [/OCEAN NETWORK/, "ONE"],
  [/NORTON LILLY/, "Norton Lilly"],
  [/ALTAMARITIMA/, "Altamarítima"],
  [/HMM|HYUNDAI/, "HMM"],
  [/TS LINES/, "TS Lines"],
  [/EMIRATES/, "Emirates"],
];

const titulo = (s: string) => s.toLowerCase().replace(/(^|[\s(/.-])([a-záéíóúñ])/g, (_, a: string, b: string) => a + b.toUpperCase());

export function nombreNaviera(razon: string | undefined): string {
  const r = (razon ?? "").toUpperCase();
  if (!r) return "Sin naviera";
  for (const [re, n] of NAVIERAS) if (re.test(r)) return n;
  return titulo(r).slice(0, 40);
}

const DESTINOS: [RegExp, string][] = [
  [/MA?N?Z?A?N?A?I?LLL?O|MANZNAILLO|MAZANILLO/, "Manzanillo"],
  [/L[AÁ]ZARO/, "Lázaro Cárdenas"],
  [/ALTAMIRA/, "Altamira"],
  [/VERACRUZ/, "Veracruz"],
  [/ENSENADA/, "Ensenada"],
  [/GUAYMAS/, "Guaymas"],
  [/MAZATL/, "Mazatlán"],
  [/PROGRESO/, "Progreso"],
  [/TAMPICO/, "Tampico"],
];
export function destinoTeu(s: string | null): string {
  const t = (s ?? "").toUpperCase();
  if (!t.trim()) return "Sin destino";
  for (const [re, n] of DESTINOS) if (re.test(t)) return n;
  return titulo(t.replace(/\s*-\s*M[EÉ]XICO$/, "")).slice(0, 40);
}

const MODALIDAD: Record<string, string> = { "": "Estándar", HC: "HC", HQ: "HC", FR: "FR", OT: "OT", RF: "RF", NOR: "NOR" };

type Fila = {
  no_booking: string;
  fecha: string | null;
  etd_atd: string | null;
  ata: string | null;
  origen: string | null;
  destino: string | null;
  agente_extranjero: string | null;
  carrier: string | null;
  tipos: string | null;
};

/** Contenedores FCLI (vigentes y finalizados) con fecha base entre desde y hasta. */
export async function leerTeu(desde: string, hasta: string, base: BaseFecha): Promise<ContenedorTeu[]> {
  const sb = createAdminClient();
  const col = COLUMNA[base];
  const filas: Fila[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb
      .from("operaciones_maritima")
      .select("no_booking, fecha, etd_atd, ata, origen, destino, agente_extranjero, carrier:datos->>buque_carrier, tipos:datos->>tipo_embalaje")
      .like("no_booking", "%FCLI")
      .neq("status_booking", "0")
      .gte(col, desde)
      .lte(col, `${hasta}T23:59:59`)
      .order(col, { ascending: true })
      .range(i, i + 999);
    if (error) throw new Error(error.message);
    filas.push(...((data ?? []) as Fila[]));
    if (!data || data.length < 1000) break;
  }
  const ids = Array.from(new Set(filas.map((f) => f.carrier).filter((c): c is string => !!c && c !== "0")));
  const razones = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 300) {
    const { data } = await sb.from("proveedores_cargolink").select("id_proveedor, razonsocial").in("id_proveedor", ids.slice(i, i + 300));
    for (const p of data ?? []) razones.set(String(p.id_proveedor), String(p.razonsocial));
  }
  const out: ContenedorTeu[] = [];
  for (const f of filas) {
    const fecha = String((base === "alta" ? f.fecha : base === "atd" ? f.etd_atd : f.ata) ?? "").slice(0, 10);
    const [o, pais] = origen(f.origen);
    const naviera = nombreNaviera(f.carrier ? razones.get(f.carrier) : undefined);
    const agente = (f.agente_extranjero ?? "").trim() ? titulo(f.agente_extranjero!.trim()).slice(0, 40) : "Sin agente";
    const d = destinoTeu(f.destino);
    for (const tok of (f.tipos ?? "").split(",").map((x) => x.trim()).filter(Boolean)) {
      const tam = tok.slice(0, 2);
      if (tam !== "20" && tam !== "40") continue;
      const mod = tok.slice(2).trim().toUpperCase();
      out.push({
        no_booking: f.no_booking,
        fecha,
        naviera,
        agente,
        origen: o,
        pais,
        destino: d,
        tam,
        modalidad: MODALIDAD[mod] ?? mod,
        teu: tam === "20" ? 1 : 2,
      });
    }
  }
  return out;
}

export type Grupo = { clave: string; teu: number; contenedores: number; c20: number; c40: number; bookings: number };

export function agrupar(xs: ContenedorTeu[], k: (x: ContenedorTeu) => string): Grupo[] {
  const m = new Map<string, Grupo & { _b: Set<string> }>();
  for (const x of xs) {
    const c = k(x);
    const g = m.get(c) ?? { clave: c, teu: 0, contenedores: 0, c20: 0, c40: 0, bookings: 0, _b: new Set<string>() };
    g.teu += x.teu;
    g.contenedores += 1;
    if (x.tam === "20") g.c20 += 1;
    else g.c40 += 1;
    g._b.add(x.no_booking);
    m.set(c, g);
  }
  return Array.from(m.values())
    .map(({ _b, ...g }) => ({ ...g, bookings: _b.size }))
    .sort((a, b) => b.teu - a.teu || a.clave.localeCompare(b.clave));
}

export const totalTeu = (xs: ContenedorTeu[]) => xs.reduce((s, x) => s + x.teu, 0);
