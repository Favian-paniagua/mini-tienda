/**
 * Funciones del programa de escritorio (Windows). Si la aplicación está abierta en un navegador,
 * `escritorio` es null y todo sigue funcionando con lo que ofrece el navegador.
 */
export const escritorio = typeof window !== "undefined" && window.tienda?.escritorio ? window.tienda : null;
