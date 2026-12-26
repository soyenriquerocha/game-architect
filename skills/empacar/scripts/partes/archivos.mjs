// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// archivos.mjs: leer la carpeta del juego, escribir el ZIP y dibujar el ícono. Solo librería estándar.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// Lo que un navegador usa. Notas, borradores y archivos de trabajo (.md, .blend, .psd) no viajan: lo empacado es público.
export const TIPOS = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".csv": "text/csv", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".avif": "image/avif", ".heic": "image/heic", ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".webm": "video/webm", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".bin": "application/octet-stream", ".hdr": "application/octet-stream", ".ktx2": "image/ktx2", ".wasm": "application/wasm", ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf", ".otf": "font/otf" };

/** Archivos del juego: { archivos: Map ruta → Buffer, fuera: rutas que no viajan }. No sigue enlaces simbólicos. */
export function leerCarpeta(raiz) {
  const archivos = new Map(), fuera = [];
  const andar = (rel) => {
    for (const e of fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.name.startsWith(".") || e.name === "node_modules" || e.isSymbolicLink()) { if (e.name !== ".DS_Store") fuera.push(r); continue; }
      if (e.isDirectory()) andar(r);
      else if (e.isFile() && TIPOS[path.extname(e.name).toLowerCase()] && !/^package(-lock)?\.json$/.test(e.name)) archivos.set(r, fs.readFileSync(path.join(raiz, r)));
      else fuera.push(r);
    }
  };
  andar(""); return { archivos, fuera };
}

export function escribirArchivos(destino, archivos) {
  for (const [r, dato] of archivos) { const f = path.join(destino, r); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, dato); }
}

const TABLA = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export function crc32(b) { let c = 0xffffffff; for (const x of b) c = TABLA[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

/** ZIP normal con nombres en UTF-8 y «/». La fecha es fija para que el mismo juego dé el mismo archivo. */
export function hacerZip(archivos) {
  const cuerpo = [], indice = []; let donde = 0;
  for (const [ruta, dato] of archivos) {
    const n = Buffer.from(ruta), flaco = zlib.deflateRawSync(dato, { level: 9 }), aprieta = flaco.length < dato.length, d = aprieta ? flaco : dato, c = Buffer.alloc(26);
    c.writeUInt16LE(20, 0); c.writeUInt16LE(0x800, 2); c.writeUInt16LE(aprieta ? 8 : 0, 4); c.writeUInt16LE(0, 6); c.writeUInt16LE((46 << 9) | (1 << 5) | 1, 8);
    c.writeUInt32LE(crc32(dato), 10); c.writeUInt32LE(d.length, 14); c.writeUInt32LE(dato.length, 18); c.writeUInt16LE(n.length, 22);
    cuerpo.push(Buffer.from("PK\x03\x04", "latin1"), c, n, d);
    const cola = Buffer.alloc(14); cola.writeUInt32LE(0o100644 * 65536, 6); cola.writeUInt32LE(donde, 10);
    indice.push(Buffer.from("PK\x01\x02\x14\x03", "latin1"), c, cola, n); donde += 30 + n.length + d.length;
  }
  const largo = indice.reduce((s, b) => s + b.length, 0), fin = Buffer.alloc(22);
  fin.write("PK\x05\x06", 0, "latin1"); fin.writeUInt16LE(archivos.size, 8); fin.writeUInt16LE(archivos.size, 10); fin.writeUInt32LE(largo, 12); fin.writeUInt32LE(donde, 16);
  return Buffer.concat([...cuerpo, ...indice, fin]);
}

// ───────────────────────── ícono ─────────────────────────
const pedazo = (tipo, d) => { const t = Buffer.concat([Buffer.from(tipo, "latin1"), d]), b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); t.copy(b, 4); b.writeUInt32BE(crc32(t), d.length + 8); return b; };
/** PNG RGB sin transparencia: el ícono de iPhone no la acepta. `pixeles`: ancho × alto × 3. */
export function escribirPng(ancho, alto, pixeles) {
  const cab = Buffer.alloc(13); cab.writeUInt32BE(ancho, 0); cab.writeUInt32BE(alto, 4); cab[8] = 8; cab[9] = 2;
  const crudo = Buffer.alloc((ancho * 3 + 1) * alto); for (let y = 0; y < alto; y++) Buffer.from(pixeles.buffer, pixeles.byteOffset + y * ancho * 3, ancho * 3).copy(crudo, y * (ancho * 3 + 1) + 1);
  return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), pedazo("IHDR", cab), pedazo("IDAT", zlib.deflateSync(crudo)), pedazo("IEND", Buffer.alloc(0))]);
}

