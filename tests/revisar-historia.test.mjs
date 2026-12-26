// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { cargarMotor, leerHistoria, revisar } from "../skills/historia-y-misiones/scripts/revisar-historia.mjs";

const SKILL = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "historia-y-misiones");
const SCRIPT = path.join(SKILL, "scripts", "revisar-historia.mjs"), EJEMPLO = path.join(SKILL, "assets", "historia-ejemplo.js");
const base = leerHistoria(fs.readFileSync(EJEMPLO, "utf8"));
const correr = (...a) => spawnSync(process.execPath, [SCRIPT, ...a], { encoding: "utf8" });
const con = async (cambio) => { const h = structuredClone(base); cambio(h); return revisar(h); };
const falla = async (cambio, re) => { const r = await con(cambio); assert.equal(r.ok, false); assert.match(r.fallas.join("\n"), re); };
const por = (h, tipo, id) => h[tipo].find((x) => x.id === id);

test("revisar-historia: el ejemplo pasa y la ruta que imprime de verdad gana", async () => {
  const r = await revisar(base);
  assert.deepEqual([r.fallas, r.avisos, r.completo], [[], [], true]);
  const h = (await cargarMotor()).crearHistoria(base);
  for (const p of r.ruta) { const e = /^evento (.+)$/.exec(p), d = /^hablar con (\S+) \((.+)\)$/.exec(p); if (e) h.evento(e[1]); else h.dialogo(d[1], d[2]); }
  assert.equal(h.final.resultado, "gana");
});

test("revisar-historia: banderas que nadie da y misiones inalcanzables", async () => {
  await falla((h) => { por(h, "misiones", "saber-quien").requiere = ["llave-perdida"]; }, /usa «llave-perdida» en «requiere», pero nada/);
  await falla((h) => { por(h, "misiones", "saber-quien").requiere = ["decidir"]; }, /Misión inalcanzable: «saber-quien»/);
  await falla((h) => { delete por(h, "misiones", "repartir").da; }, /«sotano» usa «llave-del-sotano»/);
});

test("revisar-historia: final imposible, final que nunca sale y callejón", async () => {
  await falla((h) => { h.lugares.sotano.requiere = ["decidir"]; }, /Final imposible/);
  await falla((h) => { h.finales[1].requiere = ["decidir"]; h.finales.reverse(); }, /Final que nunca sale: «final-abajo»/);
  // Quien habla con Pilo al principio cierra para siempre el sótano: solo se ve jugando todas las combinaciones.
  await falla((h) => { h.lugares.sotano.sin = ["pilo-saluda"]; }, /Callejón sin salida: después de .*pilo-saluda/);
  await falla((h) => { por(h, "misiones", "decidir").requiere = ["saber-quien", "pista-carta"]; }, /momentos sin misión activa/);
});

test("revisar-historia: el misterio lleva tres pistas de tres momentos", async () => {
  await falla((h) => { h.conclusiones[0].pistas = ["pista-huellas", "pista-dorna"]; }, /tiene 2 pistas; necesita 3/);
  await falla((h) => { for (const p of h.pistas) p.en = "huellas-seguidas"; }, /salen de solo 1 momento/);
  await falla((h) => { h.conclusiones[0].bastan = 4; }, /exige todas sus pistas/);
  await falla((h) => { h.pistas[0].en = "nunca"; }, /no es un evento ni un diálogo/);
});

test("revisar-historia: diálogos huérfanos, mudos y textos largos", async () => {
  await falla((h) => { delete h.personajes.pilo; }, /Diálogo huérfano: «pilo-saluda»/);
  await falla((h) => { por(h, "dialogos", "pilo-saluda").requiere = ["repartir"]; }, /«pilo» puede quedarse sin nada que decir/);
  await falla((h) => { por(h, "dialogos", "pilo-saluda").variantes[0] = "a".repeat(111); }, /Texto largo en «pilo-saluda», variante 1/);
  await falla((h) => { h.misiones[0].objetivo = "[FALTA: objetivo]"; }, /pendiente/);
});

test("revisar-historia: errores de forma en español", async () => {
  await falla((h) => { h.misiones[0].id = "pan-a-pilo"; }, /definido dos veces/);
  await falla((h) => { h.misiones[0].requieres = ["x"]; }, /no conozco el campo «requieres»/);
  await falla((h) => { h.dialogos[0].variantes = "Hola"; }, /lista de ids|no puede faltar/);
  await falla((h) => { h.finales = []; }, /ningún final con resultado «gana»/);
  for (const x of [null, [], "x", 3, {}, { misiones: null, finales: [null], eventos: [] }]) assert.equal((await revisar(x)).ok, false);
});

test("revisar-historia: con demasiadas combinaciones sigue respondiendo y lo dice", async () => {
  const r = await con((h) => { for (let i = 0; i < 16; i++) { h.eventos[`extra-${i}`] = { que: "x", texto: "x" }; h.misiones[0].termina.push(`extra-${i}`); } });
  assert.equal(r.completo, false); assert.equal(r.ok, true, r.fallas.join("\n")); assert.match(r.avisos.join("\n"), /demasiadas combinaciones/);
});

test("revisar-historia: lee datos y nunca ejecuta", () => {
  const lee = (t) => leerHistoria(`export const HISTORIA = ${t}`);
  assert.deepEqual(lee(`{ a: 'x\\'\\u00e1', "b-c": [1, -2.5, true, null,], /* c */ d: \`uno\ndos\` }; // fin`), { a: "x'á", "b-c": [1, -2.5, true, null], d: "uno\ndos" });
  for (const t of ["{ a: process.exit(9) }", "{ a() {} }", "{ a: () => 1 }", "{ ...b }", "{ a: `${1}` }", "{ a: 1 }; alert(1)", "{ a: 1, a: 2 }", "{ a: 'x", "{", "", "[".repeat(500), "{ a: '\\u{ffffff}' }"]) assert.throws(() => lee(t), /línea \d+/, t);
  assert.throws(() => leerHistoria("import fs from 'node:fs'; export const HISTORIA = {}"), /debe empezar/);
  assert.equal(Object.getPrototypeOf(lee("{ __proto__: { x: 1 } }")), Object.prototype);
});

test("revisar-historia: basura y mal uso no dan traza", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "historia con espacio ")), f = path.join(dir, "historia.js"), marca = path.join(dir, "corrio");
  for (const t of ["", "null", "[]", "{\"a\":", "export const HISTORIA = null", "export const HISTORIA = []", `import fs from 'node:fs'; fs.writeFileSync(${JSON.stringify(marca)}, 'x'); export const HISTORIA = {};`]) {
    fs.writeFileSync(f, t); const r = correr("--historia", f);
    assert.equal(r.status, 1, t); assert.equal(r.stderr, ""); assert.equal(JSON.parse(correr("--historia", f, "--json").stdout).ok, false);
  }
  assert.equal(fs.existsSync(marca), false);
  for (const a of [[], ["--historia"], ["--historia", path.join(dir, "no.js")], ["--historia", dir], ["--otra", "x"]]) { const r = correr(...a); assert.equal(r.status, 2); assert.doesNotMatch(r.stderr, /\n\s+at /); }
  assert.equal(correr("--help").status, 0); assert.equal(correr("--historia", EJEMPLO).status, 0);
});
