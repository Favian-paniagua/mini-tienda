import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/database";
import { darDeBaja } from "../db/repositorio";
import { dinero } from "../lib/formato";
import { useAvisos } from "../components/Avisos";
import MiniaturaProducto from "../components/MiniaturaProducto";
import { textoStock, factorDe } from "../lib/unidades";
import { lotesDe, estadoVence, textoDias, fechaCorta, AVISO_DIAS, MES_DIAS } from "../lib/vencimientos";
import { CalendarClock, CalendarX2, CircleCheck, PackageMinus } from "lucide-react";

const GRUPOS = [
  { id: "vencido", titulo: "Vencidos", nota: "Retíralos del estante para no venderlos." },
  { id: "pronto", titulo: `Vencen en los próximos ${AVISO_DIAS} días`, nota: "Conviene venderlos primero o hacer una oferta." },
  { id: "mes", titulo: `Vencen en los próximos ${MES_DIAS} días`, nota: "" },
  { id: "ok", titulo: "Más adelante", nota: "" },
];

const valorLote = (l) => (l.cantidad / factorDe(l.producto, "principal")) * (l.producto.costo || 0);

/** Vencimientos: todos los productos con fecha, agrupados por cuánto falta, y retiro de los vencidos. */
export default function Vencimientos() {
  const { avisar, confirmar } = useAvisos();
  const productos = useLiveQuery(() => db.productos.toArray(), [], null);
  const inicioMes = useMemo(() => { const h = new Date(); return new Date(h.getFullYear(), h.getMonth(), 1).getTime(); }, []);
  const bajas = useLiveQuery(() => db.bajas.where("ts").aboveOrEqual(inicioMes).reverse().sortBy("ts"), [inicioMes], []);
  const [verTodo, setVerTodo] = useState(false);

  const grupos = useMemo(() => {
    const lotes = lotesDe(productos || []);
    return Object.fromEntries(GRUPOS.map((g) => [g.id, lotes.filter((l) => estadoVence(l.vence) === g.id)]));
  }, [productos]);

  async function retirar(l) {
    const ok = await confirmar("¿Retirar del inventario?",
      `${textoStock({ ...l.producto, stock: l.cantidad })} de “${l.producto.nombre}” (vence ${fechaCorta(l.vence)}) se descontarán del stock y se anotarán como pérdida de ${dinero(valorLote(l))}.`,
      { boton: "Retirar", peligro: true });
    if (!ok) return;
    await darDeBaja(l.producto.id, l.vence);
    avisar("Retirado del inventario");
  }

  if (!productos) return <section className="view on" />;
  const enRiesgo = [...grupos.vencido, ...grupos.pronto].reduce((a, l) => a + valorLote(l), 0);
  const perdidaMes = bajas.reduce((a, b) => a + b.costo, 0);

  return (
    <section className="view on">
      <div className="kpis">
        <div className="card kpi"><div className="k">Vencidos</div><div className="v num" style={{ color: grupos.vencido.length ? "var(--critical)" : undefined }}>{grupos.vencido.length}</div><div className="d">{grupos.vencido.length ? "por retirar" : "Ninguno"}</div></div>
        <div className="card kpi"><div className="k">Vencen en {AVISO_DIAS} días</div><div className="v num" style={{ color: grupos.pronto.length ? "var(--warning-ink)" : undefined }}>{grupos.pronto.length}</div><div className="d">productos para vender primero</div></div>
        <div className="card kpi"><div className="k">Mercadería en riesgo</div><div className="v num">{dinero(enRiesgo)}</div><div className="d">a precio de costo</div></div>
        <div className="card kpi"><div className="k">Pérdida por vencidos</div><div className="v num">{dinero(perdidaMes)}</div><div className="d">este mes · {bajas.length} {bajas.length === 1 ? "retiro" : "retiros"}</div></div>
      </div>

      <div className="vence-grid mt">
        <div>
          {GRUPOS.filter((g) => g.id !== "ok" || verTodo).map((g) => (
            <div key={g.id} className={"card pad grupo-vence vence-" + g.id} style={{ marginBottom: 16 }}>
              <h2>{g.id === "vencido" ? <CalendarX2 size={18} /> : <CalendarClock size={18} />} {g.titulo} <span className="chip-n">{grupos[g.id].length}</span></h2>
              {g.nota && grupos[g.id].length > 0 && <p className="sub" style={{ margin: "-4px 0 6px" }}>{g.nota}</p>}
              <ul className="slist">
                {grupos[g.id].length ? grupos[g.id].map((l) => (
                  <li key={l.producto.id + l.vence}>
                    <MiniaturaProducto producto={l.producto} tam={38} />
                    <div className="grow">
                      <div>{l.producto.nombre}</div>
                      <div className="sub num">{textoStock({ ...l.producto, stock: l.cantidad })} · vence {fechaCorta(l.vence)}</div>
                    </div>
                    <span className={"badge vence-badge vence-" + g.id}>{textoDias(l.vence)}</span>
                    {g.id === "vencido" && <button className="btn danger" style={{ minHeight: 36, padding: "6px 12px", fontSize: 13 }} onClick={() => retirar(l)}><PackageMinus size={15} /> Retirar</button>}
                  </li>
                )) : (
                  <li><div className="sub" style={{ padding: "8px 0", display: "flex", alignItems: "center", gap: 6 }}><CircleCheck size={16} color="var(--good)" />
                    {g.id === "vencido" ? "No hay productos vencidos." : "Nada en este grupo."}</div></li>
                )}
              </ul>
            </div>
          ))}
          <button className="btn" onClick={() => setVerTodo((v) => !v)}>{verTodo ? "Ocultar los que vencen más adelante" : `Ver también los que vencen más adelante (${grupos.ok.length})`}</button>
        </div>

        <div className="card pad">
          <h2>Retirados este mes</h2>
          <ul className="slist">
            {bajas.length ? bajas.map((b) => (
              <li key={b.id}>
                <div className="grow">
                  <div>{b.nombre}</div>
                  <div className="sub num">{new Date(b.ts).toLocaleDateString("es-BO", { day: "numeric", month: "short" })} · {b.motivo}{b.vence ? ` (venció ${fechaCorta(b.vence)})` : ""}</div>
                </div>
                <b className="num neg">−{dinero(b.costo)}</b>
              </li>
            )) : <li><div className="sub" style={{ padding: "8px 0" }}>Sin retiros este mes.</div></li>}
          </ul>
          <p className="sub" style={{ marginBottom: 0 }}>
            La fecha de vencimiento se anota al registrar cada <b>compra</b>. Al vender, el sistema descuenta primero lo que vence antes.
          </p>
        </div>
      </div>
    </section>
  );
}
