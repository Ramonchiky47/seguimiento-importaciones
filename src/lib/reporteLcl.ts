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
  [/NINGBO \/ QINGDAO|NINGBO-SHAN/, "Varios puertos de China", "China"],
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
  [/HO ?CHI ?MINH?|HAI ?PHONG/, "Vietnam", "Vietnam"],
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
  [/ANTWER|AMBERES/, "Amberes", "Bélgica"],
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
  [/MANZANILLO|VERACRU[ZX]/, "Puerto de México (captura a revisar)", "México"],
  // Agregados con el reporte de TEU FCL (17 dic 2026).
  [/WU ?HAN/, "Wuhan", "China"],
  [/NANJING/, "Nanjing", "China"],
  [/NANSHA|HUANGPU|BAIYUN/, "Guangzhou", "China"],
  [/ZHAPU|JIAXING/, "Zhapu", "China"],
  [/LIANYUNGANG/, "Lianyungang", "China"],
  [/NANCHANG/, "Nanchang", "China"],
  [/ZHUHAI/, "Zhuhai", "China"],
  [/GAOMING|SANSHUI|SHUNDE|BEIJIAO/, "Foshan", "China"],
  [/YANTAI/, "Yantai", "China"],
  [/QINZHOU/, "Qinzhou", "China"],
  [/JIUJIANG/, "Jiujiang", "China"],
  [/NANTONG/, "Nantong", "China"],
  [/SHANTOU/, "Shantou", "China"],
  [/CHONGQING/, "Chongqing", "China"],
  [/CHANG ?SHA|YUEYANG/, "Changsha", "China"],
  [/ZHAOQING/, "Zhaoqing", "China"],
  [/ZHANJIANG/, "Zhanjiang", "China"],
  [/ANQING/, "Anqing", "China"],
  [/CHANGZHOU|SUZHOU|ZHANGJIAGANG/, "Jiangsu (Changzhou / Suzhou)", "China"],
  [/TAOYUAN/, "Taoyuan", "Taiwán"],
  [/LAEM CHABANG|LATKRABANG|BANGKOK/, "Tailandia", "Tailandia"],
  [/PORT K[EL]+ANG|PENANG|PASIR GUDANG/, "Malasia", "Malasia"],
  [/SURABAYA|BELAWAN/, "Indonesia", "Indonesia"],
  [/MANILA/, "Manila", "Filipinas"],
  [/SIHANOUKVILLE/, "Sihanoukville", "Camboya"],
  [/COLOMBO/, "Colombo", "Sri Lanka"],
  [/KARACHI|QASIM/, "Karachi", "Pakistán"],
  [/COCHIN|KOLKATA|TUTICORIN|KRISHNAPATNAM|LUDHIANA|NAVA SHEVA|^INDIA/, "India", "India"],
  [/SOHAR/, "Sohar", "Omán"],
  [/BEIRUT/, "Beirut", "Líbano"],
  [/DAMIETTA|ALEJANDR|ALEXANDRIA|PORT SAID/, "Egipto", "Egipto"],
  [/IZMIR|IZMIT|MERSIN|GEMLIK|TEKIRDAG|ALIAGA|ALANYA/, "Turquía", "Turquía"],
  [/THESSALONIKI|PIRAEUS/, "Grecia", "Grecia"],
  [/RADES/, "Radès", "Túnez"],
  [/NAPOLES|NÁPOLES|NAPLES|VENICE|BARI|CIVITAVECCHIA|VERONA|MASSA CARRARA|^ITALIA/, "Italia (otros)", "Italia"],
  [/ALGECIRAS|ALCEGIRAS|VIGO|BILBAO|ALICANTE|NOVELDA/, "España (otros)", "España"],
  [/LISBOA|^PORTUGAL/, "Lisboa", "Portugal"],
  [/BREMEN/, "Bremen", "Alemania"],
  [/AMSTERDAM|NETHERLANDS/, "Róterdam", "Países Bajos"],
  [/FOS SUR MER/, "Marsella", "Francia"],
  [/GRANGEMOUTH/, "Reino Unido", "Reino Unido"],
  [/KLAIPEDA/, "Klaipeda", "Lituania"],
  [/RIGA/, "Riga", "Letonia"],
  [/GDYNIA/, "Gdynia", "Polonia"],
  [/KOTKA|RAUMA|HELSINKI/, "Finlandia", "Finlandia"],
  [/GOTEMBURGO|GOTHENBURG/, "Gotemburgo", "Suecia"],
  [/SAINT PETERSBURG/, "San Petersburgo", "Rusia"],
  [/DURBAN|CAPE TOWN/, "Sudáfrica", "Sudáfrica"],
  [/BUENAVENTURA/, "Buenaventura", "Colombia"],
  [/VI[CT]+ORIA|RIO DE JANEIRO|RIO GRANDE|NAVEGANTES|ITAPOA|VILA DO CONDE|SALVADOR/, "Brasil (otros)", "Brasil"],
  [/BUENOS AIRES|MENDOZA/, "Buenos Aires", "Argentina"],
  [/MONTEVIDEO/, "Montevideo", "Uruguay"],
  [/VALPARAISO|ANTOFAGASTA|SANTIAGO/, "Chile (otros)", "Chile"],
  [/PAITA|LIMA/, "Perú (otros)", "Perú"],
  [/GUAYAQUIL/, "Guayaquil", "Ecuador"],
  [/RODMAN|BALBOA/, "Panamá", "Panamá"],
  [/CALDERA/, "Caldera", "Costa Rica"],
  [/OAKLAND|CHARLESTON|SAVANNAH|PHILADE/, "Estados Unidos (otros)", "Estados Unidos"],
  [/SYDNEY|BRISBANE/, "Australia", "Australia"],
  [/AUCKLAND/, "Auckland", "Nueva Zelanda"],
  [/GUAN?G?DONG?|FUJIAN|CHANGSHU|BIN ZHOU|SHANDONG|NASHAN/, "China (otros)", "China"],
  [/NAGOYA/, "Nagoya", "Japón"],
  [/BANGALORE/, "India", "India"],
  [/CHITTAGONG|CHATTOGRAM/, "Chittagong", "Bangladés"],
  [/ABU DHABI|JEBEL ALI|DUBAI/, "Emiratos Árabes", "Emiratos Árabes Unidos"],
  [/ASHDOD|HAIFA/, "Israel", "Israel"],
  [/TUNEZ/, "Radès", "Túnez"],
  [/CANOAS/, "Brasil (otros)", "Brasil"],
  [/OPORTO/, "Leixões", "Portugal"],
  [/EVERGLADES|MIAMI/, "Estados Unidos (otros)", "Estados Unidos"],
  [/PONTE MOTTA/, "Italia (otros)", "Italia"],
];

