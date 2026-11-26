"use server";

// Operaciones Terrestre Internacional: todo pasa por funciones ot_* de la base,
// que validan el acceso y registran cada cambio en el historial.

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { EventoTerrestre } from "./tipos";

const RUTA = "/track/terrestre-internacional";
const TEXTOS = ["booking", "ts", "cliente", "transportista", "carrier", "cantidad", "datos_unidad", "origen", "cruce", "destino", "status", "nota_update"];
const FECHAS = ["pick_up", "eta"];
const BOOLS = ["recolectado", "ci", "ci_enviada", "seguro", "seg_act", "facturacion", "finalizado"];

function limpiar(campos: Record<string, unknown>) {
  const out: Record<string, string | boolean | null> = {};
  for (const [k, v] of Object.entries(campos)) {
    if (TEXTOS.includes(k)) out[k] = String(v ?? "").slice(0, 500);
    else if (FECHAS.includes(k)) out[k] = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
    else if (BOOLS.includes(k)) out[k] = v === true;
  }
  return out;
}

export async function guardarOperacion(id: number | null, campos: Record<string, unknown>) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ot_guardar", { p_id: id, p_campos: limpiar(campos) });
  revalidatePath(RUTA);
  return error ? { error: "No se pudo guardar la operación." } : { ok: Number(data) };
}

export async function comentarOperacion(id: number, texto: string) {
  if (!texto.trim()) return { ok: true };
  const supabase = await createClient();
  const { error } = await supabase.rpc("ot_comentar", { p_id: id, p_texto: texto.slice(0, 5000) });
  return error ? { error: "No se pudo enviar el comentario." } : { ok: true };
}

export async function borrarOperacion(id: number) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ot_borrar", { p_id: id });
  revalidatePath(RUTA);
  return error ? { error: "No se pudo borrar." } : { ok: true };
}

export async function eventosOperacion(id: number): Promise<EventoTerrestre[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("ot_eventos", { p_id: id });
  return (data ?? []) as EventoTerrestre[];
}
