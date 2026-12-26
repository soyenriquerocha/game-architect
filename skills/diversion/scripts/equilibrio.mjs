#!/usr/bin/env node
// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
//
// equilibrio.mjs — con una tabla de opciones contra situaciones dice cuál gana siempre, cuál no sirve nunca y qué mezcla
// usaría alguien que juega muy bien. Los números los pones tú; la cuenta no dice si el juego divierte. Sin red.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AYUDA = `equilibrio.mjs: busca la opción que gana siempre y la que nunca conviene.

  node equilibrio.mjs --tabla pruebas/opciones.json
  node equilibrio.mjs --tabla pruebas/rivales.json --rivales   además, la mezcla cuando el otro también elige

La tabla:
  { "opciones": ["Esquivar", "Cubrirse"], "contra": ["Golpe", "Embestida"], "valores": [[2, 0], [1, 1]] }
Cada renglón es una opción; cada número, qué tan bien le va en esa situación (más es mejor).

  --json   salida para programas
  --help   esta ayuda

Sale con 0 si ninguna opción sobra ni manda, 1 si hay algo que cambiar, 2 si la tabla o el uso están mal.
`;
const VUELTAS = 20000, ADORNO = .02; // criterio nuestro: menos de 2 % de uso es una opción de adorno

/** Lo que está mal escrito en la tabla, o null. */
export function errorDeTabla(t) {
  if (!t || typeof t !== "object" || Array.isArray(t)) return "la tabla debe ser un objeto con opciones, contra y valores";
  for (const k of ["opciones", "contra"]) {
    if (!Array.isArray(t[k]) || !t[k].length || t[k].some((x) => typeof x !== "string" || !x.trim())) return `«${k}» debe ser una lista de nombres`;
    if (new Set(t[k]).size !== t[k].length) return `«${k}» tiene un nombre repetido`;
  }
  if (t.opciones.length < 2) return "con una sola opción no hay nada que decidir";
  if (!Array.isArray(t.valores) || t.valores.length !== t.opciones.length) return `«valores» debe tener ${t.opciones.length} renglones, uno por opción`;
  const i = t.valores.findIndex((f) => !Array.isArray(f) || f.length !== t.contra.length || f.some((n) => !Number.isFinite(n)));
  return i < 0 ? null : `el renglón de «${t.opciones[i]}» debe tener ${t.contra.length} números`;
}

/** a es igual o mejor que b en todo, y mejor en algo. */
const supera = (a, b) => a.every((n, k) => n >= b[k]) && a.some((n, k) => n > b[k]);

/** Mezcla de quien elige renglón y quien elige columna, por juego ficticio: cada quien responde a lo que el otro ha hecho. */
export function mezcla(valores, vueltas = VUELTAS) {
  const f = valores.length, c = valores[0].length, uf = Array(f).fill(0), uc = Array(c).fill(0), sf = Array(f).fill(0), sc = Array(c).fill(0);
  let i = 0;
  for (let n = 0; n < vueltas; n++) {
    uf[i]++; for (let k = 0; k < c; k++) sc[k] += valores[i][k];
    const j = sc.indexOf(Math.min(...sc)); uc[j]++;
    for (let k = 0; k < f; k++) sf[k] += valores[k][j];
    i = sf.indexOf(Math.max(...sf));
  }
  return { opciones: uf.map((n) => n / vueltas), contra: uc.map((n) => n / vueltas) };
}

export function analizar({ opciones, contra, valores }, { rivales = false } = {}) {
  const problemas = [], notas = [];
  const manda = opciones.findIndex((_, i) => valores.every((v, k) => k === i || supera(valores[i], v)));
  if (manda >= 0) problemas.push(`«${opciones[manda]}» conviene siempre: no hay decisión. Dale un costo o una situación donde pierda.`);
  valores.forEach((v, i) => {
    const mejor = valores.findIndex((w, k) => k !== i && supera(w, v));
    if (mejor >= 0 && mejor !== manda) problemas.push(`«${opciones[i]}» nunca conviene: «${opciones[mejor]}» hace lo mismo o más. Dale algo propio o quítala.`);
    const igual = valores.findIndex((w, k) => k < i && w.every((n, x) => n === v[x]));
    if (igual >= 0) problemas.push(`«${opciones[igual]}» y «${opciones[i]}» dan lo mismo en todo: es una sola opción con dos nombres.`);
  });
  contra.forEach((s, k) => { if (new Set(valores.map((v) => v[k])).size === 1) notas.push(`En «${s}» da igual qué elijas.`); });
  const r = { problemas, notas };
  if (rivales) {
    r.mezcla = Object.fromEntries(mezcla(valores).opciones.map((p, i) => [opciones[i], +p.toFixed(3)]));
    if (!problemas.length) for (const [n, p] of Object.entries(r.mezcla)) if (p < ADORNO) problemas.push(`Quien juega muy bien casi no usaría «${n}» (${Math.round(p * 100)} %). Revisa sus números.`);
  }
  return r;
}

function principal(argv = process.argv.slice(2)) {
  const op = {}, mal = (t) => { process.stderr.write(`${t}\n`); process.exitCode = 2; };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i].replace(/^--/, "");
    if (k === "help") return void process.stdout.write(AYUDA);
    if (k === "json" || k === "rivales") op[k] = true;
    else if (argv[i] === "--tabla" && argv[i + 1] && !argv[i + 1].startsWith("--")) op.tabla = argv[++i];
    else return mal(`No entiendo ${argv[i]}. Mira --help.`);
  }
  if (!op.tabla) return mal("Falta --tabla. Mira --help.");
  let t; try { t = JSON.parse(fs.readFileSync(op.tabla, "utf8")); } catch (e) { return mal(e.code ? `No pude leer ${op.tabla}.` : `${op.tabla} no es un JSON válido.`); }
  const error = errorDeTabla(t); if (error) return mal(`${op.tabla}: ${error}.`);
  const r = analizar(t, op);
  if (op.json) process.stdout.write(`${JSON.stringify({ ok: !r.problemas.length, ...r }, null, 2)}\n`);
  else {
    const l = r.problemas.length ? ["Hay que cambiar algo:", ...r.problemas.map((p) => `- ${p}`)] : ["Cada opción tiene su momento."];
    if (r.mezcla) l.push("Mezcla de quien juega muy bien:", ...Object.entries(r.mezcla).map(([n, p]) => `- ${n}: ${Math.round(p * 100)} %`));
    process.stdout.write([...l, ...r.notas, "Esto sale de tus números, no de verlo jugar."].join("\n") + "\n");
  }
  process.exitCode = r.problemas.length ? 1 : 0;
}
const real = (p) => { try { return fs.realpathSync(p); } catch { return p; } };
if (process.argv[1] && real(process.argv[1]) === real(fileURLToPath(import.meta.url))) principal();
