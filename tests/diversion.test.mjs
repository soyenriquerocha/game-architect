// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// La skill diversion: lo que falta detiene, lo contestado pasa y la opción que gana siempre se encuentra.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PLANTILLA, revisarDiversion } from "../skills/diversion/scripts/revisar-diversion.mjs";
import { analizar, errorDeTabla, mezcla } from "../skills/diversion/scripts/equilibrio.mjs";
import { comparar, revisarGuion } from "../skills/diversion/scripts/estrategias.mjs";
import { crearLista } from "../skills/plan-del-juego/scripts/lista-base.mjs";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const G = path.join(RAIZ, "skills/diversion/scripts/revisar-diversion.mjs"), corre = (cwd, ...a) => spawnSync(process.execPath, [G, ...a], { cwd, encoding: "utf8" });
const BUENA = fs.readFileSync(path.join(RAIZ, "ejemplos/isla-cornamusa/DIVERSION.md"), "utf8");
const con = (a, b) => { assert.ok(BUENA.includes(a), `el ejemplo ya no dice «${a}»`); return BUENA.replace(a, b); };
const fila = (n, op, gana, cuesta, cuando) => `| ${n} | ${op} | ${gana} | ${cuesta} | ${cuando} |`;
const tabla = (...f) => BUENA.replace(/(## Decisiones[\s\S]*?\|---\|---\|---\|---\|---\|\n)(?:\|.*\n)+/, `$1${f.join("\n")}\n`);

test("la hoja vacía no pasa y la del ejemplo sí", () => {
  for (const tipo of ["juego", "escena"]) assert.ok(revisarDiversion(PLANTILLA[tipo], { tipo }).length >= 4, tipo);
  assert.deepEqual(revisarDiversion(BUENA), []);
});

test("cada decisión pide dos opciones, con costo y con su momento", () => {
  const dos = [fila("A", "uno", "x", "y", "de día"), fila("A", "dos", "x", "y", "de noche"), fila("B", "uno", "x", "y", "con prisa"), fila("B", "dos", "x", "y", "con calma")];
  assert.match(revisarDiversion(tabla(...dos)).join(), /Hay 2 decisión/);
  assert.match(revisarDiversion(tabla(...dos, fila("C", "sola", "x", "y", "ya"))).join(), /una sola opción/);
  assert.match(revisarDiversion(tabla(...dos, fila("C", "uno", "x", "Nada.", "ya"), fila("C", "dos", "x", "y", "luego"))).join(), /no cuesta nada/);
  assert.match(revisarDiversion(tabla(...dos, fila("C", "uno", "x", "y", "Siempre"), fila("C", "dos", "x", "y", "luego"))).join(), /Escribe la situación/);
  assert.match(revisarDiversion(tabla(...dos, fila("C", "uno", "x", "y", "ya"), fila("C", "dos", "x", "y", "ya"))).join(), /mismo momento/);
});

test("la prueba gris: sin llenar no pasa, «cambia» detiene y «sigue» necesita que alguien quisiera repetir", () => {
  const gris = (otra, veredicto) => revisarDiversion(BUENA.replace(/## Prueba en cajas grises[\s\S]*$/, `## Prueba en cajas grises\n- Quién jugó: tres personas nuevas\n- ¿Otra vez?: ${otra}\n- Qué decidió: esperar\n- Dónde se aburrió: en ninguno\n- Jugar sin decidir: rinde menos\n- Veredicto: ${veredicto}\n`), { gris: true });
  assert.ok(revisarDiversion(PLANTILLA.juego, { gris: true }).some((p) => /cajas grises/.test(p)));
  assert.deepEqual(gris("sí", "sigue"), []); assert.deepEqual(gris("Sí, dos de tres", "Sigue."), []);
  assert.match(gris("sí", "cambia").join(), /antes de decorar/); assert.match(gris("no", "sigue").join(), /Nadie quiso/);
  assert.deepEqual(gris("no", "sigue porque quiere verlo con el final"), []); assert.match(gris("tal vez", "sigue").join(), /sí o no/); assert.match(gris("sí", "ya casi").join(), /«sigue» o «cambia»/);
});

test("--nueva no pisa lo escrito y los códigos de salida son los prometidos", (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "ga-div-")); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  assert.equal(corre(d).status, 2); assert.equal(corre(d, "--nueva").status, 0); assert.equal(corre(d).status, 1);
  fs.writeFileSync(path.join(d, "DIVERSION.md"), BUENA); assert.equal(corre(d, "--nueva").status, 2); assert.equal(fs.readFileSync(path.join(d, "DIVERSION.md"), "utf8"), BUENA);
  assert.equal(corre(d).status, 0); assert.equal(corre(d, "--tipo", "escena", "--gris").status, 2); assert.equal(corre(d, "--otro").status, 2);
});

test("equilibrio: encuentra la que gana siempre, la que sobra y las repetidas", () => {
  const T = (opciones, valores) => ({ opciones, contra: valores[0].map((_, i) => `s${i}`), valores });
  assert.match(analizar(T(["A", "B"], [[2, 2], [1, 2]])).problemas.join(), /«A» conviene siempre/);
  assert.match(analizar(T(["A", "B", "C"], [[3, 0], [0, 3], [0, 2]])).problemas.join(), /«C» nunca conviene/);
  assert.match(analizar(T(["A", "B"], [[1, 2], [1, 2]])).problemas.join(), /dan lo mismo/);
  assert.deepEqual(analizar(T(["A", "B"], [[3, 0], [0, 3]])).problemas, []);
  for (const mala of [null, {}, T(["A"], [[1]]), { opciones: ["A", "B"], contra: ["x"], valores: [[1], [NaN]] }, { opciones: ["A", "A"], contra: ["x"], valores: [[1], [2]] }]) assert.ok(errorDeTabla(mala));
});

test("equilibrio: la mezcla coincide con juegos de solución conocida", () => {
  const cerca = (a, b) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < .02, `${a} contra ${b}`));
  cerca(mezcla([[0, -1, 1], [1, 0, -1], [-1, 1, 0]]).opciones, [1 / 3, 1 / 3, 1 / 3]);
  cerca(mezcla([[3, 0], [0, 1]]).opciones, [.25, .75]);
  // «C» no la supera ninguna sola, pero sí una mezcla de las otras dos: solo --rivales lo ve.
  const t = { opciones: ["A", "B", "C"], contra: ["x", "y"], valores: [[4, 0], [0, 4], [1, 1]] };
  assert.deepEqual(analizar(t).problemas, []); assert.match(analizar(t, { rivales: true }).problemas.join(), /casi no usaría «C»/);
});

