// Reporte LCL por coloader (Ramón, 16 dic 2026): mismo contenido que el PDF hecho
// a mano para Dirección, ahora con rango de fechas desde Pricing › Reportes.
import { createAdminClient } from "@/lib/supabase/admin";

export type LclRow = {
  id_booking: number;
  no_booking: string;
  fecha: string | null;
  cliente: string | null;
  ejecutivo: string | null;
  origen: string | null;
  destino: string | null;
  etd_atd: string | null;
  eta: string | null;
  ata: string | null;
  status_booking: string | null;
  carrier: string | null;
  coloader: string;
  o: string;
  pais: string;
  region: string;
  d: string;
  /** m³ de Cargolink (consultaBookingCarga); null si no hay o es atípico. */
  m3: number | null;
  /** m³ capturado mayor a M3_MAX: se muestra aparte como error de captura. */
  m3Atipico: number | null;
};

/** Un LCL de más de 70 m³ no es consolidado: se toma como error de captura. */
export const M3_MAX = 70;

const NOMBRES: Record<string, string> = {
  "CTL LOGISTICS MEXICO S.A DE C.V.": "CTL Logistics México",
  "IFS NEUTRAL MARTIME SERVICES DE MEXICO S.A. DE C.V.": "IFS Neutral Maritime Services",
  "ECU WORLDWIDE MEXICO": "ECU Worldwide México",
  "VANGUARD LOGISTICS SERVICES DE MEXICO S. DE R.L. DE C.V.": "Vanguard Logistics",
  "MEDITERRANEAN SHIPPING COMPANY": "Mediterranean Shipping Co. (MSC)",
  "MC CARGO GROUP,INC": "MC Cargo Group",
  "CMA-CGM": "CMA CGM",
  "FAST FORWARD CONSOLIDATORS S.A. DE C.V.": "Fast Forward Consolidators",
  "PACIFIC INTERNATIONAL LINES (PRIVATE) LIMITED": "PIL (Pacific International Lines)",
  "ASIA SHIPPING INTERNATIONAL TRANSPORT (SZ) LTD. (CHINA)": "Asia Shipping SZ (China)",
  "(BRASIL) ASIA SHIPPING TRANSPORTES INTERNACIONAIS LTDA": "Asia Shipping (Brasil)",
  "LATIN AIR SEA WORLWIDE": "Latin Air Sea Worldwide",
  "A.M.CARGO LOGISTIC SL": "A.M. Cargo Logistic SL",
};

