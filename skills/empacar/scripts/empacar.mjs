#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// empacar.mjs: prepara el juego para un destino (artefacto, una sola pieza, web, escritorio o celular). Nunca toca la
// carpeta juego/, nunca sube nada y nunca descarga sin --si-descarga.
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { achicar, dibujarIcono, escribirArchivos, escribirPng, hacerZip, leerCarpeta, leerPng, lisoPng, medidasPng, TIPOS } from "./partes/archivos.mjs";
import { esDeAfuera, juntar, mascara, NoSePuede, ordenar } from "./partes/modulos.mjs";
import { enMB, etiquetas, guiones, mapaDeImportacion, pesar, revisar, topesArtefacto, topesItch } from "./partes/revision.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url)), PLANTILLAS = path.join(AQUI, "..", "assets");
export const DESTINOS = ["artefacto", "una-pieza", "web", "escritorio", "celular"];
const AYUDA = `Uso: node empacar.mjs --juego juego --destino <destino> --salida salida [opciones]

Destinos
  artefacto    carpeta con varios archivos para publicar en claude.ai (three viene de jsDelivr)
  una-pieza    un solo index.html, para el chat de claude.ai
  web          carpeta y ZIP para itch.io o cualquier sitio
  escritorio   proyecto Electron para Mac, Windows y Linux
  celular      proyecto Capacitor para iPhone y Android

Opciones
  --nombre "…"          título del juego (si falta, el <title> de index.html)
  --descripcion "…"     qué es y cómo se juega (claude:search, máximo 600 caracteres)
  --version 1.0.0       versión de esta entrega
  --sin-red             web: mete three en la carpeta para que abra sin internet
  --three <carpeta>     paquete three ya descargado (si falta, se busca en node_modules)
  --id com.tu.juego     identificador de la app (escritorio y celular)
  --icono icono.png     PNG cuadrado de 1024 o más (si falta, se dibuja uno provisional)
  --pantalla-completa   escritorio: abre a pantalla completa
  --orientacion libre|horizontal|vertical     celular
  --plataforma ios|android|ambas              celular (por defecto ambas)
  --si-descarga         permite descargar con npm lo que falte y arma la app
  --con-puente          deja prendido window.__juego; solo para pruebas, no para publicar
  --json · --help

Salida: 0 listo · 1 no pasa la revisión o falta algo · 2 error de uso. Nada se sube a ningún lado.`;

