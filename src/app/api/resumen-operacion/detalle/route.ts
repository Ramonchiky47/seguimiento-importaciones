import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMyPermissions } from "@/lib/permissions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Cronología detallada del booking, a pedido desde "Resumen de Operación" (Ramón, 17 dic 2026).
// El resumen corto lo redacta resumen_operacion.py; el detalle solo se redacta cuando alguien lo
// pide y se guarda en resumen_operacion.detalle. Si no hay correos nuevos se devuelve el guardado.
// Necesita ANTHROPIC_API_KEY en las variables de Vercel.

const MODELO = "claude-opus-5-5";
const MAX_CARACTERES = 300_000;
const MAX_POR_CORREO = 6_000;

const SISTEMA = `Eres analista de operaciones de AV2 Logistics, agente de carga en México (importación marítima FCL y LCL).
Recibes los datos del booking en Cargolink y el historial de correos del booking, en orden cronológico.
Escribe en español, en Markdown, la cronología detallada de la operación con esta forma:

**De qué se trata**
Un párrafo: tipo de embarque (FCL/LCL, contenedores), mercancía, shipper y consignatario/cliente final, ruta (origen → destino) y servicios que da AV2 (en viñetas si son varios). Luego quién participa: agente en origen y personas de AV2 con su papel (operación, aduanas, ventas) cuando se pueda deducir.

**Cómo avanzó**
Viñetas en orden cronológico, cada una empieza con la fecha en negritas (por ejemplo **12–13 oct:**). Incluye hechos concretos: reservas, naviera y buque, cotizaciones y montos, cambios de plan, retenciones (HOLD) y su motivo, carga y contenedor/sello, zarpe (ATD), ETA y sus cambios, transbordos, BL (MBL/HBL), telex, revalidación, días libres, despacho, arribo, entrega.

**Dónde está hoy**
Situación actual y pendientes concretos (quién tiene que hacer qué), según el último correo.

Reglas:
- Usa solo lo que dicen los correos o los datos del booking. No inventes fechas, montos ni nombres; si algo no está claro, dilo.
- Distingue fechas estimadas (ETD/ETA) de reales (ATD/ATA).
- Si un correo habla de otro booking o es ajeno, ignóralo.
- Cada viñeta en una o dos líneas. No pongas firmas, saludos ni avisos legales.
- No incluyas un título; empieza directo con **De qué se trata**.`;

type Correo = { fecha: string | null; de: string | null; para: string | null; asunto: string | null; texto: string | null };

export async function POST(request: Request) {
  const { idBooking } = (await request.json().catch(() => ({}))) as { idBooking?: number };
  if (!Number.isInteger(idBooking) || !idBooking) return Response.json({ ok: false, error: "Booking no válido." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ ok: false, error: "Inicia sesión." }, { status: 401 });
  const permisos = await getMyPermissions();
  if (!permisos.es_admin && !permisos.puede_operaciones) return Response.json({ ok: false, error: "Sin permiso de operaciones." }, { status: 403 });
  if (!process.env.ANTHROPIC_API_KEY) return Response.json({ ok: false, error: "Falta configurar la clave de la API de Claude." }, { status: 503 });

  const admin = createAdminClient();
  const [{ data: correos }, { data: guardado }, { data: op }] = await Promise.all([
    admin.from("correos_booking").select("fecha, de, para, asunto, texto").eq("id_booking", idBooking).order("fecha", { ascending: true }),
    admin.from("resumen_operacion").select("detalle, detalle_correos, detalle_at").eq("id_booking", idBooking).maybeSingle(),
    admin
      .from("operaciones_maritima")
      .select(
        "no_booking, type, servicio, cliente, ejecutivo, shipper, consignatario, agente_extranjero, incoterm, mercancia, origen, destino, pod, mbl, contenedores, atd_zarpe_real:etd_atd, eta_estimada:eta, ata_arribo_real:ata, revalidacion, telex_master_bl, telex_house_bl, dias_libres_demora",
      )
      .eq("id_booking", idBooking)
      .maybeSingle(),
  ]);
  const lista = (correos ?? []) as Correo[];
  if (!lista.length || !op) return Response.json({ ok: false, error: "Este booking no tiene correos guardados." }, { status: 404 });
  if (guardado?.detalle && guardado.detalle_correos === lista.length) {
    return Response.json({ ok: true, detalle: guardado.detalle, generado_at: guardado.detalle_at });
  }

  const bloques = lista.map(
    (c) =>
      `--- ${(c.fecha ?? "").slice(0, 16).replace("T", " ")} | De: ${c.de ?? ""}\nPara: ${(c.para ?? "").slice(0, 300)}\nAsunto: ${c.asunto ?? ""}\n${(c.texto ?? "").trim().slice(0, MAX_POR_CORREO)}`,
  );
  while (bloques.length > 1 && bloques.reduce((n, b) => n + b.length, 0) > MAX_CARACTERES) bloques.shift();
  const datos = Object.entries(op)
    .filter(([, v]) => v !== null && v !== "")
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");

  const client = new Anthropic();
  try {
    const m = await client.beta.messages
      .stream({
        model: MODELO,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: [{ type: "text", text: SISTEMA, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: `<booking>\n${datos}\n</booking>\n\n<correos>\n${bloques.join("\n\n")}\n</correos>` }],
      })
      .finalMessage();
    if (m.stop_reason === "refusal") return Response.json({ ok: false, error: "No se pudo redactar la cronología." }, { status: 502 });
    const detalle = m.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    const ahora = new Date().toISOString();
    if (guardado) {
      await admin.from("resumen_operacion").update({ detalle, detalle_at: ahora, detalle_correos: lista.length }).eq("id_booking", idBooking);
    } else {
      // Aún sin resumen corto: el detalle queda guardado y el resumen lo llena el siguiente ciclo.
      await admin.from("resumen_operacion").insert({
        id_booking: idBooking,
        no_booking: op.no_booking,
        resumen: "",
        correos_usados: 0,
        modelo: MODELO,
        detalle,
        detalle_at: ahora,
        detalle_correos: lista.length,
      });
    }
    return Response.json({ ok: true, detalle, generado_at: ahora });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return Response.json({ ok: false, error: "La clave de la API de Claude no es válida." }, { status: 503 });
    if (e instanceof Anthropic.RateLimitError) return Response.json({ ok: false, error: "Claude está ocupado; intenta en un minuto." }, { status: 429 });
    if (e instanceof Anthropic.APIError) return Response.json({ ok: false, error: `Error de la API de Claude (${e.status ?? "sin estatus"}).` }, { status: 502 });
    throw e;
  }
}
