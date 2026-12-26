#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// revisar-ficha.mjs — la ficha de arte está completa y dice con qué palabras se hace cada superficie. Con --juego
// comprueba además que cada una tenga su capa en el código. No juzga si se ve bien: eso se mira en las fotos. Sin red.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PILA = path.resolve(AQUI, "..", "..", "palabras-exactas", "scripts", "revisar-pila.mjs");
const MINIMO = 3; // criterio nuestro: el suelo, lo que más se mira y el aire o el cielo
const AYUDA = `revisar-ficha.mjs: revisa arte/FICHA.md antes de cerrar la fase 4 y la 8.

  node revisar-ficha.mjs --destino artefacto                  huecos, superficies y palabras (fase 4)
  node revisar-ficha.mjs --destino artefacto --juego juego    además, que cada superficie tenga su capa (fase 8)

  --ficha ARCHIVO   por defecto arte/FICHA.md
  --destino D       artefacto, web, escritorio, celular o godot
  --juego CARPETA   busca en su código cada capa de la columna «Capa»
  --json            salida para programas
  --help            esta ayuda

Sale con 0 si pasa, 1 si falta algo, 2 si el uso es incorrecto.
`;

/** Filas de «## Palabras por superficie»: [{ superficie, palabras, ver, capa }], o null si no existe la sección. */
export function leerSuperficies(texto) {
  const m = /^##\s+Palabras por superficie\s*$([\s\S]*?)(?=^##\s|(?![\s\S]))/im.exec(texto);
  if (!m) return null;
  return m[1].split(/\r?\n/).filter((l) => /^\s*\|/.test(l)).slice(2).map((l) => {
    const [superficie = "", palabras = "", ver = "", capa = ""] = l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    return { superficie, palabras: palabras.split(",").map((p) => p.replace(/`/g, "").trim()).filter(Boolean), ver, capa: capa.replace(/`/g, "") };
  });
}
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
/** [{ texto, motor }] de cada .js del juego. */
const codigo = (carpeta, motor = false) => fs.readdirSync(carpeta, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(carpeta, e.name);
  if (e.isDirectory()) return e.name === "node_modules" ? [] : codigo(p, motor || e.name === "motor");
  return /\.m?js$/.test(e.name) ? [{ texto: sinComentarios(fs.readFileSync(p, "utf8")), motor }] : [];
});

/** ¿El juego crea esta capa? Que el motor la traiga escrita no cuenta: hay que llamar a la función que la crea. */
export function capaConstruida(capa, archivos) {
  const crea = new RegExp(`(?:agregar|llave)\\([^'"\`)]*['"\`]${capa}['"\`]`), propios = archivos.filter((a) => !a.motor);
  if (propios.some((a) => crea.test(a.texto))) return true;
  const llama = (n) => propios.some((a) => new RegExp(`(?<![\\w$.])${n.replace(/\$/g, "\\$")}\\s*\\(`).test(a.texto));
  for (const { texto } of archivos.filter((a) => a.motor && crea.test(a.texto))) {
    // Cada declaración de primer nivel con su cuerpo; de la que crea la capa se sube a las que la usan.
    const partes = texto.split(/^(?=(?:export\s+)?(?:async\s+)?(?:const|let|function\*?|class)\s)/m).map((cuerpo) => ({ cuerpo, nombre: /^(?:export\s+)?(?:async\s+)?(?:const|let|function\*?|class)\s+([\w$]+)/.exec(cuerpo)?.[1] })).filter((x) => x.nombre);
    const vistas = new Set(), cola = partes.filter((x) => crea.test(x.cuerpo)).map((x) => x.nombre);
    while (cola.length) {
      const n = cola.pop(); if (vistas.has(n)) continue; vistas.add(n);
      if (llama(n)) return true;
      for (const x of partes) if (x.nombre !== n && new RegExp(`(?<![\\w$.])${n.replace(/\$/g, "\\$")}\\s*\\(`).test(x.cuerpo)) cola.push(x.nombre);
    }
  }
  return false;
}

export function revisarFicha(texto, { destino, fuente = null }) {
  const limpio = texto.replace(/<!--[\s\S]*?-->/g, ""), problemas = [];
  for (const l of limpio.split(/\r?\n/)) if (/\[FALTA/.test(l)) problemas.push(`Quedó un hueco: ${l.trim().slice(0, 110)}`);
  const filas = leerSuperficies(limpio);
  if (!filas) return [...problemas, "Falta la sección «## Palabras por superficie»."];
  if (filas.length < MINIMO) problemas.push(`Hay ${filas.length} superficie(s) con palabras; van por lo menos ${MINIMO}: el suelo, lo que más se mira y el cielo o el aire.`);
  for (const f of filas) {
    const n = f.superficie || "una fila sin nombre";
    if (!f.superficie) problemas.push("Una fila no dice qué superficie es.");
    if (!f.palabras.length) problemas.push(`«${n}» no tiene palabras.`);
    if (f.ver.length < 15) problemas.push(`«${n}» no dice qué debes ver.`);
    if (fuente !== null) {
      if (!f.capa) problemas.push(`«${n}» no dice con qué capa se prende y se apaga.`);
      else if (!/^[\w-]+$/.test(f.capa) || !capaConstruida(f.capa, fuente)) problemas.push(`«${n}»: el juego no crea la capa «${f.capa}». Que el motor la traiga no basta: hay que usarla.`);
    }
  }
  const ids = [...new Set(filas.flatMap((f) => f.palabras))];
  if (ids.length) {
    const r = spawnSync(process.execPath, [PILA, "--ids", ids.join(","), "--destino", destino], { encoding: "utf8" });
    if (r.status !== 0) problemas.push(`Las palabras no pasan revisar-pila:\n${(r.stdout + r.stderr).trim().replace(/^/gm, "    ")}`);
  }
  return problemas;
}

function principal(argv = process.argv.slice(2)) {
  const op = { ficha: "arte/FICHA.md" };
  const mal = (t) => { process.stderr.write(`${t}\n`); process.exitCode = 2; };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, "");
    if (k === "help") return void process.stdout.write(AYUDA);
    if (k === "json") op.json = true;
    else if (["ficha", "destino", "juego"].includes(k) && argv[i + 1] && !argv[i + 1].startsWith("--")) op[k] = argv[++i];
    else return mal(`No entiendo ${argv[i]}. Mira --help.`);
  }
  if (!["artefacto", "web", "escritorio", "celular", "godot"].includes(op.destino)) return mal("--destino debe ser artefacto, web, escritorio, celular o godot.");
  let texto, fuente = null;
  try { texto = fs.readFileSync(op.ficha, "utf8"); } catch { return mal(`No pude leer ${op.ficha}.`); }
  if (op.juego) try { fuente = codigo(op.juego); } catch { return mal(`No pude leer la carpeta ${op.juego}.`); }
  const problemas = revisarFicha(texto, { destino: op.destino, fuente });
  process.stdout.write(op.json ? JSON.stringify({ ok: !problemas.length, problemas }, null, 2) + "\n"
    : problemas.length ? `A la ficha le falta:\n${problemas.map((p) => `- ${p}`).join("\n")}\n` : "La ficha está completa y cada superficie tiene sus palabras.\n");
  process.exitCode = problemas.length ? 1 : 0;
}
const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) principal();
