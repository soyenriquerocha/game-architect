#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// Arma salida/game-architect.zip: la versión de una sola skill para subir a claude.ai.
//
// El ZIP lleva una carpeta raíz game-architect/ con el SKILL.md de paquete-claude-ai/ y, en partes/<skill>/, una copia de
// las skills reales: su SKILL.md se vuelve guia.md (solo puede haber un SKILL.md por paquete), con sus references/,
// assets/ y scripts/. Así el paquete no se desactualiza: siempre sale de las skills del repo.
//   - ${CLAUDE_SKILL_DIR} y ${CLAUDE_PLUGIN_ROOT} no existen en claude.ai: se cambian por $PAQUETE/partes/….
//   - Un enlace a algo que no viaja (Godot, el instalador) queda como texto normal.
// Sin dependencias: el formato ZIP se escribe aquí con zlib.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const NOMBRE = "game-architect";
/** Las que sirven sin Claude Code. Quedan fuera empezar, evolucionar, exportar y godot. */
export const PARTES = ["mundo", "palabras-exactas", "plan-del-juego", "diversion", "construir-fase", "escena", "sensacion", "reglas-y-niveles",
  "historia-y-misiones", "modelos-y-texturas", "sonido", "probar-juego", "corregir", "empacar"];
/** Lo que solo sirve para apps, que esta versión no arma. */
const FUERA = [/^empacar\/assets\/(?:celular|escritorio)\//, /(?:^|\/)(?:node_modules|\.DS_Store|\.git)(?:\/|$)/];

// ---------------------------------------------------------------------------------------------------------------------
// ZIP
// ---------------------------------------------------------------------------------------------------------------------
const TABLA = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
/** CRC-32 a mano: zlib.crc32 no existe en las primeras versiones de Node 20. */
export function crc32(datos) {
  let c = 0xffffffff;
  for (const b of datos) c = TABLA[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** [{ ruta, datos }] → Buffer con un ZIP. La fecha es fija para que el mismo contenido dé el mismo archivo. */
export function comprimir(archivos) {
  const FECHA = ((2026 - 1980) << 9) | (1 << 5) | 1; // 1 de enero de 2026 en el formato de fecha de ZIP
  const locales = [];
  const indice = [];
  let lugar = 0;
  for (const { ruta, datos } of archivos) {
    const nombre = Buffer.from(ruta, "utf8");
    const chico = zlib.deflateRawSync(datos, { level: 9 });
    const usa = chico.length < datos.length ? chico : datos;
    const comun = Buffer.alloc(26);
    comun.writeUInt16LE(20, 0);            // versión para abrirlo: 2.0
    comun.writeUInt16LE(0x0800, 2);        // nombres en UTF-8
    comun.writeUInt16LE(usa === chico ? 8 : 0, 4);
    comun.writeUInt16LE(0, 6);
    comun.writeUInt16LE(FECHA, 8);
    comun.writeUInt32LE(crc32(datos), 10);
    comun.writeUInt32LE(usa.length, 14);
    comun.writeUInt32LE(datos.length, 18);
    comun.writeUInt16LE(nombre.length, 22);
    const local = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), comun, nombre, usa]);
    const fin = Buffer.alloc(14);
    fin.writeUInt32LE((0o100644 << 16) >>> 0, 6); // archivo normal, lectura para todos
    fin.writeUInt32LE(lugar, 10);
    indice.push(Buffer.concat([Buffer.from("PK\x01\x02", "latin1"), Buffer.from([20, 3]), comun, fin, nombre]));
    locales.push(local);
    lugar += local.length;
  }
  const directorio = Buffer.concat(indice);
  const cierre = Buffer.alloc(22);
  cierre.write("PK\x05\x06", 0, "latin1");
  cierre.writeUInt16LE(archivos.length, 8);
  cierre.writeUInt16LE(archivos.length, 10);
  cierre.writeUInt32LE(directorio.length, 12);
  cierre.writeUInt32LE(lugar, 16);
  return Buffer.concat([...locales, directorio, cierre]);
}

