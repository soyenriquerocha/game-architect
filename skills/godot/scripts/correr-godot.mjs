#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// correr-godot.mjs: corre Godot 4 desde la terminal con acciones cerradas, para no escribir banderas a mano. Godot
// ignora sin avisar una bandera mal escrita y casi siempre sale con 0 aunque un guion esté roto; por eso aquí el
// resultado se decide por el registro y por el archivo que debía aparecer, no solo por el código de salida.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const ACCIONES = ["importar", "probar", "fotos", "exportar-mac", "exportar-web"];
// Segundos máximos por acción. Medidos con el proyecto base en una Mac reciente (importar 2, probar 12, fotos 22,
// exportar 10) y con holgura para equipos lentos. Se cambian con --tope.
const TOPES = { importar: 180, probar: 240, fotos: 240, "exportar-mac": 420, "exportar-web": 420 };
const AYUDA = `correr-godot.mjs: importa, prueba, fotografía y exporta un proyecto de Godot 4 sin abrir el editor.

Uso:
  node correr-godot.mjs <acción> --proyecto <carpeta> [opciones]

Acciones:
  importar       prepara los recursos (se hace sola antes de las demás)
  probar         juega solo, sin ventana: necesita que el proyecto entienda «-- --prueba»
  fotos          abre una ventana y guarda fotos: necesita que el proyecto entienda «-- --fotos=<carpeta>»
  exportar-mac   crea el juego para Mac (.zip con la app dentro)
  exportar-web   crea la carpeta para web (index.html, .js, .wasm y .pck)

Opciones:
  --godot <ruta>    el ejecutable o la app; si falta, usa GODOT_BIN y luego los lugares comunes
  --salida <ruta>   fotos: carpeta (pruebas/fotos-godot junto al proyecto) · exportar: archivo o carpeta (salida/)
  --solo <texto>    fotos: solo los momentos cuyo nombre lo contiene
  --aspecto-web     fotos: con Compatibility, el dibujante que usa la web
  --pelicula <s>    fotos: graba esos segundos cuadro por cuadro (.png y .wav) sin usar el guion de fotos
  --tope <s>        segundos máximos antes de cortar
  --json            salida para otro programa
Sale 0 si pasa, 1 si no pasa, 2 si el uso es incorrecto. No sube ni instala nada.`;

