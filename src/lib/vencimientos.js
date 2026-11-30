import { claveDia } from "./formato";

/**
 * Fechas de vencimiento: cuántos días faltan y en qué grupo cae cada lote.
 * Las fechas se guardan como texto "AAAA-MM-DD".
 */
export const AVISO_DIAS = 7;     // "vence pronto"
export const MES_DIAS = 30;

export function diasPara(vence, hoy = new Date()) {
  const [a, m, d] = vence.split("-").map(Number);
  const f = new Date(a, m - 1, d);
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((f - h) / 86400000);
}

/** "vencido" | "pronto" (≤ 7 días) | "mes" (≤ 30 días) | "ok" */
export function estadoVence(vence, hoy) {
  const d = diasPara(vence, hoy);
  return d < 0 ? "vencido" : d <= AVISO_DIAS ? "pronto" : d <= MES_DIAS ? "mes" : "ok";
}

export function textoDias(vence, hoy) {
  const d = diasPara(vence, hoy);
  if (d < -1) return `Venció hace ${-d} días`;
  if (d === -1) return "Venció ayer";
  if (d === 0) return "Vence hoy";
  if (d === 1) return "Vence mañana";
  return `Vence en ${d} días`;
}

export const fechaCorta = (vence) => {
  const [a, m, d] = vence.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-BO", { day: "numeric", month: "short", year: "numeric" }).replace(".", "");
};

/** Todos los lotes de todos los productos, del que vence primero al último. */
export function lotesDe(productos) {
  const out = [];
  for (const p of productos || []) for (const l of p.lotes || []) if (l.cantidad > 0) out.push({ producto: p, ...l });
  return out.sort((a, b) => a.vence.localeCompare(b.vence));
}

/** Fecha más cercana de un producto (o null). */
export const proximoVence = (p) => (p.lotes || []).filter((l) => l.cantidad > 0).map((l) => l.vence).sort()[0] || null;

export const hoyTexto = () => claveDia(new Date());
