/**
 * Formas de venta de cada producto.
 *  - unidad "u":  se vende por pieza (gaseosas, galletas…).
 *  - unidad "kg" / "lb": se vende por peso (arroz por kilo, coca por libra). Cantidades con decimales.
 *  - suelto { porPaquete, precio }: además de la cajetilla, se vende por unidad (cigarros sueltos).
 *    En estos productos el stock se guarda en unidades sueltas (una cajetilla de 20 = 20).
 */

export const UNIDADES = {
  u: { nombre: "Por unidad", corto: "u", paso: 1 },
  kg: { nombre: "Por kilo", corto: "kg", paso: 0.5 },
  lb: { nombre: "Por libra", corto: "lb", paso: 0.25 },
};

export const unidadDe = (p) => (p && UNIDADES[p.unidad] ? p.unidad : "u");
export const esPorPeso = (p) => unidadDe(p) !== "u";
export const tieneSuelto = (p) => !!(p?.suelto && p.suelto.porPaquete > 1 && p.suelto.precio > 0);

const r3 = (n) => Math.round((Number(n) || 0) * 1000) / 1000;
const dec = (n) => r3(n).toLocaleString("es-BO", { maximumFractionDigits: 3 });

/** Fracciones conocidas para mostrar "½ kg" en vez de "0,5 kg". */
const FRACCIONES = { 0.25: "¼", 0.5: "½", 0.75: "¾" };

/** Cantidad legible con su unidad: "½ kg", "1,5 kg", "3 sueltos", "2". */
export function textoCantidad(item) {
  const c = r3(item.cantidad);
  if (item.presentacion === "suelto") return `${dec(c)} ${c === 1 ? "suelto" : "sueltos"}`;
  const u = UNIDADES[item.unidad] && item.unidad !== "u" ? item.unidad : null;
  if (!u) return dec(c);
  return `${FRACCIONES[c] || dec(c)} ${u}`;
}

/** Cuántos "artículos" suma una línea del carrito: por peso cuenta como 1. */
export const articulosDe = (item) => (UNIDADES[item.unidad] && item.unidad !== "u" ? 1 : Math.round(item.cantidad));

/** Stock en la presentación principal (cajetillas, kilos o unidades), para compararlo con el mínimo. */
export const stockPrincipal = (p) => (tieneSuelto(p) ? (p.stock || 0) / p.suelto.porPaquete : (p.stock || 0));

export const stockBajo = (p) => stockPrincipal(p) <= (p.minimo || 0);

/** Stock legible: "4 cajetillas + 6 sueltos", "12,5 kg", "8 u". */
export function textoStock(p) {
  const s = r3(p.stock || 0);
  if (tieneSuelto(p)) {
    const n = p.suelto.porPaquete;
    const paq = Math.floor(Math.max(0, s) / n), sueltos = r3(s - paq * n);
    if (s <= 0) return "0 cajetillas";
    const partes = [];
    if (paq) partes.push(`${paq} ${paq === 1 ? "cajetilla" : "cajetillas"}`);
    if (sueltos) partes.push(`${dec(sueltos)} ${sueltos === 1 ? "suelto" : "sueltos"}`);
    return partes.join(" + ");
  }
  return `${dec(s)} ${UNIDADES[unidadDe(p)].corto}`;
}

/** Texto corto del precio: "Bs 9,00 / kg". */
export const sufijoPrecio = (p) => (esPorPeso(p) ? ` / ${unidadDe(p)}` : "");

/** Factor de cada presentación respecto al stock guardado. */
export const factorDe = (p, presentacion) => (tieneSuelto(p) && presentacion !== "suelto" ? p.suelto.porPaquete : 1);

/** Lo que se puede vender de un producto: la presentación principal y, si corresponde, el suelto. */
export function vendibles(productos) {
  const out = [];
  for (const p of productos) {
    out.push({ ...p, clave: `${p.id}`, presentacion: "principal", producto: p });
    if (tieneSuelto(p)) {
      out.push({
        ...p, clave: `${p.id}:s`, presentacion: "suelto", producto: p,
        codigo: `${p.codigo}-S`, nombre: `${p.nombre} (suelto)`,
        precio: p.suelto.precio, costo: r3((p.costo || 0) / p.suelto.porPaquete),
      });
    }
  }
  return out;
}
