import { db } from "../db/database";
import { guardarProducto } from "../db/repositorio";
import { CATEGORIAS } from "./categorias";
import { claveDia } from "./formato";

/**
 * Carga de productos desde Excel.
 * La plantilla tiene una fila por producto; si el código ya existe, el producto se actualiza.
 */
const COLUMNAS = [
  { t: "Código de barras", k: "codigo", ancho: 18, nota: "Si el producto no tiene código (arroz suelto, coca), déjalo vacío y se crea uno." },
  { t: "Nombre", k: "nombre", ancho: 34 },
  { t: "Categoría", k: "categoria", ancho: 16 },
  { t: "Se vende", k: "unidad", ancho: 12, nota: "unidad, kilo o libra" },
  { t: "Precio venta (Bs)", k: "precio", ancho: 15, nota: "Por kilo o por libra si se vende por peso. En cigarros, precio de la cajetilla." },
  { t: "Costo (Bs)", k: "costo", ancho: 12 },
  { t: "Stock", k: "stock", ancho: 10, nota: "Unidades, kilos o libras. En cigarros, cajetillas." },
  { t: "Avisar si baja de", k: "minimo", ancho: 15 },
  { t: "Vence (dd/mm/aaaa)", k: "vence", ancho: 17 },
  { t: "Precio suelto (Bs)", k: "precioSuelto", ancho: 16, nota: "Solo cigarros u otros que se venden por unidad suelta." },
  { t: "Unidades por cajetilla", k: "porPaquete", ancho: 20 },
];

const EJEMPLOS = [
  ["7771010000019", "Coca-Cola 2 L", "Gaseosas", "unidad", 14, 11.2, 12, 6, "15/03/2027", "", ""],
  ["", "Arroz grano de oro (por kilo)", "Abarrotes", "kilo", 9, 7.4, 25, 10, "", "", ""],
  ["", "Coca paceña (por libra)", "Coca", "libra", 40, 32, 5, 2, "", "", ""],
  ["7771040000017", "Cigarro Derby rojo 20 u", "Cigarros", "unidad", 12, 10, 5, 3, "", 1, 20],
];

const AZUL = "FF0F8A5F";