/** Buffer de un ZIP → Map(ruta → datos). Revisa el CRC de cada archivo. */
export function descomprimir(zip) {
  const fin = zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (fin < 0) throw new Error("no es un ZIP");
  const salida = new Map();
  let p = zip.readUInt32LE(fin + 16);
  for (let k = zip.readUInt16LE(fin + 10); k > 0; k--) {
    const metodo = zip.readUInt16LE(p + 10);
    const [crc, chico, largoNombre, extra, nota, lugar] = [zip.readUInt32LE(p + 16), zip.readUInt32LE(p + 20), zip.readUInt16LE(p + 28), zip.readUInt16LE(p + 30), zip.readUInt16LE(p + 32), zip.readUInt32LE(p + 42)];
    const ruta = zip.toString("utf8", p + 46, p + 46 + largoNombre);
    const inicio = lugar + 30 + zip.readUInt16LE(lugar + 26) + zip.readUInt16LE(lugar + 28);
    const crudo = zip.subarray(inicio, inicio + chico);
    const datos = metodo === 8 ? zlib.inflateRawSync(crudo) : Buffer.from(crudo);
    if (crc32(datos) !== crc) throw new Error(`${ruta}: el CRC no coincide`);
    salida.set(ruta, datos);
    p += 46 + largoNombre + extra + nota;
  }
  return salida;
}

// ---------------------------------------------------------------------------------------------------------------------
// Contenido
// ---------------------------------------------------------------------------------------------------------------------
function listar(dir, base = "") {
  return fs.readdirSync(path.join(dir, base), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => {
    const r = base ? `${base}/${e.name}` : e.name;
    return e.isDirectory() ? listar(dir, r) : e.isFile() ? [r] : [];
  });
}
const esTexto = (r) => /\.(?:md|mjs|js|cjs|json|html|css|txt)$/.test(r);

/** Enlaces locales de un markdown, sin contar los que están dentro de un bloque de código. */
export function enlaces(md) {
  return [...md.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "").matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)(#[^)]*)?\)/g)].map((m) => m[1]);
}

/** Reúne los archivos del paquete: Map(ruta dentro de game-architect/ → Buffer). */
export function reunir(raiz = RAIZ) {
  const m = new Map();
  m.set("SKILL.md", fs.readFileSync(path.join(raiz, "paquete-claude-ai", "SKILL.md")));
  m.set("LICENSE", fs.readFileSync(path.join(raiz, "LICENSE")));
  m.set("NOTICE", fs.readFileSync(path.join(raiz, "NOTICE")));
  for (const s of PARTES) {
    const dir = path.join(raiz, "skills", s);
    if (!fs.existsSync(path.join(dir, "SKILL.md"))) throw new Error(`falta skills/${s}/SKILL.md`);
    for (const r of listar(dir)) {
      if (FUERA.some((re) => re.test(`${s}/${r}`))) continue;
      m.set(`partes/${s}/${r === "SKILL.md" ? "guia.md" : r}`, fs.readFileSync(path.join(dir, r)));
    }
  }
  for (const [ruta, datos] of m) if (ruta.startsWith("partes/") && ruta.endsWith(".md")) m.set(ruta, Buffer.from(adaptar(datos.toString("utf8"), ruta, m)));
  return m;
}

