/**
 * Mi Tienda – programa de escritorio (Windows).
 *
 * Abre la misma aplicación de la carpeta dist/ en una ventana propia, sin navegador, y agrega
 * lo que una página web no puede hacer sola:
 *  - imprimir el recibo directo en la impresora térmica, sin el cuadro de diálogo;
 *  - guardar respaldos de los datos en Documentos\Mi Tienda\Respaldos;
 *  - actualizarse solo desde GitHub cuando hay internet (sin internet funciona igual).
 */
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const ESQUEMA = "app";
const ORIGEN = `${ESQUEMA}://tienda`;
const DIST = path.join(__dirname, "..", "dist");
const DEV_URL = process.env.MI_TIENDA_DEV_URL;   // npm run escritorio:dev

// Un origen propio y fijo: los datos (IndexedDB) quedan siempre en el mismo lugar
protocol.registerSchemesAsPrivileged([
  { scheme: ESQUEMA, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

let ventana = null;

// Solo una caja abierta a la vez: si se vuelve a abrir, se muestra la ventana que ya estaba
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!ventana) return;
    if (ventana.isMinimized()) ventana.restore();
    ventana.focus();
  });
  app.whenReady().then(iniciar);
}

app.on("window-all-closed", () => app.quit());

/* ---------- Ventana ---------- */

function iniciar() {
  protocol.handle(ESQUEMA, (req) => {
    const { pathname } = new URL(req.url);
    let archivo = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
    if (!archivo.startsWith(DIST)) return new Response("No encontrado", { status: 404 });
    if (pathname === "/" || !fs.existsSync(archivo)) archivo = path.join(DIST, "index.html");
    return net.fetch(pathToFileURL(archivo).toString());
  });

  Menu.setApplicationMenu(null);
  ventana = new BrowserWindow({
    width: 1366, height: 800, minWidth: 1000, minHeight: 640,
    show: false, title: "Mi Tienda", backgroundColor: "#f4f3ef",
    icon: path.join(__dirname, "..", "build", "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, spellcheck: false },
  });
  ventana.once("ready-to-show", () => { ventana.maximize(); ventana.show(); });
  ventana.on("closed", () => { ventana = null; });

  // Los enlaces externos se abren en el navegador; la ventana nunca sale de la aplicación
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  ventana.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(ORIGEN) && !(DEV_URL && url.startsWith(DEV_URL))) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); }
  });

  // Atajos que se pierden al quitar el menú: zoom (Ctrl + / − / 0) y herramientas de soporte (Ctrl+Shift+I)
  ventana.webContents.on("before-input-event", (e, i) => {
    if (i.type !== "keyDown" || !i.control) return;
    const wc = ventana.webContents;
    const k = i.key.toLowerCase();
    if (k === "=" || k === "+") { wc.setZoomLevel(Math.min(wc.getZoomLevel() + 0.5, 3)); e.preventDefault(); }
    else if (k === "-") { wc.setZoomLevel(Math.max(wc.getZoomLevel() - 0.5, -3)); e.preventDefault(); }
    else if (k === "0") { wc.setZoomLevel(0); e.preventDefault(); }
    else if (i.shift && k === "i") { wc.toggleDevTools(); e.preventDefault(); }
  });

  // Descargas (PDF del cierre, Excel, plantillas): se guardan directo en la carpeta Descargas, como en Chrome
  ventana.webContents.session.on("will-download", (_e, item) => {
    const dir = app.getPath("downloads");
    const { name, ext } = path.parse(item.getFilename());
    let destino = path.join(dir, name + ext);
    for (let n = 1; fs.existsSync(destino); n++) destino = path.join(dir, `${name} (${n})${ext}`);
    item.setSavePath(destino);
  });

  ventana.loadURL(DEV_URL || `${ORIGEN}/index.html`);
  iniciarActualizaciones();
}

/* ---------- Impresión directa ---------- */

ipcMain.handle("impresoras", async () => {
  if (!ventana) return [];
  const lista = await ventana.webContents.getPrintersAsync();
  return lista.map((p) => ({ nombre: p.name, visible: p.displayName || p.name, predeterminada: !!p.isDefault }));
});

/**
 * Imprime un recibo (HTML) sin mostrar el cuadro de diálogo.
 * El papel se ajusta al ancho del rollo (58 u 80 mm) y al largo del recibo.
 */
