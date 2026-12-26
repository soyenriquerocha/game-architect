// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// registro.mjs: todo recurso tiene fila, la licencia se comprueba y salen créditos y declaración de IA.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { clasificar, leerRegistro, listarRecursos } from "../skills/modelos-y-texturas/scripts/registro.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), SCRIPT = path.join(RAIZ, "skills/modelos-y-texturas/scripts/registro.mjs");
const correr = (...a) => { const r = spawnSync(process.execPath, [SCRIPT, ...a], { encoding: "utf8" }); return { codigo: r.status, out: r.stdout, err: r.stderr }; };
const CABEZA = "| Archivo | De dónde salió | Licencia | Crédito | IA | Fecha |\n|---|---|---|---|---|---|\n";
function proyecto(archivos, filas) { const d = fs.mkdtempSync(path.join(os.tmpdir(), "registro con espacio ")); fs.mkdirSync(path.join(d, "juego")); for (const a of archivos) { const p = path.join(d, "juego", a); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, "x"); } if (filas !== undefined) { fs.mkdirSync(path.join(d, "recursos")); fs.writeFileSync(path.join(d, "recursos/REGISTRO.md"), CABEZA + filas); } return ["--juego", path.join(d, "juego")]; }

test("uso: ayuda 0, opciones raras 2, carpeta inexistente 2, sin traza", () => {
  assert.equal(correr("--help").codigo, 0); for (const a of [[], ["--nada"], ["--juego"], ["--juego", "/no/existe"], ["--juego", ".", "--destino", "luna"]]) { const r = correr(...a); assert.equal(r.codigo, 2, a.join(" ")); assert.doesNotMatch(r.err, /at .*\.mjs/); }
});
test("un juego hecho solo con código pasa sin registro", () => { assert.equal(correr(...proyecto(["juego.js", "index.html"])).codigo, 0); });
test("archivo sin fila no pasa y propone la fila", () => { const r = correr(...proyecto(["texturas/arena.webp"], "")); assert.equal(r.codigo, 1); assert.match(r.out, /arena\.webp: no está en el registro/); assert.match(r.out, /\| texturas\/arena\.webp \| \[FALTA/); });
test("CC0 con enlace pasa; comodín cubre un paquete; una fila exacta manda", () => {
  const p = proyecto(["modelos/barco/a.glb", "modelos/barco/b.png", "s.mp3"], "| juego/modelos/barco/* | https://ejemplo.org/barco | CC0 1.0 | | no | 2026-12-25 |\n| s.mp3 | https://ejemplo.org/s | CC BY 4.0 | «Olas» de Fulano Pérez | no | 2026-12-25 |\n"), r = correr(...p);
  assert.equal(r.codigo, 0, r.out); assert.match(r.out, /«Olas» de Fulano Pérez \(CC BY 4\.0\)/);
});
test("sin crédito, sin enlace, sin IA o «gratis» no pasa", () => {
  for (const [fila, que] of [["| a.png | https://e.org/a | CC BY 4.0 | | no | x |", /pide crédito/], ["| a.png | un amigo | CC0 | | no | x |", /falta el enlace/], ["| a.png | https://e.org | CC0 | | | x |", /columna IA/], ["| a.png | https://e.org | gratis | | no | x |", /no es una licencia/], ["| * | https://e.org | CC0 | | no | x |", /comodín para todo/]]) { const r = correr(...proyecto(["a.png"], fila + "\n")); assert.equal(r.codigo, 1, fila); assert.match(r.out, que); }
});
test("clasificar: verdes, con crédito y las que no", () => {
  for (const l of ["CC0", "cc-0", "Dominio público", "propio", "SIL OFL 1.1", "MIT"]) assert.equal(clasificar(l).nivel, "pasa", l);
  for (const l of ["CC BY 4.0", "CC-BY 3.0", "OGA-BY 3.0"]) assert.equal(clasificar(l).nivel, "credito", l);
  for (const l of ["", "?", "CC BY-NC 4.0", "CC-BY-SA 3.0", "CC BY-ND", "GPL 3", "royalty free", "propiedad de otro"]) assert.equal(clasificar(l).nivel, "no", l);
  assert.equal(clasificar("QAL 1.0").nivel, "revisar"); assert.match(clasificar("CC BY 4.0", "celular").nota, /tienda/);
});
test("declaración de IA: junta las filas con «sí» y siempre nombra el código", () => {
  const r = JSON.parse(correr(...proyecto(["m.glb"], "| m.glb | https://gen.ejemplo/1 | plan de pago | | sí | x |\n| (textos) | Historia escrita con Claude | propio | | sí | x |\n"), "--json").out);
  assert.match(r.declaracion, /Modelos 3D/); assert.match(r.declaracion, /Textos: Historia/); assert.match(r.declaracion, /Código: escrito con Claude Code/); assert.ok(r.avisos.some((a) => /recibo/.test(a)));
});
test("la plantilla del proyecto se lee y basura no truena", () => {
  const fila = "| a.png | https://e.org/a | CC0 | | no | 2026-12-25 |", p = fs.readFileSync(path.join(RAIZ, "plantilla-agente/recursos/REGISTRO.md"), "utf8").replace(/(\|---.*\|)/, `$1\n${fila}`), r = leerRegistro(p);
  assert.deepEqual(r.filas.map((f) => [f.archivo, f.licencia, f.ia]), [["a.png", "CC0", "no"]]); for (const b of [null, "", "[]", "| a | b |", "|||"]) assert.ok(Array.isArray(leerRegistro(b).filas));
});

test("registro: el ícono de muestra de Godot no pide fila; si lo cambian, sí", () => {
  const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), d = fs.mkdtempSync(path.join(os.tmpdir(), "godot con espacio "));
  fs.copyFileSync(path.join(raiz, "skills/godot/assets/proyecto-base/icono.svg"), path.join(d, "icono.svg")); assert.deepEqual(listarRecursos(d), []);
  fs.appendFileSync(path.join(d, "icono.svg"), "<!-- mío -->"); assert.equal(listarRecursos(d).length, 1);
});