export const sinColor = (t) => String(t).replace(/\x1b\[[0-9;]*m/g, "");

/** Líneas de error y de aviso del registro de Godot, con la línea que dice dónde pasó. */
export function leerRegistro(texto) {
  const lineas = sinColor(texto).split(/\r?\n/), errores = [], avisos = [];
  lineas.forEach((l, i) => {
    const m = /^\s*(SCRIPT ERROR|SHADER ERROR|USER ERROR|ERROR|USER WARNING|WARNING): (.*)$/.exec(l);
    if (!m) return;
    const donde = /^\s+at: (.*)$/.exec(lineas[i + 1] ?? "")?.[1];
    (m[1].endsWith("WARNING") ? avisos : errores).push(donde ? `${m[2]} (${donde})` : m[2]);
  });
  return { errores: [...new Set(errores)], avisos: [...new Set(avisos)] };
}

/** Busca «ETIQUETA {json}» en la salida. */
export function leerInforme(texto, etiqueta) {
  for (const l of sinColor(texto).split(/\r?\n/)) {
    if (!l.startsWith(etiqueta + " ")) continue;
    try { const v = JSON.parse(l.slice(etiqueta.length + 1)); if (v && typeof v === "object" && !Array.isArray(v)) return v; } catch { /* sigue buscando */ }
  }
  return null;
}

const esArchivo = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const esCarpeta = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

/** Ruta del ejecutable, o null. Si la persona dio una ruta, no se busca en otro lado. */
export function buscarGodot(dada, entorno = process.env) {
  const dentro = (p) => (p.endsWith(".app") || p.endsWith(".app/") ? path.join(p, "Contents", "MacOS", "Godot") : p);
  const pedida = dada ?? entorno.GODOT_BIN;
  if (pedida) return esArchivo(dentro(pedida)) ? path.resolve(dentro(pedida)) : null;
  const lugares = ["/Applications/Godot.app", path.join(os.homedir(), "Applications", "Godot.app")].map(dentro);
  for (const d of (entorno.PATH ?? "").split(path.delimiter).filter(Boolean)) for (const n of ["godot", "godot4", "godot.exe"]) lugares.push(path.join(d, n));
  return lugares.find(esArchivo) ?? null;
}

/** ¿Este Godot guarda todo junto a sí mismo? (archivo _sc_ o ._sc_ al lado de la app o del ejecutable) */
export function esAutocontenido(godot) {
  const lados = [path.dirname(godot)], app = /^(.*)\/[^/]+\.app\/Contents\/MacOS\/[^/]+$/.exec(godot);
  if (app) lados.push(app[1]);
  return lados.some((d) => esArchivo(path.join(d, "_sc_")) || esArchivo(path.join(d, "._sc_")));
}

/** Banderas de cada acción. Es el único lugar donde se escriben. */
export function banderas(accion, o) {
  const p = ["--path", o.proyecto];
  switch (accion) {
    case "importar": return ["--headless", ...p, "--import"];
    // 60 cuadros por segundo fijos: sin ventana no espera al reloj y una partida de minutos corre en segundos.
    case "probar": return ["--headless", ...p, "--fixed-fps", "60", "--", "--prueba"];
    case "fotos": {
      const dibujo = o.aspectoWeb ? ["--rendering-method", "gl_compatibility"] : [];
      if (o.pelicula) return [...p, ...dibujo, "--write-movie", path.join(o.salida, "toma.png"), "--fixed-fps", "30", "--quit-after", String(Math.round(o.pelicula * 30))];
      return [...p, ...dibujo, "--resolution", "1280x720", "--", `--fotos=${o.salida}`, ...(o.solo ? [`--solo=${o.solo}`] : [])];
    }
    case "exportar-mac": case "exportar-web": return ["--headless", ...p, "--export-release", o.ajuste, o.salida];
    default: throw new Error(`No existe la acción «${accion}»`);
  }
}

/** Corre Godot. casaAparte: las partidas guardadas y los registros van a una carpeta temporal, no a la de la persona. */
export function correr(godot, args, { tope = 180, casaAparte = false } = {}) {
  const env = { ...process.env }; let casa = null;
  if (casaAparte) {
    casa = fs.mkdtempSync(path.join(os.tmpdir(), "godot-casa-"));
    Object.assign(env, { HOME: casa, XDG_DATA_HOME: casa, XDG_CONFIG_HOME: casa, XDG_CACHE_HOME: casa, APPDATA: casa, LOCALAPPDATA: casa });
  }
  try {
    const r = spawnSync(godot, args, { encoding: "utf8", timeout: tope * 1000, killSignal: "SIGKILL", maxBuffer: 64 * 1024 * 1024, env });
    const texto = sinColor(`${r.stdout ?? ""}\n${r.stderr ?? ""}`);
    return { salida: r.status, cortado: r.error?.code === "ETIMEDOUT", noCorrio: r.error && r.error.code !== "ETIMEDOUT" ? r.error.message : null, texto, ...leerRegistro(texto) };
  } finally { if (casa) fs.rmSync(casa, { recursive: true, force: true }); }
}

/** Nombre del ajuste de export_presets.cfg para una plataforma. */
export function ajusteDe(proyecto, plataforma) {
  let t; try { t = fs.readFileSync(path.join(proyecto, "export_presets.cfg"), "utf8"); } catch { return null; }
  for (const b of t.split(/^\[preset\.\d+\]\s*$/m).slice(1)) {
    if (/^platform="([^"]*)"/m.exec(b)?.[1] === plataforma) return /^name="([^"]*)"/m.exec(b)?.[1] ?? null;
  }
  return null;
}

const FIRMA_PNG = "89504e470d0a1a0a";
/** Un PNG de verdad: con su firma y con más peso que una imagen de un solo color. */
export function esFoto(ruta) {
  try { const b = fs.readFileSync(ruta); return b.subarray(0, 8).toString("hex") === FIRMA_PNG && b.length > 20000; } catch { return false; } // 1280×720 de un solo color pesa menos de 10 KB; una escena real, cientos
}

function problemas(r, nombre, tope) {
  const f = [];
  if (r.noCorrio) f.push(`Godot no arrancó: ${r.noCorrio}`);
  if (r.cortado) f.push(`«${nombre}» no terminó en ${tope} segundos y se cortó`);
  else if (r.salida !== 0 && !r.noCorrio) f.push(`«${nombre}» salió con ${r.salida ?? "una señal"}`);
  return [...f, ...r.errores];
}

/** Hace una acción completa y devuelve { pasa, fallas, avisos, archivos, informe }. */
export function hacer(accion, { proyecto, godot, salida = null, solo = null, aspectoWeb = false, pelicula = 0, tope = null }) {
  const limite = tope ?? TOPES[accion], fallas = [], avisos = [], archivos = []; let informe = null;
  const fin = () => ({ accion, pasa: fallas.length === 0, fallas, avisos: [...new Set(avisos)], archivos, informe });
  const solito = esAutocontenido(godot);

  // Sin importar antes, un proyecto recién copiado no conoce sus class_name y falla con nombres que sí existen.
  const imp = correr(godot, banderas("importar", { proyecto }), { tope: tope ?? TOPES.importar, casaAparte: solito });
  fallas.push(...problemas(imp, "importar", tope ?? TOPES.importar)); avisos.push(...imp.avisos);
  if (!esCarpeta(path.join(proyecto, ".godot"))) fallas.push("importar no creó la carpeta .godot: ¿la ruta es la de un proyecto?");
  if (accion === "importar" || fallas.length) return fin();

  if (accion === "probar") {
    const r = correr(godot, banderas(accion, { proyecto }), { tope: limite, casaAparte: true });
    fallas.push(...problemas(r, accion, limite)); avisos.push(...r.avisos); informe = leerInforme(r.texto, "PRUEBA");
    if (!informe) fallas.push("el juego no imprimió su línea «PRUEBA {…}»: revisa que lea «--prueba» de OS.get_cmdline_user_args()");
    else { if (Array.isArray(informe.fallas)) fallas.push(...informe.fallas.map(String)); if (informe.pasa !== true && !fallas.length) fallas.push("la prueba no pasó"); }
    return fin();
  }

  if (accion === "fotos") {
    const dir = path.resolve(salida ?? path.join(path.dirname(proyecto), "pruebas", "fotos-godot")); fs.mkdirSync(dir, { recursive: true });
    const desde = Date.now() - 2000, r = correr(godot, banderas(accion, { proyecto, salida: dir, solo, aspectoWeb, pelicula }), { tope: limite, casaAparte: true });
    fallas.push(...problemas(r, accion, limite)); avisos.push(...r.avisos);
    const nuevas = (n) => n.endsWith(".png") && fs.statSync(path.join(dir, n)).mtimeMs >= desde;
    if (pelicula) { archivos.push(...fs.readdirSync(dir).filter((n) => /^toma\d+\.png$/.test(n) && nuevas(n)).sort().map((n) => path.join(dir, n))); if (!archivos.length) fallas.push("no se grabó ningún cuadro"); }
    else {
      informe = leerInforme(r.texto, "FOTOS"); if (!informe) fallas.push("el juego no imprimió su línea «FOTOS {…}»: revisa que lea «--fotos=» de OS.get_cmdline_user_args()");
      archivos.push(...fs.readdirSync(dir).filter(nuevas).sort().map((n) => path.join(dir, n)));
      if (informe && Array.isArray(informe.fallas)) fallas.push(...informe.fallas.map(String));
      if (!archivos.length) fallas.push("no apareció ninguna foto nueva"); for (const a of archivos) if (!esFoto(a)) fallas.push(`la foto salió vacía o de un solo color: ${a}`);
    }
    return fin();
  }

  const mac = accion === "exportar-mac", plataforma = mac ? "macOS" : "Web", ajuste = ajusteDe(proyecto, plataforma);
  if (!ajuste) { fallas.push(`falta un ajuste con platform="${plataforma}" en export_presets.cfg: copia el del proyecto base`); return fin(); }
  let destino = path.resolve(salida ?? path.join(proyecto, "salida", mac ? "mac/juego.zip" : "web/index.html"));
  if (mac && !/\.(zip|dmg)$/.test(destino)) destino = path.join(destino, "juego.zip");
  if (!mac && !destino.endsWith(".html")) destino = path.join(destino, "index.html"); // con otro nombre, un sitio no lo abre solo
  fs.mkdirSync(path.dirname(destino), { recursive: true }); // Godot no crea la carpeta: sin ella no exporta
  const desde = Date.now() - 2000, r = correr(godot, banderas(accion, { proyecto, ajuste, salida: destino }), { tope: limite, casaAparte: solito });
  avisos.push(...r.avisos);
  if (/No export template found/.test(r.texto)) { const ruta = /No export template found at the expected path:\s*(\S.*)/.exec(r.texto)?.[1]; fallas.push(`faltan las plantillas de exportación de esta versión${ruta ? `; Godot las busca en ${path.dirname(ruta)}` : ""}. En references/comandos.md está cómo ponerlas`); return fin(); }
  fallas.push(...problemas(r, accion, limite));
  const base = destino.replace(/\.html$/, ""), deben = mac ? [[destino, 1e6]] : [[destino, 500], [`${base}.js`, 1e4], [`${base}.wasm`, 1e6], [`${base}.pck`, 100]];
  for (const [a, minimo] of deben) { let s = null; try { s = fs.statSync(a); } catch { /* no está */ } if (!s) fallas.push(`no apareció ${a}`); else if (s.mtimeMs < desde) fallas.push(`${a} es de una exportación anterior`); else if (s.size < minimo) fallas.push(`${a} pesa muy poco (${s.size} bytes)`); else archivos.push(a); }
  return fin();
}

export function leerArgumentos(argv, conValor, sinValor) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) { o._.push(a); continue; }
    const n = a.slice(2);
    if (sinValor.includes(n)) o[n] = true;
    else if (conValor.includes(n)) { const v = argv[++i]; if (v === undefined || v.startsWith("--")) throw new Error(`A «--${n}» le falta su valor`); o[n] = v; }
    else throw new Error(`No conozco la opción «${a}»`);
  }
  return o;
}
export const numero = (v, nombre) => { if (v === undefined) return null; const n = Number(v); if (!Number.isFinite(n) || n <= 0 || n > 3600) throw new Error(`«--${nombre}» espera segundos entre 1 y 3600`); return n; };
/** Un proyecto válido o un error que se entiende. */
export function abrirProyecto(dada) {
  if (!dada) throw new Error("Falta --proyecto <carpeta>");
  const p = path.resolve(dada);
  if (!esCarpeta(p)) throw new Error(`No existe la carpeta «${dada}»`);
  if (!esArchivo(path.join(p, "project.godot"))) throw new Error(`En «${dada}» no hay un project.godot`);
  return p;
}
export const SIN_GODOT = "No encontré Godot. Pasa --godot <ruta a Godot.app> o define GODOT_BIN. En references/comandos.md está de dónde bajarlo.";

