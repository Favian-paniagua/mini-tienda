import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/database";
import { registrarCompra, anularCompra, aperturaActual } from "../db/repositorio";
import { aNumero, dinero } from "../lib/formato";
import { useAvisos } from "../components/Avisos";
import BuscadorProducto from "../components/BuscadorProducto";
import ProductoForm from "../components/ProductoForm";
import MiniaturaProducto from "../components/MiniaturaProducto";
import Modal from "../components/Modal";
import { pitido } from "../lib/sonido";
import { tieneSuelto, textoCantidad } from "../lib/unidades";
import { fechaCorta } from "../lib/vencimientos";
import { ClipboardList, PackagePlus, ScanBarcode, Truck, X } from "lucide-react";

const aTexto = (n) => (n == null || n === "" ? "" : String(n).replace(".", ","));
const empaque = (p) => (tieneSuelto(p) ? "cajetillas" : p.unidad === "kg" ? "kg" : p.unidad === "lb" ? "lb" : "u");
const cantidadCompra = (i) => (i.empaque === "cajetilla" ? `${aTexto(i.cantidad)} ${i.cantidad === 1 ? "cajetilla" : "cajetillas"}` : textoCantidad(i));

const MESES = [
  { id: "mes", nombre: "Este mes" },
  { id: "ant", nombre: "Mes pasado" },
  { id: "90", nombre: "Últimos 3 meses" },
];

function rangoMes(id) {
  const h = new Date();
  if (id === "mes") return [new Date(h.getFullYear(), h.getMonth(), 1), new Date(h.getFullYear(), h.getMonth() + 1, 1)];
  if (id === "ant") return [new Date(h.getFullYear(), h.getMonth() - 1, 1), new Date(h.getFullYear(), h.getMonth(), 1)];
  return [new Date(h.getFullYear(), h.getMonth() - 2, 1), new Date(h.getFullYear(), h.getMonth() + 1, 1)];
}