/** Cambia una guía para que viva en el paquete: sin encabezado, sin variables de Claude Code y con enlaces vivos. */
export function adaptar(texto, ruta, archivos) {
  const skill = ruta.split("/")[1];
  let t = texto;
  if (ruta.endsWith("/guia.md")) t = t.replace(/^---\n[\s\S]*?\n---\n/, "");
  t = t.replace(/\$\{CLAUDE_SKILL_DIR\}/g, `$PAQUETE/partes/${skill}`)
    .replace(/\$\{CLAUDE_PLUGIN_ROOT\}\/skills\//g, "$PAQUETE/partes/")
    .replace(/\$\{CLAUDE_PLUGIN_ROOT\}/g, "$PAQUETE");
  return t.replace(/\[([^\]\n]+)\]\((?!https?:|mailto:|#)([^)#\s]+)(#[^)]*)?\)/g, (todo, nombre, destino, ancla = "") => {
    const nuevo = destino.replace(/(^|\/)SKILL\.md$/, "$1guia.md");
    const llega = path.posix.normalize(path.posix.join(path.posix.dirname(ruta), nuevo));
    const existe = archivos.has(llega) || [...archivos.keys()].some((k) => k.startsWith(llega.replace(/\/$/, "") + "/"));
    return existe ? `[${nombre}](${nuevo}${ancla})` : nombre;
  });
}

/** Un módulo de assets/ que se copia a juego/: sus imports se resuelven allá, junto al motor, no donde está guardado. */
const esPieza = (ruta) => /^partes\/[\w-]+\/assets\/[^/]+\.js$/.test(ruta);
/** ¿Existe eso en el juego de base, o es otra pieza que también se copia (x-ejemplo.js se copia como x.js)? */
const enElJuego = (archivos, importa) => {
  const r = path.posix.normalize(importa);
  return archivos.has(`partes/construir-fase/assets/juego/${r}`) || PARTES.some((s) => archivos.has(`partes/${s}/assets/${r}`) || archivos.has(`partes/${s}/assets/${r.replace(/\.js$/, "-ejemplo.js")}`));
};

/** Lo que impediría subirlo o usarlo. Lista vacía = está bien. */
export function revisar(archivos) {
  const fallas = [];
  const skill = archivos.get("SKILL.md")?.toString("utf8") ?? "";
  if (!/^---\nname: game-architect\n/.test(skill)) fallas.push("SKILL.md: el nombre no es el de la carpeta");
  const desc = (/\ndescription: >-\n([\s\S]*?)\n\w/.exec(skill)?.[1] ?? "").replace(/\s+/g, " ").trim();
  if (!desc || desc.length > 1024) fallas.push(`SKILL.md: la descripción mide ${desc.length} y el tope es 1024`);
  if ([...archivos.keys()].filter((r) => /(^|\/)SKILL\.md$/.test(r)).length !== 1) fallas.push("hay más de un SKILL.md");
  for (const [ruta, datos] of archivos) {
    if (!esTexto(ruta)) continue;
    const t = datos.toString("utf8");
    if (ruta.endsWith(".md")) {
      if (/CLAUDE_(?:PLUGIN_ROOT|SKILL_DIR)/.test(t)) fallas.push(`${ruta}: usa una variable que no existe en claude.ai`);
      for (const e of enlaces(t)) {
        const llega = path.posix.normalize(path.posix.join(path.posix.dirname(ruta), e)).replace(/\/$/, "");
        if (!archivos.has(llega) && ![...archivos.keys()].some((k) => k.startsWith(llega + "/"))) fallas.push(`${ruta}: enlace roto a ${e}`);
      }
      for (const x of t.matchAll(/\$PAQUETE\/([\w./-]+\.\w+)/g)) if (!archivos.has(path.posix.normalize(x[1]))) fallas.push(`${ruta}: el comando usa ${x[1]}, que no viaja`);
    } else if (/\.m?js$/.test(ruta)) {
      for (const x of t.matchAll(/^\s*(?:import|export)\b[^'"\n]*\bfrom\s+["'](\.[^"']+)["']/gm)) {
        const llega = path.posix.normalize(path.posix.join(path.posix.dirname(ruta), x[1]));
        if (!archivos.has(llega) && !(esPieza(ruta) && enElJuego(archivos, x[1]))) fallas.push(`${ruta}: importa ${x[1]}, que no viaja`);
      }
    }
  }
  return fallas;
}

const AYUDA = `hacer-zip.mjs — arma el ZIP de Game Architect para subirlo a claude.ai como una skill.

Uso:
  node scripts/hacer-zip.mjs [--salida salida] [--json]
  node scripts/hacer-zip.mjs --help

Escribe <salida>/game-architect.zip. No sube nada.
Salida: 0 = listo, 1 = al paquete le falta algo o tiene un enlace roto, 2 = error de uso.
`;

function principal() {
  const args = process.argv.slice(2);
  let salida = path.join(RAIZ, "salida");
  let json = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--help" || args[i] === "-h") { process.stdout.write(AYUDA); return 0; }
    if (args[i] === "--json") json = true;
    else if (args[i] === "--salida" && args[i + 1] && !args[i + 1].startsWith("--")) salida = path.resolve(args[++i]);
    else { process.stderr.write(`No entiendo «${args[i]}».\n\n${AYUDA}`); return 2; }
  }
  let archivos;
  let fallas;
  try { archivos = reunir(); fallas = revisar(archivos); } catch (e) { archivos = new Map(); fallas = [e.message]; }
  const r = { ok: !fallas.length, archivo: null, archivos: archivos.size, bytes: 0, fallas };
  if (r.ok) {
    const zip = comprimir([...archivos].map(([ruta, datos]) => ({ ruta: `${NOMBRE}/${ruta}`, datos })));
    try {
      fs.mkdirSync(salida, { recursive: true });
      r.archivo = path.join(salida, `${NOMBRE}.zip`);
      fs.writeFileSync(r.archivo, zip);
      r.bytes = zip.length;
    } catch (e) { process.stderr.write(`No pude escribir en ${salida}: ${e.message}\n`); return 2; }
  }
  if (json) process.stdout.write(JSON.stringify(r, null, 2) + "\n");
  else if (r.ok) process.stdout.write(`Listo: ${r.archivo} (${r.archivos} archivos, ${Math.ceil(r.bytes / 1024)} KB). No se subió nada: lo subes tú en claude.ai.\n`);
  else process.stderr.write(`No armé el ZIP:\n${fallas.map((f) => `  - ${f}`).join("\n")}\n`);
  return r.ok ? 0 : 1;
}

const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) process.exitCode = principal();