// Nombres bien escritos para reconocer capturas con una o dos letras cambiadas (Shangai, Quingdao, Nigbo…).
const PARECIDOS: [string, number][] = [
  ["SHANGHAI", 1], ["NINGBO", 2], ["QINGDAO", 9], ["SHENZHEN", 3], ["YANTIAN", 3], ["SHEKOU", 3], ["XIAMEN", 10], ["TIANJIN", 11], ["XINGANG", 11],
  ["GUANGZHOU", 4], ["WUHAN", -1], ["KAOHSIUNG", 17], ["KEELUNG", 16], ["BUSAN", 19], ["ROTTERDAM", 36], ["CARTAGENA", 30], ["ALGECIRAS", -2], ["VALENCIA", 35],
];

function distancia(a: string, b: string): number {
  // Damerau–Levenshtein (con transposición de letras vecinas).
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

/** Corrige la palabra mal escrita más parecida a un puerto conocido (≤1 letra en nombres cortos, ≤2 en largos). */
function corregir(t: string): string {
  return t.replace(/[A-Z]{5,}/g, (w) => {
    let mejor = w;
    let dm = Infinity;
    for (const [n] of PARECIDOS) {
      const dd = distancia(w, n);
      const tope = n.length >= 7 ? 2 : 1;
      if (dd <= tope && dd < dm) {
        mejor = n;
        dm = dd;
      }
    }
    return mejor;
  });
}
const ASIA = new Set(["China", "Taiwán", "Corea del Sur", "Japón", "Vietnam", "Singapur", "Indonesia", "India", "Tailandia", "Malasia", "Filipinas", "Camboya", "Sri Lanka", "Pakistán", "Bangladés"]);
const SUD = new Set(["Brasil", "Chile", "Perú", "Colombia", "Argentina", "Uruguay", "Ecuador"]);
const NOR = new Set(["Estados Unidos", "México"]);
const CENTRO = new Set(["Panamá", "Costa Rica"]);
const MEDIO = new Set(["Omán", "Líbano", "Egipto", "Israel", "Emiratos Árabes Unidos", "Túnez", "Sudáfrica"]);
const OCEANIA = new Set(["Australia", "Nueva Zelanda"]);

export function origen(s: string | null): [string, string, string] {
  const t = corregir((s ?? "").toUpperCase());
  for (const [re, ciudad, pais] of ORIGENES) {
    if (re.test(t)) {
      const region = ASIA.has(pais)
        ? "Asia"
        : SUD.has(pais)
          ? "Sudamérica"
          : NOR.has(pais)
            ? "Norteamérica"
            : CENTRO.has(pais)
              ? "Centroamérica"
              : MEDIO.has(pais)
                ? "Medio Oriente y África"
                : OCEANIA.has(pais)
                  ? "Oceanía"
                  : "Europa";
      return [ciudad, pais, region];
    }
  }
  // Sin regla: no se agrupa en "Otro" (Ramón, 17 dic 2026); se muestra el puerto para identificarlo.
  if (!t.trim()) return ["Sin origen capturado", "Sin origen capturado", "Sin origen capturado"];
  const p = titulo(t.replace(/[\s,-]+$/, ""));
  return [p, `Por identificar (${p})`, "Por identificar"];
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
