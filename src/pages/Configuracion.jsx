import { useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/database";
import { dinero } from "../lib/formato";
import { pitido } from "../lib/sonido";
import { textoStock } from "../lib/unidades";
import { escritorio } from "../lib/escritorio";
import { SelectorImpresora, TarjetaRespaldos } from "../components/Escritorio";
import { useConfig, guardarConfig } from "../lib/config";
import { htmlRecibo, imprimirHtml, VENTA_EJEMPLO } from "../lib/recibo";
import { useAvisos } from "../components/Avisos";
import { CircleCheck, Printer, ScanBarcode, TriangleAlert } from "lucide-react";

/**
 * Prueba del lector de códigos USB: se pasa un código y se ve si llegó bien y qué producto es.
 * Un lector escribe todo el código en milisegundos; así se distingue de alguien tecleando.
 */
function ProbarLector() {
  const productos = useLiveQuery(() => db.productos.toArray(), [], []);
  const [texto, setTexto] = useState("");
  const [lectura, setLectura] = useState(null);
  const inicio = useRef(0);

  function teclas(e) {
    if (e.key !== "Enter") { if (!texto) inicio.current = performance.now(); return; }
    e.preventDefault();
    const codigo = texto.trim();
    if (!codigo) return;
    const ms = performance.now() - inicio.current;
    const base = codigo.replace(/-S$/i, "");
    const p = productos.find((x) => String(x.codigo) === base);
    if (!p) pitido(true); else pitido();
    setLectura({ codigo, ms, lector: codigo.length >= 6 && ms < codigo.length * 35, producto: p });
    setTexto("");
  }

  return (
    <div className="card pad">
      <h2><ScanBarcode size={18} style={{ verticalAlign: "-3px", marginRight: 6 }} />Lector de códigos de barras</h2>
      <p className="sub" style={{ marginTop: -4 }}>
        Sirve cualquier lector <b>USB o inalámbrico</b> (tipo pistola o de mesa): se conecta y funciona, sin instalar nada.
        En la Caja, en Productos y en Compras basta con pasar el código. Prueba el tuyo aquí:
      </p>
      <input className="f num" placeholder="Haz clic aquí y pasa el lector por un código…" value={texto} autoComplete="off"
        onChange={(e) => setTexto(e.target.value)} onKeyDown={teclas} aria-label="Probar lector de códigos" />
      {lectura && (
        <div className={"pos-aviso mt " + (lectura.producto ? "ok" : "error")} role="status">
          {lectura.producto ? <CircleCheck size={18} /> : <TriangleAlert size={18} />}
          <span className="grow">
            <b className="num">{lectura.codigo}</b>
            {lectura.producto ? <> · {lectura.producto.nombre} · {dinero(lectura.producto.precio)} · stock {textoStock(lectura.producto)}</> : " · Código no registrado"}
          </span>
          <span className="sub num">{lectura.lector ? "Lector OK" : "Escrito a mano"}</span>
        </div>
      )}
      <ol className="pasos">
        <li>El lector debe estar en modo teclado (HID), que es como viene de fábrica.</li>
        <li>Debe enviar <b>Enter</b> al final de cada lectura (también viene así).</li>
        <li>Para los productos sin código (arroz, azúcar, coca) se busca por nombre y se elige el peso o el monto.</li>
      </ol>
    </div>
  );
}

const CAMPOS = [
  { k: "negocio", l: "Nombre del negocio", ph: "Ej. Tienda Doña Rosa" },
  { k: "nit", l: "NIT (opcional)", ph: "Ej. 1234567019" },
  { k: "direccion", l: "Dirección (opcional)", ph: "Ej. Calle Max Paredes #123, La Paz" },
  { k: "telefono", l: "Teléfono (opcional)", ph: "Ej. 70012345" },
  { k: "mensaje", l: "Mensaje al pie del recibo", ph: "Ej. ¡Gracias por su compra!" },
];

/** Datos del negocio para el recibo, ancho del papel y opciones de impresión. */
export default function Configuracion() {
  const { avisar } = useAvisos();
  const config = useConfig();
  const [f, setF] = useState(config);
  const cambiado = CAMPOS.some(({ k }) => (f[k] ?? "") !== (config[k] ?? ""));

  // La vista previa usa los datos escritos (aunque todavía no se hayan guardado)
  const vista = useMemo(() => htmlRecibo({ ...VENTA_EJEMPLO, ts: Date.now() }, { ...config, ...f }), [f, config]);
  const anchoVista = config.papel === "58" ? 230 : 320;

  function guardar(e) {
    e.preventDefault();
    guardarConfig(Object.fromEntries(CAMPOS.map(({ k }) => [k, String(f[k] ?? "").trim()])));
    avisar("Datos del recibo guardados");
  }

  const opcion = (k, v) => { guardarConfig({ [k]: v }); setF((x) => ({ ...x, [k]: v })); };

  async function prueba() {
    try { await imprimirHtml(htmlRecibo({ ...VENTA_EJEMPLO, ts: Date.now() }, config), config); }
    catch (e) { avisar("No se pudo imprimir: " + e.message, 4000); }
  }

  return (
    <section className="view on">
      <div className="config">
        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
          <form className="card pad" onSubmit={guardar}>
            <h2>Datos del recibo</h2>
            <p className="sub" style={{ marginTop: -6 }}>Aparecen en la parte de arriba de cada recibo y en el ticket del cierre de caja.</p>
            {CAMPOS.map(({ k, l, ph }) => (
              <div key={k} className="mt">
                <label className="l" htmlFor={"cfg_" + k}>{l}</label>
                <input className="f" id={"cfg_" + k} value={f[k] ?? ""} placeholder={ph} maxLength={80}
                  onChange={(e) => setF({ ...f, [k]: e.target.value })} />
              </div>
            ))}
            <div className="acts" style={{ display: "flex", gap: 10, marginTop: 18 }}>
              <button type="submit" className="btn primary" disabled={!cambiado}>Guardar</button>
            </div>
          </form>

          <div className="card pad">
            <h2>Impresora de recibos</h2>
            <SelectorImpresora config={config} />
            <label className="l mt">Ancho del rollo de papel</label>
            <div className="seg seg2" style={{ maxWidth: 360 }}>
              <button className={config.papel === "80" ? "on" : ""} onClick={() => opcion("papel", "80")}>80 mm</button>
              <button className={config.papel === "58" ? "on" : ""} onClick={() => opcion("papel", "58")}>58 mm</button>
            </div>
            <label className="check mt2">
              <input type="checkbox" checked={!!config.imprimirAuto} onChange={(e) => opcion("imprimirAuto", e.target.checked)} />
              Imprimir el recibo automáticamente al confirmar cada venta
            </label>
            <label className="check mt">
              <input type="checkbox" checked={!!config.imprimirCierre} onChange={(e) => opcion("imprimirCierre", e.target.checked)} />
              Imprimir el ticket del cierre de caja
            </label>
            <button className="btn mt2" onClick={prueba}><Printer size={18} /> Imprimir recibo de prueba</button>

            {!escritorio && <>
            <h2 className="mt2" style={{ marginBottom: 4 }}>Imprimir sin el cuadro de diálogo</h2>
            <p className="sub" style={{ margin: 0 }}>
              Normalmente el navegador muestra una ventana para elegir la impresora cada vez. Para que el recibo salga directo:
            </p>
            <ol className="pasos">
              <li>En Windows, pon la impresora de recibos como <b>impresora predeterminada</b> (Configuración → Impresoras).</li>
              <li>En sus preferencias, elige el papel del rollo (80 mm o 58 mm) y márgenes en 0.</li>
              <li>Crea un acceso directo de Google Chrome y agrégale al final del destino: <code className="c">--kiosk-printing</code></li>
              <li>Abre la caja siempre desde ese acceso directo.</li>
            </ol>
            </>}
          </div>
          <TarjetaRespaldos />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16, minWidth: 0 }}>
        <ProbarLector />
        <div className="card pad">
          <h2>Vista previa del recibo</h2>
          <div className="vista-recibo">
            <iframe title="Vista previa del recibo" srcDoc={vista} style={{ width: anchoVista, height: 560 }} />
          </div>
          <p className="sub" style={{ marginBottom: 0 }}>Así se verá cada recibo impreso.</p>
        </div>
        </div>
      </div>
    </section>
  );
}
