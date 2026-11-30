import { db } from "./database";
import { r2, claveDia } from "../lib/formato";
import { categoriaDe } from "../lib/categorias";
import { UNIDADES, tieneSuelto, factorDe } from "../lib/unidades";

/**
 * Todas las operaciones de datos pasan por aquí.
 * Si más adelante quieres guardar en la nube (Supabase, Firebase, tu propio backend),
 * solo tienes que reemplazar las funciones de este archivo.
 */

const r3 = (n) => Math.round((Number(n) || 0) * 1000) / 1000;

/* ---------- Lotes (fechas de vencimiento) ---------- */

const ordenar = (lotes) => [...(lotes || [])].filter((l) => l.cantidad > 0).sort((a, b) => a.vence.localeCompare(b.vence));

/** Saca una cantidad de los lotes, primero los que vencen antes. Devuelve los lotes que quedan y de cuáles salió. */
export function consumirLotes(lotes, cantidad) {
  let falta = r3(cantidad);
  const quedan = [], usados = [];
  for (const l of ordenar(lotes)) {
    if (falta > 0) {
      const toma = Math.min(l.cantidad, falta);
      falta = r3(falta - toma);
      usados.push({ vence: l.vence, cantidad: r3(toma) });
      if (l.cantidad - toma > 0) quedan.push({ vence: l.vence, cantidad: r3(l.cantidad - toma) });
    } else quedan.push(l);
  }
  return { lotes: quedan, usados };
}

/** Suma cantidades a los lotes (juntando las de la misma fecha). */
export function sumarLotes(lotes, nuevos) {
  const m = new Map(ordenar(lotes).map((l) => [l.vence, l.cantidad]));
  for (const n of nuevos || []) if (n?.vence && n.cantidad > 0) m.set(n.vence, r3((m.get(n.vence) || 0) + n.cantidad));
  return ordenar([...m].map(([vence, cantidad]) => ({ vence, cantidad })));
}

/** Los lotes nunca pueden sumar más que el stock: si sobran, se quitan los más antiguos. */
function ajustarLotes(lotes, stock) {
  const total = (lotes || []).reduce((a, l) => a + l.cantidad, 0);
  return total > stock ? consumirLotes(lotes, total - Math.max(0, stock)).lotes : ordenar(lotes);
}

/* ---------- Productos ---------- */

export async function buscarPorCodigo(codigo) {
  const c = String(codigo ?? "").trim();
  if (!c) return null;
  return (await db.productos.where("codigo").equals(c).first()) ?? null;
}

export async function guardarProducto(datos, id) {
  const unidad = UNIDADES[datos.unidad] ? datos.unidad : "u";
  const suelto = unidad === "u" && datos.suelto && Number(datos.suelto.porPaquete) > 1 && Number(datos.suelto.precio) > 0
    ? { porPaquete: Math.round(Number(datos.suelto.porPaquete)), precio: r2(datos.suelto.precio) } : null;
  const stock = unidad === "u" ? Math.round(Number(datos.stock) || 0) : r3(datos.stock);
  const p = {
    codigo: String(datos.codigo).trim(),
    nombre: String(datos.nombre).trim(),
    categoria: categoriaDe(datos),          // solo categorías de la lista fija
    imagen: datos.imagen instanceof Blob ? datos.imagen : null,   // foto del producto (opcional)
    unidad, suelto,
    precio: r2(datos.precio),
    costo: r2(datos.costo),
    stock,
    minimo: r3(datos.minimo),
    actualizado: Date.now(),
  };
  const duplicado = await buscarPorCodigo(p.codigo);
  if (duplicado && duplicado.id !== id) {
    throw new Error(`El código ${p.codigo} ya pertenece a “${duplicado.nombre}”.`);
  }
  const previo = id ? await db.productos.get(id) : null;
  let lotes = previo?.lotes || [];
  // Fecha de vencimiento escrita en el formulario: se aplica a lo que aún no tiene fecha
  if (datos.vence) {
    const conFecha = lotes.reduce((a, l) => a + l.cantidad, 0);
    lotes = sumarLotes(lotes, [{ vence: datos.vence, cantidad: r3(stock - conFecha) }]);
  }
  p.lotes = ajustarLotes(lotes, stock);
  if (id) {
    await db.productos.update(id, p);
    return { ...previo, ...p, id };
  }
  const nuevoId = await db.productos.add(p);
  return { ...p, id: nuevoId };
}

export const eliminarProducto = (id) => db.productos.delete(id);

/* ---------- Ventas ---------- */

/**
 * Registra una venta y descuenta el stock (y los lotes que vencen primero) en una sola transacción:
 * o se guarda todo, o no se guarda nada.
 */