ipcMain.handle("imprimir", async (_e, html, opciones = {}) => {
  const oculto = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: true } });
  try {
    await oculto.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
    const altoPx = await oculto.webContents.executeJavaScript("Math.ceil(document.documentElement.scrollHeight)");
    const anchoMm = Number(opciones.ancho) === 58 ? 58 : 80;
    const altoMicras = Math.max(50000, Math.ceil((altoPx * 25.4 / 96) * 1000) + 8000);
    await new Promise((resolve, reject) => {
      oculto.webContents.print({
        silent: true,
        deviceName: opciones.impresora || undefined,   // vacío = impresora predeterminada de Windows
        printBackground: true,
        margins: { marginType: "none" },
        pageSize: { width: anchoMm * 1000, height: altoMicras },
      }, (ok, motivo) => (ok ? resolve() : reject(new Error(traducir(motivo)))));
    });
    return { ok: true };
  } catch (e) {
    return { ok: false, error: traducir(String(e.message || e)) };
  } finally {
    oculto.destroy();
  }
});

/** Mensajes de error de la impresión en palabras simples. */
function traducir(motivo = "") {
  if (/enumerate|no printer|invalid printer|printer.*not/i.test(motivo)) return "No se encontró la impresora. Revisa que esté encendida, conectada y elegida en Configuración.";
  if (/cancel/i.test(motivo)) return "Se canceló la impresión.";
  return motivo || "No se pudo imprimir.";
}

/* ---------- Respaldos ---------- */

const carpetaRespaldos = () => path.join(app.getPath("documents"), "Mi Tienda", "Respaldos");
const MAX_RESPALDOS = 60;

/** Guarda el respaldo del día (uno por día; el del mismo día se reemplaza) y borra los muy antiguos. */
ipcMain.handle("respaldo:guardar", async (_e, json, dia) => {
  const dir = carpetaRespaldos();
  fs.mkdirSync(dir, { recursive: true });
  const archivo = path.join(dir, `respaldo-${String(dia).replace(/[^\d-]/g, "")}.json`);
  const temporal = archivo + ".tmp";
  fs.writeFileSync(temporal, json, "utf8");
  fs.renameSync(temporal, archivo);   // nunca queda un archivo a medio escribir
  const viejos = fs.readdirSync(dir).filter((f) => /^respaldo-.*\.json$/.test(f)).sort().reverse().slice(MAX_RESPALDOS);
  for (const f of viejos) fs.rmSync(path.join(dir, f), { force: true });
  return { archivo, ts: Date.now() };
});

ipcMain.handle("respaldo:ultimo", async () => {
  const dir = carpetaRespaldos();
  if (!fs.existsSync(dir)) return null;
  const f = fs.readdirSync(dir).filter((x) => /^respaldo-.*\.json$/.test(x)).sort().pop();
  return f ? { archivo: path.join(dir, f), ts: fs.statSync(path.join(dir, f)).mtimeMs } : null;
});

/** Copia del respaldo donde el usuario elija (por ejemplo, una memoria USB). */
ipcMain.handle("respaldo:exportar", async (_e, json, nombre) => {
  const r = await dialog.showSaveDialog(ventana, {
    title: "Guardar copia de los datos",
    defaultPath: path.join(app.getPath("desktop"), nombre),
    filters: [{ name: "Respaldo de Mi Tienda", extensions: ["json"] }],
  });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, json, "utf8");
  return r.filePath;
});

ipcMain.handle("respaldo:abrir", async () => {
  const r = await dialog.showOpenDialog(ventana, {
    title: "Elegir respaldo para restaurar",
    defaultPath: carpetaRespaldos(),
    filters: [{ name: "Respaldo de Mi Tienda", extensions: ["json"] }],
    properties: ["openFile"],
  });
  if (r.canceled || !r.filePaths[0]) return null;
  return fs.readFileSync(r.filePaths[0], "utf8");
});

ipcMain.handle("respaldo:carpeta", async () => {
  fs.mkdirSync(carpetaRespaldos(), { recursive: true });
  return shell.openPath(carpetaRespaldos());
});

ipcMain.handle("app:info", () => ({ version: app.getVersion(), respaldos: carpetaRespaldos() }));

/* ---------- Actualizaciones automáticas (GitHub Releases) ---------- */

let actualizador = null;
const avisar = (datos) => ventana?.webContents.send("actualizacion", datos);

function iniciarActualizaciones() {
  if (!app.isPackaged) return;
  try { ({ autoUpdater: actualizador } = require("electron-updater")); } catch { return; }
  actualizador.autoDownload = true;
  actualizador.autoInstallOnAppQuit = true;      // si no se reinicia, se instala al cerrar el programa
  actualizador.on("download-progress", (p) => avisar({ estado: "descargando", progreso: Math.round(p.percent || 0) }));
  actualizador.on("update-downloaded", (i) => avisar({ estado: "lista", version: i.version }));
  actualizador.on("error", () => { /* sin internet o sin versión nueva: se sigue trabajando normal */ });
  const revisar = () => actualizador.checkForUpdates().catch(() => {});
  setTimeout(revisar, 15000);
  setInterval(revisar, 4 * 60 * 60 * 1000);
}

ipcMain.handle("actualizacion:instalar", () => { actualizador?.quitAndInstall(false, true); });
