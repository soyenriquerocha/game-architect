#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// nuevo-juego.mjs — copia el juego de arranque a la carpeta de la persona, con su nombre y su propia clave de guardado.
// Nunca pisa un juego que ya exista. Sin red.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const ESQUELETO = path.resolve(AQUI, "..", "assets", "juego");
// Un nombre más largo no cabe en la pantalla de título de un celular ni en la pestaña.
const MAX_NOMBRE = 60;
const IGNORAR = new Set([".DS_Store", "Thumbs.db"]);

const AYUDA = `nuevo-juego.mjs — crea la carpeta del juego a partir del juego de arranque.

Uso:
  node nuevo-juego.mjs --destino juego --nombre "La isla del faro"

Opciones:
  --destino CARPETA   dónde crearlo (debe no existir o estar vacía)
  --nombre "…"        nombre del juego, hasta ${MAX_NOMBRE} letras
  --json · --help

Pone el nombre en index.html, una clave de guardado propia en juego.js y el aviso de licencia del motor en
LICENCIA-MOTOR.txt. El resto sigue siendo el juego de ejemplo: se cambia fase por fase.
Salida: 0 = creado · 1 = no se creó · 2 = error de uso.
`;

export const LICENCIA = `Este juego usa el motor de Game Architect y la biblioteca three.js. Los dos tienen licencia MIT: puedes usar, cambiar y
vender tu juego, siempre que este aviso viaje con él. Lo que tú escribes y dibujas es tuyo.

MIT License

Motor (carpeta motor/ y archivos de arranque): Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
three.js: Copyright (c) 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

const conCodigo = (codigo) => (m) => Object.assign(new Error(m), { codigo });
const usoMal = conCodigo(2), noPasa = conCodigo(1);
const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };

/** «La isla del faro» → «la-isla-del-faro». Es el prefijo con que el navegador guarda la partida. */
export const claveDe = (nombre) => nombre.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "mi-juego";
const escaparHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Cambia un texto que debe aparecer una sola vez. Si el esqueleto cambió, avisa en vez de copiar un juego a medias. */
function cambiar(texto, busca, pone, archivo) {
  if (texto.split(busca).length !== 2) throw noPasa(`El juego de arranque cambió: no encontré «${busca}» una sola vez en ${archivo}.`);
  return texto.replace(busca, () => pone); // función: un «$&» en el nombre no se interpreta
}

// La carpeta destino puede no existir todavía: se resuelve el primer padre que sí existe.
function rutaReal(p) { const falta = []; let q = p; while (!fs.existsSync(q) && path.dirname(q) !== q) { falta.unshift(path.basename(q)); q = path.dirname(q); } return path.join(real(q), ...falta); }

export function crearJuego({ destino, nombre, esqueleto = ESQUELETO }) {
  const limpio = typeof nombre === "string" ? nombre.trim() : "";
  if (!limpio) throw usoMal('Falta el nombre: --nombre "…".');
  if (/\p{Cc}|[\u2028\u2029]/u.test(limpio)) throw usoMal("El nombre va en un solo renglón, sin caracteres de control.");
  if ([...limpio].length > MAX_NOMBRE) throw usoMal(`El nombre pasa de ${MAX_NOMBRE} letras; busca uno más corto.`);
  if (typeof destino !== "string" || !destino.trim()) throw usoMal("Falta la carpeta: --destino juego.");
  if (!fs.existsSync(path.join(esqueleto, "index.html"))) throw noPasa(`No encuentro el juego de arranque en ${esqueleto}.`);
  const a = path.resolve(destino), plugin = real(path.resolve(AQUI, "..", "..", "..")), dentro = path.relative(plugin, rutaReal(a));
  // Dentro del plugin se borraría con la siguiente actualización.
  if (dentro === "" || (!dentro.startsWith("..") && !path.isAbsolute(dentro))) throw noPasa("Esa carpeta está dentro del plugin. Elige la carpeta del proyecto de la persona.");
  const que = fs.lstatSync(a, { throwIfNoEntry: false });
  if (que?.isSymbolicLink()) throw noPasa(`${a} es un enlace a otra carpeta; no escribo a través de él.`);
  if (que && !que.isDirectory()) throw noPasa(`${a} ya existe y no es una carpeta.`);
  if (que && fs.readdirSync(a).some((n) => !IGNORAR.has(n))) throw noPasa(`${a} ya tiene archivos y no los piso. Si ahí está tu juego, sigue con él; si quieres otro, usa otra carpeta.`);

  const clave = claveDe(limpio), html = escaparHtml(limpio);
  // Se arma al lado y se renombra al final: si algo falla, no queda un juego incompleto que parezca bueno.
  fs.mkdirSync(path.dirname(a), { recursive: true });
  const obra = fs.mkdtempSync(path.join(path.dirname(a), ".juego-nuevo-"));
  try {
    fs.cpSync(esqueleto, obra, { recursive: true, filter: (o) => !IGNORAR.has(path.basename(o)) });
    const editar = (archivo, cambios) => { const r = path.join(obra, archivo); let t = fs.readFileSync(r, "utf8"); for (const [b, p] of cambios) t = cambiar(t, b, p, archivo); fs.writeFileSync(r, t); };
    editar("index.html", [["<title>Tres luces</title>", `<title>${html}</title>`], ["<h1>Tres luces</h1>", `<h1>${html}</h1>`]]);
    editar("juego.js", [["crearGuardado('tres-luces')", `crearGuardado('${clave}')`]]);
    fs.writeFileSync(path.join(obra, "LICENCIA-MOTOR.txt"), LICENCIA);
    fs.chmodSync(obra, 0o755); // mkdtemp la crea solo para el dueño
    if (que) fs.rmSync(a, { recursive: true });
    fs.renameSync(obra, a);
  } catch (e) { fs.rmSync(obra, { recursive: true, force: true }); throw e; }
  return { destino: a, nombre: limpio, clave, archivos: fs.readdirSync(a, { recursive: true, withFileTypes: true }).filter((x) => x.isFile()).length };
}

function principal(argv = process.argv.slice(2)) {
  const json = argv.includes("--json");
  try {
    const op = {};
    for (let i = 0; i < argv.length; i++) {
      if (argv[i] === "--json" || argv[i] === "--help") { op[argv[i].slice(2)] = true; continue; }
      const [, k, pegado] = /^--(destino|nombre)(?:=([\s\S]*))?$/.exec(argv[i]) ?? [];
      if (!k) throw usoMal(`Opción desconocida: ${argv[i]}. Mira --help.`);
      const v = pegado ?? argv[++i];
      if (v === undefined || (pegado === undefined && v.startsWith("--"))) throw usoMal(`--${k} necesita un valor.`);
      op[k] = v;
    }
    if (op.help) { process.stdout.write(json ? JSON.stringify({ ok: true, ayuda: AYUDA }) + "\n" : AYUDA); return; }
    const r = crearJuego(op);
    process.stdout.write(json ? JSON.stringify({ ok: true, ...r }, null, 2) + "\n" : `«${r.nombre}» creado en ${r.destino} (${r.archivos} archivos).\nTodavía es el juego de ejemplo con otro nombre: textos y reglas se cambian fase por fase.\n`);
  } catch (e) {
    const m = e.codigo ? e.message : `No pude crear el juego: ${e.message}`;
    if (json) process.stdout.write(JSON.stringify({ ok: false, error: m }, null, 2) + "\n"); else process.stderr.write(`${m}\n`);
    process.exitCode = e.codigo ?? 1;
  }
}
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) principal();
