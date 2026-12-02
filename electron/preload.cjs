/**
 * Puente entre la aplicación y el programa de escritorio.
 * La aplicación lo usa como window.tienda (si no existe, está abierta en un navegador).
 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tienda", {
  escritorio: true,
  info: () => ipcRenderer.invoke("app:info"),
  impresoras: () => ipcRenderer.invoke("impresoras"),
  imprimir: (html, opciones) => ipcRenderer.invoke("imprimir", html, opciones),
  guardarRespaldo: (json, dia) => ipcRenderer.invoke("respaldo:guardar", json, dia),
  ultimoRespaldo: () => ipcRenderer.invoke("respaldo:ultimo"),
  exportarRespaldo: (json, nombre) => ipcRenderer.invoke("respaldo:exportar", json, nombre),
  abrirRespaldo: () => ipcRenderer.invoke("respaldo:abrir"),
  carpetaRespaldos: () => ipcRenderer.invoke("respaldo:carpeta"),
  instalarActualizacion: () => ipcRenderer.invoke("actualizacion:instalar"),
  alActualizar: (fn) => {
    const oyente = (_e, datos) => fn(datos);
    ipcRenderer.on("actualizacion", oyente);
    return () => ipcRenderer.removeListener("actualizacion", oyente);
  },
});