/** Detalle de una compra ya registrada, con opción de anularla. */
function DetalleCompra({ compra, onCerrar }) {
  const { avisar, confirmar } = useAvisos();
  async function anular() {
    const ok = await confirmar("¿Anular esta compra?", "Se quitará del inventario la mercadería que entró con esta compra.", { boton: "Anular compra", peligro: true });
    if (!ok) return;
    await anularCompra(compra.id);
    avisar("Compra anulada");
    onCerrar();
  }
  return (
    <Modal abierto onCerrar={onCerrar} titulo={compra.proveedor}
      nota={`${new Date(compra.ts).toLocaleString("es-BO", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}${compra.pagoCaja ? " · Pagado con dinero de la caja" : ""}`}>
      <table className="tabla-simple mt2">
        <thead><tr><th>Producto</th><th className="d">Cantidad</th><th className="d">Costo</th><th className="d">Subtotal</th></tr></thead>
        <tbody>
          {compra.items.map((i, k) => (
            <tr key={k}>
              <td>{i.nombre}{i.vence && <div className="sub">Vence {fechaCorta(i.vence)}</div>}</td>
              <td className="d num">{cantidadCompra(i)}</td>
              <td className="d num">{dinero(i.costo)}</td>
              <td className="d num">{dinero(i.costo * i.cantidad)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td colSpan={3}>Total</td><td className="d num">{dinero(compra.total)}</td></tr></tfoot>
      </table>
      {compra.nota && <p className="sub">“{compra.nota}”</p>}
      <div className="acts">
        <button className="btn danger" style={{ flex: "0 0 auto" }} onClick={anular}>Anular</button>
        <button className="btn primary" onClick={onCerrar}>Cerrar</button>
      </div>
    </Modal>
  );
}

/** Compras: registrar la mercadería que llega (suma stock, actualiza costos y guarda vencimientos) e historial. */
export default function Compras() {
  const { avisar } = useAvisos();
  const productos = useLiveQuery(() => db.productos.orderBy("nombre").toArray(), [], []);
  const [mes, setMes] = useState("mes");
  const [desde, hasta] = useMemo(() => rangoMes(mes), [mes]);
  const compras = useLiveQuery(() => db.compras.where("ts").between(desde.getTime(), hasta.getTime()).reverse().sortBy("ts"), [desde.getTime(), hasta.getTime()], null);
  const proveedores = useLiveQuery(async () => [...new Set((await db.compras.toArray()).map((c) => c.proveedor))].sort(), [], []);
  const cajaAbierta = useLiveQuery(aperturaActual, [], null);

  const [proveedor, setProveedor] = useState("");
  const [lineas, setLineas] = useState([]);
  const [pagoCaja, setPagoCaja] = useState(false);
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [registrar, setRegistrar] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [desconocido, setDesconocido] = useState(null);
  const buscador = useRef(null);

  const elegibles = useMemo(() => productos.map((p) => ({ ...p, clave: `${p.id}`, unidad: p.unidad || "u" })), [productos]);

  function agregar(p, cantidad = 1, explicita = false) {
    setDesconocido(null);
    setLineas((ls) => {
      const i = ls.findIndex((l) => l.productoId === p.id);
      if (i >= 0) {
        const l = ls[i];
        return [{ ...l, cantidad: aTexto(aNumero(l.cantidad) + cantidad) }, ...ls.filter((_, k) => k !== i)];
      }
      return [{ productoId: p.id, nombre: p.nombre, producto: p, cantidad: explicita || cantidad !== 1 ? aTexto(cantidad) : "", costo: aTexto(p.costo || ""), vence: "" }, ...ls];
    });
    setTimeout(() => document.querySelector(".compra-tabla tbody tr:first-child input")?.focus(), 30);
  }
  function porCodigo(codigo) {
    const p = elegibles.find((x) => String(x.codigo) === codigo);
    if (p) return agregar(p);
    pitido(true);
    setDesconocido(codigo);
  }
  const cambiar = (id, k, v) => setLineas((ls) => ls.map((l) => (l.productoId === id ? { ...l, [k]: v } : l)));
  const quitar = (id) => setLineas((ls) => ls.filter((l) => l.productoId !== id));

  const total = lineas.reduce((a, l) => a + aNumero(l.cantidad) * aNumero(l.costo), 0);
  const listas = lineas.filter((l) => aNumero(l.cantidad) > 0);

  async function guardar() {
    if (!listas.length) return avisar("Escribe la cantidad de al menos un producto.");
    setGuardando(true);
    try {
      const c = await registrarCompra({
        proveedor, pagoCaja: pagoCaja && !!cajaAbierta, nota,
        items: listas.map((l) => ({ productoId: l.productoId, cantidad: aNumero(l.cantidad), costo: aNumero(l.costo), vence: l.vence || null })),
      });
      avisar(`Compra registrada · ${dinero(c.total)} · ${c.items.length} ${c.items.length === 1 ? "producto" : "productos"} al inventario`, 3500);
      setLineas([]); setProveedor(""); setNota(""); setPagoCaja(false);
      buscador.current?.focus();
    } catch (e) {
      avisar("No se pudo registrar: " + e.message, 4000);
    } finally { setGuardando(false); }
  }

  const totalMes = (compras || []).reduce((a, c) => a + c.total, 0);
  const porProveedor = useMemo(() => {
    const m = new Map();
    for (const c of compras || []) m.set(c.proveedor, (m.get(c.proveedor) || 0) + c.total);
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [compras]);
  const maxProv = porProveedor[0]?.[1] || 1;

  useEffect(() => { buscador.current?.focus(); }, []);

  return (
    <section className="view on">
      <div className="compras">
        <div className="card pad">
          <h2><Truck size={18} style={{ verticalAlign: "-3px", marginRight: 6 }} />Nueva compra</h2>
          <p className="sub" style={{ marginTop: 0 }}>Cuando llegue mercadería, regístrala aquí: se suma al inventario, se actualiza el costo y queda guardada su fecha de vencimiento.</p>
          <div className="grid2">
            <div>
              <label className="l" htmlFor="prov">Proveedor</label>
              <input className="f" id="prov" list="proveedores" value={proveedor} onChange={(e) => setProveedor(e.target.value)} placeholder="Ej. Distribuidora Embol" autoComplete="off" />
              <datalist id="proveedores">{proveedores.map((p) => <option key={p} value={p} />)}</datalist>
            </div>
            <div>
              <label className="l" htmlFor="nota">Nota (opcional)</label>
              <input className="f" id="nota" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Ej. Factura N.º 1234" />
            </div>
          </div>
          <label className="l mt">Productos que llegaron</label>
          <BuscadorProducto ref={buscador} productos={elegibles} alto={50} icono={<ScanBarcode size={20} />}
            placeholder="Escanea el código o escribe el nombre…" onElegir={agregar} onCodigo={porCodigo} />
          {desconocido && (
            <div className="pos-aviso error mt">
              <span className="grow"><b>Producto no registrado</b> · <span className="num">{desconocido}</span></span>
              <button className="btn" onClick={() => setRegistrar(desconocido)}>Registrar producto</button>
              <button className="btn ghost icon" aria-label="Cerrar aviso" onClick={() => setDesconocido(null)}><X size={16} /></button>
            </div>
          )}

          {lineas.length ? (
            <table className="compra-tabla mt">
              <thead><tr><th>Producto</th><th>Cantidad</th><th>Costo unit. (Bs)</th><th>Vence</th><th className="d">Subtotal</th><th aria-label="Quitar" /></tr></thead>
              <tbody>
                {lineas.map((l) => (
                  <tr key={l.productoId}>
                    <td><div className="pos-prod"><MiniaturaProducto producto={l.producto} tam={32} /><span className="ci-name">{l.nombre}</span></div></td>
                    <td><div className="campo-unidad"><input className="f num" inputMode="decimal" value={l.cantidad} placeholder="0" aria-label={"Cantidad de " + l.nombre}
                      onChange={(e) => cambiar(l.productoId, "cantidad", e.target.value.replace(/[^\d.,]/g, ""))} /><span className="sub">{empaque(l.producto)}</span></div></td>
                    <td><input className="f num" inputMode="decimal" value={l.costo} placeholder="0,00" aria-label={"Costo de " + l.nombre}
                      onChange={(e) => cambiar(l.productoId, "costo", e.target.value.replace(/[^\d.,]/g, ""))} /></td>
                    <td><input className="f num" type="date" value={l.vence} aria-label={"Vencimiento de " + l.nombre} onChange={(e) => cambiar(l.productoId, "vence", e.target.value)} /></td>
                    <td className="d num"><b>{dinero(aNumero(l.cantidad) * aNumero(l.costo))}</b></td>
                    <td><button className="btn ghost icon quitar" aria-label={"Quitar " + l.nombre} onClick={() => quitar(l.productoId)}><X size={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="empty" style={{ padding: "26px 10px" }}>
              <div className="ico"><PackagePlus size={34} strokeWidth={1.5} /></div>
              Escanea o busca los productos que llegaron. Escribe la cantidad, el costo y la fecha de vencimiento que trae el empaque.
            </div>
          )}

          <div className="compra-pie mt2">
            <label className="check" title={cajaAbierta ? "" : "Abre la caja para descontar el pago del efectivo"}>
              <input type="checkbox" checked={pagoCaja && !!cajaAbierta} disabled={!cajaAbierta} onChange={(e) => setPagoCaja(e.target.checked)} />
              Pagado con dinero de la caja
            </label>
            <div className="compra-total"><span className="sub">Total de la compra</span><b className="num">{dinero(total)}</b></div>
            <button className="btn primary big" onClick={guardar} disabled={guardando || !listas.length}>
              {guardando ? <span className="spin" /> : "Registrar compra"}
            </button>
          </div>
          {pagoCaja && cajaAbierta && <p className="sub" style={{ margin: "8px 0 0" }}>Este monto se descontará del efectivo esperado al cerrar la caja.</p>}
        </div>

        <div className="compras-der">
          <div className="chips" role="tablist" aria-label="Periodo">
            {MESES.map((m) => <button key={m.id} role="tab" aria-selected={mes === m.id} className={"chip" + (mes === m.id ? " on" : "")} onClick={() => setMes(m.id)}>{m.nombre}</button>)}
          </div>
          <div className="card pad mt">
            <div className="sub">Total comprado</div>
            <div className="num" style={{ fontSize: 26, fontWeight: 750, letterSpacing: "-.02em" }}>{dinero(totalMes)}</div>
            <div className="sub">{(compras || []).length} {(compras || []).length === 1 ? "compra" : "compras"}</div>
            {porProveedor.length > 0 && (
              <ul className="bars mt">
                {porProveedor.map(([n, t]) => (
                  <li key={n}><div className="t"><b>{n}</b><span className="num">{dinero(t)}</span></div>
                    <div className="track"><div className="fill" style={{ width: Math.max(2, (t / maxProv) * 100) + "%", background: "var(--s2)" }} /></div></li>
                ))}
              </ul>
            )}
          </div>
          <div className="card pad mt">
            <h2><ClipboardList size={18} style={{ verticalAlign: "-3px", marginRight: 6 }} />Historial de compras</h2>
            <ul className="slist">
              {compras === null ? null : compras.length ? compras.map((c) => (
                <li key={c.id} className="clic" onClick={() => setDetalle(c)}>
                  <div className="grow">
                    <div>{c.proveedor} {c.pagoCaja && <span className="badge">Caja</span>}</div>
                    <div className="sub num" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {new Date(c.ts).toLocaleDateString("es-BO", { day: "numeric", month: "short" })} · {c.items.map((i) => i.nombre).join(", ")}
                    </div>
                  </div>
                  <b className="num">{dinero(c.total)}</b>
                </li>
              )) : <li><div className="empty" style={{ padding: 20, width: "100%" }}>No hay compras en este periodo.</div></li>}
            </ul>
          </div>
        </div>
      </div>

      {registrar && (
        <ProductoForm producto={{ codigo: registrar }} titulo="Registrar producto" textoGuardar="Guardar y agregar"
          nota="Este código no está en el inventario. Completa los datos y se agregará a la compra (deja el stock en 0)."
          onCerrar={() => setRegistrar(null)}
          onGuardado={(p) => { agregar({ ...p, clave: `${p.id}` }); avisar("Producto registrado"); }} />
      )}
      {detalle && <DetalleCompra compra={detalle} onCerrar={() => setDetalle(null)} />}
    </section>
  );
}
