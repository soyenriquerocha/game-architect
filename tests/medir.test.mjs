// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// medir.mjs: resumen de cuadros, veredicto contra la meta, errores de uso y medición de un juego mínimo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { METAS, juzgarFluidez, resumirCuadros } from "../skills/probar-juego/scripts/medir.mjs";
import { SIN_NAVEGADOR, correr, juegoDePrueba, revisar } from "./apoyo-juego.mjs";

const seguido = (ms, n = 120) => Array.from({ length: n }, () => ms);
test("60 estables pasan, 30 no; en celular 30 sí", () => {
  assert.equal(juzgarFluidez(resumirCuadros(seguido(16.7)), METAS.compu.fps).resultado, "PASA");
  assert.equal(juzgarFluidez(resumirCuadros(seguido(33.3)), METAS.compu.fps).resultado, "NO PASA");
  assert.equal(juzgarFluidez(resumirCuadros(seguido(33.3)), METAS.celular.fps).resultado, "PASA");
});
test("un buen promedio con tirones seguidos no pasa", () => {
  const r = resumirCuadros([...seguido(8, 200), ...seguido(120, 14)]); assert.ok(r.fps > 60); assert.equal(r.tirones, 14); assert.equal(juzgarFluidez(r, 60).resultado, "NO PASA");
});
test("con muy pocos cuadros no opina", () => { assert.equal(resumirCuadros([16, NaN, -3]), null); assert.equal(juzgarFluidez(null, 60).resultado, "NO MEDIDO"); });
test("uso: errores con salida 2", () => {
  assert.equal(correr("medir.mjs", ["--help"]).codigo, 0); const d = juegoDePrueba();
  for (const a of [[], ["--juego", "/no/existe"], ["--juego", d, "--destino", "constructor"], ["--juego", d, "--meta", "0"], ["--juego", d, "--segundos", "hola"]]) { const r = correr("medir.mjs", a); assert.equal(r.codigo, 2, a.join(" ")); assert.doesNotMatch(r.error, /\n\s+at /); }
});
test("mide, y una meta imposible reprueba si hay tarjeta gráfica", { skip: SIN_NAVEGADOR }, () => {
  const d = juegoDePrueba(), a = revisar("medir.mjs", d, ["--segundos", "2", "--meta", "240"]), hay = a.r.tarjeta.resultado === "PASA";
  assert.equal(a.r.fluidez.resultado, hay ? "NO PASA" : "NO MEDIDO"); assert.equal(a.codigo, hay ? 1 : 0); assert.equal(a.r.llamadas.datos, 2);
  const c = revisar("medir.mjs", d, ["--segundos", "2", "--destino", "celular"]); assert.equal(c.r.fluidez.resultado, "NO MEDIDO"); assert.equal(c.codigo, 0);
});
