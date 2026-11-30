import { useEffect, useRef, useState } from "react";
import Modal from "./Modal";
import { useAvisos } from "./Avisos";
import { aNumero } from "../lib/formato";
import { guardarProducto, eliminarProducto } from "../db/repositorio";
import { CATEGORIAS } from "../lib/categorias";
import { CalendarClock, ImagePlus, ScanBarcode, X } from "lucide-react";
import { UNIDADES, tieneSuelto, textoStock } from "../lib/unidades";
import { estadoVence, fechaCorta, textoDias } from "../lib/vencimientos";
import { prepararImagen } from "../lib/imagen";

const aTexto = (n) => (n == null || n === "" ? "" : String(n).replace(".", ","));

/**
 * Crear o editar un producto.
 * producto: datos iniciales (con id si se edita). onGuardado(producto) se llama al guardar.
 */
export default function ProductoForm({ producto, titulo, nota, textoGuardar, onCerrar, onGuardado }) {
  const editando = !!producto?.id;
  const { avisar, confirmar } = useAvisos();
  const conSuelto = tieneSuelto(producto);
  const porPaq = conSuelto ? producto.suelto.porPaquete : 20;
  const stock0 = producto?.stock ?? "";
  const [f, setF] = useState({
    unidad: producto?.unidad || "u",
    vendeSuelto: conSuelto,
    porPaquete: aTexto(porPaq),
    precioSuelto: aTexto(conSuelto ? producto.suelto.precio : ""),
    // con venta suelta, el stock se escribe en cajetillas + sueltos
    paquetes: conSuelto && stock0 !== "" ? String(Math.floor(stock0 / porPaq)) : "",
    sueltos: conSuelto && stock0 !== "" ? aTexto(Math.round((stock0 % porPaq) * 1000) / 1000) : "",
    vence: "",
    codigo: producto?.codigo ?? "",
    nombre: producto?.nombre ?? "",
    // al crear se elige; al editar se mantiene la actual (si ya no existe en la lista, hay que elegir otra)
    categoria: producto?.id && CATEGORIAS.includes(producto.categoria) ? producto.categoria : "",
    precio: aTexto(producto?.precio),
    costo: aTexto(producto?.costo),
    stock: aTexto(stock0),
    minimo: producto?.minimo ?? 5,
    imagen: producto?.imagen instanceof Blob ? producto.imagen : null,
  });
  const archivo = useRef(null);
  const [vistaPrevia, setVistaPrevia] = useState(null);
  const [cargandoImg, setCargandoImg] = useState(false);

  // URL temporal para mostrar la foto elegida
  useEffect(() => {
    if (!f.imagen) { setVistaPrevia(null); return; }
    const url = URL.createObjectURL(f.imagen);
    setVistaPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [f.imagen]);

  async function elegirImagen(e) {
    const a = e.target.files?.[0];
    e.target.value = "";
    if (!a) return;
    setCargandoImg(true);
    try { const imagen = await prepararImagen(a); setF((x) => ({ ...x, imagen })); }
    catch (err) { setError(err.message); }
    finally { setCargandoImg(false); }
  }
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const nombreRef = useRef(null);
  const cambiar = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const vende = f.unidad === "u" && f.vendeSuelto;      // se vende por cajetilla y suelto
  const lotes = editando ? (producto.lotes || []) : [];


  async function guardar(e) {
    e.preventDefault();
    if (!f.codigo.trim()) return setError("Falta el código.");
    if (!f.nombre.trim()) return setError("Falta el nombre.");
    if (!f.categoria) return setError("Elige una categoría.");
    if (aNumero(f.precio) <= 0) return setError("Pon un precio de venta mayor a 0.");
    const suelto = f.unidad === "u" && f.vendeSuelto;
    if (suelto && (aNumero(f.porPaquete) < 2 || aNumero(f.precioSuelto) <= 0)) return setError("Completa cuántas unidades trae y el precio por unidad suelta.");
    const stock = suelto ? aNumero(f.paquetes) * Math.round(aNumero(f.porPaquete)) + aNumero(f.sueltos) : aNumero(f.stock);
    setGuardando(true);
    try {
      const p = await guardarProducto(
        {
          ...f, precio: aNumero(f.precio), costo: aNumero(f.costo), stock, minimo: aNumero(f.minimo),
          suelto: suelto ? { porPaquete: aNumero(f.porPaquete), precio: aNumero(f.precioSuelto) } : null,
        },
        producto?.id
      );
      onGuardado?.(p);
      onCerrar();
    } catch (err) {
      setError(err.message || "No se pudo guardar.");
      setGuardando(false);
    }
  }

  async function borrar() {
    const ok = await confirmar("¿Eliminar producto?", `“${producto.nombre}” se quitará del inventario. Las ventas ya registradas no cambian.`, { boton: "Eliminar", peligro: true });
    if (!ok) return;
    await eliminarProducto(producto.id);
    avisar("Producto eliminado");
    onCerrar();
  }

  return (
    <>
      <Modal abierto arriba onCerrar={onCerrar} titulo={titulo || (editando ? "Editar producto" : "Nuevo producto")} nota={nota}>
        <form onSubmit={guardar} noValidate className="mt2">
          <div className="foto-prod">
            <div className="foto-marco">
              <button type="button" className={"foto-caja" + (vistaPrevia ? " con-foto" : "")} onClick={() => archivo.current?.click()}
                aria-label={vistaPrevia ? "Cambiar imagen del producto" : "Agregar imagen del producto"}>
                {cargandoImg ? <span className="spin" /> : vistaPrevia ? <img src={vistaPrevia} alt="" /> : <ImagePlus size={26} strokeWidth={1.8} />}
              </button>
              {vistaPrevia && (
                <button type="button" className="foto-quitar" aria-label="Quitar imagen" onClick={() => setF((x) => ({ ...x, imagen: null }))}><X size={14} strokeWidth={2.5} /></button>
              )}
            </div>
            <span className="sub">{vistaPrevia ? "Haz clic en la imagen para cambiarla" : "Agregar imagen"}</span>
            <input ref={archivo} className="hidden-input" type="file" accept="image/*" onChange={elegirImagen} />
          </div>
          <label className="l" htmlFor="f_codigo">Código de barras</label>
          <div className="campo-ico">
            <ScanBarcode size={20} aria-hidden="true" />
            <input className="f num" id="f_codigo" value={f.codigo} onChange={cambiar("codigo")} placeholder="Pasa el lector o escribe el código"
              autoFocus={!f.codigo} autoComplete="off"
              // El lector USB termina con Enter: en vez de enviar el formulario, pasa al nombre
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); nombreRef.current?.focus(); } }} />
          </div>
          <label className="l mt" htmlFor="f_nombre">Nombre</label>
          <input ref={nombreRef} className="f" id="f_nombre" autoFocus={!!f.codigo} value={f.nombre} onChange={cambiar("nombre")} placeholder="Ej. Coca-Cola 2 L" />
          <label className="l mt" htmlFor="f_cat">Categoría</label>
          <select className={"f select" + (f.categoria ? "" : " vacio")} id="f_cat" value={f.categoria} onChange={cambiar("categoria")}>
            {!f.categoria && <option value="" disabled>Elige una categoría</option>}
            {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="l mt" htmlFor="f_unidad">Se vende</label>
          <div className="seg seg3" id="f_unidad" role="radiogroup">
            {Object.entries(UNIDADES).map(([id, u]) => (
              <button type="button" key={id} role="radio" aria-checked={f.unidad === id} className={f.unidad === id ? "on" : ""}
                onClick={() => setF({ ...f, unidad: id })}>{u.nombre}</button>
            ))}
          </div>
          {f.unidad === "u" && (
            <label className="check mt">
              <input type="checkbox" checked={f.vendeSuelto} onChange={(e) => setF({ ...f, vendeSuelto: e.target.checked })} />
              También se vende suelto (ej. cigarros por unidad)
            </label>
          )}
          <div className="grid2 mt">
            <div><label className="l" htmlFor="f_precio">{f.unidad === "kg" ? "Precio por kilo (Bs)" : f.unidad === "lb" ? "Precio por libra (Bs)" : vende ? "Precio cajetilla (Bs)" : "Precio de venta (Bs)"}</label><input className="f num" id="f_precio" inputMode="decimal" value={f.precio} onChange={cambiar("precio")} placeholder="0,00" /></div>
            <div><label className="l" htmlFor="f_costo">{f.unidad === "u" ? (vende ? "Costo cajetilla (Bs)" : "Costo (Bs)") : `Costo por ${f.unidad === "kg" ? "kilo" : "libra"} (Bs)`}</label><input className="f num" id="f_costo" inputMode="decimal" value={f.costo} onChange={cambiar("costo")} placeholder="0,00" /></div>
            {vende && <>
              <div><label className="l" htmlFor="f_porpaq">Unidades por cajetilla</label><input className="f num" id="f_porpaq" inputMode="numeric" value={f.porPaquete} onChange={cambiar("porPaquete")} placeholder="20" /></div>
              <div><label className="l" htmlFor="f_psuelto">Precio suelto (Bs)</label><input className="f num" id="f_psuelto" inputMode="decimal" value={f.precioSuelto} onChange={cambiar("precioSuelto")} placeholder="1,00" /></div>
            </>}
            {vende ? <>
              <div><label className="l" htmlFor="f_paq">Cajetillas en stock</label><input className="f num" id="f_paq" inputMode="numeric" value={f.paquetes} onChange={cambiar("paquetes")} placeholder="0" /></div>
              <div><label className="l" htmlFor="f_sue">+ Sueltos</label><input className="f num" id="f_sue" inputMode="numeric" value={f.sueltos} onChange={cambiar("sueltos")} placeholder="0" /></div>
            </> : (
              <div><label className="l" htmlFor="f_stock">Stock actual {f.unidad !== "u" ? `(${f.unidad})` : ""}</label><input className="f num" id="f_stock" inputMode="decimal" value={f.stock} onChange={cambiar("stock")} placeholder="0" /></div>
            )}
            <div><label className="l" htmlFor="f_min">Avisar si baja de {vende ? "(cajetillas)" : f.unidad !== "u" ? `(${f.unidad})` : ""}</label><input className="f num" id="f_min" inputMode="decimal" value={aTexto(f.minimo)} onChange={cambiar("minimo")} /></div>
            {!lotes.length && (
              <div><label className="l" htmlFor="f_vence">Vence (opcional)</label><input className="f num" id="f_vence" type="date" value={f.vence} onChange={cambiar("vence")} /></div>
            )}
          </div>
          {lotes.length > 0 && (
            <div className="lotes-form mt">
              <span className="l"><CalendarClock size={14} /> Fechas de vencimiento en stock</span>
              <ul>
                {lotes.map((l) => (
                  <li key={l.vence} className={"vence-" + estadoVence(l.vence)}>
                    <span className="num">{fechaCorta(l.vence)}</span>
                    <span className="sub num">{textoStock({ ...producto, stock: l.cantidad })}</span>
                    <span className="vence-dias">{textoDias(l.vence)}</span>
                  </li>
                ))}
              </ul>
              <p className="sub" style={{ margin: "4px 0 0" }}>Las fechas nuevas se registran al cargar una compra.</p>
            </div>
          )}
          <p className="sub" style={{ color: "var(--critical)", minHeight: "1em", margin: "10px 0 0" }}>{error}</p>
          <div className="acts">
            {editando && <button type="button" className="btn danger" style={{ flex: "0 0 auto" }} onClick={borrar}>Eliminar</button>}
            <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
            <button type="submit" className="btn primary" disabled={guardando}>{guardando ? <span className="spin" /> : textoGuardar || "Guardar"}</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
