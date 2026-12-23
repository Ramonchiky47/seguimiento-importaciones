import { fechaCorta } from "@/lib/track";

// Columna ATA de las listas de Track. Si la naviera dice que el buque sigue en camino, la fecha
// que trae Cargolink es la ETA que copió: no se muestra como llegada (Ramón, 23 dic 2026).
export function FechaAta({ ata, enCamino }: { ata: string | null; enCamino: boolean | null | undefined }) {
  if (!enCamino) return <>{fechaCorta(ata)}</>;
  return (
    <span
      title={`Cargolink tiene ATA ${fechaCorta(ata)}, pero la naviera dice que el buque sigue en camino.`}
      className="text-xs font-semibold text-amber-700 dark:text-amber-400"
    >
      Sin confirmar
    </span>
  );
}
