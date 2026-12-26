#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// servir.mjs — abre el juego en esta computadora. Los módulos de JavaScript no cargan con doble clic en index.html
// (el navegador los bloquea en file://), así que hace falta un servidor. Solo escucha en 127.0.0.1: nadie más en la red lo ve.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PUERTO = 5174; // cualquiera libre sirve; si está ocupado se prueban los siguientes
const INTENTOS = 20;
const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".avif": "image/avif", ".gif": "image/gif", ".ico": "image/x-icon", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".bin": "application/octet-stream",
  ".wasm": "application/wasm", ".ktx2": "image/ktx2", ".hdr": "application/octet-stream", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".m4a": "audio/mp4",
  ".mp4": "video/mp4", ".webm": "video/webm", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf",
};

const AYUDA = `servir.mjs — abre el juego en esta computadora.

Uso:
  node servir.mjs --juego juego [--puerto ${PUERTO}]

Opciones:
  --juego CARPETA   la carpeta que tiene index.html
  --puerto N        1024 a 65535; sin esta opción busca uno libre desde ${PUERTO}
  --json            imprime { ok, url, puerto } en un renglón y sigue corriendo
  --help

Solo se ve desde esta computadora. Se apaga con Ctrl+C.
Salida: 0 = se apagó bien · 1 = no pudo abrir · 2 = error de uso.
`;

const conCodigo = (codigo) => (m) => Object.assign(new Error(m), { codigo });
const usoMal = conCodigo(2), noPasa = conCodigo(1);
const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };

/** De la dirección pedida al archivo. { codigo: 200, ruta } o { codigo: 400 | 403 | 404 }. Nunca sale de la carpeta. */
export function resolver(carpeta, url) {
  let pedido;
  try { pedido = decodeURIComponent(String(url).split(/[?#]/)[0]); } catch { return { codigo: 400 }; }
  if (!pedido.startsWith("/") || pedido.includes("\0")) return { codigo: 400 };
  const partes = pedido.split(/[\\/]/).filter(Boolean);
  // «..» se rechaza siempre, aunque al final caiga adentro; los archivos ocultos (.env, .git) tampoco se entregan.
  if (partes.includes("..")) return { codigo: 403 };
  if (partes.some((p) => p.startsWith("."))) return { codigo: 404 };
  const raiz = real(carpeta);
  let ruta = path.join(raiz, ...partes);
  try {
    if (fs.statSync(ruta).isDirectory()) ruta = path.join(ruta, "index.html");
    ruta = fs.realpathSync(ruta); // un enlace simbólico podría apuntar afuera
    if (!fs.statSync(ruta).isFile()) return { codigo: 404 };
  } catch { return { codigo: 404 }; }
  const dentro = path.relative(raiz, ruta);
  return dentro.startsWith("..") || path.isAbsolute(dentro) ? { codigo: 403 } : { codigo: 200, ruta };
}

export function crearServidor(carpeta) {
  return http.createServer((q, r) => {
    const fin = (codigo, texto = "", extra = {}) => { r.writeHead(codigo, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...extra }); r.end(q.method === "HEAD" ? undefined : texto); };
    if (q.method !== "GET" && q.method !== "HEAD") return fin(405, "Solo lectura", { allow: "GET, HEAD" });
    const x = resolver(carpeta, q.url);
    if (x.codigo !== 200) return /^\/favicon\.ico(\?|$)/.test(q.url) ? fin(204) : fin(x.codigo, { 400: "Dirección mal escrita", 403: "Fuera de la carpeta del juego", 404: "No existe" }[x.codigo]);
    const { size } = fs.statSync(x.ruta);
    // no-store: si el navegador guardara copias, la persona vería la versión de antes del cambio.
    r.writeHead(200, { "content-type": TIPOS[path.extname(x.ruta).toLowerCase()] ?? "application/octet-stream", "content-length": size, "cache-control": "no-store", "x-content-type-options": "nosniff" });
    if (q.method === "HEAD") return r.end();
    fs.createReadStream(x.ruta).on("error", () => r.destroy()).pipe(r);
  });
}

/** Escucha en 127.0.0.1. Sin puerto pedido, prueba los siguientes si el primero está ocupado. */
export async function abrir(carpeta, puerto = null) {
  const primero = puerto ?? PUERTO, ultimo = puerto === null ? PUERTO + INTENTOS : primero;
  for (let p = primero; p <= ultimo; p++) {
    const s = crearServidor(carpeta);
    const falla = await new Promise((ok) => { s.once("error", ok); s.listen(p, "127.0.0.1", () => { s.off("error", ok); ok(null); }); });
    if (!falla) return { servidor: s, puerto: s.address().port, url: `http://127.0.0.1:${s.address().port}/` };
    if (falla.code !== "EADDRINUSE") throw noPasa(`No pude abrir el puerto ${p} (${falla.code}).`);
  }
  throw noPasa(puerto === null ? `Los puertos ${primero} a ${ultimo} están ocupados. Elige otro con --puerto.` : `El puerto ${puerto} está ocupado. Quita --puerto y busco uno libre.`);
}

async function principal(argv = process.argv.slice(2)) {
  const json = argv.includes("--json");
  try {
    const op = {};
    for (let i = 0; i < argv.length; i++) {
      if (argv[i] === "--json" || argv[i] === "--help") { op[argv[i].slice(2)] = true; continue; }
      const [, k, pegado] = /^--(juego|puerto)(?:=([\s\S]*))?$/.exec(argv[i]) ?? [];
      if (!k) throw usoMal(`Opción desconocida: ${argv[i]}. Mira --help.`);
      const v = pegado ?? argv[++i];
      if (v === undefined || (pegado === undefined && v.startsWith("--"))) throw usoMal(`--${k} necesita un valor.`);
      op[k] = v;
    }
    if (op.help) { process.stdout.write(json ? JSON.stringify({ ok: true, ayuda: AYUDA }) + "\n" : AYUDA); return; }
    if (!op.juego) throw usoMal("Falta la carpeta: --juego juego.");
    if (op.puerto !== undefined && (!/^\d{4,5}$/.test(op.puerto) || +op.puerto < 1024 || +op.puerto > 65535)) throw usoMal("--puerto va de 1024 a 65535.");
    const carpeta = path.resolve(op.juego);
    if (!fs.existsSync(path.join(carpeta, "index.html"))) throw usoMal(`No hay index.html en ${carpeta}. ¿Es la carpeta del juego?`);
    const { servidor, url, puerto } = await abrir(carpeta, op.puerto === undefined ? null : +op.puerto);
    process.stdout.write(json ? JSON.stringify({ ok: true, url, puerto }) + "\n" : `Abre ${url} en tu navegador.\nSolo se ve en esta computadora. Ctrl+C lo apaga.\n`);
    for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { servidor.closeAllConnections?.(); servidor.close(() => process.exit(0)); });
  } catch (e) {
    const m = e.codigo ? e.message : `No pude abrir el juego: ${e.message}`;
    if (json) process.stdout.write(JSON.stringify({ ok: false, error: m }, null, 2) + "\n"); else process.stderr.write(`${m}\n`);
    process.exitCode = e.codigo ?? 1;
  }
}
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) principal();
