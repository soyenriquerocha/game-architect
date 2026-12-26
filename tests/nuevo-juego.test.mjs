// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// nuevo-juego.mjs: copia completa con nombre y clave propios, aviso de licencia, y nunca pisa un juego.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { claveDe, crearJuego, ESQUELETO } from "../skills/construir-fase/scripts/nuevo-juego.mjs";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(RAIZ, "skills", "construir-fase", "scripts", "nuevo-juego.mjs");
const temporal = () => fs.mkdtempSync(path.join(os.tmpdir(), "juego nuevo "));
const correr = (args, cwd) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: "utf8" });
const lista = (d) => fs.readdirSync(d, { recursive: true }).map(String).filter((x) => !x.endsWith(".DS_Store")).sort();

test("nuevo-juego: copia todo, cambia nombre y clave, y agrega la licencia", () => {
  const t = temporal(), r = correr(["--destino", "juego", "--nombre", "La isla del Ñandú", "--json"], t);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).clave, "la-isla-del-nandu");
  const j = path.join(t, "juego"), html = fs.readFileSync(path.join(j, "index.html"), "utf8");
  assert.match(html, /<title>La isla del Ñandú<\/title>/);
  assert.match(html, /<h1>La isla del Ñandú<\/h1>/);
  assert.match(fs.readFileSync(path.join(j, "juego.js"), "utf8"), /crearGuardado\('la-isla-del-nandu'\)/);
  const aviso = fs.readFileSync(path.join(j, "LICENCIA-MOTOR.txt"), "utf8");
  assert.match(aviso, /MIT License[\s\S]*Enrique Rocha[\s\S]*three\.js authors/);
  assert.deepEqual(lista(j), [...lista(ESQUELETO), "LICENCIA-MOTOR.txt"].sort());
  assert.deepEqual(fs.readdirSync(t), ["juego"], "no deja carpetas a medias");
});

test("nuevo-juego: no pisa un juego, un archivo ni un enlace", () => {
  const t = temporal(), j = path.join(t, "juego");
  fs.mkdirSync(j); fs.writeFileSync(path.join(j, "nivel.js"), "mi trabajo");
  const r = correr(["--destino", "juego", "--nombre", "Otro"], t);
  assert.equal(r.status, 1); assert.match(r.stderr, /no los piso/);
  assert.equal(fs.readFileSync(path.join(j, "nivel.js"), "utf8"), "mi trabajo");
  fs.writeFileSync(path.join(t, "archivo"), "x");
  assert.equal(correr(["--destino", "archivo", "--nombre", "Otro"], t).status, 1);
  fs.mkdirSync(path.join(t, "vacia")); fs.symlinkSync(path.join(t, "vacia"), path.join(t, "enlace"), "junction");
  assert.equal(correr(["--destino", "enlace", "--nombre", "Otro"], t).status, 1);
  assert.equal(correr(["--destino", "vacia", "--nombre", "Otro"], t).status, 0, "una carpeta vacía sí sirve");
});

test("nuevo-juego: el nombre no rompe el HTML ni el código", () => {
  const t = temporal(), d = path.join(t, "a", "b");
  crearJuego({ destino: d, nombre: `<script>'$&'` });
  assert.match(fs.readFileSync(path.join(d, "index.html"), "utf8"), /<h1>&lt;script&gt;'\$&amp;'<\/h1>/);
  assert.match(fs.readFileSync(path.join(d, "juego.js"), "utf8"), /crearGuardado\('script'\)/);
  assert.equal(claveDe("星"), "mi-juego");
});

test("nuevo-juego: errores de uso y destino dentro del plugin", () => {
  const t = temporal();
  for (const args of [[], ["--destino", "x"], ["--nombre", "x"], ["--destino", "x", "--nombre", " "], ["--destino", "x", "--nombre", "a\nb"], ["--destino", "x", "--nombre", "a".repeat(61)], ["--raro"]]) {
    const r = correr(args, t);
    assert.equal(r.status, 2, args.join(" ")); assert.doesNotMatch(r.stderr, /\n\s+at /);
  }
  const r = correr(["--destino", path.join(RAIZ, "juego-de-prueba"), "--nombre", "X"], t);
  assert.equal(r.status, 1); assert.match(r.stderr, /dentro del plugin/);
  assert.equal(fs.existsSync(path.join(RAIZ, "juego-de-prueba")), false);
  assert.equal(correr(["--help"], t).status, 0);
});
