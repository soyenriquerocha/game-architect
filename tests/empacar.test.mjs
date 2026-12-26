// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { crc32, dibujarIcono, escribirPng, hacerZip, leerPng, medidasPng, TIPOS } from "../skills/empacar/scripts/partes/archivos.mjs";
import { juntar, leerModulo, mascara, NoSePuede } from "../skills/empacar/scripts/partes/modulos.mjs";
import { ajustarNativo, leerOpciones } from "../skills/empacar/scripts/empacar.mjs";
import { ITCH, topesArtefacto, topesItch } from "../skills/empacar/scripts/partes/revision.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), GUION = path.join(RAIZ, "skills/empacar/scripts/empacar.mjs"), ESQUELETO = path.join(RAIZ, "skills/construir-fase/assets/juego");
const carpeta = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "empacar con espacio ")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const correr = (...a) => { const r = spawnSync(process.execPath, [GUION, ...a], { encoding: "utf8" }); let j = null; try { j = JSON.parse(r.stdout); } catch { /* salida en texto */ } return { ...r, j }; };
const HTML = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Prueba</title><meta name="claude:search" content="Juego de prueba."><link rel="stylesheet" href="./e.css"><script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/"}}</script></head><body><script type="module">import('./juego.js').catch(e => console.error(e));</script></body></html>`;
function juego(t, cosas = {}) { const d = path.join(carpeta(t), "juego"); fs.mkdirSync(d); for (const [r, c] of Object.entries({ "index.html": HTML, "e.css": "body{margin:0}", "juego.js": "export const uno = 1;", ...cosas })) { fs.mkdirSync(path.dirname(path.join(d, r)), { recursive: true }); fs.writeFileSync(path.join(d, r), c); } return d; }
const empaca = (d, destino, ...mas) => correr("--juego", d, "--destino", destino, "--salida", path.join(path.dirname(d), "salida"), "--json", ...mas);
function threeFalso(d, version = "0.187.0") {
  const p = path.join(path.dirname(d), "node_modules/three"), pon = (r, c) => { fs.mkdirSync(path.dirname(path.join(p, r)), { recursive: true }); fs.writeFileSync(path.join(p, r), c); };
  pon("package.json", JSON.stringify({ name: "three", version })); pon("LICENSE", "MIT"); pon("build/three.module.js", "export * from './three.core.js';"); pon("build/three.core.js", "export const REVISION = '187';");
  pon("examples/jsm/a/Uno.js", "import { REVISION } from 'three'; import { dos } from '../b/Dos.js'; export const uno = dos;"); pon("examples/jsm/b/Dos.js", "export const dos = 2; // import x from './no.js'"); pon("examples/jsm/b/Otro.js", "export const otro = 3;");
}

