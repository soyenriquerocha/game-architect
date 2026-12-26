// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// revision.mjs: lo que cada destino no deja hacer. Cada regla mira el código sin comentarios ni textos.
import path from "node:path";
import { mascara } from "./modulos.mjs";

const MB = 1024 * 1024;
// Página de un artefacto: la guía del conector admite 16 MiB. Se usa como tope de todo el juego, para que quepa por
// cualquier vía de publicación (consulta: 2026-12-25). Avisamos desde 10 para que haya margen de recortar.
export const ARTEFACTO = { bytes: 16 * MB, aviso: 10 * MB, archivos: 256 };
// itch.io/docs/creators/html5 (consulta: 2026-12-25): topes del ZIP ya extraído.
export const ITCH = { archivos: 1000, total: 500 * MB, uno: 200 * MB, ruta: 240 };
// Sitios de los que un artefacto puede cargar programas y hojas de estilo (code.claude.com/docs/en/artifacts).
const PROGRAMAS = [/^https:\/\/cdnjs\.cloudflare\.com\//, /^https:\/\/cdn\.jsdelivr\.net\/npm\//, /^https:\/\/unpkg\.com\//];
const ESTILOS = [...PROGRAMAS, /^https:\/\/fonts\.googleapis\.com\//, /^https:\/\/fonts\.gstatic\.com\//];
const NO_PASAN = new Set([".m4a", ".avif", ".heic"]); // la revisión de artefactos no los acepta y cierra la versión para gente de fuera

const atributos = (t) => Object.fromEntries([...t.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map((m) => [m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? ""]));
export const etiquetas = (html, nombre) => [...html.replace(/<!--[\s\S]*?-->/g, (c) => " ".repeat(c.length)).matchAll(new RegExp(`<${nombre}\\b([^>]*)>`, "gi"))].map((m) => ({ ...atributos(m[1]), en: m.index, etiqueta: html.slice(m.index, m.index + m[0].length) }));
export const guiones = (html) => [...html.replace(/<!--[\s\S]*?-->/g, (c) => " ".repeat(c.length)).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].map((m) => ({ ...atributos(m[1]), codigo: html.slice(m.index + m[0].indexOf(">") + 1, m.index + m[0].lastIndexOf("</")), en: m.index, todo: html.slice(m.index, m.index + m[0].length) }));

export function mapaDeImportacion(html) {
  const s = guiones(html).find((g) => g.type === "importmap"); if (!s) return null;
  try { const m = JSON.parse(s.codigo); return m && typeof m.imports === "object" ? { ...s, imports: m.imports } : null; } catch { return null; }
}

/** Direcciones que el juego pide al abrir. Las de los enlaces <a href> no cuentan: solo se abren si alguien las toca. */
export function direcciones(html, css) {
  const out = [];
  for (const g of guiones(html)) if (g.src) out.push({ tipo: "programa", url: g.src });
  for (const l of etiquetas(html, "link")) if (l.href && !/canonical|alternate|author|license/i.test(l.rel ?? "")) out.push({ tipo: "estilo", url: l.href });
  for (const n of ["img", "audio", "video", "source", "iframe", "embed", "image"]) for (const e of etiquetas(html, n)) if (e.src || e.href) out.push({ tipo: n, url: e.src || e.href });
  for (const [r, u] of Object.entries(mapaDeImportacion(html)?.imports ?? {})) out.push({ tipo: "programa", url: u, nombre: r });
  for (const [archivo, texto] of css) for (const m of texto.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)|url\(\s*["']?([^"')]+)/g)) if (!/^(data:|#)/.test(m[1] ?? m[2])) out.push({ tipo: "estilo", url: (m[1] ?? m[2]).trim(), archivo });
  return out;
}

/**
 * Revisa el juego contra un destino. `archivos`: Map ruta → Buffer. Devuelve { errores, avisos, sueltos }, donde
 * `sueltos` son los recursos (fotos, modelos, audios) que el código nombra.
 */
export function revisar(archivos, destino, { sinRed = false } = {}) {
  const errores = [], avisos = [], sueltos = new Set(), html = archivos.get("index.html").toString("utf8"), rutas = [...archivos.keys()];
  const css = rutas.filter((r) => r.endsWith(".css")).map((r) => [r, archivos.get(r).toString("utf8")]); for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) css.push(["index.html", m[1]]);
  const claude = destino === "artefacto" || destino === "una-pieza";
  const local = (pedido, desde, quien) => {
    const limpia = decodeURI(pedido.split(/[?#]/)[0]); if (!limpia) return null;
    if (limpia.startsWith("/")) { errores.push(`${quien}: la ruta «${pedido}» empieza con «/». Quita la diagonal: dentro de itch.io, de un artefacto o de una app esa ruta no existe.`); return null; }
    const r = path.posix.normalize(path.posix.join(path.posix.dirname(desde), limpia)); if (archivos.has(r)) return r;
    const otra = rutas.find((t) => t.toLowerCase() === r.toLowerCase());
    if (otra) errores.push(`${quien}: pide «${pedido}» y el archivo se llama «${otra}». En internet las mayúsculas cuentan.`); else return undefined;
    return null;
  };
  for (const d of direcciones(html, css)) {
    const quien = d.archivo ?? "index.html";
    if (/^(?:data|blob):/.test(d.url)) continue;
    if (/^(?:https?:)?\/\//.test(d.url)) {
      if (sinRed) errores.push(`${quien}: carga «${d.url}» de internet, y esta versión tiene que abrir sin red. Pon ese archivo dentro del juego.`);
      else if (claude && !(d.tipo === "programa" ? PROGRAMAS : d.tipo === "estilo" ? ESTILOS : []).some((re) => re.test(d.url))) errores.push(`${quien}: «${d.url}» no se puede cargar en un artefacto. Guárdalo dentro del juego.`);
      if (d.tipo === "programa" && !/[@/]\d+\.\d+\.\d+(?:[/-]|$)/.test(d.url)) errores.push(`${quien}: «${d.url}» no dice una versión exacta (por ejemplo three@0.187.0). Sin eso, el juego puede romperse solo un día cualquiera.`);
      continue;
    }
    if (d.url.endsWith("/")) { if (d.url.startsWith("/")) local(d.url, "index.html", quien); continue; }
    if (local(d.url, d.archivo ?? "index.html", quien) === undefined) errores.push(`${quien}: pide «${d.url}» y ese archivo no está en el juego.`);
  }
  if (claude) for (const n of ["iframe", "object", "embed"]) if (etiquetas(html, n).length) errores.push(`index.html: usa <${n}>, que un artefacto no permite.`);

  const codigos = rutas.filter((r) => /\.m?js$/.test(r)).map((r) => [r, archivos.get(r).toString("utf8")]); for (const g of guiones(html)) if (!g.src && g.type !== "importmap" && !/json/.test(g.type ?? "")) codigos.push(["index.html", g.codigo]);
  for (const [r, codigo] of codigos) {
    const { texto, cadenas } = mascara(codigo), en = (i) => `${r}, línea ${codigo.slice(0, i).split("\n").length}`;
    const propias = new Set([...texto.matchAll(/(?:function|const|let|var)\s+(alert|confirm|prompt)(?![\w$])/g)].map((m) => m[1]));
    if (claude) {
      for (const m of texto.matchAll(/(?<![\w$.])(?:(?:window|globalThis|self)\s*\.\s*)?(alert|confirm|prompt)\s*\(/g)) if (!propias.has(m[1]) && !/function\s+$/.test(texto.slice(0, m.index))) errores.push(`${en(m.index)}: usa ${m[1]}(), que un artefacto ignora. Haz ese mensaje con una pantalla del juego.`);
      for (const m of texto.matchAll(/(?<![\w$.])(?:window|globalThis|self)\s*\.\s*(open|print)\s*\(/g)) errores.push(`${en(m.index)}: usa window.${m[1]}(), que un artefacto bloquea.${m[1] === "open" ? " Pon un enlace <a href> normal." : ""}`);
      for (const m of texto.matchAll(/\bnavigator\s*\.\s*(serviceWorker|share|geolocation|mediaDevices)\b|\bnew\s+(RTCPeerConnection)\b/g)) errores.push(`${en(m.index)}: usa ${m[1] ?? m[2]}, que un artefacto no permite.`);
      if (/DeviceOrientationEvent|DeviceMotionEvent|['"]deviceorientation/.test(texto) || cadenas.some((c) => /^device(orientation|motion)$/.test(c.texto))) avisos.push(`${r}: usa la inclinación del teléfono, que no funciona en un artefacto. Que el juego se pueda jugar sin ella.`);
    }
    // Pedir algo a internet: se ve si justo antes del texto hay una llamada que carga.
    for (const c of cadenas) {
      const antes = texto.slice(Math.max(0, c.desde - 60), c.desde - 1);
      if (/^(?:https?|wss?):\/\//.test(c.texto) && !/^http:\/\/www\.w3\.org\//.test(c.texto)) {
        const carga = /(?:fetch|import|load|loadAsync|WebSocket|EventSource|Worker|Audio|open|setPath|setDecoderPath|sendBeacon)\s*\(\s*(?:['"]\w*['"]\s*,\s*)?$|\bsrc\s*=\s*$/.test(antes);
        if (carga && (claude || sinRed)) errores.push(`${en(c.desde)}: pide datos a «${c.texto}». ${sinRed ? "Esta versión tiene que abrir sin red" : "Un artefacto bloquea eso"}: guarda el recurso dentro del juego.`);
        else avisos.push(`${en(c.desde)}: menciona «${c.texto}». Si el juego lo carga, no va a funcionar sin red ni en un artefacto.`);
      } else if (/^[^\s:?*<>|]+\.(?:png|jpe?g|webp|gif|svg|avif|heic|glb|gltf|bin|hdr|ktx2|mp3|wav|ogg|m4a|mp4|webm|json|csv|woff2?|ttf)$/i.test(c.texto)) {
        const f = local(c.texto, "index.html", en(c.desde)); if (f) sueltos.add(f); else if (f === undefined) avisos.push(`${en(c.desde)}: menciona «${c.texto}» y no encontré ese archivo.`);
      }
    }
    if (claude && /(?<![\w$.])fetch\s*\(\s*(?!['"`])/.test(texto)) avisos.push(`${r}: usa fetch() con una dirección que no pude leer. Confirma que sea un archivo del propio juego.`);
    if (/capas\s*\.\s*plana\s*\(/.test(texto) && !/if\s*\(\s*!true\s*\)/.test(texto)) avisos.push(`${r}: parece que quedan teclas de quien construye (apagar capas). Quítalas o enciérralas en «if (!location.search.includes('final'))».`);
  }
  for (const r of rutas) if (/(^|\/)(perillas\.js|direcciones\.(js|html))$/.test(r)) avisos.push(`${r}: es una herramienta para construir, no parte del juego. Quítala antes de entregar.`);
  if (/viewport-fit\s*=\s*cover/.test(html) && !css.some(([, t]) => t.includes("safe-area-inset"))) avisos.push("index.html usa viewport-fit=cover pero ningún estilo deja márgenes env(safe-area-inset-*): la muesca del teléfono puede tapar botones.");
  if (!/<meta\s[^>]*name=["']?viewport/i.test(html)) errores.push("index.html: falta <meta name=\"viewport\" …>. En un teléfono se vería diminuto.");
  for (const r of rutas) if (claude && NO_PASAN.has(path.extname(r).toLowerCase())) errores.push(`${r}: ese formato deja el artefacto cerrado para gente de fuera. Usa MP3 o WAV para audio, y PNG, JPEG o WebP para imágenes.`);
  if (claude) {
    const busca = etiquetas(html, "meta").find((m) => m.name === "claude:search")?.content?.trim() ?? "";
    if (!busca) errores.push("Falta la descripción del juego (<meta name=\"claude:search\">). Pásala con --descripcion \"qué es, qué se hace y cómo se ve\".");
    else if (busca.length > 600) errores.push(`La descripción (claude:search) tiene ${busca.length} caracteres y el tope es 600.`);
  }
  return { errores: [...new Set(errores)], avisos: [...new Set(avisos)], sueltos: [...sueltos] };
}

export const pesar = (archivos) => [...archivos.values()].reduce((s, b) => s + b.length, 0);
export const enMB = (n) => (n < MB / 10 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / MB).toFixed(1)} MB`);

export function topesArtefacto(archivos) {
  const n = pesar(archivos), errores = [], avisos = [];
  if (n > ARTEFACTO.bytes) errores.push(`El juego pesa ${enMB(n)} y el tope es ${enMB(ARTEFACTO.bytes)}. Achica texturas, modelos o audios.`); else if (n > ARTEFACTO.aviso) avisos.push(`El juego ya pesa ${enMB(n)} de ${enMB(ARTEFACTO.bytes)}. Conviene recortar antes de agregar más.`);
  if (archivos.size > ARTEFACTO.archivos) errores.push(`Son ${archivos.size} archivos y en una publicación caben ${ARTEFACTO.archivos}.`);
  return { errores, avisos };
}

export function topesItch(archivos) {
  const errores = [], n = pesar(archivos), vistos = new Map();
  if (archivos.size > ITCH.archivos) errores.push(`Son ${archivos.size} archivos; itch.io acepta ${ITCH.archivos}.`);
  if (n > ITCH.total) errores.push(`Extraído pesa ${enMB(n)}; itch.io acepta ${enMB(ITCH.total)}.`);
  for (const [r, b] of archivos) {
    if (b.length > ITCH.uno) errores.push(`${r} pesa ${enMB(b.length)}; itch.io acepta ${enMB(ITCH.uno)} por archivo.`);
    if ([...r].length > ITCH.ruta) errores.push(`${r}: la ruta pasa de ${ITCH.ruta} caracteres.`);
    const k = r.toLowerCase(); if (vistos.has(k)) errores.push(`${r} y ${vistos.get(k)} solo cambian en mayúsculas.`); vistos.set(k, r);
  }
  return errores;
}