const titulo = (s: string) =>
  s
    .toLowerCase()
    .replace(/(^|[\s(/-])([a-záéíóúñ])/g, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/\b(S\.?a|De|C\.?v|Llc|Ltd|Inc)\b/g, (x) => x);

export const nombreColoader = (s: string) => NOMBRES[s] ?? (s.startsWith("(") ? s : titulo(s));

const ORIGENES: [RegExp, string, string][] = [
  [/NINGBO \/ QINGDAO|NINGBO-SHANHAI/, "Varios puertos de China", "China"],
  [/SH[A-Z]?A?N?GHAI/, "Shanghái", "China"],
  [/NINGBO/, "Ningbo", "China"],
  [/YANTIAN|SHEKOU|SHENZHEN/, "Shenzhen / Yantian", "China"],
  [/GUAN?G?ZHOU|PANYU|GUANGDONG/, "Guangzhou", "China"],
  [/FOSHAN/, "Foshan", "China"],
  [/DONGGUAN/, "Dongguan", "China"],
  [/ZHONGSHAN/, "Zhongshan", "China"],
  [/JIANGMEN/, "Jiangmen", "China"],
  [/QINGDAO|QINGAD/, "Qingdao", "China"],
  [/XIAMEN/, "Xiamen", "China"],
  [/TIANJIN|XIN ?GANG/, "Tianjin", "China"],
  [/DALIAN/, "Dalian", "China"],
  [/HANGZHOU/, "Hangzhou", "China"],
  [/FUZHOU/, "Fuzhou", "China"],
  [/HONG KONG/, "Hong Kong", "China"],
  [/KE+LL?UNG/, "Keelung", "Taiwán"],
  [/KAOH?S?H?IUNG/, "Kaohsiung", "Taiwán"],
  [/TAICHUNG/, "Taichung", "Taiwán"],
  [/BUSAN/, "Busan", "Corea del Sur"],
  [/KOBE/, "Kobe", "Japón"],
  [/OSAKA/, "Osaka", "Japón"],
  [/TOKYO|YOKOHAMA/, "Tokio / Yokohama", "Japón"],
  [/HO CHI MINH|HAIPHONG/, "Vietnam", "Vietnam"],
  [/SINGAPORE|SINGAPUR/, "Singapur", "Singapur"],
  [/JAKARTA/, "Yakarta", "Indonesia"],
  [/NHAVA SHEVA|MUNDRA|CHENNAI/, "India", "India"],
  [/SANTOS|SAO PAULO|^BRASIL$|ITAJAI|PARANAGUA/, "Santos", "Brasil"],
  [/SAN ANTONIO/, "San Antonio", "Chile"],
  [/CALLAO/, "Callao", "Perú"],
  [/CARTAGENA/, "Cartagena", "Colombia"],
  [/HAMBURG/, "Hamburgo", "Alemania"],
  [/BREMERHAVEN/, "Bremerhaven", "Alemania"],
  [/MILAN/, "Milán", "Italia"],
  [/GENO/, "Génova", "Italia"],
  [/LA SPEZIA|LIVORNO/, "La Spezia / Livorno", "Italia"],
  [/BARCELONA/, "Barcelona", "España"],
  [/VALENCIA/, "Valencia", "España"],
  [/ROTTERDAM/, "Róterdam", "Países Bajos"],
  [/ANTWERP|AMBERES/, "Amberes", "Bélgica"],
  [/ESTAMBUL|AMBARLI|ISTANBUL/, "Estambul", "Turquía"],
  [/GDANSK/, "Gdansk", "Polonia"],
  [/LEIXOES/, "Leixões", "Portugal"],
  [/LE HAVRE/, "Le Havre", "Francia"],
  [/MARSEILLE/, "Marsella", "Francia"],
  [/BORDEAUX/, "Burdeos", "Francia"],
  [/LONDRES|LONDON|FELIXSTOWE|SOUTHAMPTON/, "Reino Unido", "Reino Unido"],
  [/CORK/, "Cork", "Irlanda"],
  [/BUDAPEST/, "Budapest", "Hungría"],
  [/LONG BEACH|LOS ANGELES/, "Long Beach", "Estados Unidos"],
  [/HOUSTON/, "Houston", "Estados Unidos"],
  [/MANZANILLO|VERACRUZ/, "Puerto de México (captura a revisar)", "México"],
];
const ASIA = new Set(["China", "Taiwán", "Corea del Sur", "Japón", "Vietnam", "Singapur", "Indonesia", "India"]);
const SUD = new Set(["Brasil", "Chile", "Perú", "Colombia"]);
const NOR = new Set(["Estados Unidos", "México"]);

export function origen(s: string | null): [string, string, string] {
  const t = (s ?? "").toUpperCase();
  for (const [re, ciudad, pais] of ORIGENES) {
    if (re.test(t)) {
      const region = ASIA.has(pais) ? "Asia" : SUD.has(pais) ? "Sudamérica" : NOR.has(pais) ? "Norteamérica" : "Europa";
      return [ciudad, pais, region];
    }
  }
  return [t ? titulo(t) : "Sin origen", "Otro", "Otro"];
}

export function destino(s: string | null): string {
  const t = (s ?? "").toUpperCase();
  const reglas: [RegExp, string][] = [
    [/MA?N?Z?A?N?A?I?LLO|MANZNAILLO|MAZANILLO/, "Manzanillo"],
    [/VERACRUZ/, "Veracruz"],
    [/ALTAMIRA/, "Altamira"],
    [/LAZARO|LÁZARO/, "Lázaro Cárdenas"],
    [/LONG BEACH|LOS ANGELES/, "Long Beach / Los Ángeles (EUA)"],
    [/ENSENADA/, "Ensenada"],
    [/NOGALES/, "Nogales (Son.)"],
    [/HOUSTON/, "Houston (EUA)"],
    [/PROGRESO/, "Progreso"],
  ];
  for (const [re, n] of reglas) if (re.test(t)) return n;
  return "Por revisar (capturado un puerto de origen)";
}

export async function leerLcl(desde: string, hasta: string): Promise<LclRow[]> {
  const sb = createAdminClient();
  const filas: Omit<LclRow, "coloader" | "o" | "pais" | "region" | "d" | "m3" | "m3Atipico">[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb
      .from("operaciones_maritima")
      .select("id_booking, no_booking, fecha, cliente, ejecutivo, origen, destino, etd_atd, eta, ata, status_booking, carrier:datos->>buque_carrier")
      .like("no_booking", "%LCL%")
      .gte("fecha", desde)
      .lte("fecha", `${hasta}T23:59:59`)
      .neq("status_booking", "0")
      .order("fecha", { ascending: true })
      .range(i, i + 999);
    if (error) throw new Error(error.message);
    filas.push(...((data ?? []) as typeof filas));
    if (!data || data.length < 1000) break;
  }
  const ids = Array.from(new Set(filas.map((f) => f.carrier).filter((c): c is string => !!c && c !== "0")));
  const nombres = new Map<string, string>();
  if (ids.length) {
    const { data } = await sb.from("proveedores_cargolink").select("id_proveedor, razonsocial").in("id_proveedor", ids);
    for (const p of data ?? []) nombres.set(String(p.id_proveedor), String(p.razonsocial));
  }
  const vol = new Map<number, number>();
  const idsB = filas.map((f) => Number(f.id_booking));
  for (let i = 0; i < idsB.length; i += 300) {
    const { data } = await sb.from("booking_carga_m3").select("id_booking, m3").in("id_booking", idsB.slice(i, i + 300));
    for (const v of data ?? []) vol.set(Number(v.id_booking), Number(v.m3));
  }
  return filas.map((f) => {
    const v = vol.get(Number(f.id_booking));
    const m3 = v && v > 0 && v <= M3_MAX ? v : null;
    const m3Atipico = v && v > M3_MAX ? v : null;
    const [o, pais, region] = origen(f.origen);
    const raw = f.carrier && f.carrier !== "0" ? nombres.get(f.carrier) : undefined;
    return { ...f, coloader: raw ? nombreColoader(raw) : "Sin coloader capturado", o, pais, region, d: destino(f.destino), m3, m3Atipico };
  });
}

export function sumarM3<T extends { m3: number | null }>(xs: T[], k: (x: T) => string) {
  const m = new Map<string, number>();
  for (const x of xs) m.set(k(x), (m.get(k(x)) ?? 0) + (x.m3 ?? 0));
  return m;
}

export const fmtM3 = (n: number) => n.toLocaleString("es-MX", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function contar<T>(xs: T[], k: (x: T) => string) {
  const m = new Map<string, number>();
  for (const x of xs) m.set(k(x), (m.get(k(x)) ?? 0) + 1);
  return Array.from(m.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
