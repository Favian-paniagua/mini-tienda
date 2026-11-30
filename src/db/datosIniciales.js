import { db } from "./database";
import { claveDia, r2 } from "../lib/formato";
import { resumenCierre } from "../lib/reporteCierre";

/**
 * Inventario inicial de la tienda y su historial (ventas, compras, cierres y vencimientos),
 * para que todas las pantallas tengan información desde el primer día.
 * Se carga una sola vez, cuando la base de datos está vacía.
 */
const CLAVE = "mini-tienda-inicial";
const DIAS_HISTORIAL = 45;

/** Código EAN-13 válido a partir de 12 dígitos. */
function ean13(base) {
  const d = String(base).padStart(12, "0").slice(0, 12);
  const s = [...d].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0);
  return d + ((10 - (s % 10)) % 10);
}

// [código, nombre, categoría, unidad, precio, costo, stock, mínimo, suelto, lotes [[días para vencer, cantidad]], popularidad]
// stock y lotes en la presentación principal (cajetillas, kg, lb o unidades)
const CATALOGO = [
  // Gaseosas
  [ean13("777101000001"), "Coca-Cola 2 L", "Gaseosas", "u", 14, 11.2, 18, 6, null, [[48, 8], [76, 10]], 10],
  [ean13("777101000002"), "Coca-Cola 3 L", "Gaseosas", "u", 19, 15.5, 9, 4, null, [[70, 9]], 5],
  [ean13("777101000003"), "Coca-Cola 500 ml", "Gaseosas", "u", 5, 3.8, 28, 12, null, [[55, 28]], 9],
  [ean13("777101000004"), "Fanta Naranja 2 L", "Gaseosas", "u", 12, 9.5, 9, 4, null, [[5, 3], [62, 6]], 5],
  [ean13("777101000005"), "Sprite 2 L", "Gaseosas", "u", 12, 9.5, 7, 4, null, [[44, 7]], 4],
  [ean13("777101000006"), "Pepsi 2 L", "Gaseosas", "u", 11, 8.6, 3, 5, null, [[38, 3]], 4],
  [ean13("777101000007"), "Mendocina Guaraná 2 L", "Gaseosas", "u", 9, 7, 12, 4, null, [[58, 12]], 4],
  [ean13("777101000008"), "Simba Piña 2 L", "Gaseosas", "u", 9, 7, 8, 4, null, [[23, 8]], 3],
  // Bebidas
  [ean13("777102000001"), "Agua Vital 600 ml", "Bebidas", "u", 3.5, 2.5, 24, 10, null, [[180, 24]], 6],
  [ean13("777102000002"), "Jugo Del Valle Durazno 1 L", "Bebidas", "u", 10, 7.8, 6, 3, null, [[3, 2], [34, 4]], 3],
  [ean13("777102000003"), "Powerade Mora 500 ml", "Bebidas", "u", 7, 5.4, 10, 4, null, [[95, 10]], 3],
  [ean13("777102000004"), "Cerveza Paceña 620 ml", "Bebidas", "u", 13, 10.5, 24, 12, null, [[120, 24]], 7],
  [ean13("777102000005"), "Cerveza Huari 620 ml", "Bebidas", "u", 15, 12, 10, 6, null, [[110, 10]], 3],
  [ean13("777102000006"), "Leche PIL entera 1 L", "Bebidas", "u", 7.5, 6.3, 9, 6, null, [[-1, 2], [2, 3], [9, 4]], 6],
  [ean13("777102000007"), "Yogurt PIL frutilla 1 L", "Bebidas", "u", 12, 9.6, 5, 3, null, [[-2, 2], [12, 3]], 3],
  // Galletas
  [ean13("777103000001"), "Galleta Oreo 36 g", "Galletas", "u", 2, 1.5, 40, 12, null, [[95, 40]], 8],
  [ean13("777103000002"), "Galletas Club Social 6 u", "Galletas", "u", 6, 4.6, 14, 6, null, [[60, 14]], 4],
  [ean13("777103000003"), "Galletas de agua 6 u", "Galletas", "u", 3, 2.2, 20, 8, null, [[18, 20]], 5],
  [ean13("777103000004"), "Galletas María 200 g", "Galletas", "u", 5, 3.8, 11, 5, null, [[140, 11]], 3],
  [ean13("777103000005"), "Wafer de chocolate 30 g", "Galletas", "u", 1, 0.7, 36, 15, null, [[-3, 6], [27, 30]], 7],
  [ean13("777103000006"), "Galletas Saladix 30 g", "Galletas", "u", 2.5, 1.9, 4, 10, null, [[6, 4]], 4],
  // Cigarros (se venden por cajetilla y sueltos)
  [ean13("777104000001"), "Cigarro Derby rojo 20 u", "Cigarros", "u", 12, 10, 6.35, 3, { porPaquete: 20, precio: 1 }, [], 8],
  [ean13("777104000002"), "Cigarro LM rojo 20 u", "Cigarros", "u", 15, 12.5, 4.6, 3, { porPaquete: 20, precio: 1 }, [], 6],
  [ean13("777104000003"), "Cigarro Marlboro rojo 20 u", "Cigarros", "u", 22, 18.5, 2.25, 3, { porPaquete: 20, precio: 1.5 }, [], 5],
  [ean13("777104000004"), "Cigarro Camel 20 u", "Cigarros", "u", 20, 16.5, 3, 2, { porPaquete: 20, precio: 1.5 }, [], 3],
  // Abarrotes
  ["1001", "Arroz grano de oro (por kilo)", "Abarrotes", "kg", 9, 7.4, 38.5, 10, null, [[210, 38.5]], 8],
  ["1002", "Azúcar blanca (por kilo)", "Abarrotes", "kg", 7.5, 6.2, 22, 10, null, [[300, 22]], 6],
  ["1003", "Harina (por kilo)", "Abarrotes", "kg", 6, 4.8, 14, 5, null, [[85, 14]], 3],
  ["1004", "Fideo tallarín (por kilo)", "Abarrotes", "kg", 10, 8, 9.5, 4, null, [[160, 9.5]], 4],
  [ean13("777105000001"), "Aceite Fino 900 ml", "Abarrotes", "u", 14, 11.8, 10, 4, null, [[240, 10]], 5],
  [ean13("777105000002"), "Sal yodada 1 kg", "Abarrotes", "u", 2.5, 1.8, 15, 5, null, [[700, 15]], 2],
  [ean13("777105000003"), "Atún en aceite 170 g", "Abarrotes", "u", 10, 8, 12, 4, null, [[500, 12]], 2],
  ["1010", "Huevo (unidad)", "Abarrotes", "u", 1, 0.8, 75, 30, null, [[4, 30], [16, 45]], 7],
  // Coca (por libra)
  ["2001", "Coca paceña seleccionada (por libra)", "Coca", "lb", 40, 32, 6.5, 2, null, [], 6],
  ["2002", "Coca paceña común (por libra)", "Coca", "lb", 30, 24, 1.75, 2, null, [], 4],
  // Dulces y snacks
  [ean13("777106000001"), "Chocolate Para Ti 30 g", "Dulces y snacks", "u", 3, 2.2, 24, 10, null, [[26, 24]], 5],
  [ean13("777106000002"), "Chicle Bubbaloo", "Dulces y snacks", "u", 0.5, 0.35, 80, 30, null, [[150, 80]], 6],
  [ean13("777106000003"), "Papas fritas 45 g", "Dulces y snacks", "u", 3, 2.2, 15, 8, null, [[13, 15]], 5],
  [ean13("777106000004"), "Pasankalla 100 g", "Dulces y snacks", "u", 2, 1.4, 12, 5, null, [[45, 12]], 3],
  [ean13("777106000005"), "Caramelos de leche (unidad)", "Dulces y snacks", "u", 0.2, 0.12, 150, 50, null, [[240, 150]], 5],
];

