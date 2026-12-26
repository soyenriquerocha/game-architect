// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// principal.cjs: la ventana del juego. Sirve la carpeta juego/ por una dirección propia (app://juego) y no deja que la
// página salga a internet, abra otras ventanas ni toque la computadora: el juego corre como en un navegador cerrado.
const { app, BrowserWindow, Menu, protocol, session } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");
const datos = require("./package.json").juego;

const RAIZ = path.join(__dirname, "juego"), INICIO = "app://juego/index.html";
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".csv": "text/csv", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".webm": "video/webm", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".wasm": "application/wasm", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf" };
const POLITICA = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'";

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

async function servir(pedido) {
  const url = new URL(pedido.url), no = (codigo) => new Response("", { status: codigo });
  if (url.host !== "juego" || pedido.method !== "GET") return no(403);
  let ruta; try { ruta = path.normalize(path.join(RAIZ, decodeURIComponent(url.pathname))); } catch { return no(400); }
  if (ruta !== RAIZ && !ruta.startsWith(RAIZ + path.sep)) return no(403);
  try {
    const cuerpo = await fs.readFile(ruta === RAIZ ? path.join(RAIZ, "index.html") : ruta);
    return new Response(cuerpo, { headers: { "content-type": TIPOS[path.extname(ruta).toLowerCase()] ?? "application/octet-stream", "content-security-policy": POLITICA, "x-content-type-options": "nosniff" } });
  } catch { return no(404); }
}

let ventana = null;
function abrir() {
  ventana = new BrowserWindow({
    title: datos.titulo, width: 1280, height: 720, minWidth: 640, minHeight: 400, show: false, backgroundColor: "#0b1a22",
    fullscreen: datos.pantallaCompleta === true, autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, webviewTag: false, spellcheck: false, devTools: !app.isPackaged },
  });
  ventana.once("ready-to-show", () => ventana.show());
  ventana.on("closed", () => { ventana = null; });
  // F11 sirve en los tres sistemas aunque el menú esté escondido.
  ventana.webContents.on("before-input-event", (e, t) => { if (t.type === "keyDown" && t.key === "F11") { ventana.setFullScreen(!ventana.isFullScreen()); e.preventDefault(); } });
  ventana.loadURL(INICIO);
}

app.on("web-contents-created", (_e, pagina) => {
  pagina.setWindowOpenHandler(() => ({ action: "deny" }));
  for (const que of ["will-navigate", "will-redirect"]) pagina.on(que, (e, url) => { if (!String(e.url ?? url).startsWith("app://juego/")) e.preventDefault(); });
  pagina.on("will-attach-webview", (e) => e.preventDefault());
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); } });
  app.whenReady().then(() => {
    protocol.handle("app", servir);
    const permitidos = new Set(["fullscreen", "pointerLock"]);
    session.defaultSession.setPermissionRequestHandler((_p, permiso, listo) => listo(permitidos.has(permiso)));
    session.defaultSession.setPermissionCheckHandler((_p, permiso) => permitidos.has(permiso));
    session.defaultSession.webRequest.onBeforeRequest((d, listo) => listo({ cancel: /^(?:https?|wss?|ftp|file):/.test(d.url) }));
    const mac = process.platform === "darwin";
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: datos.titulo, submenu: [...(mac ? [{ role: "about", label: `Acerca de ${datos.titulo}` }, { type: "separator" }, { role: "hide", label: "Ocultar" }, { type: "separator" }] : []), { role: "quit", label: "Salir" }] },
      { label: "Ver", submenu: [{ role: "togglefullscreen", label: "Pantalla completa" }] },
    ]));
    abrir();
    app.on("activate", () => { if (!ventana) abrir(); });
  });
  app.on("window-all-closed", () => app.quit());
}