export async function registrarVenta(carrito, metodo, recibido, ahora = new Date()) {
  const total = r2(carrito.reduce((a, i) => a + i.precio * i.cantidad, 0));
  const costoTotal = r2(carrito.reduce((a, i) => a + i.costo * i.cantidad, 0));
  const venta = {
    ts: ahora.getTime(),
    dia: claveDia(ahora),
    hora: ahora.getHours(),
    metodo,
    total,
    costoTotal,
    unidades: carrito.reduce((a, i) => a + (i.unidad && i.unidad !== "u" ? 1 : Math.round(i.cantidad)), 0),
    recibido: r2(recibido ?? total),
    cambio: r2(Math.max(0, (recibido ?? total) - total)),
    items: carrito.map((i) => ({
      productoId: i.productoId, codigo: i.codigo, nombre: i.nombre, categoria: categoriaDe(i),
      presentacion: i.presentacion || "principal", unidad: i.unidad || "u", factor: i.factor || 1,
      precio: r2(i.precio), costo: r2(i.costo), cantidad: r3(i.cantidad),
    })),
  };
  await db.transaction("rw", db.productos, db.ventas, async () => {
    for (const i of venta.items) {
      const p = await db.productos.get(i.productoId);
      if (!p) continue;
      const base = r3(i.cantidad * i.factor);
      const { lotes, usados } = consumirLotes(p.lotes, base);
      i.lotes = usados;
      await db.productos.update(p.id, { stock: r3((p.stock || 0) - base), lotes });
    }
    venta.id = await db.ventas.add(venta);
  });
  return venta;
}

/** Anula una venta: la borra y devuelve los productos al stock (con sus fechas de vencimiento). */
export async function anularVenta(id) {
  await db.transaction("rw", db.productos, db.ventas, async () => {
    const v = await db.ventas.get(id);
    if (!v) return;
    for (const i of v.items || []) {
      const p = await db.productos.get(i.productoId);
      if (p) await db.productos.update(p.id, { stock: r3((p.stock || 0) + i.cantidad * (i.factor || 1)), lotes: sumarLotes(p.lotes, i.lotes) });
    }
    await db.ventas.delete(id);
  });
}

export const ventasDesde = (ts) => db.ventas.where("ts").aboveOrEqual(ts).toArray();

/* ---------- Compras (reposición de mercadería) ---------- */

/**
 * Registra una compra: suma el stock, guarda la fecha de vencimiento de cada producto
 * y (si se marca) actualiza el costo. Las cantidades y costos van en la presentación principal
 * (cajetillas, kilos, libras o unidades).
 */
export async function registrarCompra({ proveedor, pagoCaja, items, nota }, ahora = new Date()) {
  const lineas = items.filter((i) => Number(i.cantidad) > 0);
  if (!lineas.length) throw new Error("Agrega al menos un producto con su cantidad.");
  const compra = {
    ts: ahora.getTime(), dia: claveDia(ahora),
    proveedor: String(proveedor || "").trim() || "Sin proveedor",
    pagoCaja: !!pagoCaja, nota: String(nota || "").trim(),
    total: r2(lineas.reduce((a, i) => a + Number(i.cantidad) * Number(i.costo || 0), 0)),
    items: [],
  };
  await db.transaction("rw", db.productos, db.compras, async () => {
    for (const i of lineas) {
      const p = await db.productos.get(i.productoId);
      if (!p) continue;
      const factor = factorDe(p, "principal");
      const base = r3(Number(i.cantidad) * factor);
      const cambios = {
        stock: r3((p.stock || 0) + base),
        lotes: i.vence ? sumarLotes(p.lotes, [{ vence: i.vence, cantidad: base }]) : p.lotes || [],
        actualizado: Date.now(),
      };
      if (i.actualizarCosto !== false && Number(i.costo) > 0) cambios.costo = r2(i.costo);
      await db.productos.update(p.id, cambios);
      compra.items.push({
        productoId: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad || "u",
        empaque: tieneSuelto(p) ? "cajetilla" : null, factor,
        cantidad: r3(i.cantidad), costo: r2(i.costo), vence: i.vence || null,
      });
    }
    compra.id = await db.compras.add(compra);
  });
  return compra;
}

/** Anula una compra: quita del stock lo que había entrado (y sus fechas de vencimiento). */
export async function anularCompra(id) {
  await db.transaction("rw", db.productos, db.compras, async () => {
    const c = await db.compras.get(id);
    if (!c) return;
    for (const i of c.items || []) {
      const p = await db.productos.get(i.productoId);
      if (!p) continue;
      const base = r3(i.cantidad * (i.factor || 1));
      let lotes = p.lotes || [];
      if (i.vence) {
        lotes = lotes.map((l) => (l.vence === i.vence ? { ...l, cantidad: r3(Math.max(0, l.cantidad - base)) } : l)).filter((l) => l.cantidad > 0);
      }
      const stock = r3((p.stock || 0) - base);
      await db.productos.update(p.id, { stock, lotes: ajustarLotes(lotes, stock) });
    }
    await db.compras.delete(id);
  });
}

