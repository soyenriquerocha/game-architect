// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { cargar } from "../skills/palabras-exactas/scripts/buscar-palabras.mjs";
import { revisar } from "../skills/palabras-exactas/scripts/revisar-pila.mjs";

const GUION = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "palabras-exactas", "scripts", "revisar-pila.mjs");
const correr = (...a) => spawnSync(process.execPath, [GUION, ...a], { encoding: "utf8" });
const datos = cargar();

test("suma el costo y no cobra las palabras de diseño", () => {
  const r = revisar(["bloom", "rain", "landmark"], datos, "artefacto");
  assert.equal(r.total, 4);
  assert.ok(r.pasa);
});

test("se pasa del tope y propone la versión barata", () => {
  const r = revisar(["grass-blades", "depth-of-field", "god-rays", "cascaded-shadow-maps", "area-light"], datos, "artefacto");
  assert.equal(r.total, 20);
  assert.ok(!r.pasa && r.bajar.length && r.bajar.every((b) => b.barata));
  assert.ok(revisar(["grass-blades", "depth-of-field", "god-rays", "cascaded-shadow-maps", "area-light"], datos, "escritorio").pasa);
});

test("un solo «muy alto», y ninguno en celular", () => {
  assert.match(revisar(["fft-ocean", "volumetric-fog"], datos, "escritorio").problemas.join(" "), /Solo cabe una/);
  assert.ok(!revisar(["fft-ocean"], datos, "celular").pasa);
  assert.ok(revisar(["fft-ocean"], datos, "escritorio").pasa);
});

test("avisa los choques con su motivo", () => {
  assert.match(revisar(["frustum-culling", "geometry-merging"], datos, "artefacto").choques[0].motivo, /zonas/);
  assert.equal(revisar(["bloom", "depth-of-field"], datos, "celular").choques.length, 1);
  assert.equal(revisar(["bloom", "depth-of-field"], datos, "escritorio").choques.length, 0);
});

test("versión, destino y movimiento", () => {
  assert.match(revisar(["screen-space-reflections"], datos, "escritorio").avisos.join(" "), /0\.187\.0/);
  assert.match(revisar(["volumetric-fire"], datos, "escritorio").problemas.join(" "), /WebGPU/);
  assert.match(revisar(["sdfgi"], datos, "godot-web").problemas.join(" "), /web/);
  assert.match(revisar(["screen-shake"], datos, "web").avisos.join(" "), /menos movimiento/);
});

test("códigos de salida", () => {
  assert.equal(correr("--ids", "bloom,rain", "--destino", "web").status, 0);
  assert.equal(correr("--ids", "no-existe", "--destino", "web").status, 1);
  assert.equal(correr("--help").status, 0);
  for (const a of [[], ["--ids", "bloom"], ["--ids", ",", "--destino", "web"], ["--ids", "bloom", "--destino", "luna"], ["bloom"], ["--ids"]]) {
    const r = correr(...a);
    assert.equal(r.status, 2, a.join(" "));
    assert.doesNotMatch(r.stderr, /\n\s+at /);
  }
  assert.equal(JSON.parse(correr("--ids", "bloom", "--destino", "web", "--json").stdout).total, 2);
});
