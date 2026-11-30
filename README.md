# Mi Tienda – ventas, inventario, compras y vencimientos

Sistema para una **mini tienda de abarrotes, bebidas, gaseosas, galletas y cigarros**, pensado para usarse en una computadora con **lector de códigos de barras USB** e **impresora de recibos térmica**. Funciona en el navegador (Chrome), sin internet.

Basado en [caj](https://github.com/Favian-paniagua/caj), la versión para computadora del sistema de cajero.

**Abrir:** https://favian-paniagua.github.io/mini-tienda/

## Qué hace

- **Caja**: apertura con el efectivo inicial; se pasa el lector o se escribe el nombre y el producto entra al carrito. Total, cobro en **efectivo, QR o tarjeta**, cálculo del cambio y recibo impreso.
- **Venta por peso**: arroz, azúcar o harina **por kilo** y coca paceña **por libra**. Se elige el peso (¼, ½, 1 kg…) o el **monto en Bs** ("deme 5 Bs de arroz") y el sistema calcula el resto.
- **Cigarros sueltos**: cada cigarro se vende por **cajetilla** o **suelto**, cada uno con su precio. El stock se ve como "4 cajetillas + 6 sueltos".
- **Inventario**: stock de cada producto, aviso de **stock bajo**, filtros por categoría, stock bajo o por vencer.
- **Compras**: cuando llega mercadería se registra el proveedor, la cantidad, el costo y la **fecha de vencimiento**. Suma el stock, actualiza el costo y queda el historial por proveedor y por mes. Si se paga con dinero de la caja, se descuenta del efectivo esperado en el cierre.
- **Vencimientos**: productos vencidos, que vencen en 7 días y en 30 días; botón para **retirar** lo vencido (se anota como pérdida). Al vender se descuenta primero lo que vence antes. La pestaña muestra un aviso rojo con la cantidad.
- **Dashboard**: ventas, ganancia, número de ventas, gráfico por hora o por día, más vendidos, formas de pago, stock bajo, próximos vencimientos y compras vs. ventas.
- **Cierre de caja**: arqueo del efectivo (total o por billetes y monedas), sobrante/faltante, ticket impreso, PDF y **exportación a Excel** (ventas, detalle, compras y productos).

## Lector de códigos de barras

Sirve cualquier lector **USB o inalámbrico en modo teclado (HID)**, que es como vienen de fábrica: se conecta y funciona, sin instalar nada. Debe enviar **Enter** al final de cada lectura. En **Configuración** hay un campo para probarlo.

Los productos sin código de barras (arroz suelto, coca) tienen un código corto interno y también se buscan por nombre.

## Atajos de teclado (Caja)

| Tecla | Acción |
|---|---|
| Lector / escribir + `Enter` | Agregar producto |
| `3*` + código o nombre | Agregar 3 unidades |
| `0,5*` + nombre | Agregar ½ kg (o ½ lb) directo |
| `↑` `↓` | Elegir fila del carrito |
| `+` `−` | Sumar / restar (en productos por peso, de ½ kg o ¼ lb) |
| `Supr` | Quitar la fila elegida |
| `F2` | Ir al buscador |
| `F4` | Cancelar la venta |
| `F9` | Reimprimir el último recibo |
| `F12` | Cobrar |
| En el cobro: `E` `Q` `T` | Efectivo / QR / Tarjeta |

## Impresora de recibos

Cualquier impresora térmica instalada en Windows (Epson, Xprinter, 3nStar, Bixolon…) de 80 mm o 58 mm. Ver **Configuración** para imprimir sin el cuadro de diálogo (Chrome con `--kiosk-printing`).

## Dónde se guardan los datos

En el navegador de la computadora (IndexedDB): funciona sin internet, cada computadora tiene sus propios datos y el historial se puede descargar en Excel desde **Cierre**. La primera vez que se abre, el sistema carga un inventario de ejemplo de una tienda con 45 días de historial.

## Cómo ejecutarlo

Necesitas [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # versión final en dist/
```

## Publicar con GitHub Pages

El flujo `.github/workflows/deploy.yml` compila y publica en cada cambio a `main`. Requiere **Settings → Pages → Source: GitHub Actions**.

## Estructura

```
src/
  db/
    database.js         tablas: productos, ventas, compras, bajas, aperturas, cierres
    repositorio.js      operaciones de datos (ventas, compras, lotes con vencimiento, cierres)
    datosIniciales.js   inventario e historial iniciales de la tienda
  lib/
    unidades.js         venta por unidad, kilo o libra y cigarros sueltos
    vencimientos.js     días para vencer y agrupación de lotes
    arqueo.js           efectivo esperado (incluye compras pagadas con caja)
    recibo.js  reporteCierre.js  exportarExcel.js  estadisticas.js  …
  components/
    CantidadPeso.jsx    ventana para vender por peso o por monto
    BuscadorProducto.jsx  Cobro.jsx  ProductoForm.jsx  …
  pages/
    Caja.jsx  Productos.jsx  Compras.jsx  Vencimientos.jsx  Dashboard.jsx  Cierre.jsx  Configuracion.jsx
```
