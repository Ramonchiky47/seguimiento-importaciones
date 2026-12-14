"use client";

// Portal de clientes: descarga de los embarques activos en CSV (abre en Excel).
// Por ahora solo se muestra en el portal de Helvex (14 dic 2026).
import { ETIQUETA, type Embarque } from "@/lib/portalClientes";

const COLUMNAS: [string, (e: Embarque) => string | number | null][] = [
  ["Booking", (e) => e.booking],
  ["Estado", (e) => ETIQUETA[e.estado]],
  ["Origen", (e) => e.origen],
  ["Destino", (e) => e.destino],
  ["Mercancía", (e) => e.mercancia],
  ["Proveedor", (e) => e.proveedor],
  ["Incoterm", (e) => e.incoterm],
  ["Naviera", (e) => e.naviera],
  ["Buque", (e) => e.buque],
  ["MBL", (e) => e.mbl],
  ["Contenedores", (e) => e.contenedores.join(" / ")],
  ["Cantidad de contenedores", (e) => e.contenedores.length],
  ["ETD (salida estimada)", (e) => e.etd],
  ["ATD (salida real)", (e) => e.atd],
  ["ETA (llegada estimada)", (e) => e.eta],
  ["ATA (llegada real)", (e) => e.ata],
  ["Transbordos", (e) => e.transbordos.join(" / ")],
  ["Telex MBL liberado", (e) => e.telexMbl?.liberado ?? null],
  ["Días libres", (e) => e.diasLibres],
  ["Último día libre", (e) => e.ultimoDiaLibre],
  ["Días libres restantes", (e) => e.diasRestantes],
  ["Documentos", (e) => e.documentos],
  ["Último evento de la naviera", (e) => e.eventoNaviera],
  ["Comentario", (e) => e.texto],
];

function celda(v: string | number | null): string {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function ExportarEmbarquesCliente({ embarques, cliente, hoy }: { embarques: Embarque[]; cliente: string; hoy: string }) {
  const descargar = () => {
    const filas = [COLUMNAS.map(([t]) => t), ...embarques.map((e) => COLUMNAS.map(([, f]) => f(e)))];
    const csv = "﻿" + filas.map((f) => f.map(celda).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `Embarques ${cliente} ${hoy}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <button
      type="button"
      onClick={descargar}
      disabled={!embarques.length}
      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#0e6874] bg-white px-4 py-2 text-sm font-semibold text-[#0e6874] hover:bg-[#0e6874] hover:text-white disabled:opacity-50 dark:bg-[#14222a] dark:text-[#4fb3bf] dark:border-[#4fb3bf]"
    >
      Exportar a Excel
    </button>
  );
}
