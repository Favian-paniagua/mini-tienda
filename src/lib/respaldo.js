import { exportarTodo, restaurarTodo } from "../db/repositorio";
import { claveDia } from "./formato";
import { escritorio } from "./escritorio";

/**
 * Respaldo completo de los datos en un archivo JSON.
 * Las fotos de los productos (Blob) se guardan como texto para que entren en el archivo.
 */
const leerBlob = (b) => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = mal; r.readAsDataURL(b); });

export async function respaldoJson() {
  const datos = await exportarTodo();
  for (const p of datos.productos) {
    if (p.imagen instanceof Blob) p.imagen = { __blob: await leerBlob(p.imagen) };
  }
  return JSON.stringify(datos);
}

export async function restaurarJson(texto) {
  let datos;
  try { datos = JSON.parse(texto); } catch { throw new Error("El archivo no es un respaldo válido."); }
  for (const p of datos.productos || []) {
    if (p.imagen?.__blob) p.imagen = await (await fetch(p.imagen.__blob)).blob();
    else if (p.imagen && !(p.imagen instanceof Blob)) p.imagen = null;
  }
  return restaurarTodo(datos);
}

/** Guarda el respaldo del día en Documentos\Mi Tienda\Respaldos (solo en el programa de escritorio). */
export async function respaldoDiario() {
  if (!escritorio) return null;
  try { return await escritorio.guardarRespaldo(await respaldoJson(), claveDia(new Date())); }
  catch { return null; }
}
