import { claveDia, inicioDelDia, sumarDias, dosDigitos, r2 } from "./formato";

export const RANGOS = [
  { id: "hoy", nombre: "Hoy" },
  { id: "semana", nombre: "Semana" },
  { id: "mes", nombre: "Mes" },
  { id: "anio", nombre: "Año" },
  { id: "rango", nombre: "Rango de fechas" },
];

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const lunesDe = (d) => sumarDias(inicioDelDia(d), -((d.getDay() + 6) % 7));   // getDay: 0 = domingo
const deClave = (k) => { const [a, m, d] = k.split("-").map(Number); return new Date(a, m - 1, d); };
/** En un rango personalizado, más de 62 días se agrupa por mes. */
const MAX_DIAS_POR_DIA = 62;

/**
 * Devuelve el periodo elegido y el anterior para comparar.
 * inicio/fin: lo que se muestra (la semana de lunes a domingo, el mes, el año o el rango elegido).
 * La comparación usa el mismo tramo del periodo anterior, para que sea justa.
 * desde/hasta ("AAAA-MM-DD", ambos incluidos) solo se usan en el rango personalizado.
 */
export function periodo(rango, { desde, hasta } = {}, ahora = new Date()) {
  const hoy = inicioDelDia(ahora);
  const manana = sumarDias(hoy, 1);
  switch (rango) {
    case "hoy": return { inicio: hoy, fin: manana, inicioPrev: sumarDias(hoy, -1), finPrev: hoy, etiquetaPrev: "ayer" };
    case "semana": {
      const inicio = lunesDe(ahora);
      const transcurridos = Math.round((manana - inicio) / 864e5);
      return { inicio, fin: sumarDias(inicio, 7), inicioPrev: sumarDias(inicio, -7), finPrev: sumarDias(inicio, -7 + transcurridos),
        etiquetaPrev: "mismos días de la semana pasada" };
    }
    case "anio": {
      const inicio = new Date(ahora.getFullYear(), 0, 1);
      const inicioPrev = new Date(ahora.getFullYear() - 1, 0, 1);
      const finPrev = new Date(ahora.getFullYear() - 1, ahora.getMonth(), ahora.getDate() + 1);
      return { inicio, fin: new Date(ahora.getFullYear() + 1, 0, 1), inicioPrev, finPrev, etiquetaPrev: "mismo periodo del año pasado" };
    }
    case "rango": {
      let a = desde ? deClave(desde) : new Date(ahora.getFullYear(), ahora.getMonth(), 1);
      let b = hasta ? deClave(hasta) : hoy;
      if (a > b) [a, b] = [b, a];
      const fin = sumarDias(b, 1);
      const dias = Math.round((fin - a) / 864e5);
      return { inicio: a, fin, dias, inicioPrev: sumarDias(a, -dias), finPrev: a,
        etiquetaPrev: dias === 1 ? "el día anterior" : `los ${dias} días anteriores` };
    }
    default: {
      const inicio = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
      const inicioPrev = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
      const diasMesPrev = new Date(ahora.getFullYear(), ahora.getMonth(), 0).getDate();
      const finPrev = sumarDias(inicioPrev, Math.min(ahora.getDate(), diasMesPrev));
      return { inicio, fin: new Date(ahora.getFullYear(), ahora.getMonth() + 1, 1), inicioPrev, finPrev, etiquetaPrev: "mismo periodo del mes pasado" };
    }
  }
}

/** Cómo se agrupa el gráfico y las tablas: "hora", "dia" o "mes". */
export function agrupacion(rango, p) {
  if (rango === "hoy" || (rango === "rango" && p.dias === 1)) return "hora";
  if (rango === "anio" || (rango === "rango" && p.dias > MAX_DIAS_POR_DIA)) return "mes";
  return "dia";
}