export async function plantillaExcel() {
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  const h = libro.addWorksheet("Productos", { views: [{ state: "frozen", ySplit: 1 }] });
  h.columns = COLUMNAS.map((c) => ({ header: c.t, key: c.k, width: c.ancho }));
  const cab = h.getRow(1);
  cab.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cab.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL } };
  cab.height = 22;
  COLUMNAS.forEach((c, i) => { if (c.nota) cab.getCell(i + 1).note = c.nota; });
  EJEMPLOS.forEach((f) => h.addRow(f));
  h.getColumn("codigo").numFmt = "@";
  // Listas desplegables para categoría y forma de venta
  const ayuda = libro.addWorksheet("Listas");
  ayuda.getColumn(1).width = 20;
  ayuda.getCell("A1").value = "Categorías";
  CATEGORIAS.forEach((c, i) => { ayuda.getCell(`A${i + 2}`).value = c; });
  ayuda.getCell("B1").value = "Se vende";
  ["unidad", "kilo", "libra"].forEach((c, i) => { ayuda.getCell(`B${i + 2}`).value = c; });
  for (let r = 2; r <= 1000; r++) {
    h.getCell(`C${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [`Listas!$A$2:$A$${CATEGORIAS.length + 1}`] };
    h.getCell(`D${r}`).dataValidation = { type: "list", allowBlank: true, formulae: ["Listas!$B$2:$B$4"] };
  }
  const buffer = await libro.xlsx.writeBuffer();
  return new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/** Valor simple de una celda de Excel (texto, número, fecha, fórmula o texto con formato). */
function valor(v) {
  if (v == null) return "";
  if (v instanceof Date) return v;
  if (typeof v === "object") {
    if ("result" in v) return valor(v.result);
    if (Array.isArray(v.richText)) return v.richText.map((x) => x.text).join("");
    if ("text" in v) return String(v.text);
    return "";
  }
  return v;
}
const texto = (v) => String(valor(v) ?? "").trim();
function numero(v) {
  const x = valor(v);
  if (typeof x === "number") return x;
  const s = String(x).trim().replace(/[^\d.,-]/g, "");
  if (!s) return 0;
  // "1.234,50" o "1234,5" o "1234.5"
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
  return Number.isFinite(n) ? n : NaN;
}
function fecha(v) {
  const x = valor(v);
  if (x instanceof Date) return claveDia(new Date(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()));
  const m = String(x).trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (!m) return "";
  const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return claveDia(new Date(a, Number(m[2]) - 1, Number(m[1])));
}
const UNIDAD = { unidad: "u", u: "u", kilo: "kg", kg: "kg", kilos: "kg", libra: "lb", lb: "lb", libras: "lb" };
const sinTildes = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/**
 * Lee un Excel con la plantilla y guarda los productos.
 * Devuelve { nuevos, actualizados, errores: ["Fila 5: …"] }.
 */
export async function importarExcel(archivo) {
  const { default: ExcelJS } = await import("exceljs");
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await archivo.arrayBuffer());
  const h = libro.getWorksheet("Productos") || libro.worksheets[0];
  if (!h) throw new Error("El archivo no tiene hojas.");

  // Ubica cada columna por su título (así funciona aunque cambien de orden)
  const idx = {};
  h.getRow(1).eachCell((c, n) => {
    const t = sinTildes(texto(c.value));
    const col = COLUMNAS.find((x) => sinTildes(x.t) === t || t.startsWith(sinTildes(x.t).split(" (")[0]));
    if (col && !idx[col.k]) idx[col.k] = n;
  });
  if (!idx.nombre || !idx.precio) throw new Error("No se encontraron las columnas “Nombre” y “Precio venta”. Usa la plantilla.");

  const existentes = await db.productos.toArray();
  const porCodigo = new Map(existentes.map((p) => [String(p.codigo), p]));
  let siguiente = Math.max(1000, ...existentes.map((p) => (/^\d{4}$/.test(p.codigo) ? Number(p.codigo) : 0))) + 1;
  const categorias = new Map(CATEGORIAS.map((c) => [sinTildes(c), c]));
  const res = { nuevos: 0, actualizados: 0, errores: [] };

  for (let r = 2; r <= h.rowCount; r++) {
    const fila = h.getRow(r);
    const celda = (k) => (idx[k] ? fila.getCell(idx[k]).value : null);
    const nombre = texto(celda("nombre"));
    if (!nombre && !texto(celda("codigo"))) continue;   // fila vacía
    const err = (m) => res.errores.push(`Fila ${r}: ${m}`);
    if (!nombre) { err("falta el nombre"); continue; }
    const precio = numero(celda("precio"));
    if (!(precio > 0)) { err(`“${nombre}” no tiene precio de venta`); continue; }
    let codigo = texto(celda("codigo")).replace(/\.0+$/, "");
    if (!codigo) { while (porCodigo.has(String(siguiente))) siguiente++; codigo = String(siguiente++); }
    const unidad = UNIDAD[sinTildes(texto(celda("unidad")))] || "u";
    const precioSuelto = numero(celda("precioSuelto"));
    const porPaquete = numero(celda("porPaquete")) || 20;
    const suelto = unidad === "u" && precioSuelto > 0 ? { porPaquete, precio: precioSuelto } : null;
    const stockPrincipal = numero(celda("stock")) || 0;
    const previo = porCodigo.get(codigo);
    try {
      const p = await guardarProducto({
        codigo, nombre, unidad, suelto,
        categoria: categorias.get(sinTildes(texto(celda("categoria")))) || "",
        imagen: previo?.imagen || null,
        precio, costo: numero(celda("costo")) || 0,
        stock: suelto ? stockPrincipal * porPaquete : stockPrincipal,
        minimo: numero(celda("minimo")) || 0,
        vence: fecha(celda("vence")),
      }, previo?.id);
      porCodigo.set(codigo, p);
      previo ? res.actualizados++ : res.nuevos++;
    } catch (e) { err(e.message); }
  }
  return res;
}