function principal(argv) {
  let o, proyecto, godot, tope, pelicula;
  try {
    o = leerArgumentos(argv, ["proyecto", "godot", "salida", "solo", "pelicula", "tope"], ["aspecto-web", "json", "help"]);
    if (o.help) { console.log(AYUDA); return 0; }
    if (o._.length !== 1 || !ACCIONES.includes(o._[0])) throw new Error(`Elige una acción: ${ACCIONES.join(", ")}`);
    proyecto = abrirProyecto(o.proyecto); tope = numero(o.tope, "tope"); pelicula = numero(o.pelicula, "pelicula") ?? 0;
    godot = buscarGodot(o.godot); if (!godot) throw new Error(o.godot ? `No hay un ejecutable en «${o.godot}»` : SIN_GODOT);
  } catch (e) { console.error(e.message); console.error("Usa --help para ver las opciones."); return 2; }
  const r = hacer(o._[0], { proyecto, godot, salida: o.salida ?? null, solo: o.solo ?? null, aspectoWeb: !!o["aspecto-web"], pelicula, tope });
  if (o.json) console.log(JSON.stringify(r, null, 2));
  else {
    console.log(`${r.pasa ? "Pasa" : "No pasa"}: ${r.accion}`);
    for (const f of r.fallas) console.log(`  falla: ${f}`); for (const a of r.avisos) console.log(`  aviso: ${a}`);
    for (const a of r.archivos.slice(0, 12)) console.log(`  archivo: ${a}`); if (r.archivos.length > 12) console.log(`  y ${r.archivos.length - 12} más`);
  }
  return r.pasa ? 0 : 1;
}

const esEste = () => { try { return fs.realpathSync(process.argv[1] ?? "") === fs.realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (esEste()) process.exitCode = principal(process.argv.slice(2));
