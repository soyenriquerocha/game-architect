// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ACCIONES, ajusteDe, banderas, buscarGodot, esAutocontenido, esFoto, hacer, leerInforme, leerRegistro } from "../skills/godot/scripts/correr-godot.mjs";

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "godot"), BASE = path.join(SKILL, "assets", "proyecto-base"), GUION = path.join(SKILL, "scripts", "correr-godot.mjs");
const godot = process.env.GODOT_BIN ? buscarGodot(process.env.GODOT_BIN) : null, sinGodot = godot ? false : "define GODOT_BIN para probar con Godot de verdad";
const temporal = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "godot cor-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
// Un Godot de mentira: un guion de shell que contesta lo que se le pida según las banderas.
const falso = (t, cuerpo) => { const d = temporal(t), g = path.join(d, "godot"); fs.writeFileSync(g, `#!/bin/sh\ncase "$*" in *--import*) mkdir -p "$3/.godot"; exit 0;; esac\n${cuerpo}\n`, { mode: 0o755 }); return g; };
const proyecto = (t) => { const d = path.join(temporal(t), "mi juego"); fs.mkdirSync(d); fs.writeFileSync(path.join(d, "project.godot"), "config_version=5\n"); fs.copyFileSync(path.join(BASE, "export_presets.cfg"), path.join(d, "export_presets.cfg")); return d; };
const enWindows = process.platform === "win32" ? "el Godot de mentira es un guion de shell" : false;

test("correr-godot: cada acción usa solo banderas que Godot conoce", () => {
  const conocidas = new Set(["--path", "--headless", "--import", "--fixed-fps", "--quit-after", "--write-movie", "--resolution", "--rendering-method", "--export-release", "--"]);
  for (const a of ACCIONES) for (const pelicula of [0, 2]) { const b = banderas(a, { proyecto: "/p", salida: "/s", ajuste: "Mac", pelicula, aspectoWeb: true, solo: "x" }), corte = b.lastIndexOf("--"); for (const x of corte < 0 ? b : b.slice(0, corte + 1)) if (x.startsWith("--")) assert.ok(conocidas.has(x), `${a}: ${x}`); }
  assert.throws(() => banderas("borrar", { proyecto: "/p" }));
  assert.ok(!banderas("fotos", { proyecto: "/p", salida: "/s" }).includes("--headless"), "sin ventana no hay fotos");
});

test("correr-godot: lee errores, avisos e informes del registro", () => {
  const r = leerRegistro("\x1b[1mSCRIPT ERROR: Parse Error: algo\x1b[0m\n          at: GDScript::reload (res://a.gd:3)\nWARNING: cuidado\nERROR: otra\nnada de ERROR: aquí");
  assert.deepEqual(r.errores, ["Parse Error: algo (GDScript::reload (res://a.gd:3))", "otra"]); assert.deepEqual(r.avisos, ["cuidado"]);
  assert.deepEqual(leerInforme('x\nPRUEBA {"pasa":true}', "PRUEBA"), { pasa: true }); for (const m of ["PRUEBA null", "PRUEBA []", "PRUEBA {roto", ""]) assert.equal(leerInforme(m, "PRUEBA"), null);
});

test("correr-godot: encuentra el ajuste por plataforma y el modo autocontenido", (t) => {
  assert.equal(ajusteDe(BASE, "macOS"), "Mac"); assert.equal(ajusteDe(BASE, "Web"), "Web"); assert.equal(ajusteDe(BASE, "iOS"), null); assert.equal(ajusteDe(temporal(t), "Web"), null);
  const d = temporal(t), g = path.join(d, "Godot.app", "Contents", "MacOS", "Godot"); fs.mkdirSync(path.dirname(g), { recursive: true }); fs.writeFileSync(g, "");
  assert.equal(esAutocontenido(g), false); fs.writeFileSync(path.join(d, "_sc_"), ""); assert.equal(esAutocontenido(g), true); assert.equal(buscarGodot(path.join(d, "Godot.app")), g); assert.equal(buscarGodot(path.join(d, "nada")), null);
});

test("correr-godot: salir con 0 no basta si hay errores, falta el informe o falta el archivo", { skip: enWindows }, (t) => {
  const p = proyecto(t), h = (a, cuerpo, o = {}) => hacer(a, { proyecto: p, godot: falso(t, cuerpo), ...o });
  assert.equal(h("probar", `echo 'PRUEBA {"pasa":true,"fallas":[]}'`).pasa, true);
  assert.equal(h("probar", "exit 0").pasa, false); assert.equal(h("probar", `echo 'SCRIPT ERROR: algo'; echo 'PRUEBA {"pasa":true}'`).pasa, false); assert.match(h("probar", `echo 'PRUEBA {"pasa":false,"fallas":["no ganó"]}'; exit 1`).fallas.join(), /no ganó/);
  assert.match(h("exportar-web", "exit 0").fallas.join(), /no apareció/); assert.match(h("exportar-mac", "echo 'No export template found at the expected path:'; echo /x/4.8.stable/macos.zip; exit 1").fallas.join(), /plantillas.*\/x\/4\.8\.stable/);
  assert.match(h("fotos", `echo 'FOTOS {"pasa":true}'`, { salida: temporal(t) }).fallas.join(), /ninguna foto/);
});

test("correr-godot: corta lo que no termina", { skip: enWindows }, (t) => {
  const r = hacer("probar", { proyecto: proyecto(t), godot: falso(t, "exec sleep 30"), tope: 1 }); assert.equal(r.pasa, false); assert.match(r.fallas.join(), /se cortó/);
});

test("correr-godot: una foto de un solo color no cuenta como foto", (t) => {
  const f = path.join(temporal(t), "a.png"); fs.writeFileSync(f, Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(300)])); assert.equal(esFoto(f), false); assert.equal(esFoto(`${f}x`), false);
  fs.writeFileSync(f, Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(30000)])); assert.equal(esFoto(f), true);
});

test("correr-godot: usos incorrectos salen con 2 y sin traza", (t) => {
  const d = temporal(t); for (const a of [[], ["volar"], ["probar"], ["probar", "--proyecto", d], ["probar", "--proyecto", path.join(d, "x")], ["probar", "--proyecto", BASE, "--godot", path.join(d, "x")], ["probar", "--proyecto", BASE, "--tope", "-3"], ["probar", "--proyecto", BASE, "--import"]]) { const r = spawnSync("node", [GUION, ...a], { encoding: "utf8" }); assert.equal(r.status, 2, a.join(" ")); assert.ok(!/\n\s+at .*\.mjs/.test(r.stderr)); }
  assert.equal(spawnSync("node", [GUION, "--help"]).status, 0);
});

test("correr-godot: con Godot de verdad prueba el proyecto base", { skip: sinGodot }, (t) => {
  const p = path.join(temporal(t), "mi juego"); fs.cpSync(BASE, p, { recursive: true });
  const r = spawnSync("node", [GUION, "probar", "--proyecto", p, "--godot", godot, "--json"], { encoding: "utf8" }), v = JSON.parse(r.stdout); assert.equal(r.status, 0, r.stdout); assert.equal(v.informe.gana.resultado, "gana"); assert.equal(v.informe.pierde.resultado, "pierde"); assert.deepEqual(v.avisos, []);
});
