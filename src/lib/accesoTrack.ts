import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getMyPermissions } from "@/lib/permissions";

// Ramón (18 dic 2026): todas las pestañas de Track solo para su cuenta y los administradores.
// El resto ve Mi día, Bitácora, Aplicaciones por etapa, Asignar ejecutivos, Avances de descarga y Reportes.
const CUENTAS_COMPLETAS = ["ramonf.villanueva@gmail.com"];

export const accesoCompletoTrack = cache(async (): Promise<boolean> => {
  const permisos = await getMyPermissions();
  if (permisos.es_admin) return true;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return CUENTAS_COMPLETAS.includes((data.user?.email ?? "").toLowerCase());
});

// Ramón (18 dic 2026): el reporte directivo de operaciones también lo ven Adriana Ávila, Jair Pineda y (28 dic) Regina Villebardet.
const CUENTAS_REPORTE_DIRECTIVO = [
  "adriana.avila@av2logistics.com",
  "jair.pineda@av2logistics.com",
  "regina.villebardet@av2logistics.com",
];

export const accesoReporteDirectivo = cache(async (): Promise<boolean> => {
  if (await accesoCompletoTrack()) return true;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return CUENTAS_REPORTE_DIRECTIVO.includes((data.user?.email ?? "").toLowerCase());
});

/** Para las pantallas de Track que solo ven Ramón y los administradores. */
export async function exigirAccesoCompleto() {
  if (!(await accesoCompletoTrack())) redirect("/track/mi-dia");
}