test("mascara: comentarios, textos, plantillas y expresiones regulares no confunden", () => {
  const c = "// import x\nconst a = 'export', b = /import['\"`{]/g, d = `x ${ f({ y: 'import' }) } export`, e = 4 / 2 / 1; /* { */";
  const { texto, cadenas } = mascara(c);
  assert.equal(texto.length, c.length); assert.doesNotMatch(texto, /import|export/); assert.match(texto, /f\(\{ y:/); assert.match(texto, /4 \/ 2 \/ 1;/); assert.deepEqual(cadenas.map((x) => x.texto), ["export", "import"]);
});

test("junta las formas del contrato y conserva lo que vale cada una", async () => {
  const archivos = new Map(Object.entries({
    "juego.js": "import { suma, K as k, Caja } from './b.js';\nimport * as M from './motor/m.js';\nawait null;\nglobalThis.__r = [suma(1, k), new Caja().v, M.PI2, M.tarde(), M.año, M.x, M.y];",
    "b.js": "import { año } from './motor/m.js';\nexport const K = 5;\nexport function suma(a, b) { return a + b; }\nexport class Caja { v = año; }",
    "motor/m.js": "const tarde = () => 'import { x } from \"y\"';\nexport { tarde };\nexport const PI2 = 6, año = 2026;\nexport const x = [1, 2].map((a, i) => a + i), y = { import: 1, export: 2 };\n",
  }));
  const { codigo, orden } = juntar("juego.js", archivos);
  assert.deepEqual(orden, ["motor/m.js", "b.js", "juego.js"]);
  await (0, eval)(`${codigo}; abrirJuego()`);
  assert.deepEqual(globalThis.__r, [6, 2026, 6, 'import { x } from "y"', 2026, [1, 3], { import: 1, export: 2 }]); delete globalThis.__r;
});

test("se niega con archivo, línea y salida ante cada forma no soportada", () => {
  for (const [codigo, dice] of [
    ["export default 1", /default/], ["export default function a() {}", /default/], ["export let a = 1", /let o var/], ["export var a = 1", /let o var/],
    ["export * from './b.js'", /no se puede juntar/], ["export { a } from './b.js'", /no se puede juntar/], ["export { a as b }", /as/], ["export const { a } = b", /no se puede juntar/],
    ["import x from './b.js'", /no se puede juntar/], ["import './b.js'", /no se puede juntar/], ["import { default as x } from './b.js'", /default/], ["import d, { x } from './b.js'", /no se puede juntar/],
    ["import { x } from './b.json' with { type: 'json' }", /atributos/], ["const f = () => import('./b.js')", /import\(\)/], ["const u = import.meta.url", /import\.meta/], ["export const a = 1; export const a = 2", /dos veces/],
  ]) assert.throws(() => leerModulo(`\n${codigo}`, "malo.js"), (e) => e instanceof NoSePuede && /malo\.js/.test(e.message) && dice.test(e.message), codigo);
  assert.throws(() => leerModulo("\n\nexport default 1", "malo.js"), /línea 3/);
});

test("juntar: círculos, nombres que faltan, mayúsculas, paquetes ajenos, await y errores de sintaxis", () => {
  const j = (o) => () => juntar("juego.js", new Map(Object.entries(o)));
  assert.throws(j({ "juego.js": "import { a } from './a.js';", "a.js": "import { b } from './b.js'; export const a = 1;", "b.js": "import { a } from './a.js'; export const b = 1;" }), /círculo.*a\.js → b\.js → a\.js/);
  assert.throws(j({ "juego.js": "import { z } from './a.js';", "a.js": "export const a = 1;" }), /importa «z».*no lo exporta/);
  assert.throws(j({ "juego.js": "import { a } from './Mar.js';", "mar.js": "export const a = 1;" }), /mayúsculas/);
  assert.throws(j({ "juego.js": "import { a } from './nada.js';" }), /no existe/); assert.throws(j({ "juego.js": "import { a } from '../x.js';" }), /fuera/); assert.throws(j({ "juego.js": "import { a } from 'lodash';" }), /Solo se puede importar/);
  assert.throws(j({ "juego.js": "import { a } from './a.js';", "a.js": "await 1; export const a = 1;" }), /a\.js: usa await fuera/); assert.throws(j({ "juego.js": "const a = ;" }), /no se entiende/);
});

test("una-pieza: un </script> dentro de un texto no corta la página", (t) => {
  const d = juego(t, { "juego.js": "const a = '</script><!--'; globalThis.a = a;" }), r = empaca(d, "una-pieza"); assert.equal(r.status, 0, r.stdout);
  const h = fs.readFileSync(path.join(r.j.carpeta, "index.html"), "utf8"); assert.equal((h.match(/<\/script>/g) ?? []).length, 3); assert.match(h, /<\\\/script><\\!--/); assert.match(h, /<style>\nbody\{margin:0\}/); assert.doesNotMatch(h, /e\.css|\.\/juego\.js/);
  assert.deepEqual(fs.readdirSync(r.j.carpeta), ["index.html"]);
});

test("una-pieza: se niega si hay archivos sueltos y embebe las imágenes de los estilos", (t) => {
  const foto = escribirPng(2, 2, new Uint8Array(12)), a = juego(t, { "juego.js": "new Image().src = './recursos/f.png';", "recursos/f.png": foto });
  const r = empaca(a, "una-pieza"); assert.equal(r.status, 1); assert.match(r.j.error, /archivos sueltos/); assert.equal(empaca(a, "artefacto").status, 0);
  const b = juego(t, { "e.css": "body{background:url('./f.png')}", "f.png": foto }), s = empaca(b, "una-pieza"); assert.equal(s.status, 0, s.stdout); assert.match(fs.readFileSync(path.join(s.j.carpeta, "index.html"), "utf8"), /url\("data:image\/png;base64,/);
});

test("artefacto: el esqueleto sale sin puente, sin teclas de prueba, con lista para publicar y sin tocar el original", (t) => {
  const d = path.join(carpeta(t), "juego"); fs.cpSync(ESQUELETO, d, { recursive: true }); fs.writeFileSync(path.join(d, "NOTAS.md"), "privado"); const antes = fs.readFileSync(path.join(d, "index.html"), "utf8");
  const r = empaca(d, "artefacto", "--nombre", 'La "isla" & yo'.replace(/"/g, "«"), "--descripcion", 'Isla con "comillas".'); assert.equal(r.status, 0, r.stdout);
  const h = fs.readFileSync(path.join(r.j.carpeta, "index.html"), "utf8"); assert.match(h, /defineProperty\(globalThis,'__juego'/); assert.match(h, /<title>La «isla« &amp; yo<\/title>/); assert.match(h, /content="Isla con &quot;comillas&quot;\."/); assert.match(h, /cdn\.jsdelivr\.net\/npm\/three@0\.187\.0/);
  assert.match(fs.readFileSync(path.join(r.j.carpeta, "juego.js"), "utf8"), /if \(!true\) addEventListener/); assert.equal(r.j.subido, false); assert.ok(r.j.publicar.files.every((f) => fs.existsSync(f.path)) && r.j.publicar.files.some((f) => f.as === "motor/mundo.js"));
  assert.ok(!fs.existsSync(path.join(r.j.carpeta, "NOTAS.md"))); assert.ok(r.j.avisos.some((a) => /NOTAS\.md/.test(a))); assert.equal(fs.readFileSync(path.join(d, "index.html"), "utf8"), antes);
  assert.doesNotMatch(fs.readFileSync(path.join(empaca(d, "artefacto", "--con-puente").j.carpeta, "index.html"), "utf8"), /defineProperty/);
});

test("el aviso de licencia del motor viaja con cada copia", (t) => {
  const aviso = "MIT License\n\nPermission is hereby granted\n", d = juego(t, { "LICENCIA-MOTOR.txt": aviso });
  for (const que of ["artefacto", "una-pieza"]) { const r = empaca(d, que); assert.equal(r.status, 0, r.stdout); assert.match(fs.readFileSync(path.join(r.j.carpeta, "index.html"), "utf8"), /<!--\nMIT License[\s\S]*hereby granted\n-->/); assert.doesNotMatch(r.j.avisos.join(), /LICENCIA/); }
  const r = empaca(d, "web"); assert.equal(fs.readFileSync(path.join(r.j.carpeta, "LICENCIA-MOTOR.txt"), "utf8"), aviso);
});

test("artefacto: rechaza lo que claude.ai bloquea, y no lo que está en comentarios o es propio", (t) => {
  for (const [codigo, dice] of [["alert('hola')", /alert\(\)/], ["if (window.confirm('x')) {}", /confirm\(\)/], ["window.open('x')", /window\.open/], ["fetch('https://ejemplo.com/a.json')", /pide datos/], ["new WebSocket('wss://ejemplo.com')", /pide datos/], ["navigator.serviceWorker.register('a')", /serviceWorker/], ["new Image().src = '/f.png'", /empieza con/]]) {
    const r = empaca(juego(t, { "juego.js": codigo }), "artefacto"); assert.equal(r.status, 1, codigo); assert.ok(r.j.errores.some((e) => dice.test(e)), `${codigo}: ${r.j.errores}`);
  }
  assert.equal(empaca(juego(t, { "juego.js": "// alert('x')\nconst confirm = () => 1; confirm(); const o = { open() {} }; o.open(); const t = 'usa alert(1)';" }), "artefacto").status, 0);
  const con = (h) => empaca(juego(t, { "index.html": h }), "artefacto");
  assert.match(con(HTML.replace("https://cdn.jsdelivr.net/npm/three@0.187.0/build", "https://ejemplo.com/three@0.187.0/build")).j.errores.join(), /no se puede cargar/);
  assert.match(con(HTML.replace(/<meta name="claude:search"[^>]*>/, "")).j.errores.join(), /descripción/); assert.match(con(HTML.replace("<body>", '<body><iframe src="./x.html"></iframe>')).j.errores.join(), /iframe/);
  assert.equal(con(HTML.replaceAll("three@0.187.0", "three@latest")).status, 1);
  assert.match(empaca(juego(t, { "a.m4a": "x" }), "artefacto").j.errores.join(), /formato/);
});

test("topes de peso, de archivos y de itch.io", () => {
  assert.match(topesArtefacto(new Map([["a", Buffer.alloc(17 * 1024 * 1024)]])).errores.join(), /17\.0 MB/); assert.equal(topesArtefacto(new Map([["a", Buffer.alloc(11 * 1024 * 1024)]])).avisos.length, 1);
  assert.match(topesArtefacto(new Map(Array.from({ length: 257 }, (_, i) => [`${i}`, Buffer.alloc(0)]))).errores.join(), /257/);
  assert.match(topesItch(new Map(Array.from({ length: ITCH.archivos + 1 }, (_, i) => [`${i}`, Buffer.alloc(0)]))).join(), /1001/); assert.match(topesItch(new Map([["a".repeat(241), Buffer.alloc(0)], ["B.js", Buffer.alloc(0)], ["b.js", Buffer.alloc(0)]])).join(), /240.*mayúsculas/s);
});

test("web --sin-red: copia solo lo que se usa, apunta el mapa a vendor/ y no queda ninguna dirección de internet", (t) => {
  const d = juego(t, { "juego.js": "import * as THREE from 'three';\nimport { uno } from 'three/addons/a/Uno.js';\nglobalThis.a = [THREE.REVISION, uno];" });
  const sin = empaca(d, "web", "--sin-red"); assert.equal(sin.status, 1); assert.match(sin.j.error, /--si-descarga/);
  threeFalso(d); const r = empaca(d, "web", "--sin-red"); assert.equal(r.status, 0, r.stdout);
  const h = fs.readFileSync(path.join(r.j.carpeta, "index.html"), "utf8"); assert.match(h, /"three":"\.\/vendor\/three\.module\.js"/); assert.doesNotMatch(h, /https:/);
  assert.deepEqual(fs.readdirSync(path.join(r.j.carpeta, "vendor/addons"), { recursive: true }).filter((f) => f.endsWith(".js")).sort(), ["a/Uno.js", "b/Dos.js"].map(path.normalize)); assert.ok(fs.existsSync(path.join(r.j.carpeta, "vendor/LICENCIA-three.txt")));
  const f = juego(t, { "index.html": HTML.replace("</title>", '</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist">') }); threeFalso(f); assert.match(empaca(f, "web", "--sin-red").j.errores.join(), /sin red/);
});

test("ZIP: index.html en la raíz, nombres en UTF-8 y contenido íntegro", (t) => {
  const datos = new Map([["index.html", Buffer.from("hola".repeat(99))], ["mar/año.js", Buffer.from("x")], ["vacio.txt", Buffer.alloc(0)]]), z = hacerZip(datos); let i = 0;
  for (const [r, b] of datos) { const n = z.readUInt16LE(i + 26), largo = z.readUInt32LE(i + 18), d = z.subarray(i + 30 + n, i + 30 + n + largo); assert.equal(z.toString("utf8", i + 30, i + 30 + n), r); assert.deepEqual(z.readUInt16LE(i + 8) ? zlib.inflateRawSync(d) : Buffer.from(d), b); assert.equal(z.readUInt32LE(i + 14), crc32(b)); i += 30 + n + largo; }
  assert.equal(z.readUInt32LE(z.length - 6), i); assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
  const f = path.join(carpeta(t), "a.zip"); fs.writeFileSync(f, z); const u = spawnSync("unzip", ["-t", f], { encoding: "utf8" }); if (!u.error) assert.equal(u.status, 0, u.stdout);
});

test("escritorio: proyecto cerrado, versiones exactas y sin publicar; respeta lo que la persona editó", (t) => {
  const d = juego(t); threeFalso(d); const r = empaca(d, "escritorio", "--nombre", "Mi isla", "--id", "com.ana.isla", "--pantalla-completa"); assert.equal(r.status, 0, r.stdout); assert.ok(r.j.falta.length);
  const p = JSON.parse(fs.readFileSync(path.join(r.j.carpeta, "package.json"))); assert.equal(p.build.appId, "com.ana.isla"); assert.equal(p.build.mac.identity, "-"); assert.equal(p.build.directories.output, "salida"); assert.equal(p.build.publish, null); assert.equal(p.juego.pantallaCompleta, true);
  for (const v of Object.values(p.devDependencies)) assert.match(v, /^\d+\.\d+\.\d+$/); for (const k of ["mac", "windows", "linux"]) assert.match(p.scripts[k], /--publish never$/);
  const c = fs.readFileSync(path.join(r.j.carpeta, "principal.cjs"), "utf8"); for (const s of ["contextIsolation: true", "sandbox: true", "nodeIntegration: false", "setWindowOpenHandler", "will-navigate"]) assert.ok(c.includes(s), s);
  assert.deepEqual(medidasPng(fs.readFileSync(path.join(r.j.carpeta, "recursos/icono.png"))), [1024, 1024]); assert.ok(fs.existsSync(path.join(r.j.carpeta, "juego/vendor/three.core.js")));
  fs.writeFileSync(path.join(r.j.carpeta, "principal.cjs"), "// mío"); const s = empaca(d, "escritorio", "--nombre", "Otra"); assert.equal(fs.readFileSync(path.join(r.j.carpeta, "principal.cjs"), "utf8"), "// mío"); assert.ok(s.j.avisos.some((a) => /cambios tuyos/.test(a))); assert.equal(JSON.parse(fs.readFileSync(path.join(r.j.carpeta, "package.json"))).productName, "Otra");
});

test("celular: proyecto con guardado propio, y ajusta ícono, giro y barras de los proyectos nativos", (t) => {
  const d = juego(t); threeFalso(d); const r = empaca(d, "celular", "--orientacion", "horizontal"); assert.equal(r.status, 0, r.stdout);
  const h = fs.readFileSync(path.join(r.j.carpeta, "www/index.html"), "utf8"); assert.ok(h.indexOf("en-celular.js") < h.indexOf("importmap")); assert.match(h, /__antes\)\.then\(\(\) => import\('\.\/juego\.js'\)\)\.catch/); assert.doesNotMatch(h, /https:|claude:search/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(r.j.carpeta, "capacitor.config.json"))).appId, "com.ejemplo.juegoprueba"); assert.ok(r.j.avisos.some((a) => /provisional/.test(a)));
  const n = carpeta(t), pon = (f, c) => { fs.mkdirSync(path.dirname(path.join(n, f)), { recursive: true }); fs.writeFileSync(path.join(n, f), c); }, chico = escribirPng(48, 48, new Uint8Array(48 * 48 * 3));
  pon("ios/App/App/Info.plist", "<plist>\n<dict>\n\t<key>UISupportedInterfaceOrientations</key>\n\t<array>\n\t\t<string>UIInterfaceOrientationPortrait</string>\n\t</array>\n</dict>\n</plist>\n"); pon("ios/App/App.xcodeproj/project.pbxproj", "MARKETING_VERSION = 1.0;"); pon("ios/App/App/Assets.xcassets/AppIcon.appiconset/a.png", chico); pon("ios/App/App/Assets.xcassets/Splash.imageset/s.png", chico);
  pon("android/app/src/main/AndroidManifest.xml", '<activity\n            android:name=".MainActivity" />'); pon("android/app/build.gradle", 'versionName "1.0"'); pon("android/app/src/main/res/mipmap-mdpi/ic_launcher.png", chico);
  for (let k = 0; k < 2; k++) assert.deepEqual(ajustarNativo(n, { arte: dibujarIcono("x", 256), orientacion: "horizontal", version: "2.1.0" }), ["ios", "android"]);
  const p = fs.readFileSync(path.join(n, "ios/App/App/Info.plist"), "utf8"); assert.doesNotMatch(p, /OrientationPortrait/); assert.equal((p.match(/UIStatusBarHidden/g) ?? []).length, 1); assert.match(p, /UIRequiresFullScreen<\/key>\s*<true\/>/);
  const m = fs.readFileSync(path.join(n, "android/app/src/main/AndroidManifest.xml"), "utf8"); assert.equal((m.match(/screenOrientation="sensorLandscape"/g) ?? []).length, 1); assert.match(fs.readFileSync(path.join(n, "android/app/build.gradle"), "utf8"), /"2\.1\.0"/); assert.notDeepEqual(fs.readFileSync(path.join(n, "android/app/src/main/res/mipmap-mdpi/ic_launcher.png")), chico);
});

test("ícono: ida y vuelta de PNG, y rechaza el que no sirve", (t) => {
  const a = dibujarIcono("isla", 64), b = leerPng(escribirPng(64, 64, a.pixeles)); assert.deepEqual(b.pixeles, a.pixeles);
  const d = juego(t); threeFalso(d); const f = path.join(path.dirname(d), "i.png"); fs.writeFileSync(f, escribirPng(64, 64, a.pixeles)); assert.match(empaca(d, "escritorio", "--icono", f).j.error, /1024/); fs.writeFileSync(f, "basura"); assert.equal(empaca(d, "escritorio", "--icono", f).status, 2);
});

test("no pisa carpetas ajenas ni escribe dentro del juego", (t) => {
  const d = juego(t), s = path.join(path.dirname(d), "salida/web"); fs.mkdirSync(s, { recursive: true }); fs.writeFileSync(path.join(s, "mio.txt"), "x");
  const r = empaca(d, "web"); assert.equal(r.status, 1); assert.match(r.j.error, /no hice yo/); assert.ok(fs.existsSync(path.join(s, "mio.txt")));
  assert.equal(correr("--juego", d, "--destino", "web", "--salida", path.join(d, "salida")).status, 2);
});

test("uso: ayuda, opciones raras y carpetas que no son un juego", (t) => {
  assert.match(correr("--help").stdout, /Uso:/); const d = juego(t);
  for (const a of [[], ["--juego", d], ["--juego", d, "--destino", "godot", "--salida", "x"], ["--raro"], ["hola"], ["--juego", d, "--destino", "web", "--salida"], ["--juego", "/no/existe", "--destino", "web", "--salida", "x"], ["--juego", carpeta(t), "--destino", "web", "--salida", "x"]]) { const r = correr(...a); assert.equal(r.status, 2, a.join(" ")); assert.doesNotMatch(r.stderr, /at .*\.mjs/); }
  const base = ["--juego", "a", "--destino", "web", "--salida", "b"]; for (const a of [["--nombre", "a\nb"], ["--nombre", "a/b"], ["--id", "com.mi-juego"], ["--id", "juego"], ["--version", "1"], ["--orientacion", "x"], ["--descripcion", "x".repeat(601)]]) assert.throws(() => leerOpciones([...base, ...a]), undefined, a.join());
  for (const h of ["", "<html></html>", "{}"]) { const r = empaca(juego(t, { "index.html": h }), "artefacto"); assert.ok([1, 2].includes(r.status)); assert.ok(r.j.error, h); }
});

// ───────────────────────── en un navegador de verdad ─────────────────────────
async function playwright() { for (const de of [process.env.GA_PLAYWRIGHT, RAIZ].filter(Boolean).map((r) => r.replace(/[\\/]node_modules(?:[\\/]playwright)?[\\/]?$/, ""))) try { const m = await import(pathToFileURL(createRequire(path.join(de, "x.js")).resolve("playwright")).href); return (m.default ?? m).chromium; } catch { /* sigue */ } return null; }
const servidor = (raiz) => new Promise((si) => { const s = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split("?")[0]); if (u === "/") u = "/index.html"; fs.readFile(path.join(raiz, u), (e, b) => { r.writeHead(e ? 404 : 200, { "content-type": TIPOS[path.extname(u)] ?? "text/plain" }); r.end(b); }); }).listen(0, "127.0.0.1", () => si(s)); });
const PASOS = `(() => { const j = globalThis.__juego; j.detener(); const r = [j.reiniciar(7)]; for (const [e, s] of [[{ y: 1 }, 2], [{ x: .6, y: .8, saltar: true }, 1.5], [{ x: -1, y: .2 }, 3], [null, 1], [{ y: 1 }, 12]]) { j.entrada(e); r.push(j.avanzar(s)); } r.push(j.reiniciar(3)); j.entrada({ y: -1 }); r.push(j.avanzar(65)); return JSON.stringify(r); })()`;

test("el original, el artefacto y la pieza única abren en Chrome y dan el mismo estado()", async (t) => {
  const chromium = await playwright(); if (!chromium) return t.skip("sin Playwright: define GA_PLAYWRIGHT con la carpeta que lo tiene");
  let nav; for (const o of [{ channel: "chrome" }, {}]) try { nav = await chromium.launch({ ...o, headless: true }); break; } catch { /* prueba el siguiente */ } if (!nav) return t.skip("sin Chrome");
  t.after(() => nav.close()); if (!(await fetch("https://cdn.jsdelivr.net/npm/three@0.187.0/package.json").then((r) => r.ok, () => false))) return t.skip("sin internet para three");
  const d = path.join(carpeta(t), "juego"); fs.cpSync(ESQUELETO, d, { recursive: true });
  const abrir = async (raiz, conPuente = true) => {
    const s = await servidor(raiz), p = await nav.newPage({ viewport: { width: 960, height: 540 } }), fallas = []; p.on("pageerror", (e) => fallas.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/favicon|404/.test(m.text())) fallas.push(m.text()); });
    await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.waitForFunction(() => !document.getElementById("carga"), null, { timeout: 60000 });
    const r = conPuente ? await p.evaluate(PASOS) : await p.evaluate(() => typeof globalThis.__juego); await p.close(); s.close(); assert.deepEqual(fallas, []); return r;
  };
  const original = await abrir(d); assert.ok(JSON.parse(original).at(-1).pasos > 0 && new Set(JSON.parse(original).map((e) => JSON.stringify(e))).size > 5);
  for (const destino of ["artefacto", "una-pieza"]) { const r = empaca(d, destino, "--con-puente"); assert.equal(r.status, 0, r.stdout); assert.equal(await abrir(r.j.carpeta), original, destino); assert.equal(await abrir(empaca(d, destino).j.carpeta, false), "undefined"); }
});
