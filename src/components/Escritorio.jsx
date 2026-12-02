import { useEffect, useRef, useState } from "react";
import { escritorio } from "../lib/escritorio";
import { respaldoJson, restaurarJson, respaldoDiario } from "../lib/respaldo";
import { claveDia } from "../lib/formato";
import { useAvisos } from "./Avisos";
import { guardarConfig } from "../lib/config";
import { DatabaseBackup, Download, FolderOpen, RefreshCw, Upload } from "lucide-react";

/** Lista de impresoras de Windows para elegir la de recibos (solo en el programa de escritorio). */
export function SelectorImpresora({ config }) {
  const [lista, setLista] = useState(null);
  const cargar = () => escritorio.impresoras().then(setLista).catch(() => setLista([]));
  useEffect(() => { if (escritorio) cargar(); }, []);
  if (!escritorio) return null;
  const pred = lista?.find((p) => p.predeterminada);
  return (
    <div className="mt">
      <label className="l" htmlFor="cfg_impresora">Impresora de recibos</label>
      <div className="row" style={{ gap: 8 }}>
        <select className="f" id="cfg_impresora" value={config.impresora || ""} onChange={(e) => guardarConfig({ impresora: e.target.value })}>
          <option value="">Predeterminada de Windows{pred ? ` (${pred.visible})` : ""}</option>
          {(lista || []).map((p) => <option key={p.nombre} value={p.nombre}>{p.visible}</option>)}
          {config.impresora && lista && !lista.some((p) => p.nombre === config.impresora) && <option value={config.impresora}>{config.impresora} (no conectada)</option>}
        </select>
        <button type="button" className="btn icon" aria-label="Buscar impresoras otra vez" title="Buscar impresoras otra vez" onClick={cargar}><RefreshCw size={16} /></button>
      </div>
      <p className="sub" style={{ margin: "6px 0 4px" }}>El recibo sale directo en esta impresora, sin ninguna ventana.</p>
    </div>
  );
}

const nombreArchivo = () => `mi-tienda-respaldo-${claveDia(new Date())}.json`;

/** Respaldos: copia automática diaria (escritorio), copia a USB y restaurar. */
export function TarjetaRespaldos() {
  const { avisar, confirmar } = useAvisos();
  const [ultimo, setUltimo] = useState(null);
  const [info, setInfo] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const archivo = useRef(null);

  useEffect(() => {
    if (!escritorio) return;
    escritorio.ultimoRespaldo().then(setUltimo).catch(() => {});
    escritorio.info().then(setInfo).catch(() => {});
  }, []);

  async function respaldarAhora() {
    setTrabajando(true);
    const r = await respaldoDiario();
    setTrabajando(false);
    if (r) { setUltimo(r); avisar("Respaldo guardado"); } else avisar("No se pudo guardar el respaldo", 4000);
  }

  async function copiar() {
    setTrabajando(true);
    try {
      const json = await respaldoJson();
      if (escritorio) {
        const ruta = await escritorio.exportarRespaldo(json, nombreArchivo());
        if (ruta) avisar("Copia guardada en " + ruta, 4000);
      } else {
        const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
        const a = Object.assign(document.createElement("a"), { href: url, download: nombreArchivo() });
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } catch (e) { avisar("No se pudo copiar: " + e.message, 4000); }
    finally { setTrabajando(false); }
  }

  async function restaurar(texto) {
    if (!texto) return;
    const ok = await confirmar("¿Restaurar este respaldo?",
      "Se reemplazarán TODOS los datos actuales (productos, ventas, compras y cierres) por los del archivo. Esto no se puede deshacer.",
      { boton: "Restaurar", peligro: true });
    if (!ok) return;
    try {
      await respaldoDiario();                  // por si acaso, primero se guarda lo actual
      const r = await restaurarJson(texto);
      avisar(`Datos restaurados: ${r.productos} productos y ${r.ventas} ventas`, 3000);
      setTimeout(() => location.reload(), 1200);
    } catch (e) { avisar("No se pudo restaurar: " + e.message, 4500); }
  }

  async function elegirArchivo() {
    if (escritorio) return restaurar(await escritorio.abrirRespaldo());
    archivo.current?.click();
  }

  return (
    <div className="card pad">
      <h2><DatabaseBackup size={18} style={{ verticalAlign: "-3px", marginRight: 6 }} />Respaldo de los datos</h2>
      {escritorio ? (
        <p className="sub" style={{ marginTop: -4 }}>
          Cada día se guarda una copia automática en <b>Documentos › Mi Tienda › Respaldos</b> (al abrir el programa y en cada cierre de caja).
          {ultimo && <> Última copia: <b>{new Date(ultimo.ts).toLocaleString("es-BO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</b></>}
        </p>
      ) : (
        <p className="sub" style={{ marginTop: -4 }}>Descarga una copia de todos los datos para guardarla en una memoria USB o en la nube.</p>
      )}
      <div className="acciones-respaldo">
        {escritorio && <button className="btn" onClick={respaldarAhora} disabled={trabajando}><DatabaseBackup size={16} /> Respaldar ahora</button>}
        <button className="btn" onClick={copiar} disabled={trabajando}><Download size={16} /> {escritorio ? "Copiar a USB…" : "Descargar copia"}</button>
        {escritorio && <button className="btn" onClick={() => escritorio.carpetaRespaldos()}><FolderOpen size={16} /> Abrir carpeta</button>}
        <button className="btn" onClick={elegirArchivo} disabled={trabajando}><Upload size={16} /> Restaurar…</button>
        <input ref={archivo} type="file" accept=".json,application/json" hidden
          onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) restaurar(await f.text()); }} />
      </div>
      {info && <p className="sub" style={{ margin: "12px 0 0" }}>Mi Tienda versión {info.version} · se actualiza sola cuando hay internet.</p>}
    </div>
  );
}

/** Aviso de actualización descargada, con botón para reiniciar el programa. */
export function AvisoActualizacion() {
  const [estado, setEstado] = useState(null);
  useEffect(() => (escritorio ? escritorio.alActualizar(setEstado) : undefined), []);
  if (!estado || estado.estado !== "lista") return null;
  return (
    <div className="aviso-actualizacion" role="status">
      <span>Nueva versión {estado.version} lista.</span>
      <button className="btn primary" onClick={() => escritorio.instalarActualizacion()}>Reiniciar y actualizar</button>
      <button className="btn ghost" onClick={() => setEstado(null)}>Después</button>
    </div>
  );
}
