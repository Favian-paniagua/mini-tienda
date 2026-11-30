import Dexie from "dexie";

/**
 * Base de datos local del navegador (IndexedDB) usando Dexie.
 * Los datos quedan guardados en la computadora donde se usa la caja, incluso sin internet.
 *
 * Tablas:
 *  - productos: { id, codigo, nombre, categoria, imagen (Blob), unidad ("u"|"kg"|"lb"), suelto {porPaquete, precio} | null,
 *                 precio, costo, stock, minimo, lotes [{ vence: "2026-12-31", cantidad }], actualizado }
 *                 (stock y lotes en unidades sueltas cuando el producto se vende suelto)
 *  - ventas:    { id, ts, dia, hora, metodo, total, costoTotal, unidades, recibido, cambio, items[] }
 *  - compras:   { id, ts, dia, proveedor, pagoCaja, total, items[{ productoId, nombre, cantidad, unidad, costo, vence }] }
 *  - bajas:     { id, ts, dia, productoId, nombre, cantidad, costo, motivo }   (productos vencidos retirados)
 *  - aperturas: { id, ts, dia, efectivoInicial, cerradaTs, cierreId }
 *  - cierres:   { id, ts, dia, aperturaId, aperturaTs, efectivoInicial, total, costo, ganancia, ventas, unidades, porMetodo,
 *                 comprasCaja, efectivoEsperado, efectivoContado, diferencia, tipoDiferencia, observacion, conteo }
 */
export const db = new Dexie("mini-tienda");

db.version(1).stores({
  productos: "++id, &codigo, nombre, categoria",
  ventas: "++id, ts, dia, metodo",
  compras: "++id, ts, dia, proveedor",
  bajas: "++id, ts, dia",
  cierres: "++id, ts, dia",
  aperturas: "++id, ts, dia",
});
