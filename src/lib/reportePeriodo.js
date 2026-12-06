import { METODOS, resumen, serie, porMetodo, entre, agrupacion } from "./estadisticas";
import { productosVendidos, limpiar, bs, entero, AZUL, TINTA, GRIS, FONDO } from "./reporteCierre";
import { textoCantidad } from "./unidades";

/**
 * PDF del Dashboard para el periodo elegido (hoy, semana, mes, año o rango de fechas):
 * resumen comparado con el periodo anterior, ventas por hora/día/mes, formas de pago,
 * productos vendidos, compras, retiros por vencimiento y cierres de caja.
 * jsPDF se carga solo al exportar.
 */
export async function generarPdfPeriodo({ rango, p, titulo, ventas, compras = [], bajas = [], cierres = [], nombreNegocio = "Mi Tienda" }) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 14;

  const actual = entre(ventas, p.inicio, p.fin);
  const A = resumen(actual);
  const B = resumen(entre(ventas, p.inicioPrev, p.finPrev));
  const modo = agrupacion(rango, p);
  const filas = serie(rango, actual, p);
  const metodos = porMetodo(actual);
  const productos = productosVendidos(actual);
  const totalCompras = compras.reduce((a, c) => a + (c.total || 0), 0);
  const perdida = bajas.reduce((a, b) => a + (b.costo || 0), 0);

  /* Encabezado */
  doc.setFillColor(...AZUL); doc.rect(0, 0, W, 30, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold"); doc.setFontSize(20);
  doc.text("Reporte de ventas", M, 14);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10.5);
  doc.text(limpiar(titulo), M, 22);
  doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text(limpiar(nombreNegocio), W - M, 14, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text(limpiar("Generado el " + new Date().toLocaleString("es-BO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })), W - M, 22, { align: "right" });

  /* Tarjetas */
  const variacion = (a, b) => {
    if (!b) return a ? `Sin ventas ${p.etiquetaPrev}` : "";
    const pct = Math.round(((a - b) / Math.abs(b)) * 100);
    return `${pct >= 0 ? "+" : ""}${pct}% vs ${p.etiquetaPrev}`;
  };
  let y = 38;
  const gap = 4, cw = (W - 2 * M - gap * 3) / 4, ch = 24;
  const tarjetas = (lista) => {
    lista.forEach(([k, v, d], i) => {
      const x = M + i * (cw + gap);
      doc.setFillColor(...FONDO); doc.roundedRect(x, y, cw, ch, 2.5, 2.5, "F");
      doc.setTextColor(...GRIS); doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
      doc.text(limpiar(k), x + 4, y + 6.5);
      doc.setTextColor(...TINTA); doc.setFont("helvetica", "bold"); doc.setFontSize(13.5);
      doc.text(limpiar(v), x + 4, y + 14.5);
      doc.setTextColor(...GRIS); doc.setFont("helvetica", "normal"); doc.setFontSize(7.2);
      doc.text(doc.splitTextToSize(limpiar(d), cw - 6), x + 4, y + 19.5);
    });
    y += ch + gap;
  };
  tarjetas([
    ["Total vendido", bs(A.total), variacion(A.total, B.total)],
    ["Ganancia estimada", A.tieneCosto ? bs(A.ganancia) : "-", A.tieneCosto && A.total ? `${Math.round((A.ganancia / A.total) * 100)}% de margen` : "Sin costos registrados"],
    ["N.º de ventas", entero(A.n), variacion(A.n, B.n)],
    ["Ticket promedio", bs(A.ticket), `${entero(A.unidades)} artículos`],
  ]);
  tarjetas([
    ["Compras de mercadería", bs(totalCompras), `${entero(compras.length)} ${compras.length === 1 ? "compra" : "compras"}`],
    ["Vendido - comprado", bs(A.total - totalCompras), "Flujo del periodo"],
    ["Pérdida por vencidos", bs(perdida), `${entero(bajas.length)} ${bajas.length === 1 ? "retiro" : "retiros"}`],
    ["Cierres de caja", entero(cierres.length), cierres.filter((c) => Number(c.diferencia)).length ? `${cierres.filter((c) => Number(c.diferencia)).length} con diferencia` : "Todos cuadran"],
  ]);
  y += 6;

  const tituloSeccion = (texto) => {
    if (y > H - 40) { doc.addPage(); y = 20; }
    doc.setTextColor(...TINTA); doc.setFont("helvetica", "bold"); doc.setFontSize(12.5);
    doc.text(limpiar(texto), M, y); y += 3;
  };
  const estilo = {
    theme: "grid", showFoot: "lastPage",
    margin: { left: M, right: M, bottom: 18 },
    styles: { font: "helvetica", fontSize: 9, cellPadding: 2.2, textColor: TINTA, lineColor: [226, 224, 217], lineWidth: 0.2 },
    headStyles: { fillColor: AZUL, textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [220, 241, 231], textColor: TINTA, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [250, 250, 248] },
  };
  const derecha = (desde) => (c) => { if (c.column.index >= desde) c.cell.styles.halign = "right"; };
  const seguir = () => { y = doc.lastAutoTable.finalY + 10; };
  const fecha = (ts) => limpiar(new Date(ts).toLocaleDateString("es-BO", { day: "2-digit", month: "2-digit", year: "numeric" }));

  /* Ventas por hora / día / mes */
  const unidad = modo === "hora" ? "Hora" : modo === "mes" ? "Mes" : "Día";
  tituloSeccion(modo === "hora" ? "Ventas por hora" : modo === "mes" ? "Ventas por mes" : "Ventas por día");
  const filasSerie = modo === "hora" ? filas.filter((f) => f.n) : filas;
  autoTable(doc, {
    ...estilo, startY: y,
    head: [[unidad, "N.º de ventas", "Total"]],
    body: filasSerie.length ? filasSerie.map((f) => [limpiar(f.detalle.charAt(0).toUpperCase() + f.detalle.slice(1)), entero(f.n), f.n ? bs(f.total) : "-"])
      : [["Sin ventas", "0", "-"]],
    foot: [["Total", entero(A.n), bs(A.total)]],
    didParseCell: derecha(1),
  });
  seguir();

  /* Formas de pago */
  tituloSeccion("Formas de pago");
  autoTable(doc, {
    ...estilo, startY: y,
    head: [["Forma de pago", "N.º de ventas", "Total", "% del total"]],
    body: metodos.map((m) => [METODOS[m.id].nombre, entero(m.n), bs(m.total), A.total ? `${Math.round((m.total / A.total) * 100)}%` : "-"]),
    foot: [["Total", entero(A.n), bs(A.total), A.total ? "100%" : "-"]],
    didParseCell: derecha(1),
  });
  seguir();

  /* Productos */
  tituloSeccion("Productos vendidos");
  autoTable(doc, {
    ...estilo, startY: y,
    head: [["Producto", "Código", "Cantidad", "Total"]],
    body: productos.length ? productos.map((x) => [limpiar(x.nombre), limpiar(x.codigo), limpiar(textoCantidad(x)), bs(x.total)]) : [["Sin ventas", "", "-", "-"]],
    foot: [["Total", "", "", bs(A.total)]],
    didParseCell: derecha(2),
  });
  seguir();

  /* Compras del periodo */
  if (compras.length) {
    tituloSeccion("Compras de mercadería");
    autoTable(doc, {
      ...estilo, startY: y,
      head: [["Fecha", "Proveedor", "Productos", "Pagado con caja", "Total"]],
      body: compras.map((c) => [fecha(c.ts), limpiar(c.proveedor), entero((c.items || []).length), c.pagoCaja ? "Sí" : "No", bs(c.total)]),
      foot: [["Total", "", "", "", bs(totalCompras)]],
      didParseCell: (c) => { if (c.column.index === 2 || c.column.index === 3) c.cell.styles.halign = "center"; if (c.column.index === 4) c.cell.styles.halign = "right"; },
    });
    seguir();
  }

  /* Retiros por vencimiento */
  if (bajas.length) {
    tituloSeccion("Productos retirados por vencimiento");
    autoTable(doc, {
      ...estilo, startY: y,
      head: [["Fecha", "Producto", "Motivo", "Pérdida (costo)"]],
      body: bajas.map((b) => [fecha(b.ts), limpiar(b.nombre), limpiar(b.motivo || "Vencido"), bs(b.costo)]),
      foot: [["Total", "", "", bs(perdida)]],
      didParseCell: derecha(3),
    });
    seguir();
  }

  /* Cierres de caja del periodo */
  if (cierres.length) {
    tituloSeccion("Cierres de caja");
    const resultado = (c) => {
      const d = Number(c.diferencia) || 0;
      if (c.efectivoContado == null) return "Sin arqueo";
      return d === 0 ? "Cuadra" : d > 0 ? `Sobrante ${bs(d)}` : `Faltante ${bs(-d)}`;
    };
    autoTable(doc, {
      ...estilo, startY: y,
      head: [["Cerrada", "Vendido", "Efectivo esperado", "Contado", "Resultado"]],
      body: cierres.map((c) => [
        limpiar(new Date(c.ts).toLocaleString("es-BO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })),
        bs(c.total || 0), bs(c.efectivoEsperado || 0), c.efectivoContado == null ? "-" : bs(c.efectivoContado), limpiar(resultado(c)),
      ]),
      didParseCell: (c) => {
        if (c.column.index >= 1 && c.column.index <= 3) c.cell.styles.halign = "right";
        if (c.section === "body" && c.column.index === 4) {
          const t = String(c.cell.raw);
          c.cell.styles.fontStyle = "bold";
          c.cell.styles.textColor = t === "Cuadra" ? [0, 120, 0] : t.startsWith("Sobrante") ? [150, 100, 0] : t === "Sin arqueo" ? GRIS : [190, 40, 40];
        }
      },
    });
  }

  /* Pie con número de página */
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setTextColor(...GRIS); doc.setFont("helvetica", "normal"); doc.setFontSize(8);
    doc.text(limpiar(`${nombreNegocio} · ${titulo}`), M, H - 8);
    doc.text(`Página ${i} de ${paginas}`, W - M, H - 8, { align: "right" });
  }
  return doc.output("blob");
}
