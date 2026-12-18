import { exigirAccesoCompleto } from "@/lib/accesoTrack";
import { createClient } from "@/lib/supabase/server";
import { OperacionesTerrestre } from "./OperacionesTerrestre";
import type { OperacionTerrestre } from "./tipos";

export const dynamic = "force-dynamic";

// Operaciones Terrestre Internacional: réplica del tablero de Notion
// "5 - TERRESTRE INTERNACIONAL", con tablero por estatus, tabla, edición e historial.
export default async function TerrestreInternacionalPage() {
  await exigirAccesoCompleto();
  const supabase = await createClient();
  // La API entrega máximo 1,000 filas por consulta: se pide de mil en mil.
  const data: OperacionTerrestre[] = [];
  let error: unknown = null;
  for (let desde = 0; ; desde += 1000) {
    const r = await supabase.rpc("ot_lista").range(desde, desde + 999);
    if (r.error) {
      error = r.error;
      break;
    }
    data.push(...((r.data ?? []) as OperacionTerrestre[]));
    if ((r.data ?? []).length < 1000) break;
  }
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  return (
    <main className="mx-auto max-w-7xl px-6 py-6">
      {error ? (
        <p className="text-sm text-red-700">No se pudieron cargar las operaciones terrestres.</p>
      ) : (
        <OperacionesTerrestre operaciones={data} hoy={hoy} />
      )}
    </main>
  );
}
