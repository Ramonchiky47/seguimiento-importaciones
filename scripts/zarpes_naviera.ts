// Lee por stdin [{id_booking, naviera, respuesta}] y devuelve {id_booking: zarpe} con la misma
// regla que la app (zarpeSegunNaviera). Lo usa ~/Agentes/operaciones_maritima/cerrar_salidas.py.
import { detalleNaviera, zarpeSegunNaviera } from "../src/lib/detalleNaviera";

let txt = "";
process.stdin.on("data", (c) => (txt += c));
process.stdin.on("end", () => {
  const out: Record<string, string> = {};
  for (const t of JSON.parse(txt) as { id_booking: number; naviera: string; respuesta: unknown }[]) {
    if (out[t.id_booking]) continue;
    const z = zarpeSegunNaviera(detalleNaviera(t.naviera, t.respuesta)?.eventos ?? []);
    if (z) out[t.id_booking] = z.slice(0, 10);
  }
  process.stdout.write(JSON.stringify(out));
});