class Uso extends Error {}
const CON_VALOR = new Set(["juego", "destino", "salida", "nombre", "descripcion", "version", "three", "id", "icono", "orientacion", "plataforma"]);
const SIN_VALOR = new Set(["sin-red", "pantalla-completa", "si-descarga", "con-puente", "json", "help"]);
export function leerOpciones(args) {
  const o = {};
  for (let i = 0; i < args.length; i++) {
    const m = /^--([a-z-]+)(?:=([\s\S]*))?$/.exec(args[i]); if (!m) throw new Uso(`No entiendo «${args[i]}». Mira --help.`);
    if (SIN_VALOR.has(m[1]) && m[2] === undefined) o[m[1]] = true;
    else if (CON_VALOR.has(m[1])) { const v = m[2] ?? args[++i]; if (v === undefined || (m[2] === undefined && v.startsWith("--"))) throw new Uso(`A --${m[1]} le falta su valor.`); o[m[1]] = v; }
    else throw new Uso(`No conozco la opción --${m[1]}. Mira --help.`);
  }
  if (o.help) return o;
  if (!o.juego || !o.destino || !o.salida) throw new Uso("Faltan --juego, --destino o --salida. Mira --help.");
  if (!DESTINOS.includes(o.destino)) throw new Uso(`--destino debe ser ${DESTINOS.join(", ")}. Para Godot usa la skill godot.`);
  o.version ??= "1.0.0"; if (!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(o.version)) throw new Uso("--version va con tres números, por ejemplo 1.0.0.");
  if (o.nombre !== undefined && (!o.nombre.trim() || [...o.nombre].length > 60 || /[\p{Cc}\\/:*?"<>|]/u.test(o.nombre) || /^\.|\.$/.test(o.nombre))) throw new Uso("--nombre admite hasta 60 caracteres, sin saltos de línea ni \\ / : * ? \" < > |.");
  if (o.descripcion !== undefined && (/[\p{Cc}]/u.test(o.descripcion) || !o.descripcion.trim() || o.descripcion.length > 600)) throw new Uso("--descripcion va en una sola línea de hasta 600 caracteres.");
  // Solo letras y números en cada parte: es lo que aceptan a la vez Apple (sin «_») y Android (sin «-»).
  if (o.id !== undefined && !/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/i.test(o.id)) throw new Uso("--id va como com.tunombre.tujuego: partes con letras y números, separadas por puntos.");
  o.orientacion ??= "libre"; if (!["libre", "horizontal", "vertical"].includes(o.orientacion)) throw new Uso("--orientacion debe ser libre, horizontal o vertical.");
  o.plataforma ??= "ambas"; if (!["ios", "android", "ambas"].includes(o.plataforma)) throw new Uso("--plataforma debe ser ios, android o ambas.");
  return o;
}

const aSlug = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "juego";
const aHtml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const deHtml = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
const huella = (b) => crypto.createHash("sha256").update(b).digest("hex");
const texto = (archivos, r) => archivos.get(r).toString("utf8");
const cambiar = (html, viejo, nuevo) => { const i = html.indexOf(viejo); return html.slice(0, i) + nuevo + html.slice(i + viejo.length); };
const LICENCIA = "LICENCIA-MOTOR.txt"; // la escribe nuevo-juego.mjs
const SIN_PUENTE = `<script>/* Versión para jugar: el puente de prueba queda apagado. */Object.defineProperty(globalThis,'__juego',{get(){},set(){}});</script>`;

/** Archivo que arranca el juego y el <script> que lo llama. */
export function entradaDe(html) {
  const halladas = [];
  for (const g of guiones(html)) {
    if (g.type !== "module") continue;
    if (g.src) { if (/^\.?\/?[\w-]/.test(g.src) && !/^https?:/.test(g.src)) halladas.push({ guion: g, archivo: path.posix.normalize(g.src), porSrc: true }); continue; }
    const { cadenas, texto: t } = mascara(g.codigo);
    for (const c of cadenas) if (/import\s*\(\s*['"]$/.test(t.slice(0, c.desde)) && /^\.\//.test(c.texto)) halladas.push({ guion: g, archivo: path.posix.normalize(c.texto), porSrc: false, llamada: g.codigo.slice(t.slice(0, c.desde).search(/import\s*\(\s*['"]$/), g.codigo.indexOf(")", c.hasta) + 1) });
  }
  if (halladas.length !== 1) throw new NoSePuede(halladas.length ? "index.html arranca más de un archivo. Deja un solo <script type=\"module\"> con import('./juego.js')." : "No encontré cómo arranca el juego. index.html debe tener <script type=\"module\"> con import('./juego.js').");
  return halladas[0];
}

/** Copia lista para jugar: título, descripción, sin teclas de quien construye y sin puente de prueba. */
export function preparar(juego, o) {
  const { archivos, fuera } = leerCarpeta(juego);
  if (!archivos.has("index.html")) throw new Uso(`En «${juego}» no hay index.html. ¿Es la carpeta del juego?`);
  let html = texto(archivos, "index.html"); const avisos = [], titulo = /<title>([\s\S]*?)<\/title>/i.exec(html);
  const nombre = (o.nombre ?? deHtml(titulo?.[1] ?? "")).trim(); if (!nombre) throw new Uso("El juego no tiene título. Pásalo con --nombre.");
  if (!o.nombre) leerOpciones(["--juego", "x", "--destino", "web", "--salida", "x", "--nombre", nombre]); // las mismas reglas que --nombre
  const cabeza = /<head[^>]*>/i.exec(html); if (!cabeza) throw new NoSePuede("index.html no tiene <head>.");
  if (titulo) html = cambiar(html, titulo[0], `<title>${aHtml(nombre)}</title>`); else html = cambiar(html, cabeza[0], `${cabeza[0]}\n<title>${aHtml(nombre)}</title>`);
  if (o.descripcion) { const m = etiquetas(html, "meta").find((x) => x.name === "claude:search"), nueva = `<meta name="claude:search" content="${aHtml(o.descripcion.trim())}">`; html = m ? cambiar(html, m.etiqueta, nueva) : cambiar(html, "</title>", `</title>\n${nueva}`); }
  if (o["con-puente"]) avisos.push("Lleva el puente de prueba prendido (--con-puente). Sirve para comparar, no para publicar."); else { const juegoDe = /<meta\s+charset[^>]*>/i.exec(html)?.[0]; html = juegoDe ? cambiar(html, juegoDe, `${juegoDe}\n${SIN_PUENTE}`) : cambiar(html, cabeza[0], `${cabeza[0]}\n${SIN_PUENTE}`); }
  // La licencia MIT del motor y de three pide que su aviso viaje con cada copia. En claude.ai va dentro del HTML.
  const aviso = fuera.indexOf(LICENCIA);
  if (aviso >= 0) {
    fuera.splice(aviso, 1); const b = fs.readFileSync(path.join(juego, LICENCIA));
    if (o.destino === "artefacto" || o.destino === "una-pieza") html = `${html.trimEnd()}\n<!--\n${b.toString("utf8").replace(/--+/g, "—").trim()}\n-->\n`; else archivos.set(LICENCIA, b);
  }
  archivos.set("index.html", Buffer.from(html));
  for (const r of archivos.keys()) if (r.endsWith(".js")) { const t = texto(archivos, r), n = t.replace(/(?:window\s*\.\s*)?location\s*\.\s*search\s*\.\s*includes\(\s*(['"])final\1\s*\)/g, "true"); if (n !== t) archivos.set(r, Buffer.from(n)); }
  if (fuera.length) avisos.push(`No viajan ${fuera.length} archivos que un navegador no usa: ${fuera.slice(0, 5).join(", ")}${fuera.length > 5 ? "…" : ""}.`);
  const entrada = entradaDe(html), textos = new Map([...archivos].filter(([r]) => /\.m?js$/.test(r)).map(([r, b]) => [r, b.toString("utf8")]));
  return { archivos, nombre, slug: aSlug(nombre), avisos, entrada, textos };
}

// ───────────────────────── three sin internet ─────────────────────────
const correrNpm = (args, donde, extra = {}) => spawnSync("npm", args, { cwd: donde, shell: process.platform === "win32", encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024, env: { ...process.env, ...extra } });
const cola = (r) => (r.error?.message ?? `${r.stdout ?? ""}\n${r.stderr ?? ""}`).trim().split("\n").slice(-12).join("\n");

export function versionDeThree(html) {
  const u = mapaDeImportacion(html)?.imports?.three; if (!u) throw new NoSePuede("index.html no tiene un mapa de importación con «three».");
  return /three@(\d+\.\d+\.\d+)\//.exec(u)?.[1] ?? /three\.js\/(\d+\.\d+\.\d+)\//.exec(u)?.[1] ?? (/^\.\//.test(u) ? null : (() => { throw new NoSePuede(`No pude leer la versión exacta de three en «${u}».`); })());
}

function buscarThree(version, juego, salida, o) {
  const candidatos = []; if (o.three) candidatos.push(path.resolve(o.three));
  else { for (let d = path.resolve(juego); ; d = path.dirname(d)) { candidatos.push(path.join(d, "node_modules", "three")); if (d === path.dirname(d)) break; } candidatos.push(path.join(salida, `.three-${version}`, "node_modules", "three")); }
  for (const c of candidatos) { try { if (JSON.parse(fs.readFileSync(path.join(c, "package.json"), "utf8")).version === version) return c; } catch { /* no está aquí */ } }
  if (o.three) throw new Uso(`En «${o.three}» no está three ${version}, la versión que usa el juego.`);
  if (!o["si-descarga"]) throw new NoSePuede(`Para que abra sin internet hace falta three ${version} (gratis, unos 23 MB en disco). Con tu permiso, repite el comando con --si-descarga.`);
  const donde = path.join(salida, `.three-${version}`); fs.mkdirSync(donde, { recursive: true });
  const r = correrNpm(["install", "--prefix", donde, "--ignore-scripts", "--no-audit", "--no-fund", `three@${version}`], donde);
  if (r.status !== 0) throw new NoSePuede(`No se pudo descargar three:\n${cola(r)}`);
  return path.join(donde, "node_modules", "three");
}

/** Mete en vendor/ el núcleo de three y los complementos que el juego usa, y apunta el mapa de importación ahí. */
export function sinRed(archivos, textos, entrada, paquete) {
  let html = texto(archivos, "index.html"); const mapa = mapaDeImportacion(html), pedidos = new Set();
  for (const m of ordenar(entrada.archivo, textos).leidos.values()) for (const im of m.importa) if (esDeAfuera(im.de)) pedidos.add(im.de);
  const leer = (r) => { try { return fs.readFileSync(path.join(paquete, r)); } catch { throw new NoSePuede(`Al paquete three le falta ${r}.`); } };
  archivos.set("vendor/three.module.js", leer("build/three.module.js"));
  if (/three\.core\.js/.test(texto(archivos, "vendor/three.module.js"))) archivos.set("vendor/three.core.js", leer("build/three.core.js"));
  archivos.set("vendor/LICENCIA-three.txt", leer("LICENSE"));
  const fila = [...pedidos].filter((p) => p !== "three").map((p) => p.slice("three/addons/".length));
  for (let r; (r = fila.pop()) !== undefined; ) {
    if (archivos.has(`vendor/addons/${r}`)) continue; const b = leer(`examples/jsm/${r}`), { cadenas, texto: t } = mascara(b.toString("utf8")); archivos.set(`vendor/addons/${r}`, b);
    for (const c of cadenas) if (/(?:from|import)\s*\(?\s*['"]$/.test(t.slice(Math.max(0, c.desde - 30), c.desde))) {
      if (/^\.\.?\//.test(c.texto)) fila.push(path.posix.normalize(path.posix.join(path.posix.dirname(r), c.texto)));
      else if (c.texto.startsWith("three/addons/")) fila.push(c.texto.slice(13)); else if (c.texto !== "three") throw new NoSePuede(`El complemento ${r} pide «${c.texto}», que no se puede llevar sin red.`);
    }
  }
  const imports = { ...mapa.imports, three: "./vendor/three.module.js" }; if ("three/addons/" in imports) imports["three/addons/"] = "./vendor/addons/";
  html = cambiar(html, mapa.todo, `<script type="importmap">${JSON.stringify({ imports })}</script>`); archivos.set("index.html", Buffer.from(html));
}

/** Un solo index.html: estilos dentro, módulos juntos e imágenes de la página como data:. */
export function unaPieza(archivos, textos, entrada, sueltos) {
  let html = texto(archivos, "index.html");
  if (sueltos.length) throw new NoSePuede(`El juego usa archivos sueltos (${sueltos.slice(0, 4).join(", ")}${sueltos.length > 4 ? "…" : ""}) y en un solo HTML no caben de forma segura. Usa --destino artefacto o web.`);
  const embeber = (pedido, desde) => { if (/^(?:data:|https?:|#)/.test(pedido)) return pedido; const r = path.posix.normalize(path.posix.join(path.posix.dirname(desde), pedido.split(/[?#]/)[0])); return `data:${TIPOS[path.extname(r).toLowerCase()]};base64,${archivos.get(r).toString("base64")}`; };
  for (const g of guiones(html)) if (g.src && !/^https:/.test(g.src) && g.type !== "module") throw new NoSePuede(`index.html carga «${g.src}» como script suelto. Impórtalo desde el juego con «import { … } from».`);
  for (const l of etiquetas(html, "link")) {
    if (/^https?:/.test(l.href ?? "")) continue;
    if (/stylesheet/i.test(l.rel ?? "")) {
      const r = path.posix.normalize(l.href.split(/[?#]/)[0]); let css = texto(archivos, r);
      if (/@import\s/.test(css.replace(/\/\*[\s\S]*?\*\//g, "")) || /<\/style/i.test(css)) throw new NoSePuede(`${r}: usa @import. Junta tus estilos en un solo archivo.`);
      css = css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (_t, _c, u) => `url("${embeber(u.trim(), r)}")`); html = cambiar(html, l.etiqueta, `<style>\n${css.trim()}\n</style>`);
    } else if (/icon/i.test(l.rel ?? "")) html = cambiar(html, l.etiqueta, l.etiqueta.replace(l.href, () => embeber(l.href, "index.html")));
    else html = cambiar(html, l.etiqueta, "");
  }
  for (const e of etiquetas(html, "img")) if (e.src && !/^data:/.test(e.src)) html = cambiar(html, e.etiqueta, e.etiqueta.replace(e.src, () => embeber(e.src, "index.html")));
  const { codigo, orden, afuera } = juntar(entrada.archivo, textos), fin = entrada.porSrc ? "await abrirJuego();" : entrada.guion.codigo.replace(entrada.llamada, () => "abrirJuego()").trim();
  html = cambiar(html, entrada.guion.todo, `<script type="module">\n${codigo}\n\n${fin}\n</script>`);
  return { archivos: new Map([["index.html", Buffer.from(html)]]), orden, afuera };
}

// ───────────────────────── escribir sin pisar lo ajeno ─────────────────────────
const leerRecibo = (f) => { try { const r = JSON.parse(fs.readFileSync(f, "utf8")); return r && typeof r === "object" && !Array.isArray(r) ? r : null; } catch { return null; } };
function carpetaLimpia(destino, recibo) {
  if (fs.existsSync(destino) && fs.readdirSync(destino).length) { if (!recibo) throw new NoSePuede(`«${destino}» ya tiene archivos que no hice yo. Elige otra --salida o mueve esa carpeta.`); fs.rmSync(destino, { recursive: true }); }
  fs.mkdirSync(destino, { recursive: true });
}
// Los archivos de la plantilla se actualizan solo si la persona no los tocó desde la última vez.
function ponerPlantilla(destino, archivos, recibo, avisos) {
  const huellas = {};
  for (const [r, b] of archivos) {
    const f = path.join(destino, r), hay = fs.existsSync(f) ? huella(fs.readFileSync(f)) : null, antes = recibo?.huellas?.[r];
    if (hay && hay !== huella(b) && hay !== antes) { avisos.push(`${r} tiene cambios tuyos: lo dejé como está. Si quieres el nuevo, bórralo y repite.`); if (antes) huellas[r] = antes; continue; }
    escribirArchivos(destino, new Map([[r, b]])); huellas[r] = huella(b);
  }
  return huellas;
}

function arteDe(o, nombre) {
  if (!o.icono) return dibujarIcono(nombre);
  let img; try { img = leerPng(fs.readFileSync(o.icono)); } catch (e) { throw new Uso(`No pude usar --icono: ${e.message}.`); }
  if (img.ancho !== img.alto || img.ancho < 1024) throw new Uso(`El ícono mide ${img.ancho}×${img.alto}; tiene que ser cuadrado y de 1024 o más.`);
  return { ...img, fondo: [16, 40, 56] };
}

const GIROS = { libre: ["Portrait", "LandscapeLeft", "LandscapeRight"], horizontal: ["LandscapeLeft", "LandscapeRight"], vertical: ["Portrait"] };
/** Ajusta los proyectos que creó Capacitor: ícono, portada lisa, giro y barras del sistema. Se puede repetir. */
export function ajustarNativo(carpeta, { arte, orientacion, version }) {
  const hecho = [], png = (lado) => escribirPng(lado, lado, achicar(arte, lado)), editar = (f, fn) => { const a = fs.readFileSync(f, "utf8"), b = fn(a); if (b !== a) fs.writeFileSync(f, b); };
  const ios = path.join(carpeta, "ios", "App", "App"), res = path.join(carpeta, "android", "app", "src", "main", "res");
  if (fs.existsSync(path.join(ios, "Info.plist"))) {
    const poner = (t, clave, valor) => { const re = new RegExp(`(\\t<key>${clave}</key>\\s*)(<array>[\\s\\S]*?</array>|<string>[^<]*</string>|<true/>|<false/>)`); return re.test(t) ? t.replace(re, (_m, a) => a + valor) : t.replace(/<\/dict>\s*<\/plist>\s*$/, () => `\t<key>${clave}</key>\n\t${valor}\n</dict>\n</plist>\n`); };
    const giros = `<array>\n${GIROS[orientacion].map((g) => `\t\t<string>UIInterfaceOrientation${g}</string>\n`).join("")}\t</array>`;
    editar(path.join(ios, "Info.plist"), (t) => { for (const [k, v] of [["UISupportedInterfaceOrientations", giros], ["UISupportedInterfaceOrientations~ipad", giros], ["UIStatusBarHidden", "<true/>"], ["UIRequiresFullScreen", orientacion === "libre" ? "<false/>" : "<true/>"]]) t = poner(t, k, v); return t; });
    editar(path.join(carpeta, "ios", "App", "App.xcodeproj", "project.pbxproj"), (t) => t.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`));
    const iconos = path.join(ios, "Assets.xcassets", "AppIcon.appiconset"), portada = path.join(ios, "Assets.xcassets", "Splash.imageset");
    for (const f of fs.readdirSync(iconos)) if (f.endsWith(".png")) fs.writeFileSync(path.join(iconos, f), png(1024));
    for (const f of fs.readdirSync(portada)) if (f.endsWith(".png")) fs.writeFileSync(path.join(portada, f), lisoPng(...medidasPng(fs.readFileSync(path.join(portada, f))), arte.fondo));
    hecho.push("ios");
  }
  if (fs.existsSync(res)) {
    const giro = { libre: "fullUser", horizontal: "sensorLandscape", vertical: "sensorPortrait" }[orientacion];
    editar(path.join(res, "..", "AndroidManifest.xml"), (t) => t.replace(/\s*android:screenOrientation="[^"]*"/g, "").replace(/(android:name="\.MainActivity")/, (m) => `${m}\n            android:screenOrientation="${giro}"`));
    editar(path.join(carpeta, "android", "app", "build.gradle"), (t) => t.replace(/versionName\s+"[^"]*"/, `versionName "${version}"`));
    for (const d of fs.readdirSync(res)) for (const f of fs.readdirSync(path.join(res, d))) {
      if (!f.endsWith(".png")) continue; const en = path.join(res, d, f), m = medidasPng(fs.readFileSync(en)); if (!m) continue;
      if (/^splash/.test(f)) fs.writeFileSync(en, lisoPng(...m, arte.fondo)); else if (/^ic_launcher/.test(f)) fs.writeFileSync(en, png(m[0]));
    }
    hecho.push("android");
  }
  return hecho;
}

const plantilla = (que, r) => fs.readFileSync(path.join(PLANTILLAS, que, r));
const aJson = (o) => Buffer.from(`${JSON.stringify(o, null, 2)}\n`);

/** Empaca y devuelve el recibo. Lanza NoSePuede (salida 1) o Uso (salida 2). */
export function empacar(o, contar = () => {}) {
  const juego = path.resolve(o.juego), salida = path.resolve(o.salida), destino = path.join(salida, o.destino);
  if (!fs.existsSync(juego) || !fs.statSync(juego).isDirectory()) throw new Uso(`No existe la carpeta «${o.juego}».`);
  const dentro = (a, b) => { const r = path.relative(b, a); return r === "" || (!r.startsWith("..") && !path.isAbsolute(r)); };
  if (dentro(salida, juego) || dentro(juego, destino)) throw new Uso("--salida no puede estar dentro del juego ni el juego dentro de ella.");
  let { archivos, nombre, slug, avisos, entrada, textos } = preparar(juego, o);
  const app = o.destino === "escritorio" || o.destino === "celular", llevaThree = app || (o.destino === "web" && o["sin-red"]);
  if (app) { // la app no depende de internet ni trae la descripción para claude.ai
    archivos.set("index.html", Buffer.from(texto(archivos, "index.html").replace(/\s*<meta\s[^>]*name="claude:search"[^>]*>/i, "")));
  }
  ordenar(entrada.archivo, textos); // imports que faltan, mayúsculas y círculos, en todos los destinos
  const mapa = mapaDeImportacion(texto(archivos, "index.html")), version3 = versionDeThree(texto(archivos, "index.html"));
  if (llevaThree && version3) sinRed(archivos, textos, entrada, buscarThree(version3, juego, salida, o));
  const revision = revisar(new Map([...archivos].filter(([r]) => !r.startsWith("vendor/") || !llevaThree || r === "vendor/three.module.js").map(([r, b]) => (llevaThree && r === "vendor/three.module.js" ? [r, Buffer.alloc(0)] : [r, b]))), o.destino, { sinRed: llevaThree });
  avisos.push(...revision.avisos); const errores = [...revision.errores];
  if (o.destino === "una-pieza" && !errores.length) {
    if (mapa && Object.values(mapa.imports).some((u) => /^\.?\//.test(u))) throw new NoSePuede("Una sola pieza necesita three desde jsDelivr en el mapa de importación, no una copia local.");
    archivos = unaPieza(archivos, textos, entrada, revision.sueltos).archivos;
  }
  if (o.destino === "artefacto" || o.destino === "una-pieza") { const t = topesArtefacto(archivos); errores.push(...t.errores); avisos.push(...t.avisos); }
  if (o.destino === "web") errores.push(...topesItch(archivos));
  const recibo = { destino: o.destino, nombre, version: o.version, fecha: hoy(), carpeta: destino, archivos: archivos.size, bytes: pesar(archivos), peso: enMB(pesar(archivos)), conPuente: o["con-puente"] === true, three: version3 ?? "copia local", errores, avisos, subido: false };
  if (errores.length) return recibo;

  const donde = `${destino}.recibo.json`, previo = leerRecibo(donde); let arte, faltan = [];
  if (!app) {
    carpetaLimpia(destino, previo); escribirArchivos(destino, archivos);
    if (o.destino === "web") { recibo.zip = path.join(salida, `${slug}-web-${o.version}.zip`); fs.writeFileSync(recibo.zip, hacerZip(archivos)); recibo.pesoZip = enMB(fs.statSync(recibo.zip).size); }
    if (o.destino === "artefacto") recibo.publicar = { title: nombre, icon: "game", files: [...archivos.keys()].map((r) => ({ as: r, path: path.join(destino, r) })) };
  } else {
    if (fs.existsSync(destino) && fs.readdirSync(destino).length && !previo) throw new NoSePuede(`«${destino}» ya tiene archivos que no hice yo. Elige otra --salida o mueve esa carpeta.`);
    fs.mkdirSync(destino, { recursive: true });
    const id = o.id ?? `com.ejemplo.juego${slug.replace(/-/g, "")}`; recibo.id = id; if (!o.id) avisos.push(`El identificador «${id}» es provisional. Antes de una tienda pon el tuyo con --id: después de publicar ya no se cambia.`);
    if (!o.icono) avisos.push("El ícono es provisional, dibujado con código. Cámbialo con --icono.");
    arte = arteDe(o, nombre); recibo.descargas = o["si-descarga"] === true;
    if (o.destino === "escritorio") {
      const p = JSON.parse(plantilla("escritorio", "package.json")); Object.assign(p, { name: slug, productName: nombre, version: o.version, description: nombre }); p.juego = { titulo: nombre, pantallaCompleta: o["pantalla-completa"] === true }; Object.assign(p.build, { appId: id, productName: nombre });
      recibo.huellas = ponerPlantilla(destino, new Map([["principal.cjs", plantilla("escritorio", "principal.cjs")], ["package.json", aJson(p)], ["recursos/icono.png", escribirPng(1024, 1024, achicar(arte, 1024))]]), previo, avisos);
      fs.rmSync(path.join(destino, "juego"), { recursive: true, force: true }); escribirArchivos(path.join(destino, "juego"), archivos);
    } else {
      const p = JSON.parse(plantilla("celular", "package.json")), c = JSON.parse(plantilla("celular", "capacitor.config.json")); Object.assign(p, { name: slug, version: o.version, description: nombre }); Object.assign(c, { appId: id, appName: nombre });
      let html = texto(archivos, "index.html"); const cs = /<meta\s+charset[^>]*>/i.exec(html)?.[0] ?? /<head[^>]*>/i.exec(html)[0], g = entradaDe(html); // se guarda y recupera también en el almacén de la app
      html = g.porSrc ? cambiar(html, g.guion.todo, `<script type="module">await globalThis.__antes; await import('./${g.archivo}');</script>`) : cambiar(html, g.llamada, `Promise.resolve(globalThis.__antes).then(() => import('./${g.archivo}'))`);
      archivos.set("index.html", Buffer.from(cambiar(html, cs, `${cs}\n<script src="./en-celular.js"></script>`))); archivos.set("en-celular.js", plantilla("celular", "en-celular.js"));
      recibo.huellas = ponerPlantilla(destino, new Map([["package.json", aJson(p)], ["capacitor.config.json", aJson(c)]]), previo, avisos);
      fs.rmSync(path.join(destino, "www"), { recursive: true, force: true }); escribirArchivos(path.join(destino, "www"), archivos);
    }
    fs.writeFileSync(donde, aJson(recibo)); // desde aquí la carpeta es nuestra aunque falle la descarga
    const paso = (que, args) => { contar(que); const r = correrNpm(args, destino, { CSC_IDENTITY_AUTO_DISCOVERY: "false" }); if (r.status !== 0) throw new NoSePuede(`Falló «npm ${args.join(" ")}» en ${destino}:\n${cola(r)}`); };
    const plataformas = o.plataforma === "ambas" ? ["ios", "android"] : [o.plataforma];
    if (o["si-descarga"]) {
      paso("Descargo las herramientas del proyecto…", ["install", "--no-audit", "--no-fund"]);
      if (o.destino === "escritorio") {
        const quien = { darwin: "--mac", win32: "--win", linux: "--linux" }[process.platform] ?? "--linux";
        paso("Armo la app. La primera vez baja Electron (más de 100 MB)…", ["exec", "--", "electron-builder", quien, "--publish", "never"]); recibo.app = path.join(destino, "salida");
      } else for (const x of plataformas) { if (!fs.existsSync(path.join(destino, x))) paso(`Creo el proyecto de ${x === "ios" ? "iPhone" : "Android"}…`, ["exec", "--", "cap", "add", x]); else paso(`Actualizo ${x}…`, ["exec", "--", "cap", "sync", x]); }
    } else faltan = o.destino === "escritorio" ? ["npm install", "npm run mac (o windows, o linux)"] : ["npm install", ...plataformas.map((x) => `npx cap add ${x}`), "repite este comando para poner ícono y giro"];
    if (o.destino === "celular") recibo.proyectos = ajustarNativo(destino, { arte, orientacion: o.orientacion, version: o.version });
    if (faltan.length) recibo.falta = faltan;
  }
  fs.writeFileSync(donde, aJson(recibo)); return recibo;
}

function hoy() { const d = new Date(), n = (x) => String(x).padStart(2, "0"); return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}`; }

function principal() {
  let o = {}; const json = process.argv.includes("--json");
  const decir = (codigo, mensaje) => { if (json) console.log(JSON.stringify({ ok: false, error: mensaje }, null, 2)); else console.error(mensaje); process.exitCode = codigo; };
  try {
    o = leerOpciones(process.argv.slice(2)); if (o.help) return console.log(AYUDA);
    const r = empacar(o, (t) => console.error(t)); process.exitCode = r.errores.length ? 1 : 0;
    if (json) { const { huellas, ...resto } = r; return console.log(JSON.stringify({ ok: !r.errores.length, ...resto }, null, 2)); }
    if (r.errores.length) { console.log(`No está listo para «${r.destino}». Hay que arreglar:`); for (const e of r.errores) console.log(`  - ${e}`); }
    else {
      console.log(`Listo: ${r.nombre} ${r.version} para «${r.destino}» · ${r.archivos} archivos · ${r.peso}\n  ${r.carpeta}`);
      if (r.zip) console.log(`  ZIP para itch.io: ${r.zip} (${r.pesoZip})`); if (r.app) console.log(`  App: ${r.app}`); if (r.proyectos?.length) console.log(`  Proyectos: ${r.proyectos.join(", ")}`);
      if (r.falta) console.log(`  Falta, dentro de esa carpeta (o repite con --si-descarga): ${r.falta.join(" · ")}`);
    }
    if (r.avisos.length) { console.log("Avisos:"); for (const a of r.avisos) console.log(`  - ${a}`); }
    if (!r.errores.length) console.log("No se subió nada.");
  } catch (e) { decir(e instanceof Uso ? 2 : 1, e instanceof Uso || e instanceof NoSePuede ? e.message : `Algo falló al empacar: ${e.message}`); }
}

const real = (f) => { try { return fs.realpathSync(f); } catch { return f; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) principal();
