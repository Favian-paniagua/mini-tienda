import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { db } from "../db/database";
import { anularVenta } from "../db/repositorio";
import { dinero } from "../lib/formato";
import { RANGOS, METODOS, periodo, nombrePeriodo, archivoPeriodo, agrupacion, entre, resumen, serie, masVendidos, porMetodo } from "../lib/estadisticas";
import { descargar } from "../lib/descargar";
import { leerConfig } from "../lib/config";
import { claveDia } from "../lib/formato";
import { useAvisos } from "../components/Avisos";
import { ArrowDown, ArrowUp, CalendarClock, CircleCheck, FileDown, Printer, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { stockBajo, stockPrincipal, textoStock, textoCantidad } from "../lib/unidades";
import { lotesDe, estadoVence, textoDias } from "../lib/vencimientos";
import { imprimirRecibo, numeroVenta } from "../lib/recibo";
import { EsqueletoDashboard } from "../components/Esqueletos";

function Variacion({ actual, anterior, etiqueta }) {
  if (!anterior) return <div className="d">{actual ? `Sin ventas ${etiqueta}` : " "}</div>;
  const pct = ((actual - anterior) / Math.abs(anterior)) * 100;
  const sube = pct >= 0;
  return <div className={"d " + (sube ? "up" : "down")}>{sube ? <ArrowUp size={12} strokeWidth={2.5} /> : <ArrowDown size={12} strokeWidth={2.5} />} {Math.abs(pct).toFixed(0)}% vs {etiqueta}</div>;
}

function TooltipVentas({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div style={{ background: "var(--text)", color: "var(--bg)", padding: "8px 10px", borderRadius: 8, fontSize: 12 }}>
      <div style={{ opacity: 0.8 }}>{d.detalle}</div>
      <b className="num">{dinero(d.total)}</b>
    </div>
  );
}

/** Resumen de ventas: totales, gráfico, más vendidos, formas de pago, stock bajo y últimas ventas. */
export default function Dashboard() {
  const { avisar, confirmar } = useAvisos();
  const [rango, setRango] = useState("semana");
  // Rango de fechas personalizado (los dos días incluidos); por defecto, del 1 del mes a hoy
  const [desde, setDesde] = useState(() => { const h = new Date(); return claveDia(new Date(h.getFullYear(), h.getMonth(), 1)); });
  const [hasta, setHasta] = useState(() => claveDia(new Date()));
  const p = useMemo(() => periodo(rango, { desde, hasta }), [rango, desde, hasta]);
  const modo = agrupacion(rango, p);
  const hoyClave = claveDia(new Date());

  const [exportando, setExportando] = useState(false);
  async function exportarPdf() {
    setExportando(true);
    try {
      const { generarPdfPeriodo } = await import("../lib/reportePeriodo");
      const [a, b] = [p.inicio.getTime(), p.fin.getTime()];
      const [cierres, comprasP, bajas] = await Promise.all([
        db.cierres.where("ts").between(a, b, true, false).sortBy("ts"),
        db.compras.where("ts").between(a, b, true, false).sortBy("ts"),
        db.bajas.where("ts").between(a, b, true, false).sortBy("ts"),
      ]);
      const titulo = nombrePeriodo(rango, p);
      const negocio = leerConfig().negocio || "Mi Tienda";
      const prefijo = negocio.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "mi-tienda";
      descargar(`${prefijo}-ventas-${archivoPeriodo(rango, p)}.pdf`,
        await generarPdfPeriodo({ rango, p, titulo, ventas, compras: comprasP, bajas, cierres, nombreNegocio: negocio }));
      avisar("PDF descargado: " + titulo);
    } catch (e) {
      avisar("No se pudo crear el PDF: " + e.message, 4500);
    } finally { setExportando(false); }
  }

  // Se cargan el periodo actual y el anterior (para comparar)
  const ventas = useLiveQuery(() => db.ventas.where("ts").aboveOrEqual(p.inicioPrev.getTime()).toArray(), [p.inicioPrev.getTime()], null);
  const productos = useLiveQuery(() => db.productos.toArray(), [], []);
  const compras = useLiveQuery(() => db.compras.where("ts").between(p.inicio.getTime(), p.fin.getTime()).toArray(), [p.inicio.getTime(), p.fin.getTime()], []);
  const bajasP = useLiveQuery(() => db.bajas.where("ts").between(p.inicio.getTime(), p.fin.getTime()).toArray(), [p.inicio.getTime(), p.fin.getTime()], []);

  const datos = useMemo(() => {
    if (!ventas) return null;
    const actual = entre(ventas, p.inicio, p.fin);
    return {
      actual,
      A: resumen(actual),
      B: resumen(entre(ventas, p.inicioPrev, p.finPrev)),
      serie: serie(rango, actual, p),
      top: masVendidos(actual),
      metodos: porMetodo(actual),
      recientes: [...actual].sort((a, b) => b.ts - a.ts).slice(0, 15),
    };
  }, [ventas, p, rango]);

  const bajos = productos.filter(stockBajo).sort((a, b) => stockPrincipal(a) / (a.minimo || 1) - stockPrincipal(b) / (b.minimo || 1)).slice(0, 10);
  const porVencer = lotesDe(productos).filter((l) => estadoVence(l.vence) !== "ok").slice(0, 8);
  const totalCompras = compras.reduce((a, c) => a + c.total, 0);
  const perdida = bajasP.reduce((a, b) => a + b.costo, 0);

  async function anular(v) {
    const ok = await confirmar("¿Anular esta venta?", `Se borrará la venta de ${dinero(v.total)} y se devolverán los productos al stock.`, { boton: "Anular venta", peligro: true });
    if (!ok) return;
    await anularVenta(v.id);
    avisar("Venta anulada");
  }

  async function reimprimir(v) {
    try { await imprimirRecibo(v, { copia: true }); }
    catch (e) { avisar("No se pudo imprimir: " + e.message, 4000); }
  }

  if (!datos) return <EsqueletoDashboard />;
  const { A, B } = datos;
  const totalMetodos = datos.metodos.reduce((a, m) => a + m.total, 0);
  const maxTop = datos.top[0]?.total || 1;

  return (
    <section className="view on">
      <div className="dash-barra">
        <div className="chips" role="tablist" aria-label="Periodo">
          {RANGOS.map((r) => (
            <button key={r.id} role="tab" aria-selected={rango === r.id} className={"chip" + (rango === r.id ? " on" : "")} onClick={() => setRango(r.id)}>{r.nombre}</button>
          ))}
        </div>
        {rango === "rango" && (
          <div className="dash-fechas">
            <label htmlFor="d_desde">Desde</label>
            <input id="d_desde" className="f num" type="date" value={desde} max={hasta || hoyClave} onChange={(e) => e.target.value && setDesde(e.target.value)} />
            <label htmlFor="d_hasta">Hasta</label>
            <input id="d_hasta" className="f num" type="date" value={hasta} min={desde} max={hoyClave} onChange={(e) => e.target.value && setHasta(e.target.value)} />
          </div>
        )}
        <span className="sub dash-periodo">{nombrePeriodo(rango, p)}</span>
        <button className="btn" onClick={exportarPdf} disabled={exportando}>
          {exportando ? <span className="spin" /> : <FileDown size={18} />} Exportar PDF
        </button>
      </div>

      <div className="kpis mt">
        <div className="card kpi"><div className="k">Ventas</div><div className="v num">{dinero(A.total)}</div><Variacion actual={A.total} anterior={B.total} etiqueta={p.etiquetaPrev} /></div>
        <div className="card kpi"><div className="k">Ganancia estimada</div><div className="v num">{A.tieneCosto ? dinero(A.ganancia) : "—"}</div>
          <div className="d">{A.tieneCosto ? `${A.total ? Math.round((A.ganancia / A.total) * 100) : 0}% de margen` : "Registra el costo de tus productos"}</div></div>
        <div className="card kpi"><div className="k">N.º de ventas</div><div className="v num">{A.n.toLocaleString("es-BO")}</div><Variacion actual={A.n} anterior={B.n} etiqueta={p.etiquetaPrev} /></div>
        <div className="card kpi"><div className="k">Ticket promedio</div><div className="v num">{dinero(A.ticket)}</div><div className="d">{A.unidades.toLocaleString("es-BO")} artículos vendidos</div></div>
      </div>

      <div className="dgrid mt">
        <div className="card pad">
          <h2>{modo === "hora" ? "Ventas por hora" : modo === "mes" ? "Ventas por mes" : "Ventas por día"} <span className="sub" style={{ fontWeight: 400 }}>en Bs</span></h2>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={datos.serie} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="etiqueta" tickLine={false} axisLine={{ stroke: "var(--border)" }} tick={{ fill: "var(--muted)", fontSize: 11 }} interval="preserveStartEnd" minTickGap={12} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--muted)", fontSize: 11 }} width={44} tickCount={5}
                  tickFormatter={(v) => Number(v).toLocaleString("es-BO")} />
                <Tooltip content={<TooltipVentas />} cursor={{ fill: "var(--surface-2)" }} />
                <Bar dataKey="total" fill="var(--s1)" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <details className="tbl">
            <summary>Ver como tabla</summary>
            <table>
              <thead><tr><th>{modo === "hora" ? "Hora" : modo === "mes" ? "Mes" : "Día"}</th><th>Ventas</th></tr></thead>
              <tbody>{datos.serie.map((s) => <tr key={s.detalle}><td>{s.detalle}</td><td className="num">{dinero(s.total)}</td></tr>)}</tbody>
            </table>
          </details>
        </div>

        <div className="card pad">
          <h2>Productos más vendidos</h2>
          <ul className="bars">
            {datos.top.length ? datos.top.map((t) => (
              <li key={t.nombre + (t.presentacion || "")}>
                <div className="t"><b>{t.nombre}</b><span className="num">{textoCantidad(t)} · {dinero(t.total)}</span></div>
                <div className="track"><div className="fill" style={{ width: Math.max(2, (t.total / maxTop) * 100) + "%" }} /></div>
              </li>
            )) : <li><div className="empty" style={{ padding: 20 }}>Sin ventas en este periodo.</div></li>}
          </ul>
        </div>

        <div className="card pad">
          <h2>Formas de pago</h2>
          {totalMetodos ? (
            <>
              <div className="stack" role="img" aria-label="Reparto por forma de pago">
                {datos.metodos.filter((m) => m.total > 0).map((m) => <div key={m.id} style={{ width: (m.total / totalMetodos) * 100 + "%", background: m.color }} title={`${m.nombre}: ${dinero(m.total)}`} />)}
              </div>
              <ul className="legend">
                {datos.metodos.map((m) => (
                  <li key={m.id}><i style={{ background: m.color }} />{m.nombre}
                    <span className="num">{dinero(m.total)} · {Math.round((m.total / totalMetodos) * 100)}% · {m.n} {m.n === 1 ? "venta" : "ventas"}</span></li>
                ))}
              </ul>
            </>
          ) : <div className="empty" style={{ padding: 20 }}>Sin ventas en este periodo.</div>}
        </div>

        <div className="card pad">
          <h2>Stock bajo</h2>
          <ul className="slist">
            {!productos.length ? <li><div className="empty" style={{ padding: 16, width: "100%" }}>Agrega productos para ver alertas de stock.</div></li>
              : bajos.length ? bajos.map((x) => (
                <li key={x.id}><div className="grow"><div>{x.nombre}</div><div className="sub">Avisar bajo {textoStock({ ...x, stock: (x.minimo || 0) * (x.suelto?.porPaquete || 1) })}</div></div>
                  <span className="badge low"><TriangleAlert size={12} strokeWidth={2.4} />{textoStock(x)}</span></li>
              )) : <li><div className="sub" style={{ padding: "8px 0", display: "flex", alignItems: "center", gap: 6 }}><CircleCheck size={16} color="var(--good)" /> Todo el inventario está sobre el mínimo.</div></li>}
          </ul>
        </div>

        <div className="card pad">
          <h2>Vencimientos próximos</h2>
          <ul className="slist">
            {porVencer.length ? porVencer.map((l) => (
              <li key={l.producto.id + l.vence}><div className="grow"><div>{l.producto.nombre}</div><div className="sub num">{textoStock({ ...l.producto, stock: l.cantidad })}</div></div>
                <span className={"badge vence-badge vence-" + estadoVence(l.vence)}><CalendarClock size={12} strokeWidth={2.4} />{textoDias(l.vence)}</span></li>
            )) : <li><div className="sub" style={{ padding: "8px 0", display: "flex", alignItems: "center", gap: 6 }}><CircleCheck size={16} color="var(--good)" /> Nada vence en los próximos 30 días.</div></li>}
          </ul>
          <Link className="btn ghost mt" to="/vencimientos">Ver todos los vencimientos</Link>
        </div>

        <div className="card pad">
          <h2>Compras y pérdidas</h2>
          <div className="resumen-compras">
            <div><span className="sub">Compras de mercadería</span><b className="num">{dinero(totalCompras)}</b><span className="sub">{compras.length} {compras.length === 1 ? "compra" : "compras"}</span></div>
            <div><span className="sub">Vendido − comprado</span><b className="num" style={{ color: A.total - totalCompras >= 0 ? "var(--good-ink)" : "var(--critical)" }}>{dinero(A.total - totalCompras)}</b><span className="sub">flujo del periodo</span></div>
            <div><span className="sub">Pérdida por vencidos</span><b className="num" style={{ color: perdida ? "var(--critical)" : undefined }}>{dinero(perdida)}</b><span className="sub">{bajasP.length} {bajasP.length === 1 ? "retiro" : "retiros"}</span></div>
          </div>
          <Link className="btn ghost mt" to="/compras">Ver compras</Link>
        </div>

        <div className="card pad" style={{ gridColumn: "1 / -1" }}>
          <h2>Últimas ventas</h2>
          <ul className="slist">
            {datos.recientes.length ? datos.recientes.map((v) => {
              const d = new Date(v.ts);
              const cuando = modo === "hora"
                ? d.toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" })
                : d.toLocaleString("es-BO", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
              return (
                <li key={v.id}>
                  <div className="grow">
                    <div className="num">{dinero(v.total)} <span className="sub" style={{ fontWeight: 400 }}>· N.º {numeroVenta(v.id)} · {METODOS[v.metodo]?.nombre || v.metodo} · {cuando}</span></div>
                    <div className="sub" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{(v.items || []).map((i) => `${textoCantidad(i)} × ${i.nombre}`).join(", ")}</div>
                  </div>
                  <button className="btn ghost" style={{ minHeight: 36, padding: "6px 10px", fontSize: 13 }} onClick={() => reimprimir(v)}><Printer size={15} /> Recibo</button>
                  <button className="btn ghost danger" style={{ minHeight: 36, padding: "6px 10px", fontSize: 13 }} onClick={() => anular(v)}>Anular</button>
                </li>
              );
            }) : <li><div className="empty" style={{ padding: 20, width: "100%" }}>Todavía no hay ventas en este periodo. Ve a la Caja para registrar la primera.</div></li>}
          </ul>
        </div>
      </div>
    </section>
  );
}
