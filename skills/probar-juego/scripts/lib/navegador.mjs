// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// navegador.mjs — sirve la carpeta del juego en esta computadora, abre Chrome y entrega el control del juego.
// El servidor solo escucha en 127.0.0.1 y no entrega nada de fuera de la carpeta. Todo se cierra siempre.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ErrorDeUso } from "./informe.mjs";

const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".woff2": "font/woff2" };

/** Ruta real del archivo pedido, o null si no existe o cae fuera de la carpeta (también por enlace simbólico). */
export function rutaSegura(raiz, pedido) {
  let u; try { u = decodeURIComponent(String(pedido).split(/[?#]/)[0]); } catch { return null; }
  if (u.includes("\0") || u.split(/[\\/]/).some((p) => p === ".." || (p.startsWith(".") && p.length > 1))) return null;
  if (u.endsWith("/")) u += "index.html";
  try {
    const base = fs.realpathSync(raiz), r = fs.realpathSync(path.join(base, u));
    return r.startsWith(base + path.sep) && fs.statSync(r).isFile() ? r : null;
  } catch { return null; }
}

export async function servir(raiz) {
  const srv = http.createServer((q, r) => {
    if (q.url === "/favicon.ico") { r.writeHead(204); return r.end(); }
    const f = q.method === "GET" || q.method === "HEAD" ? rutaSegura(raiz, q.url) : null;
    if (!f) { r.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); return r.end("No está"); }
    r.writeHead(200, { "content-type": TIPOS[path.extname(f).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" });
    if (q.method === "HEAD") return r.end();
    fs.createReadStream(f).on("error", () => r.destroy()).pipe(r);
  });
  await new Promise((si, no) => { srv.once("error", no); srv.listen(0, "127.0.0.1", si); });
  return { url: `http://127.0.0.1:${srv.address().port}/`, cerrar: () => new Promise((si) => { srv.close(() => si()); srv.closeAllConnections?.(); }) };
}

const SIN_PLAYWRIGHT = "No encuentro Playwright (el programa que abre Chrome y juega solo). Con tu permiso se instala en el proyecto: npm i -D playwright · Si ya lo tienes en otra carpeta: --playwright <ruta>. Sin él, prueba a mano con references/prueba-a-mano.md.";
/** Busca el paquete desde la carpeta del juego hacia arriba, o en la ruta que dieron. */
export function buscarPlaywright(desde, dada = null) {
  const prueba = (d) => ["index.mjs", "index.js"].map((n) => path.join(d, n)).find((f) => fs.existsSync(f) && fs.existsSync(path.join(d, "package.json")));
  const nombres = ["playwright", "playwright-core"];
  if (dada) {
    const r = path.resolve(dada);
    for (const d of [...(nombres.includes(path.basename(r)) ? [r] : []), ...nombres.flatMap((n) => [path.join(r, n), path.join(r, "node_modules", n)])]) { const f = prueba(d); if (f) return f; }
    throw new ErrorDeUso(`En ${r} no está Playwright. Señala la carpeta node_modules que lo contiene.`);
  }
  for (let d = path.resolve(desde); ; d = path.dirname(d)) {
    for (const n of nombres) { const f = prueba(path.join(d, "node_modules", n)); if (f) return f; }
    if (path.dirname(d) === d) return null;
  }
}

/** Chrome instalado primero; luego el Chromium de Playwright. Sin canal se usa una versión reducida, que suele dibujar sin tarjeta. */
export async function abrirNavegador(archivo, { conVentana = false } = {}) {
  const modulo = await import(pathToFileURL(archivo).href), chromium = modulo.chromium ?? modulo.default?.chromium;
  if (!chromium) throw new ErrorDeUso("Ese Playwright no trae Chromium. Reinstálalo con: npm i -D playwright");
  const fallas = [];
  for (const canal of ["chrome", "chromium"]) {
    try { return { navegador: await chromium.launch({ channel: canal, headless: !conVentana, args: ["--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] }), canal }; } catch (e) { fallas.push(`${canal}: ${String(e.message).split("\n")[0]}`); }
  }
  throw new ErrorDeUso(`No pude abrir Chrome. Instala Google Chrome o corre: npx playwright install chromium (${fallas.join(" · ")})`);
}

/** Promesa con reloj: un juego en ciclo infinito no debe dejar colgada la prueba. */
export class JuegoTrabado extends Error {}
export function conLimite(promesa, ms, que) {
  let t; return Promise.race([promesa, new Promise((_, no) => { t = setTimeout(() => no(new JuegoTrabado(`${que}: sin respuesta en ${Math.round(ms / 1000)} s. El juego se quedó trabado (¿un ciclo que nunca termina?).`)), ms); })]).finally(() => clearTimeout(t));
}

export function revisarCarpeta(juego) {
  if (!juego) throw new ErrorDeUso("Falta --juego <carpeta>. Mira --help.");
  const c = path.resolve(juego);
  if (!fs.existsSync(c) || !fs.statSync(c).isDirectory()) throw new ErrorDeUso(`No existe la carpeta del juego: ${c}`);
  if (!fs.existsSync(path.join(c, "index.html"))) throw new ErrorDeUso(`En ${c} no hay index.html: esa no es la carpeta del juego.`);
  return c;
}

const RUIDO = /GPU stall due to ReadPixels|GL Driver Message/i; // lo provoca la propia foto, no el juego

/**
 * Abre servidor y navegador. `abrir()` entrega una partida lista: { pagina, j, errores, avisos, listo, recargar, cerrar }.
 * El reloj real queda detenido: solo avanza cuando la prueba lo pide.
 */
export async function crearSesion({ juego, playwright = null, conVentana = false, espera = 45 }) {
  // Mismo plazo para abrir y para cada llamada: una normal tarda milisegundos; 45 s ya es un juego trabado.
  const LIMITE = espera * 1000, carpeta = revisarCarpeta(juego), archivo = buscarPlaywright(carpeta, playwright);
  if (!archivo) throw new ErrorDeUso(SIN_PLAYWRIGHT);
  const srv = await servir(carpeta); let nav, cerrado = false;
  const cerrar = async () => { if (cerrado) return; cerrado = true; process.off("SIGINT", alCortar); process.off("SIGTERM", alCortar); await conLimite(nav?.navegador.close() ?? Promise.resolve(), 10000, "cerrar Chrome").catch(() => {}); await srv.cerrar(); };
  const alCortar = () => { cerrar().finally(() => process.exit(130)); };
  try { nav = await abrirNavegador(archivo, { conVentana }); } catch (e) { await srv.cerrar(); throw e; }
  process.on("SIGINT", alCortar); process.on("SIGTERM", alCortar);

  async function abrir({ ancho = 1280, alto = 720, celular = false, menosMovimiento = false } = {}) {
    const contexto = await nav.navegador.newContext({ viewport: { width: ancho, height: alto }, reducedMotion: menosMovimiento ? "reduce" : "no-preference", serviceWorkers: "block", ...(celular ? { isMobile: true, hasTouch: true, deviceScaleFactor: 3 } : {}) });
    const pagina = await contexto.newPage(), errores = [], avisos = [], p = { pagina, contexto, errores, avisos, segundos: 0, listo: false, tardo: 0 };
    pagina.on("console", (m) => { const t = m.text(); if (RUIDO.test(t)) return; if (m.type() === "error" && !/^Failed to load resource/.test(t)) errores.push(t.slice(0, 400)); else if (m.type() === "warning") avisos.push(t.slice(0, 400)); });
    pagina.on("pageerror", (e) => errores.push(`${e.name ?? "Error"}: ${e.message}`.slice(0, 400)));
    pagina.on("requestfailed", (r) => { if (r.failure()?.errorText !== "net::ERR_ABORTED") errores.push(`No cargó ${r.url().replace(srv.url, "")} (${r.failure()?.errorText ?? "sin red"})`); });
    pagina.on("response", (r) => { if (r.status() >= 400) errores.push(`No cargó ${r.url().replace(srv.url, "")} (${r.status()})`); });
    pagina.on("dialog", (d) => d.dismiss().catch(() => {}));
    const pide = (f, a, que = "el juego") => conLimite(pagina.evaluate(f, a), LIMITE, que);
    p.pide = pide;
    p.j = {
      // Va en tramos de 5 s: un «avanza 200 segundos» legítimo no debe parecer un juego trabado.
      async avanzar(s, dibujar = false) { if (!(s >= 0 && s <= 3600)) throw new Error(`avanzar(${s}): pide entre 0 y 3600 segundos.`); let e = null, falta = s; do { const t = Math.min(5, falta); falta -= t; e = await pide(([t, d]) => globalThis.__juego.avanzar(t, d), [t, dibujar && falta <= 0], "avanzar"); p.segundos += t; } while (falta > 1e-9); return e; },
      entrada: (a) => pide((a) => { globalThis.__juego.entrada(a); }, a ?? null, "entrada"),
      estado: () => pide(() => globalThis.__juego.estado(), undefined, "estado"),
      reiniciar: (s) => pide((s) => { globalThis.__juego.entrada(null); return globalThis.__juego.reiniciar(s); }, s, "reiniciar"),
      info: () => pide(() => { globalThis.__juego.dibujar(); return globalThis.__juego.info(); }, undefined, "info"),
      dibujar: () => pide(() => { globalThis.__juego.dibujar(); }, undefined, "dibujar"),
    };
    p.recargar = async () => {
      const t = Date.now(); p.listo = false; p.motivo = "";
      try {
        await pagina.goto(srv.url, { waitUntil: "load", timeout: LIMITE });
        await pagina.waitForFunction(() => globalThis.__juego && !document.getElementById("carga"), null, { timeout: LIMITE });
        await pide(() => { globalThis.__juego.detener(); }); p.listo = true;
      } catch (e) {
        const como = await conLimite(pagina.evaluate(() => ({ puente: !!globalThis.__juego, carga: document.getElementById("carga")?.textContent?.trim() ?? "" })), 3000, "").catch(() => null);
        p.motivo = !como ? "la página no responde" : !como.puente ? `no apareció el puente __juego${como.carga ? `; en pantalla dice «${como.carga.slice(0, 120)}»` : ""}` : "sigue visible la pantalla de carga";
      }
      p.tardo = (Date.now() - t) / 1000; return p.listo;
    };
    p.foto = (o = {}) => conLimite(pagina.screenshot({ type: "png", ...o }), LIMITE, "tomar la foto");
    p.cerrar = () => conLimite(contexto.close(), 10000, "cerrar la página").catch(() => {});
    await p.recargar(); return p;
  }
  return { carpeta, url: srv.url, canal: nav.canal, abrir, cerrar };
}

/** Quién dibuja: el nombre de la tarjeta gráfica o del reemplazo por procesador. */
export const nombreDelDibujante = (pide) => pide(() => { const gl = globalThis.__juego?.mundo?.renderer?.getContext?.() ?? document.createElement("canvas").getContext("webgl2"); if (!gl) return ""; const e = gl.getExtension("WEBGL_debug_renderer_info"); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ""); });
/** SwiftShader, SwANGLE, llvmpipe y compañía dibujan con el procesador: sus cuadros por segundo no valen. */
export const sinTarjeta = (nombre) => !nombre || /swiftshader|swangle|llvmpipe|softpipe|software|basic render/i.test(nombre);

/** Azar con semilla para las pruebas: misma semilla, mismas teclas. */
export function azar(semilla) { let a = (semilla * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Lleva el juego a una pantalla como lo haría la persona. Devuelve cómo llegó: 'jugando', 'forzada' o null si no existe. */
export async function irAPantalla(p, cual, { semilla = 1 } = {}) {
  const { pagina, j } = p, actual = async () => (await j.estado()).pantalla;
  const existe = await p.pide((c) => !!document.querySelector(`[data-pantalla="${c}"]`), cual);
  if (!existe) return null;
  if (await actual() === cual) return "jugando";
  const clic = async (sel) => { const b = pagina.locator(sel).filter({ visible: true }).first(); if (!(await b.count())) return false; await b.click({ timeout: 3000 }).catch(() => {}); return true; };
  const pausar = async () => { await j.reiniciar(semilla); await j.avanzar(.1); await pagina.keyboard.press("Escape"); await j.avanzar(.05); if (await actual() !== "pausa") { await clic('[data-pantalla="jugando"] #pausar, [data-pantalla="jugando"] [data-ir="pausa"]'); await j.avanzar(.05); } return await actual() === "pausa"; };
  if (cual === "jugando") await j.reiniciar(semilla);
  if (cual === "pausa") await pausar();
  if (cual === "ajustes" && !(await clic('[data-pantalla]:not([hidden]) [data-ir="ajustes"]')) && await pausar()) await clic('[data-pantalla="pausa"] [data-ir="ajustes"]');
  // Sin tocar nada, muchos juegos terminan solos. Tres minutos simulados alcanzan para uno corto.
  if (cual === "fin") { await j.reiniciar(semilla); for (let t = 0; t < 180 && await actual() !== "fin"; t += 10) await j.avanzar(10); }
  if (cual === "titulo") { await p.recargar(); }
  if (await actual() === cual) { await j.dibujar(); return "jugando"; }
  // Último recurso: enseñar la sección a la fuerza para revisar letra, contraste y botones. Se dice en el informe.
  await p.pide((c) => { for (const s of document.querySelectorAll("[data-pantalla]")) { s.hidden = s.dataset.pantalla !== c; s.inert = s.hidden; } }, cual);
  return "forzada";
}
