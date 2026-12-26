// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// El clima mueve reglas (olas, viento): debe dar lo mismo sin importar cuántas veces se dibuje. Se prueba sin navegador,
// con un three de mentira que acepta todo y no hace nada.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const motor = path.join(path.dirname(fileURLToPath(import.meta.url)), "../skills/construir-fase/assets/juego/motor");
const nada = new Proxy(function () {}, { get: (_, c) => (c === Symbol.toPrimitive ? () => 0 : nada), set: () => true, apply: () => nada, construct: () => nada });

async function cargar(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "clima-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  globalThis.__tresFalso = nada;
  const texto = fs.readFileSync(path.join(motor, "clima.js"), "utf8").replace("import * as THREE from 'three';", "const THREE = globalThis.__tresFalso;").replace("./mate.js", "./mate.mjs");
  fs.writeFileSync(path.join(dir, "clima.mjs"), texto);
  fs.copyFileSync(path.join(motor, "mate.js"), path.join(dir, "mate.mjs"));
  return import(pathToFileURL(path.join(dir, "clima.mjs")).href);
}

function correr(crearClima, dibujarCada) {
  const mundo = { paleta: {}, SKY: "", uniforms: { uDestello: { value: 0 }, uMojado: { value: 0 } }, scene: { add() {} }, capas: { agregar() {} }, mezclarPaletas() {} };
  const agua = { fuerza: 0, lluvia: 0 }, truenos = [], olas = [];
  const c = crearClima(mundo, { agua, alTrueno: (s) => truenos.push(s) });
  for (let i = 0; i < 120 * 60; i++) {
    if (i === 60) c.ir("tormenta", 10);
    if (i === 600) c.ir("lluvia", 5); // cambia a media transición
    if (i === 2400) c.ir("tormenta", 3);
    c.paso(1 / 120); olas.push(agua.fuerza);
    if (dibujarCada && i % dibujarCada === 0) c.cuadro(dibujarCada / 120);
  }
  return { olas, truenos, final: { ...c.ahora } };
}

test("el clima mueve las olas igual con muchos cuadros, con pocos o sin dibujar", async (t) => {
  const { crearClima, CLIMAS } = await cargar(t);
  const fluido = correr(crearClima, 2);
  assert.deepEqual(correr(crearClima, 12), fluido);
  assert.deepEqual(correr(crearClima, 0), fluido);
  assert.equal(fluido.final.olas, CLIMAS.tormenta.olas);
  assert.ok(fluido.truenos.length > 2, "la tormenta sí truena");
});