/** Compras pagadas con dinero de la caja durante el turno (se restan del efectivo esperado). */
export function comprasDelTurno(apertura) {
  const desde = apertura ? apertura.ts : new Date(new Date().setHours(0, 0, 0, 0)).getTime();
  return db.compras.where("ts").aboveOrEqual(desde).toArray();
}

/* ---------- Vencimientos ---------- */

/** Retira del inventario un lote (vencido o dañado) y lo registra como pérdida. */
export async function darDeBaja(productoId, vence, motivo = "Vencido") {
  return db.transaction("rw", db.productos, db.bajas, async () => {
    const p = await db.productos.get(productoId);
    if (!p) return null;
    const lote = (p.lotes || []).find((l) => l.vence === vence);
    if (!lote) return null;
    const factor = factorDe(p, "principal");
    const ahora = new Date();
    const baja = {
      ts: ahora.getTime(), dia: claveDia(ahora), productoId: p.id, nombre: p.nombre, vence,
      cantidad: lote.cantidad, unidad: p.unidad || "u", factor,
      costo: r2((lote.cantidad / factor) * (p.costo || 0)), motivo,
    };
    await db.productos.update(p.id, {
      stock: r3(Math.max(0, (p.stock || 0) - lote.cantidad)),
      lotes: (p.lotes || []).filter((l) => l.vence !== vence),
    });
    baja.id = await db.bajas.add(baja);
    return baja;
  });
}

/* ---------- Copia completa de los datos (sin botón en la app; útil para migrar al backend) ---------- */

const TABLAS = ["productos", "ventas", "compras", "bajas", "cierres", "aperturas"];

export async function exportarTodo() {
  const datos = Object.fromEntries(await Promise.all(TABLAS.map(async (t) => [t, await db[t].toArray()])));
  return { app: "mini-tienda", version: 1, exportado: new Date().toISOString(), ...datos };
}

export async function restaurarTodo(datos) {
  if (!datos || !Array.isArray(datos.productos) || !Array.isArray(datos.ventas)) {
    throw new Error("El archivo no es un respaldo válido.");
  }
  await db.transaction("rw", TABLAS.map((t) => db[t]), async () => {
    for (const t of TABLAS) {
      await db[t].clear();
      if (Array.isArray(datos[t])) await db[t].bulkAdd(datos[t]);
    }
  });
  return { productos: datos.productos.length, ventas: datos.ventas.length };
}

/* ---------- Apertura y cierre de caja ---------- */

/** La apertura en curso (la última que todavía no se cerró), o null si la caja está cerrada. */
export async function aperturaActual() {
  const ultima = await db.aperturas.orderBy("ts").last();
  return ultima && !ultima.cerradaTs ? ultima : null;
}

/** Abre la caja registrando con cuánto efectivo se empieza. */
export async function abrirCaja(efectivoInicial) {
  const abierta = await aperturaActual();
  if (abierta) return abierta;
  const ahora = new Date();
  const apertura = { ts: ahora.getTime(), dia: claveDia(ahora), efectivoInicial: r2(efectivoInicial), cerradaTs: null, cierreId: null };
  apertura.id = await db.aperturas.add(apertura);
  return apertura;
}

/** Ventas desde que se abrió la caja (o del día, si no hubo apertura). */
export function ventasDelTurno(apertura) {
  const desde = apertura ? apertura.ts : new Date(new Date().setHours(0, 0, 0, 0)).getTime();
  // Sin límite superior: así la pantalla se actualiza con cada venta nueva del turno
  return db.ventas.where("ts").aboveOrEqual(desde).toArray();
}

/**
 * Cierra la caja: guarda el registro del cierre con su resumen y marca la apertura como cerrada.
 * No borra ventas. Después del cierre, hay que volver a abrir la caja para seguir vendiendo.
 */
export async function cerrarCaja(apertura, resumen) {
  const ahora = new Date();
  const cierre = {
    ts: ahora.getTime(), dia: claveDia(ahora),
    aperturaId: apertura?.id ?? null, aperturaTs: apertura?.ts ?? null,
    efectivoInicial: apertura?.efectivoInicial ?? 0,
    ...resumen,
  };
  await db.transaction("rw", db.cierres, db.aperturas, async () => {
    cierre.id = await db.cierres.add(cierre);
    if (apertura) await db.aperturas.update(apertura.id, { cerradaTs: cierre.ts, cierreId: cierre.id });
  });
  return cierre;
}

export const ultimoCierre = () => db.cierres.orderBy("ts").last();

/** Ventas que entraron en un cierre ya hecho (para volver a descargar su reporte). */
export function ventasDeCierre(cierre) {
  const d = new Date(cierre.ts);
  const desde = cierre.aperturaTs ?? new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return db.ventas.where("ts").between(desde, cierre.ts, true, true).toArray();
}
