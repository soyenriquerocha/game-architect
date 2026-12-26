// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { diagnosticar } from "../skills/empacar/scripts/diagnostico.mjs";

const GUION = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../skills/empacar/scripts/diagnostico.mjs");
const correr = (...a) => spawnSync(process.execPath, [GUION, ...a], { encoding: "utf8" });
const compu = (o = {}) => ({ sistema: "darwin", node: "24.22.1", casa: "/casa", entorno: () => "", correr: () => ({ bien: false, texto: "" }), existe: () => false, lista: () => [], libre: () => 500 * 1024 ** 3, ...o });
const fila = (r, re) => r.filas.find((f) => re.test(f.que));

test("artefacto y web solo piden Node y espacio", () => { for (const d of ["artefacto", "una-pieza", "web"]) assert.equal(diagnosticar(d, "ambas", compu()).listo, true); assert.equal(diagnosticar("web", "ambas", compu({ node: "18.1.0" })).listo, false); assert.equal(diagnosticar("web", "ambas", compu({ libre: () => null })).listo, true); });

test("Node se compara por número y cada destino pide lo suyo", () => {
  const npm = { correr: () => ({ bien: true, texto: "11.0.0" }) }; assert.equal(diagnosticar("escritorio", "ambas", compu({ ...npm, node: "22.9.0" })).listo, false); assert.equal(diagnosticar("escritorio", "ambas", compu({ ...npm, node: "22.12.0" })).listo, true); assert.equal(fila(diagnosticar("celular", "ios", compu({ node: "22.12.0" })), /Node/).bien, false);
});

test("encuentra Xcode aunque la terminal apunte a otro lado, sin cambiar nada", () => {
  const visto = [], c = compu({ lista: (d) => (d === "/Applications" ? ["Xcode.app"] : []), correr: (cmd, args, extra = {}) => { visto.push([cmd, ...args].join(" ")); if (cmd === "npm") return { bien: true, texto: "11" }; if (!extra.DEVELOPER_DIR) return { bien: false, texto: "" }; return { bien: true, texto: cmd === "xcodebuild" ? "Xcode 27.3" : JSON.stringify({ devices: { a: [{ name: "iPhone 17" }] } }) }; } });
  const r = diagnosticar("celular", "ios", c); assert.equal(r.listo, true, JSON.stringify(r.filas)); assert.equal(r.entorno.DEVELOPER_DIR, "/Applications/Xcode.app/Contents/Developer"); assert.ok(!visto.some((v) => /xcode-select|install/.test(v)));
  assert.match(fila(diagnosticar("celular", "ios", compu({ sistema: "win32" })), /Xcode/).arreglo, /Mac/);
});

test("Android: Java viejo, SDK sin la versión y emulador opcional", () => {
  const sdk = "/casa/Library/Android/sdk", hay = new Set([`${sdk}/platforms`]), base = { existe: (f) => hay.has(f), correr: (cmd) => ({ bien: true, texto: cmd === "npm" ? "11" : 'openjdk version "17.0.1"' }), lista: (d) => (d.endsWith("platforms") ? ["android-36"] : d.endsWith("build-tools") ? ["37.0.0"] : []) };
  const r = diagnosticar("celular", "android", compu(base)); assert.equal(fila(r, /Java/).bien, false); assert.equal(fila(r, /Android 37/).bien, false); assert.equal(fila(r, /Emulador/).bien, null); assert.equal(r.entorno.ANDROID_HOME, sdk);
  const bien = diagnosticar("celular", "android", compu({ ...base, correr: (c) => ({ bien: true, texto: c === "npm" ? "11" : 'openjdk version "21.0.13"' }), lista: (d) => (d.endsWith("platforms") ? ["android-37.0"] : d.endsWith("build-tools") ? ["37.0.0"] : []) })); assert.equal(bien.listo, true);
});

test("uso: ayuda, JSON y errores sin traza", () => {
  assert.match(correr("--help").stdout, /Uso:/); const r = correr("--destino", "web", "--json"); assert.ok(Array.isArray(JSON.parse(r.stdout).filas));
  for (const a of [[], ["--destino", "luna"], ["--destino"], ["--x"], ["--destino", "celular", "--plataforma", "z"]]) { const s = correr(...a); assert.equal(s.status, 2, a.join()); assert.doesNotMatch(s.stderr, /at .*\.mjs/); }
});
