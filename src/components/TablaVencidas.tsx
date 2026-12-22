"use client";

import { useState } from "react";
import { abrirOperacion } from "@/components/OperacionDetalleModal";

export type FilaVencida = { id: number; booking: string; cliente: string; tarea: string; compromiso: string; dias: number };

// Vencidas de un operativo en el reporte directivo: clic en la fila abre el detalle del booking
// (la misma ventana de Track, para corregir ahí) y "vencidas más" despliega el resto.
export function TablaVencidas({ filas }: { filas: FilaVencida[] }) {
  const [todas, setTodas] = useState(false);
  const visibles = todas ? filas : filas.slice(0, 10);
  return (
    <>
      <table className="w-full text-[11px]">
        <thead className="text-left text-slate-500">
          <tr>
            <th className="py-1 pr-2">Booking</th>
            <th className="py-1 pr-2">Cliente</th>
            <th className="py-1 pr-2">Tarea</th>
            <th className="py-1 pr-2">Compromiso</th>
            <th className="py-1 text-right">Días</th>
          </tr>
        </thead>
        <tbody>
          {visibles.map((a) => (
            <tr
              key={`${a.booking}-${a.tarea}`}
              onClick={() => abrirOperacion(a.id)}
              title="Abrir el booking para corregirlo"
              className="cursor-pointer border-t border-slate-100 hover:bg-blue-50 dark:border-slate-800 dark:hover:bg-slate-800"
            >
              <td className="py-1 pr-2 font-mono font-semibold text-blue-700 underline decoration-dotted underline-offset-2 dark:text-blue-400">
                {a.booking}
              </td>
              <td className="max-w-40 truncate py-1 pr-2">{a.cliente}</td>
              <td className="py-1 pr-2">{a.tarea}</td>
              <td className="py-1 pr-2 tabular-nums">{a.compromiso}</td>
              <td className={`py-1 text-right font-bold tabular-nums ${a.dias > 15 ? "text-red-700" : "text-amber-700"}`}>{a.dias}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {filas.length > 10 && (
        <button
          type="button"
          onClick={() => setTodas((v) => !v)}
          className="text-[11px] font-medium text-blue-700 hover:underline print:hidden dark:text-blue-400"
        >
          {todas ? "Ver solo las 10 más atrasadas" : `y ${filas.length - 10} vencidas más · ver todas`}
        </button>
      )}
    </>
  );
}
