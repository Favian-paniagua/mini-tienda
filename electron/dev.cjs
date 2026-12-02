// npm run escritorio:dev → abre el programa de escritorio apuntando al servidor de Vite (npm run dev en otra terminal)
const { spawn } = require("node:child_process");
const electron = require("electron");
spawn(electron, ["."], { stdio: "inherit", env: { ...process.env, MI_TIENDA_DEV_URL: "http://localhost:5173" } }).on("exit", (c) => process.exit(c ?? 0));
