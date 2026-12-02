import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/database";
import { CATEGORIAS, OTROS, categoriaDe } from "../lib/categorias";
import { dinero } from "../lib/formato";
import { useAvisos } from "../components/Avisos";
import ProductoForm from "../components/ProductoForm";
import { CalendarClock, FileDown, FileSpreadsheet, Package, PackagePlus, TriangleAlert } from "lucide-react";
import Modal from "../components/Modal";
import { plantillaExcel, importarExcel } from "../lib/importarExcel";

function descargar(nombre, blob) {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: nombre }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
import { stockBajo, textoStock, sufijoPrecio, tieneSuelto } from "../lib/unidades";
import { estadoVence, proximoVence, textoDias } from "../lib/vencimientos";
import { EsqueletoFilasProductos, Sk } from "../components/Esqueletos";
import MiniaturaProducto from "../components/MiniaturaProducto";
import { useEnfocarAlEscribir } from "../lib/teclado";


/** Inventario: lista con filtro por categoría y búsqueda; alta y edición de productos. */
export default function Productos() {
  const { avisar } = useAvisos();
  const productos = useLiveQuery(() => db.productos.orderBy("nombre").toArray(), [], null);
  const [q, setQ] = useState("");
  const [categoria, setCategoria] = useState("todas");
  const [filtro, setFiltro] = useState("todos");     // "todos" | "bajo" | "vence"
  const [editando, setEditando] = useState(null);   // {} = nuevo, {id…} = editar
  const [importando, setImportando] = useState(false);
  const [resultado, setResultado] = useState(null);  // resultado de la carga desde Excel
  const busca = useRef(null);
  const archivoExcel = useRef(null);

  const plantilla = async () => descargar("plantilla-productos-mi-tienda.xlsx", await plantillaExcel());
  const elegirExcel = () => archivoExcel.current?.click();
  async function cargarExcel(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setImportando(true);
    try { setResultado(await importarExcel(f)); }
    catch (err) { avisar("No se pudo leer el Excel: " + err.message, 4500); }
    finally { setImportando(false); }
  }
  useEnfocarAlEscribir(busca, !editando);
  useEffect(() => { if (!editando) busca.current?.focus(); }, [editando]);

  // Con el lector USB: Enter con un código abre ese producto, o el formulario de alta si no existe
  function enterBuscar(e) {
    if (e.key !== "Enter") return;
    const v = q.trim();
    if (!v || !productos) return;
    const p = productos.find((x) => String(x.codigo) === v || `${x.codigo}-S` === v);
    if (p) { setEditando(p); setQ(""); }
    else if (/^\d{4,}$/.test(v)) { setEditando({ codigo: v }); setQ(""); }
  }

  // Todas las categorías fijas, con su cantidad de productos
  // Las categorías fijas con su cantidad; "Sin categoría" solo aparece si hay productos así
  const categorias = useMemo(() => {
    const cuenta = (c) => (productos || []).filter((p) => categoriaDe(p) === c).length;
    const lista = CATEGORIAS.map((c) => [c, cuenta(c)]);
    const sin = cuenta(OTROS);
    return sin ? [...lista, [OTROS, sin]] : lista;
  }, [productos]);
  const catFiltro = categoria;

  const lista = (productos || []).filter((p) => {
    const t = q.trim().toLowerCase();
    const okTexto = !t || p.nombre.toLowerCase().includes(t) || String(p.codigo).includes(t);
    const pv = proximoVence(p);
    const okFiltro = filtro === "todos" || (filtro === "bajo" ? stockBajo(p) : pv && estadoVence(pv) !== "ok");
    return okTexto && okFiltro && (catFiltro === "todas" || categoriaDe(p) === catFiltro);
  });

  const fila = (p) => {
    const bajo = stockBajo(p);
    const pv = proximoVence(p);
    const ev = pv && estadoVence(pv);
    return (
      <li key={p.id} onClick={() => setEditando(p)}>
        <MiniaturaProducto producto={p} />
        <div className="pi-nombre">{p.nombre}</div>
        <b className="num pi-precio">{dinero(p.precio)}<span className="sub" style={{ fontWeight: 500 }}>{sufijoPrecio(p)}</span></b>
        <div className="sub num pi-det">
          {tieneSuelto(p) && <span>Suelto {dinero(p.suelto.precio)}</span>}
          {p.costo ? <span>Costo {dinero(p.costo)}</span> : null}
          {pv && <span className={"pi-vence vence-" + ev}><CalendarClock size={12} /> {textoDias(pv)}</span>}
        </div>
        <span className={"badge pi-stock" + (bajo ? " low" : "")}>{bajo && <TriangleAlert size={12} strokeWidth={2.4} />}{textoStock(p)}</span>
      </li>
    );
  };

  const nBajo = (productos || []).filter(stockBajo).length;
  const nVence = (productos || []).filter((p) => { const pv = proximoVence(p); return pv && estadoVence(pv) !== "ok"; }).length;

  return (
    <section className="view on">
      <div className="barra-productos">
        <input ref={busca} className="f" placeholder="Buscar por nombre o pasar el lector…" value={q} autoFocus autoComplete="off"
          onChange={(e) => setQ(e.target.value)} onKeyDown={enterBuscar} aria-label="Buscar producto" />
        <button className="btn primary" onClick={() => setEditando({})} aria-label="Nuevo producto">
          <PackagePlus size={18} /><span className="txt-largo">Nuevo producto</span><span className="txt-corto">Nuevo</span>
        </button>
        <button className="btn" onClick={elegirExcel} disabled={importando} title="Cargar o actualizar productos desde un Excel">
          {importando ? <span className="spin" /> : <FileSpreadsheet size={18} />}<span className="txt-largo">Cargar Excel</span>
        </button>
        <button className="btn icon" onClick={plantilla} aria-label="Descargar plantilla de Excel" title="Descargar plantilla de Excel"><FileDown size={18} /></button>
        <input ref={archivoExcel} type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={cargarExcel} />
      </div>

      {productos && (
        <div className="chips mt" role="tablist" aria-label="Categorías">
          <button role="tab" aria-selected={catFiltro === "todas"} className={"chip" + (catFiltro === "todas" ? " on" : "")} onClick={() => setCategoria("todas")}>
            Todas <span className="chip-n">{productos.length}</span>
          </button>
          {categorias.map(([c, n]) => (
            <button key={c} role="tab" aria-selected={catFiltro === c} className={"chip" + (catFiltro === c ? " on" : "")} onClick={() => setCategoria(c)}>
              {c} <span className="chip-n">{n}</span>
            </button>
          ))}
        </div>
      )}

      <div className="card pad mt">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 4, flexWrap: "wrap" }}>
          <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0 }}>Inventario</h2>
            <div className="seg seg3 filtro-inv" role="radiogroup" aria-label="Mostrar">
              <button role="radio" aria-checked={filtro === "todos"} className={filtro === "todos" ? "on" : ""} onClick={() => setFiltro("todos")}>Todos</button>
              <button role="radio" aria-checked={filtro === "bajo"} className={filtro === "bajo" ? "on" : ""} onClick={() => setFiltro("bajo")}>Stock bajo <span className="chip-n">{nBajo}</span></button>
              <button role="radio" aria-checked={filtro === "vence"} className={filtro === "vence" ? "on" : ""} onClick={() => setFiltro("vence")}>Por vencer <span className="chip-n">{nVence}</span></button>
            </div>
          </div>
          {productos ? <span className="sub">{`${lista.length} ${lista.length === 1 ? "producto" : "productos"}`}</span> : <Sk w={80} h={12} />}
        </div>
        {productos === null ? (
          <ul className="plist"><EsqueletoFilasProductos /></ul>
        ) : productos.length === 0 ? (
          <div className="empty"><div className="ico"><Package size={34} strokeWidth={1.5} /></div>
            <b>Empieza cargando los productos de la tienda</b>
            <div className="inicio-vacio">
              <div className="opcion"><b>1. Con un Excel</b><span className="sub">Descarga la plantilla, llénala con tus productos, precios y stock, y cárgala.</span>
                <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                  <button className="btn" onClick={plantilla}><FileDown size={16} /> Plantilla</button>
                  <button className="btn primary" onClick={elegirExcel}><FileSpreadsheet size={16} /> Cargar Excel</button>
                </div></div>
              <div className="opcion"><b>2. Uno por uno con el lector</b><span className="sub">Pasa el lector por el código de un producto y completa sus datos. También desde “Nuevo producto”.</span>
                <button className="btn" onClick={() => setEditando({})}><PackagePlus size={16} /> Nuevo producto</button></div>
            </div>
          </div>
        ) : lista.length === 0 ? (
          <div className="empty">{q ? <>Nada coincide con “{q}”.</> : "No hay productos en esta categoría."}</div>
        ) : (
          <ul className="plist">{lista.map(fila)}</ul>
        )}
      </div>

      {resultado && (
        <Modal abierto onCerrar={() => setResultado(null)} titulo="Productos cargados desde Excel"
          nota={`${resultado.nuevos} ${resultado.nuevos === 1 ? "producto nuevo" : "productos nuevos"} · ${resultado.actualizados} ${resultado.actualizados === 1 ? "actualizado" : "actualizados"}`}>
          {resultado.errores.length > 0 ? (
            <>
              <p className="sub" style={{ marginBottom: 0 }}>Estas filas no se cargaron. Corrígelas en el Excel y vuelve a cargarlo (lo ya cargado no se duplica):</p>
              <ul className="importar-res">{resultado.errores.map((x) => <li key={x}>{x}</li>)}</ul>
            </>
          ) : <p className="sub">Todo se cargó correctamente.</p>}
          <div className="acts"><button className="btn primary" onClick={() => setResultado(null)}>Listo</button></div>
        </Modal>
      )}

      {editando && (
        <ProductoForm producto={editando} onCerrar={() => setEditando(null)}
          onGuardado={() => avisar(editando.id ? "Cambios guardados" : "Producto guardado")}
          nota={!editando.id && editando.codigo ? "Este código no está registrado. Completa los datos del producto." : undefined} />
      )}
    </section>
  );
}
