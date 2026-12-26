// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { ASSETS, buscar, cargar, raiz } from "../skills/palabras-exactas/scripts/buscar-palabras.mjs";

const GUION = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "palabras-exactas", "scripts", "buscar-palabras.mjs");
const correr = (...a) => spawnSync(process.execPath, [GUION, ...a], { encoding: "utf8" });
const datos = cargar();
const idsDe = (texto, o) => buscar(texto, datos, o).sirven.map((e) => e.id);

test("las frases de todos los días dan palabras útiles", () => {
  const casos = {
    "que se vea épico": ["aerial-perspective", "landmark", "golden-hour"],
    "agua que se vea profunda": ["water-depth-absorption", "water-refraction"],
    "que dé miedo": ["spot-light", "height-fog", "drone"],
    "se siente pesado": ["acceleration-curve", "fast-fall"],
    "que el golpe se sienta": ["hit-stop", "knockback"],
    "está muy oscuro de noche": ["starfield"],
    "que explote bien chido": ["particle-burst", "shockwave-distortion"],
    "música triste": ["musical-mode"],
    "se ve muy vacío": ["set-dressing"],
    "el fondo se ve borroso": ["depth-of-field"],
    "se traba en mi compu": ["frame-budget"],
  };
  for (const [frase, esperados] of Object.entries(casos)) {
    const r = idsDe(frase);
    for (const id of esperados) assert.ok(r.includes(id), `«${frase}» dio ${r.join(", ")}`);
  }
});

test("no le importan acentos, mayúsculas ni plurales", () => {
  assert.deepEqual(idsDe("QUE DE MIEDO"), idsDe("que dé miedo"));
  assert.equal(raiz("olas"), raiz("ola"));
  assert.equal(idsDe("charco")[0], idsDe("charcos")[0]);
  assert.equal(idsDe("relámpagos")[0], idsDe("relampago")[0]);
});

test("el nombre exacto sale primero", () => {
  for (const id of ["bloom", "coyote-time", "fog-card", "traffic-system", "shell-texturing"]) assert.equal(idsDe(id.replace(/-/g, " "))[0], id);
  assert.equal(idsDe("squash & stretch")[0], "squash-and-stretch");
});

test("quita lo que no sirve en el destino y dice por qué", () => {
  const web = buscar("volumetric fog", datos, { destino: "godot-web" });
  assert.ok(!web.sirven.some((e) => e.id === "volumetric-fog"));
  assert.match(web.fuera.find((f) => f.id === "volumetric-fog").razon, /web/);
  assert.match(buscar("fluid particles", datos).fuera.find((f) => f.id === "fluid-particles").razon, /WebGPU/);
  assert.match(buscar("fft ocean", datos, { destino: "celular" }).fuera.find((f) => f.id === "fft-ocean").razon, /celular/);
});

test("familia, máximo e ids", () => {
  assert.ok(buscar("agua", datos, { familia: "agua", max: 3 }).sirven.every((e) => e.familia === "agua"));
  assert.equal(buscar("agua", datos, { max: 3 }).sirven.length, 3);
  const r = JSON.parse(correr("--id", "bloom,no-existe", "--json").stdout);
  assert.deepEqual([r.sirven[0].id, r.faltan], ["bloom", ["no-existe"]]);
});

test("la salida trae dónde, qué debes ver, costo y cómo", () => {
  const r = correr("bloom", "--max", "1");
  assert.equal(r.status, 0);
  for (const t of ["Dónde:", "Debes ver:", "Costo:", "Cómo:", "motor"]) assert.ok(r.stdout.includes(t), t);
  assert.match(correr("bloom", "--max", "1", "--destino", "godot").stdout, /Glow|Environment/);
});

test("los errores de uso salen con 2 y sin volcado", () => {
  for (const a of [[], ["--destino", "luna", "x"], ["x", "--max", "0"], ["x", "--max"], ["x", "--familia", "nada"], ["--raro"], ["¿?"]]) {
    const r = correr(...a);
    assert.equal(r.status, 2, a.join(" "));
    assert.doesNotMatch(r.stderr, /\n\s+at /);
  }
  assert.equal(correr("--help").status, 0);
  assert.equal(correr("zzzqqq").status, 1);
});

test("archivos rotos o ausentes dan un mensaje claro", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "palabras-"));
  assert.throws(() => cargar(d), /No pude leer/);
  for (const malo of ["null", "[]", "{", '{"palabras":[]}']) {
    fs.writeFileSync(path.join(d, "palabras.json"), malo);
    assert.throws(() => cargar(d), /JSON válido|palabras/);
  }
  fs.rmSync(d, { recursive: true });
});

test("la frase con sujeto trae también al sujeto, no solo la intención", () => {
  const ids = (q) => buscar(q, cargar(), { max: 4 }).sirven.map((e) => e.id);
  const tormenta = ids("que la tormenta de miedo");
  assert.ok(tormenta.some((i) => ["dynamic-weather", "lightning-bolt", "rain"].includes(i)), tormenta.join());
  const barco = ids("el barco se siente muy ligero");
  assert.ok(barco.includes("buoyancy") && barco.includes("acceleration-curve"), barco.join());
});

test("cada ficha con «motor» nombra algo que el motor trae de verdad", () => {
  const carpeta = path.resolve(ASSETS, "../../construir-fase/assets/juego/motor");
  const codigo = fs.readdirSync(carpeta).map((f) => fs.readFileSync(path.join(carpeta, f), "utf8")).join("\n");
  const faltan = [];
  for (const e of cargar().palabras.filter((x) => x.motor)) {
    const nombres = [...(e.motor.match(/\b[a-z]+(?:[A-Z][a-zA-Z]*)+|\b[A-Z]{4,}\b/g) ?? []), ...[...e.motor.matchAll(/\.([a-zA-Z]+)/g)].map((m) => m[1]).filter((n) => n !== "js"), ...[...e.motor.matchAll(/capa «([^»]+)»/g)].map((m) => m[1])];
    for (const n of nombres) if (!new RegExp(`(?<![\\w-])${n}(?![\\w-])`).test(codigo)) faltan.push(`${e.id}: ${n}`);
  }
  assert.deepEqual(faltan, []);
});