/** Nombre del periodo para títulos y PDF: "Semana del 30 nov al 6 dic de 2026", "Diciembre de 2026", "Del 1 al 15 de nov de 2026"… */
export function nombrePeriodo(rango, p) {
  const f = (d, o) => d.toLocaleDateString("es-BO", o).replace(/\./g, "");
  const may = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const ultimo = sumarDias(p.fin, -1);
  if (rango === "hoy" || (rango === "rango" && p.dias === 1)) return may(f(p.inicio, { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
  if (rango === "semana") return `Semana del ${f(p.inicio, { day: "numeric", month: "short" })} al ${f(ultimo, { day: "numeric", month: "short", year: "numeric" })}`;
  if (rango === "anio") return `Año ${p.inicio.getFullYear()}`;
  if (rango === "rango") {
    const mismoAnio = p.inicio.getFullYear() === ultimo.getFullYear();
    return `Del ${f(p.inicio, mismoAnio ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" })} al ${f(ultimo, { day: "numeric", month: "short", year: "numeric" })}`;
  }
  return may(f(p.inicio, { month: "long", year: "numeric" }));
}

/** Parte del nombre del archivo PDF según el periodo. */
export function archivoPeriodo(rango, p) {
  const k = (d) => claveDia(d);
  return {
    hoy: `dia-${k(p.inicio)}`, semana: `semana-${k(p.inicio)}`, mes: `mes-${k(p.inicio).slice(0, 7)}`,
    anio: `anio-${p.inicio.getFullYear()}`, rango: `${k(p.inicio)}-al-${k(sumarDias(p.fin, -1))}`,
  }[rango];
}

export const entre = (ventas, a, b) => ventas.filter((v) => v.ts >= a.getTime() && v.ts < b.getTime());

export function resumen(ventas) {
  const total = ventas.reduce((a, v) => a + (v.total || 0), 0);
  const costo = ventas.reduce((a, v) => a + (v.costoTotal || 0), 0);
  return {
    total, costo,
    ganancia: total - costo,
    tieneCosto: ventas.some((v) => (v.costoTotal || 0) > 0),
    n: ventas.length,
    ticket: ventas.length ? total / ventas.length : 0,
    unidades: ventas.reduce((a, v) => a + (v.unidades || 0), 0),
  };
}

/** Serie para el gráfico y el PDF: por hora (un día), por día o por mes (año o rangos largos). */
export function serie(rango, ventas, p) {
  const punto = (etiqueta, detalle, vs) => ({ etiqueta, detalle, n: vs.length, total: r2(vs.reduce((a, v) => a + (v.total || 0), 0)) });
  const modo = agrupacion(rango, p);
  if (modo === "hora") {
    const horas = ventas.map((v) => v.hora);
    const h0 = Math.min(7, ...horas), h1 = Math.max(21, ...horas);
    const out = [];
    for (let h = h0; h <= h1; h++) out.push(punto(dosDigitos(h) + "h", `${dosDigitos(h)}:00 – ${dosDigitos(h)}:59`, ventas.filter((v) => v.hora === h)));
    return out;
  }
  if (modo === "mes") {
    const out = [];
    for (let d = new Date(p.inicio.getFullYear(), p.inicio.getMonth(), 1); d < p.fin; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      const a = Math.max(d.getTime(), p.inicio.getTime()), b = Math.min(new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(), p.fin.getTime());
      const largo = d.toLocaleDateString("es-BO", { month: "long" });
      const varios = p.inicio.getFullYear() !== sumarDias(p.fin, -1).getFullYear();
      out.push(punto(MESES[d.getMonth()] + (varios ? " " + String(d.getFullYear()).slice(2) : ""), largo.charAt(0).toUpperCase() + largo.slice(1) + " " + d.getFullYear(),
        ventas.filter((v) => v.ts >= a && v.ts < b)));
    }
    return out;
  }
  const out = [];
  for (let d = new Date(p.inicio); d < p.fin; d = sumarDias(d, 1)) {
    const k = claveDia(d);
    const etiqueta = rango === "semana"
      ? d.toLocaleDateString("es-BO", { weekday: "short", day: "numeric" }).replace(".", "")
      : d.toLocaleDateString("es-BO", { day: "numeric", month: "short" }).replace(".", "");
    out.push(punto(etiqueta, d.toLocaleDateString("es-BO", { weekday: "long", day: "numeric", month: "long" }), ventas.filter((v) => v.dia === k)));
  }
  return out;
}

export function masVendidos(ventas, limite = 8) {
  const m = new Map();
  for (const v of ventas) for (const i of v.items || []) {
    const k = `${i.productoId ?? i.codigo}:${i.presentacion || ""}`;
    const a = m.get(k) || { nombre: i.nombre, unidad: i.unidad, presentacion: i.presentacion, cantidad: 0, total: 0 };
    a.cantidad += i.cantidad || 0;
    a.total += (i.precio || 0) * (i.cantidad || 0);
    m.set(k, a);
  }
  return [...m.values()].sort((a, b) => b.total - a.total).slice(0, limite);
}

export const METODOS = {
  efectivo: { nombre: "Efectivo", color: "var(--s1)" },
  qr: { nombre: "QR", color: "var(--s2)" },
  tarjeta: { nombre: "Tarjeta", color: "var(--s3)" },
};

export function porMetodo(ventas) {
  return Object.entries(METODOS).map(([id, m]) => {
    const vs = ventas.filter((v) => v.metodo === id);
    return { id, ...m, total: vs.reduce((a, v) => a + v.total, 0), n: vs.length };
  });
}
