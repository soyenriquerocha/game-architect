// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// revisar-niveles.mjs: el ejemplo pasa, cada falla se detecta sola y lo que predice coincide con el caminante real.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { alcanceDelSalto, revisar } from "../skills/reglas-y-niveles/scripts/revisar-niveles.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), SKILL = path.join(RAIZ, "skills/reglas-y-niveles"), MOTOR = path.join(RAIZ, "skills/construir-fase/assets/juego/motor");
const correr = (...a) => { const r = spawnSync(process.execPath, [path.join(SKILL, "scripts/revisar-niveles.mjs"), ...a], { encoding: "utf8", timeout: 120000 }); return { codigo: r.status, out: r.stdout, err: r.stderr }; };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "niveles con espacio "));
const escribir = (t) => { const f = path.join(tmp(), "niveles.js"); fs.writeFileSync(f, t); return f; };
/** El caminante real, copiado a una carpeta que Node entiende como módulos. */
const caminante = async () => { const d = tmp(); fs.writeFileSync(path.join(d, "package.json"), '{"type":"module"}'); for (const f of ["choques.js", "mate.js"]) fs.copyFileSync(path.join(MOTOR, f), path.join(d, f)); return import(pathToFileURL(path.join(d, "choques.js"))); };
const { crearCaminante, MOVIMIENTO } = await caminante();
const base = (x = {}) => ({ id: "uno", nombre: "Uno", ensena: "caminar", practica: [0, 2], suelo: 0, entrada: [0, 0, 0], meta: { x: 0, z: 12 }, ...x });
const TIPOS = { guardia: { velocidad: 2.6 } }, probar = (...n) => revisar(n, { mov: MOVIMIENTO, tipos: TIPOS }), todas = (r) => [...r.generales, ...r.niveles.flatMap((n) => n.fallas)].join("\n");

test("el ejemplo que se copia pasa completo", () => { const r = correr("--niveles", path.join(SKILL, "assets/niveles-ejemplo.js"), "--parametros", path.join(MOTOR, "../parametros.js"), "--json"); assert.equal(r.codigo, 0, r.out + r.err); assert.equal(JSON.parse(r.out).niveles.length, 3); });
test("el nivel corto de la guía pasa", () => { const md = fs.readFileSync(path.join(SKILL, "references/esquema-de-niveles.md"), "utf8"), r = correr("--niveles", escribir(/```js\n([\s\S]*?)```/.exec(md)[1]), "--parametros", path.join(MOTOR, "../parametros.js")); assert.equal(r.codigo, 0, r.out + r.err); });
test("un nivel sencillo pasa y una meta encerrada no", () => {
  assert.equal(probar(base()).ok, true, todas(probar(base())));
  const jaula = [[0, 9, 4, .3], [0, 15, 4, .3], [-4, 12, .3, 3.3], [4, 12, .3, 3.3]].map(([x, z, ax, az]) => ({ x, z, ax, az, alto: 6 })); assert.equal(probar(base({ cajas: jaula })).ok, false);
});
test("la llave detrás de su propia puerta no pasa", () => {
  const muro = [{ x: -11, z: 6, ax: 9.5, az: .4, alto: 6 }, { x: 11, z: 6, ax: 9.5, az: .4, alto: 6 }, { x: 0, z: -4, ax: 20.4, az: .4, alto: 6 }, { x: 0, z: 18, ax: 20.4, az: .4, alto: 6 }, { x: -20, z: 7, ax: .4, az: 11, alto: 6 }, { x: 20, z: 7, ax: .4, az: 11, alto: 6 }], puertas = [{ id: "p", llave: "k", x: 0, z: 6, ax: 1.5, az: .3, alto: 6 }], n = (z) => base({ ensena: "llaves", practica: [2, 2], cajas: muro, puertas, llaves: [{ id: "k", x: 3, z }] });
  assert.equal(probar(n(2)).ok, true, todas(probar(n(2)))); assert.equal(probar(n(10)).ok, false);
});
test("hueco imposible, hueco al límite y hueco cómodo", () => {
  const n = (h) => base({ ensena: "saltar", suelo: null, meta: { x: 0, z: 10 + h }, cajas: [{ x: 0, z: 2, ax: 3, az: 4, alto: 0 }, { x: 0, z: 10 + h, ax: 3, az: 4, alto: 0 }] });
  assert.equal(probar(n(1.5)).ok, true, todas(probar(n(1.5)))); assert.match(todas(probar(n(3.2))), /límite/); assert.equal(probar(n(7)).ok, false);
});
test("rival en la entrada, reloj apretado y dos ideas juntas", () => {
  assert.match(todas(probar(base({ ensena: "rival-guardia", rivales: [{ tipo: "guardia", x: 0, z: 4 }] }))), /entrada/); assert.equal(probar(base({ tiempo: 1 })).ok, false);
  assert.match(todas(probar(base({ ensena: "rival-guardia", rivales: [{ tipo: "guardia", x: 3, z: 11 }], puertas: [{ id: "p", llave: "k", x: 15, z: 15, ax: 1, az: .3 }], llaves: [{ id: "k", x: 4, z: 3 }] }))), /ideas nuevas/);
});
test("lo que predice del salto queda cerca del caminante real", () => {
  for (const sube of [0, 1, -3]) { let real = 0; for (let hueco = .5; hueco < 7; hueco += .1) { const q = crearCaminante({ altura: () => -30, muros: [{ x: 0, z: 0, ax: 2, az: 4, alto: 0 }, { x: 0, z: 8 + hueco, ax: 2, az: 4, alto: sube }] }); q.poner(0, -3); q.y = 0; for (let i = 0; i < 400 && q.y > -8; i++) { q.paso(1 / 120, 0, 1, { saltar: q.z > 3.94, sostiene: true }); if (q.enSuelo && q.z > 4 + hueco) { real = hueco; break; } } }
    assert.ok(Math.abs(real - alcanceDelSalto(MOVIMIENTO, sube)) < .4, `sube ${sube}: real ${real.toFixed(1)}`); }
});
test("uso 2 y basura sin traza", () => {
  assert.equal(correr("--help").codigo, 0); for (const a of [[], ["--nada"], ["--niveles"]]) assert.equal(correr(...a).codigo, 2, a.join(" "));
  for (const t of ["", "esto no es js (", "export const NIVELES = null;", "export const NIVELES = [];", "export const NIVELES = [null, 3, 'x', {}, []];", "export const NIVELES = [{ id: 'a', entrada: 'x', meta: null, cajas: 7, llaves: {} }];", "throw new Error('pum')"]) { const r = correr("--niveles", escribir(t)); assert.ok([1, 2].includes(r.codigo), `${t} → ${r.codigo}`); assert.doesNotMatch(r.out + r.err, /\n\s+at /, t); }
  const r = correr("--niveles", "/no/existe.js"); assert.ok(r.codigo > 0); assert.doesNotMatch(r.err, /\n\s+at /);
});
