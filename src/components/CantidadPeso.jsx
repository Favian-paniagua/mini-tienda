import { useEffect, useRef, useState } from "react";
import Modal from "./Modal";
import { aNumero, dinero } from "../lib/formato";
import { textoCantidad } from "../lib/unidades";
import { Scale, Coins } from "lucide-react";

const RAPIDOS = {
  kg: [0.25, 0.5, 1, 2, 5],
  lb: [0.25, 0.5, 0.75, 1, 2],
};

/**
 * Ventana para vender por peso (arroz por kilo, coca por libra…).
 * Se puede escribir el peso o el monto en Bs ("deme 5 Bs de arroz").
 * Teclado: Tab cambia de modo · Enter confirma · Esc cancela.
 */
export default function CantidadPeso({ producto, inicial, onCerrar, onConfirmar }) {
  const u = producto.unidad;
  const [modo, setModo] = useState("peso");
  const [valor, setValor] = useState(inicial ? String(inicial).replace(".", ",") : "");
  const campo = useRef(null);
  useEffect(() => { campo.current?.focus(); campo.current?.select(); }, [modo]);

  const n = aNumero(valor);
  const cantidad = modo === "peso" ? Math.round(n * 1000) / 1000 : Math.round((n / producto.precio) * 1000) / 1000;
  const importe = modo === "peso" ? cantidad * producto.precio : n;
  const ok = cantidad > 0;

  const confirmar = () => ok && onConfirmar(cantidad);
  function teclas(e) {
    if (e.key === "Enter") { e.preventDefault(); confirmar(); }
    if (e.key === "Tab") { e.preventDefault(); setModo((m) => (m === "peso" ? "monto" : "peso")); setValor(""); }
  }

  return (
    <Modal abierto arriba onCerrar={onCerrar} titulo={producto.nombre} nota={`${dinero(producto.precio)} el ${u === "kg" ? "kilo" : "libra"}`}>
      <div onKeyDown={teclas}>
        <div className="seg seg2 mt2">
          <button className={modo === "peso" ? "on" : ""} onClick={() => { setModo("peso"); setValor(""); }}><Scale size={16} /> Por peso ({u})</button>
          <button className={modo === "monto" ? "on" : ""} onClick={() => { setModo("monto"); setValor(""); }}><Coins size={16} /> Por monto (Bs)</button>
        </div>
        <label className="l mt2" htmlFor="peso">{modo === "peso" ? `Cantidad en ${u === "kg" ? "kilos" : "libras"}` : "Monto que pide el cliente (Bs)"}</label>
        <input ref={campo} id="peso" className="f num cobro-input" inputMode="decimal" placeholder={modo === "peso" ? "0,5" : "5"}
          value={valor} onChange={(e) => setValor(e.target.value.replace(/[^\d.,]/g, ""))} />
        <div className="quick">
          {modo === "peso"
            ? RAPIDOS[u].map((v) => <button key={v} onClick={() => setValor(String(v).replace(".", ","))}>{textoCantidad({ cantidad: v, unidad: u })}</button>)
            : [1, 2, 5, 10, 20].map((v) => <button key={v} onClick={() => setValor(String(v))}>Bs {v}</button>)}
        </div>
        <div className="change">
          <span>{ok ? textoCantidad({ cantidad, unidad: u }) : "—"}</span>
          <b className="num">{dinero(importe)}</b>
        </div>
        <div className="acts">
          <button className="btn" onClick={onCerrar}>Cancelar <kbd className="kbd">Esc</kbd></button>
          <button className="btn primary" onClick={confirmar} disabled={!ok}>Agregar <kbd className="kbd">Enter</kbd></button>
        </div>
      </div>
    </Modal>
  );
}