export function medidasPng(b) { return b.length > 24 && b.toString("latin1", 1, 4) === "PNG" ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; }

/** Lee un PNG de 8 bits con color (el que exporta casi cualquier programa). Lo transparente se pone sobre `fondo`. */
export function leerPng(b, fondo = [16, 40, 56]) {
  const m = medidasPng(b); if (!m) throw new Error("no es un PNG");
  const [ancho, alto] = m, tipo = b[25], canales = { 2: 3, 6: 4 }[tipo];
  if (b[24] !== 8 || !canales || b[28] !== 0) throw new Error("guárdalo como PNG de 8 bits en color (RGB o RGBA), sin entrelazar");
  const datos = []; for (let i = 8; i < b.length; ) { const n = b.readUInt32BE(i); if (b.toString("latin1", i + 4, i + 8) === "IDAT") datos.push(b.subarray(i + 8, i + 8 + n)); i += n + 12; }
  const c = zlib.inflateSync(Buffer.concat(datos)), fila = ancho * canales, out = new Uint8Array(ancho * alto * 3); let antes = new Uint8Array(fila);
  for (let y = 0; y < alto; y++) {
    const f = c[y * (fila + 1)], cruda = c.subarray(y * (fila + 1) + 1, (y + 1) * (fila + 1)), esta = new Uint8Array(fila);
    for (let x = 0; x < fila; x++) {
      const iz = x >= canales ? esta[x - canales] : 0, ar = antes[x], ai = x >= canales ? antes[x - canales] : 0, p = iz + ar - ai, pa = Math.abs(p - iz), pb = Math.abs(p - ar), pc = Math.abs(p - ai);
      esta[x] = cruda[x] + (f === 1 ? iz : f === 2 ? ar : f === 3 ? (iz + ar) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? iz : pb <= pc ? ar : ai) : 0);
    }
    for (let x = 0; x < ancho; x++) for (let k = 0; k < 3; k++) { const a = canales === 4 ? esta[x * 4 + 3] / 255 : 1; out[(y * ancho + x) * 3 + k] = esta[x * canales + k] * a + fondo[k] * (1 - a); }
    antes = esta;
  }
  return { ancho, alto, pixeles: out };
}

/** Achica promediando los puntos que caen en cada cuadro. Solo cuadrados. */
export function achicar(img, lado) {
  if (img.ancho === lado) return img.pixeles;
  const out = new Uint8Array(lado * lado * 3), r = img.ancho / lado;
  for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
    const x0 = Math.floor(x * r), x1 = Math.max(x0 + 1, Math.floor((x + 1) * r)), y0 = Math.floor(y * r), y1 = Math.max(y0 + 1, Math.floor((y + 1) * r)); let R = 0, G = 0, B = 0, n = 0;
    for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) { const i = (v * img.ancho + u) * 3; R += img.pixeles[i]; G += img.pixeles[i + 1]; B += img.pixeles[i + 2]; n++; }
    const o = (y * lado + x) * 3; out[o] = R / n; out[o + 1] = G / n; out[o + 2] = B / n;
  }
  return out;
}

const tono = (h, s, l) => [0, 8, 4].map((n) => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); });
/** Ícono provisional: cielo, sol y dos lomas. El color sale del nombre, así dos juegos no se ven iguales. */
export function dibujarIcono(nombre, lado = 1024) {
  const base = crc32(Buffer.from(nombre)) % 360, px = new Uint8Array(lado * lado * 3), cielo = tono(base, .62, .30), bajo = tono((base + 35) % 360, .75, .68), sol = tono((base + 60) % 360, .95, .86), l1 = tono((base + 10) % 360, .55, .24), l2 = tono(base, .60, .13);
  const lisa = (d) => Math.max(0, Math.min(1, d * lado + .5));
  for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
    const u = x / lado, v = y / lado, s = lisa(.17 - Math.hypot(u - .5, v - .47)), a = lisa(v - (.60 + .05 * Math.sin(u * 5.2 + .6))), b = lisa(v - (.74 + .06 * Math.sin(u * 4.1 + 3.4)));
    for (let k = 0; k < 3; k++) { let c = cielo[k] + (bajo[k] - cielo[k]) * Math.min(1, v / .7); c += (sol[k] - c) * s; c += (l1[k] - c) * a; c += (l2[k] - c) * b; px[(y * lado + x) * 3 + k] = c; }
  }
  return { ancho: lado, alto: lado, pixeles: px, fondo: cielo.map(Math.round) };
}

export function lisoPng(ancho, alto, color) { const p = new Uint8Array(ancho * alto * 3); for (let i = 0; i < p.length; i++) p[i] = color[i % 3]; return escribirPng(ancho, alto, p); }
