import { createClient } from "@/lib/supabase/server";
import { OperacionesTerrestre } from "./OperacionesTerrestre";
import type { OperacionTerrestre } from "./tipos";

export const dynamic = "force-dynamic";

// Operaciones Terrestre Internacional: réplica del tablero de Notion
// "5 - TERRESTRE INTERNACIONAL", con tablero por estatus, tabla, edición e historial.
export default async function TerrestreInternacionalPage() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ot_lista");
  const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  return (
    <main className="mx-auto max-w-7xl px-6 py-6">
      {error ? (
        <p className="text-sm text-red-700">No se pudieron cargar las operaciones terrestres.</p>
      ) : (
        <OperacionesTerrestre operaciones={(data ?? []) as OperacionTerrestre[]} hoy={hoy} />
      )}
    </main>
  );
}
