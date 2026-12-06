# Mi Tienda – ventas, inventario, compras y vencimientos

Sistema para una **mini tienda de abarrotes, bebidas, gaseosas, galletas y cigarros**. Se instala en la computadora de la tienda como un programa de Windows, **funciona sin internet** y trabaja con **lector de códigos de barras USB** e **impresora de recibos térmica**.

Basado en [caj](https://github.com/Favian-paniagua/caj), la versión para computadora del sistema de cajero.

- **Descargar el instalador:** [última versión](https://github.com/Favian-paniagua/mini-tienda/releases/latest) → `Mi-Tienda-Instalador-X.Y.Z.exe`
- **Ver en el navegador (con datos de ejemplo):** https://favian-paniagua.github.io/mini-tienda/

## Qué hace

- **Caja**: apertura con el efectivo inicial; se pasa el lector o se escribe el nombre y el producto entra al carrito. Total, cobro en **efectivo, QR o tarjeta**, cálculo del cambio y recibo impreso.
- **Venta por peso**: arroz, azúcar o harina **por kilo** y coca paceña **por libra**. Se elige el peso (¼, ½, 1 kg…) o el **monto en Bs** ("deme 5 Bs de arroz") y el sistema calcula el resto.
- **Cigarros sueltos**: cada cigarro se vende por **cajetilla** o **suelto**, cada uno con su precio. El stock se ve como "4 cajetillas + 6 sueltos".
- **Inventario**: stock de cada producto, aviso de **stock bajo**, filtros por categoría, stock bajo o por vencer.
- **Compras**: cuando llega mercadería se registra el proveedor, la cantidad, el costo y la **fecha de vencimiento**. Suma el stock, actualiza el costo y queda el historial por proveedor y por mes. Si se paga con dinero de la caja, se descuenta del efectivo esperado en el cierre.
- **Vencimientos**: productos vencidos, que vencen en 7 días y en 30 días; botón para **retirar** lo vencido (se anota como pérdida). Al vender se descuenta primero lo que vence antes. La pestaña muestra un aviso rojo con la cantidad.
- **Dashboard**: periodo **Hoy, Semana (lunes a domingo), Mes, Año** o **Rango de fechas** (desde / hasta), comparado con el periodo anterior. Ventas, ganancia, gráfico por hora, día o mes, más vendidos, formas de pago, stock bajo, próximos vencimientos y compras vs. ventas. **Exportar PDF** del periodo elegido: resumen, ventas por día/mes, formas de pago, productos, compras, retiros por vencimiento y cierres de caja.
- **Cierre de caja**: arqueo del efectivo (total o por billetes y monedas), sobrante/faltante, ticket impreso, PDF y **exportación a Excel** (ventas, detalle, compras y productos).
- **Carga de productos desde Excel**: se descarga la plantilla, se llena y se carga. Si el código ya existe, el producto se actualiza (sirve también para cambiar precios en lote).
- **Respaldos**: copia automática diaria de todos los datos y botón para copiarlos a una memoria USB o restaurarlos.

## Instalación en la computadora de la tienda (a distancia)

Requisitos: **Windows 10 u 11 de 64 bits**. No necesita internet para trabajar.

1. Conéctate a la computadora del cliente con **AnyDesk** (o RustDesk).
2. Abre la página de [la última versión](https://github.com/Favian-paniagua/mini-tienda/releases/latest) y descarga `Mi-Tienda-Instalador-X.Y.Z.exe`.
3. Ejecútalo. Si Windows muestra **“Windows protegió su PC”**, haz clic en **Más información → Ejecutar de todas formas** (aparece porque el instalador no tiene firma digital paga).
4. Se instala solo, crea el ícono **Mi Tienda** en el escritorio y se abre.
5. En **Configuración**: escribe el nombre del negocio, elige la **impresora de recibos** y el ancho del rollo (58 u 80 mm), imprime un recibo de prueba y prueba el lector.
6. En **Productos**: descarga la plantilla de Excel, llénala con el cliente (o pídesela llena) y cárgala.
7. En **Caja**: abre la caja con el efectivo inicial y haz una venta de prueba.

El programa empieza **vacío** (sin datos de ejemplo). Los datos quedan en la computadora y no se borran al desinstalar ni al limpiar el navegador.

### Sin internet

Todo funciona sin conexión: ventas, inventario, compras, vencimientos, cierres, impresión y respaldos. El cobro por QR tampoco lo necesita: el cliente paga al QR del banco desde su celular y el sistema solo registra la forma de pago. Internet solo se usa para descargar actualizaciones.

### Actualizaciones automáticas

Cuando la computadora tiene internet, el programa revisa (al abrirse y cada 4 horas) si hay una versión nueva en GitHub Releases, la descarga en segundo plano y muestra **“Nueva versión lista · Reiniciar y actualizar”**. Si no se reinicia, se instala sola al cerrar el programa. Los datos se conservan.

Para publicar una versión nueva:

```bash
# 1. sube "version" en package.json (ej. 1.0.1)
git commit -am "Versión 1.0.1"
git tag v1.0.1
git push && git push --tags
```

El flujo `.github/workflows/instalador.yml` arma el instalador en Windows y lo publica en Releases. Las tiendas lo reciben solas.

### Respaldos

- Copia automática en **Documentos › Mi Tienda › Respaldos** (una por día, al abrir el programa, cada 2 horas y en cada cierre de caja). Se guardan las últimas 60.
- En **Configuración › Respaldo de los datos**: *Respaldar ahora*, *Copiar a USB…*, *Abrir carpeta* y *Restaurar…* (para pasar los datos a otra computadora o recuperar una copia).

### Impresora de recibos

En el programa instalado el recibo sale **directo**, sin cuadro de diálogo, en la impresora elegida en Configuración. El papel se ajusta al ancho del rollo y al largo del recibo. Sirve cualquier impresora térmica instalada en Windows (Epson, Xprinter, 3nStar, Bixolon…).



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

## Dónde se guardan los datos

En la base de datos interna del programa (IndexedDB) en la computadora de la tienda, más los respaldos diarios en Documentos. En la versión web (navegador), los datos quedan en ese navegador y la primera vez se carga un inventario de ejemplo con 45 días de historial.

## Cómo ejecutarlo

Necesitas [Node.js](https://nodejs.org) 20 o superior.

```bash
npm install
npm run dev          # versión web: http://localhost:5173
npm run escritorio   # programa de escritorio (compila y abre)
npm run instalador   # arma el .exe en release/ (en Windows)
```

## Publicar con GitHub Pages

El flujo `.github/workflows/deploy.yml` compila y publica en cada cambio a `main`. Requiere **Settings → Pages → Source: GitHub Actions**.

## Estructura

```
electron/
  main.cjs            ventana del programa, impresión directa, respaldos y actualizaciones
  preload.cjs         funciones del escritorio disponibles para la app (window.tienda)
build/icon.png        ícono del programa
src/
  db/
    database.js         tablas: productos, ventas, compras, bajas, aperturas, cierres
    repositorio.js      operaciones de datos (ventas, compras, lotes con vencimiento, cierres)
    datosIniciales.js   inventario e historial iniciales de la tienda
  lib/
    unidades.js         venta por unidad, kilo o libra y cigarros sueltos
    vencimientos.js     días para vencer y agrupación de lotes
    importarExcel.js    plantilla y carga de productos desde Excel
    respaldo.js         respaldo y restauración de todos los datos
    arqueo.js           efectivo esperado (incluye compras pagadas con caja)
    recibo.js  reporteCierre.js  exportarExcel.js  estadisticas.js  …
  components/
    CantidadPeso.jsx    ventana para vender por peso o por monto
    Escritorio.jsx      impresora, respaldos y aviso de actualización
    BuscadorProducto.jsx  Cobro.jsx  ProductoForm.jsx  …
  pages/
    Caja.jsx  Productos.jsx  Compras.jsx  Vencimientos.jsx  Dashboard.jsx  Cierre.jsx  Configuracion.jsx
```