test("estrategias: si no decidir rinde igual o más, no pasa", () => {
  const r = (a, b) => comparar([{ nombre: "Tonta", sinDecidir: true, valores: a, ganadas: 0 }, { nombre: "Lista", valores: b, ganadas: 1 }]).problemas;
  assert.deepEqual(r([1, 2], [3, 4]), []); assert.match(r([3], [3]).join(), /no cambia nada/); assert.match(r([5], [3]).join(), /conviene no decidir/);
  const f = (nombre, sinDecidir) => ({ nombre, sinDecidir, jugar() {} }), valor = () => 1;
  assert.equal(revisarGuion({ valor, formas: [f("a", true), f("b")] }), null);
  for (const g of [null, { valor, formas: [f("a", true)] }, { valor, formas: [f("a"), f("b")] }, { valor, formas: [f("a", true), f("a")] }, { formas: [f("a", true), f("b")] }]) assert.ok(revisarGuion(g));
});

test("la lista de tareas no deja construir sin decisiones ni decorar sin la prueba gris", () => {
  for (const tipo of ["juego", "escena"]) for (const destino of ["artefacto", "godot"]) for (const tamano of ["XS", "S"]) {
    const { tareas } = crearLista({ juego: "X", tipo, destino, tamano }), usa = (t, x) => t.prueba.some((p) => p.includes(x));
    const depende = (t, id, vistos = new Set()) => t.depende.some((d) => d === id || (!vistos.has(d) && vistos.add(d) && depende(tareas.find((x) => x.id === d), id, vistos)));
    const plan = tareas.find((t) => t.fase === 3 && usa(t, "revisar-diversion.mjs")); assert.ok(plan, `${tipo} ${destino}`);
    for (const t of tareas.filter((x) => x.fase >= 4)) assert.ok(depende(t, plan.id), `${t.id} no espera a ${plan.id}`);
    if (tipo === "escena") { assert.ok(!tareas.some((t) => usa(t, "--gris"))); continue; }
    const gris = tareas.find((t) => t.fase === 6 && usa(t, "--gris")); assert.ok(gris?.persona); assert.ok(tareas.some((t) => t.fase === 6 && usa(t, "estrategias.mjs")));
    for (const t of tareas.filter((x) => x.fase >= 7)) assert.ok(depende(t, gris.id), `${t.id} no espera a ${gris.id}`);
  }
});