const PROVEEDORES = {
  Gaseosas: "Embol (Coca-Cola)",
  Bebidas: "Distribuidora CBN",
  Galletas: "Mayorista Uyustus",
  "Dulces y snacks": "Mayorista Uyustus",
  Cigarros: "Distribuidora de cigarros Illimani",
  Abarrotes: "Mercado Rodríguez",
  Coca: "Mercado de la coca Villa Fátima",
};

/** Números pseudoaleatorios repetibles (mismo historial cada vez). */
function azar(semilla) {
  let s = semilla >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const r3 = (n) => Math.round(n * 1000) / 1000;
const fecha = (base, dias) => claveDia(new Date(base.getFullYear(), base.getMonth(), base.getDate() + dias));

export async function cargarDatosIniciales() {
  if (localStorage.getItem(CLAVE)) return;
  if ((await db.productos.count()) > 0) { localStorage.setItem(CLAVE, "1"); return; }

  const rnd = azar(20261127);
  const elegir = (arr) => arr[Math.floor(rnd() * arr.length)];
  const ahora = new Date();
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());

  /* Productos */
  const productos = CATALOGO.map(([codigo, nombre, categoria, unidad, precio, costo, stock, minimo, suelto, lotes]) => {
    const f = suelto ? suelto.porPaquete : 1;
    return {
      codigo, nombre, categoria, unidad, suelto, precio, costo, minimo, imagen: null,
      stock: r3(stock * f),
      lotes: lotes.map(([d, c]) => ({ vence: fecha(hoy, d), cantidad: r3(c * f) })).sort((a, b) => a.vence.localeCompare(b.vence)),
      actualizado: Date.now(),
    };
  });
  const ids = await db.productos.bulkAdd(productos, { allKeys: true });
  productos.forEach((p, i) => { p.id = ids[i]; });

  // Popularidad para elegir qué se vende
  const pesos = CATALOGO.map((c) => c[10]);
  const totalPeso = pesos.reduce((a, b) => a + b, 0);
  const productoAlAzar = () => {
    let x = rnd() * totalPeso;
    for (let i = 0; i < productos.length; i++) { x -= pesos[i]; if (x <= 0) return productos[i]; }
    return productos[0];
  };

  function linea(p) {
    if (p.suelto) {
      const suelto = rnd() < 0.65;
      return suelto
        ? { productoId: p.id, codigo: `${p.codigo}-S`, nombre: `${p.nombre} (suelto)`, categoria: p.categoria, presentacion: "suelto", unidad: "u", factor: 1,
            precio: p.suelto.precio, costo: r2(p.costo / p.suelto.porPaquete), cantidad: elegir([1, 1, 1, 2, 2, 3, 5]) }
        : { productoId: p.id, codigo: p.codigo, nombre: p.nombre, categoria: p.categoria, presentacion: "principal", unidad: "u", factor: p.suelto.porPaquete,
            precio: p.precio, costo: p.costo, cantidad: 1 };
    }
    const cantidad = p.unidad === "kg" ? elegir([0.5, 1, 1, 1, 2, 2, 0.25, 5, 1.5])
      : p.unidad === "lb" ? elegir([0.25, 0.25, 0.25, 0.5, 0.5, 1])
      : p.codigo === "1010" ? elegir([6, 6, 12, 3, 30])
      : p.precio <= 1 ? elegir([1, 2, 3, 5, 10])
      : elegir([1, 1, 1, 1, 2, 2, 3]);
    return { productoId: p.id, codigo: p.codigo, nombre: p.nombre, categoria: p.categoria, presentacion: "principal", unidad: p.unidad, factor: 1, precio: p.precio, costo: p.costo, cantidad };
  }

  function venta(ts) {
    const d = new Date(ts);
    const items = [];
    const n = elegir([1, 1, 1, 2, 2, 2, 3, 4]);
    for (let k = 0; k < n; k++) {
      const l = linea(productoAlAzar());
      if (!items.some((x) => x.codigo === l.codigo)) items.push(l);
    }
    const total = r2(items.reduce((a, i) => a + i.precio * i.cantidad, 0));
    const costoTotal = r2(items.reduce((a, i) => a + i.costo * i.cantidad, 0));
    const x = rnd();
    const metodo = x < 0.68 ? "efectivo" : x < 0.95 ? "qr" : "tarjeta";
    let recibido = total;
    if (metodo === "efectivo" && rnd() < 0.6) recibido = [5, 10, 20, 50, 100, 200].find((b) => b >= total && b - total < 100) ?? Math.ceil(total / 10) * 10;
    return {
      ts, dia: claveDia(d), hora: d.getHours(), metodo, total, costoTotal,
      unidades: items.reduce((a, i) => a + (i.unidad !== "u" ? 1 : Math.round(i.cantidad)), 0),
      recibido: r2(recibido), cambio: r2(recibido - total), items,
    };
  }

  // Hora del día con más movimiento al mediodía y en la tarde
  const horaAlAzar = () => {
    const franjas = [[7, 2], [8, 3], [9, 3], [10, 3], [11, 4], [12, 6], [13, 5], [14, 3], [15, 3], [16, 4], [17, 5], [18, 7], [19, 8], [20, 6], [21, 3]];
    const t = franjas.reduce((a, f) => a + f[1], 0);
    let x = rnd() * t;
    for (const [h, w] of franjas) { x -= w; if (x <= 0) return h; }
    return 19;
  };

  const ventas = [], aperturas = [], cierres = [], compras = [], bajas = [];
  for (let d = DIAS_HISTORIAL; d >= 0; d--) {
    const dia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - d);
    const esHoy = d === 0;
    const finde = dia.getDay() === 0 || dia.getDay() === 6;
    const abre = new Date(dia.getTime() + (7 * 60 + Math.floor(rnd() * 25)) * 60000).getTime();
    const tsApertura = esHoy ? Math.min(abre, ahora.getTime() - 20 * 60000) : abre;
    const inicial = elegir([100, 100, 150, 150, 200]);

    let n = Math.round((finde ? 44 : 34) + rnd() * 14);
    const delDia = [];
    for (let k = 0; k < n; k++) {
      const ts = dia.getTime() + (horaAlAzar() * 60 + Math.floor(rnd() * 60)) * 60000 + Math.floor(rnd() * 60000);
      if (ts <= tsApertura || (esHoy && ts >= ahora.getTime() - 60000)) continue;
      delDia.push(venta(ts));
    }
    delDia.sort((a, b) => a.ts - b.ts);
    ventas.push(...delDia);

    // Compras de reposición cada pocos días
    const comprasDia = [];
    if (!esHoy && (d % 3 === 0 || d % 7 === 2)) {
      const cats = d % 6 === 0 ? ["Gaseosas", "Bebidas"] : d % 7 === 2 ? ["Abarrotes", "Coca"] : ["Galletas", "Dulces y snacks", "Cigarros"];
      for (const cat of cats) {
        const prods = productos.filter((p) => p.categoria === cat).filter(() => rnd() < 0.6);
        if (!prods.length) continue;
        const items = prods.map((p) => {
          const cantidad = p.suelto ? elegir([2, 3, 5]) : p.unidad === "kg" ? elegir([10, 25, 50]) : p.unidad === "lb" ? elegir([2, 3, 5]) : p.precio <= 1 ? elegir([50, 100]) : elegir([6, 12, 12, 24]);
          const vence = p.unidad === "lb" || p.suelto ? null : fecha(dia, elegir([20, 45, 60, 90, 180]));
          return { productoId: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, empaque: p.suelto ? "cajetilla" : null, factor: p.suelto ? p.suelto.porPaquete : 1, cantidad, costo: p.costo, vence };
        });
        const ts = dia.getTime() + (9 * 60 + Math.floor(rnd() * 300)) * 60000;
        const c = { ts, dia: claveDia(new Date(ts)), proveedor: PROVEEDORES[cat], pagoCaja: rnd() < 0.4, nota: "", total: r2(items.reduce((a, i) => a + i.cantidad * i.costo, 0)), items };
        // Si se pagó con la caja, el monto debe caber en el efectivo del día
        if (c.pagoCaja && c.total > 450) c.pagoCaja = false;
        comprasDia.push(c);
      }
      compras.push(...comprasDia);
    }

    aperturas.push({ ts: tsApertura, dia: claveDia(dia), efectivoInicial: inicial, cerradaTs: null, cierreId: null, _ventas: delDia, _compras: comprasDia });
  }

  // Productos retirados por vencimiento
  const retirados = [["Leche PIL entera 1 L", 3, 6], ["Galletas de agua 6 u", 2, 11], ["Yogurt PIL frutilla 1 L", 1, 15]];
  for (const [nombre, cant, d] of retirados) {
    const p = productos.find((x) => x.nombre === nombre);
    const dia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - d, 8, 15);
    bajas.push({ ts: dia.getTime(), dia: claveDia(dia), productoId: p.id, nombre, vence: fecha(dia, -1), cantidad: cant, unidad: "u", factor: 1, costo: r2(cant * p.costo), motivo: "Vencido" });
  }

  await db.transaction("rw", [db.ventas, db.aperturas, db.cierres, db.compras, db.bajas], async () => {
    await db.ventas.bulkAdd(ventas);
    await db.compras.bulkAdd(compras);
    await db.bajas.bulkAdd(bajas);
    for (const a of aperturas) {
      const { _ventas, _compras, ...apertura } = a;
      apertura.id = await db.aperturas.add(apertura);
      if (apertura.dia === claveDia(hoy)) continue;     // la caja de hoy queda abierta
      const r = resumenCierre(_ventas);
      const comprasCaja = r2(_compras.filter((c) => c.pagoCaja).reduce((x, c) => x + c.total, 0));
      const enEfectivo = r2(_ventas.filter((v) => v.metodo === "efectivo").reduce((x, v) => x + v.total, 0));
      const esperado = r2(apertura.efectivoInicial + enEfectivo - comprasCaja);
      const y = rnd();
      const dif = y < 0.72 ? 0 : y < 0.86 ? -elegir([0.5, 1, 2, 5]) : elegir([0.5, 1, 2]);
      const cierreTs = new Date(new Date(apertura.ts).setHours(22, 5 + Math.floor(rnd() * 25))).getTime();
      const cierre = {
        ts: cierreTs, dia: apertura.dia, aperturaId: apertura.id, aperturaTs: apertura.ts, efectivoInicial: apertura.efectivoInicial,
        total: r.total, costo: r.costo, ganancia: r.ganancia, ventas: r.ventas, unidades: r.unidades, porMetodo: r.porMetodo,
        comprasCaja, efectivoEsperado: esperado, efectivoContado: r2(esperado + dif), diferencia: dif,
        tipoDiferencia: dif === 0 ? "cuadra" : dif > 0 ? "sobrante" : "faltante",
        observacion: dif < 0 ? elegir(["Se dio cambio de más", "Faltan monedas", ""]) : "", conteo: null,
      };
      cierre.id = await db.cierres.add(cierre);
      await db.aperturas.update(apertura.id, { cerradaTs: cierre.ts, cierreId: cierre.id });
    }
  });
  localStorage.setItem(CLAVE, "1");
}
