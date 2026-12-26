// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// capas.mjs: compara fotos, y en un juego mínimo aprueba la capa que se nota y reprueba la que no.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { comparar, seNota } from "../skills/escena/scripts/capas.mjs";
import { PLAYWRIGHT, SIN_NAVEGADOR, juegoDePrueba } from "./apoyo-juego.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../skills/escena/scripts/capas.mjs");
const correr = (...a) => { const r = spawnSync(process.execPath, [SCRIPT, ...a], { encoding: "utf8", timeout: 240000 }); return { codigo: r.status, out: r.stdout, err: r.stderr }; };
const foto = (v, n = 100) => ({ ancho: 10, alto: 10, canales: 4, datos: Uint8Array.from({ length: 400 }, (_, i) => (i >> 2) < n ? v : 0) });

test("comparar: iguales dan cero, distintas dicen cuánto, y otro tamaño es error", () => {
  assert.deepEqual(comparar(foto(90), foto(90)), { cambio: 0, area: 0 }); assert.equal(comparar(foto(0), foto(200, 25)).area, 25); assert.throws(() => comparar(foto(0), { ...foto(0), ancho: 5 }), /no miden lo mismo/);
});
test("seNota: resta lo que cambia solo", () => { assert.equal(seNota({ cambio: 3, area: 4 }), true); assert.equal(seNota({ cambio: .2, area: .1 }), false); assert.equal(seNota({ cambio: 3, area: 4 }, { cambio: 2.8, area: 3.9 }), false); });
test("uso: ayuda 0, errores 2 sin traza", () => {
  assert.equal(correr("--help").codigo, 0); const d = juegoDePrueba(); for (const a of [[], ["--nada"], ["--juego"], ["--juego", "/no/existe"], ["--juego", d, "--segundo", "hola"], ["--juego", d, "--tamano", "grande"]]) { const r = correr(...a); assert.equal(r.codigo, 2, `${a.join(" ")}: ${r.out}${r.err}`); assert.doesNotMatch(r.err, /\n\s+at /); }
});
// Dos capas sobre el juego mínimo: «cielo» pinta media pantalla y «polvo» casi nada.
const CAPAS = `
{ const J = globalThis.__juego, L = new Map(), pinta = J.dibujar, capa = (id, f) => L.set(id, { id, nombre: id, donde: 'siempre', debeVerse: id, puesta: true, f }); capa('cielo', () => { c.fillStyle = '#e94'; c.fillRect(0, 0, 320, 70); }); capa('polvo', () => { c.fillStyle = '#247'; c.fillRect(300, 170, 1, 1); });
  const gl = document.createElement('canvas').getContext('webgl'); J.mundo = { uniforms: { uTime: { value: 0 } }, renderer: { getContext: () => gl, setRenderTarget() {} } }; J.capas = { lista: L, activa: id => L.get(id).puesta, poner(id, si) { L.get(id).puesta = si; return si; }, plana(si) { for (const x of L.values()) x.puesta = !si; } };
  J.dibujar = () => { pinta(); for (const x of L.values()) if (x.puesta) x.f(); }; }`;
test("la que se nota pasa, la que no se nota reprueba y quedan las fotos", { skip: SIN_NAVEGADOR }, () => {
  const d = juegoDePrueba(); fs.appendFileSync(path.join(d, "juego.js"), CAPAS); const fotos = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "fotos ")), "capas"), base = ["--juego", d, "--fotos", fotos, "--playwright", PLAYWRIGHT, "--json"], r = correr(...base); assert.equal(r.codigo, 1, r.out + r.err);
  const j = JSON.parse(r.out), por = Object.fromEntries(j.capas.map((x) => [x.id, x])); assert.equal(por.cielo.nota, true); assert.equal(por.polvo.nota, false); for (const f of ["todas", "plana", "cielo-sin"]) assert.ok(fs.existsSync(path.join(fotos, `${f}.png`)), f);
  assert.equal(correr(...base, "--capa", "cielo").codigo, 0); assert.equal(correr(...base, "--capa", "fantasma").codigo, 2);
});
test("un juego sin capas lo dice y no pasa", { skip: SIN_NAVEGADOR }, () => { const r = correr("--juego", juegoDePrueba(), "--fotos", fs.mkdtempSync(path.join(os.tmpdir(), "fotos ")), "--playwright", PLAYWRIGHT); assert.equal(r.codigo, 1); assert.match(r.out + r.err, /no tiene capas/); });
