"use client";

import { useEffect } from "react";

// Abre el diálogo de impresión (Guardar como PDF) al cargar y con el botón.
export function ImprimirAlCargar() {
  useEffect(() => {
    const boton = document.getElementById("imprimir");
    const imprimir = () => window.print();
    boton?.addEventListener("click", imprimir);
    const t = setTimeout(imprimir, 800);
    return () => {
      clearTimeout(t);
      boton?.removeEventListener("click", imprimir);
    };
  }, []);
  return null;
}
