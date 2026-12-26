// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// jugar.mjs: cuentas puras, errores de uso, un juego sano que pasa y uno roto por cada revisión que debe reprobar.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buscarAtasco, buscarFuga, huella, nombreDeFoto, numerosRotos, primeraDiferencia } from "../skills/probar-juego/scripts/jugar.mjs";
import { azar, buscarPlaywright, rutaSegura, servir, sinTarjeta } from "../skills/probar-juego/scripts/lib/navegador.mjs";
import { codigoDe, leerTamanos } from "../skills/probar-juego/scripts/lib/informe.mjs";
import { ESQUELETO, PROBAR, SIN_NAVEGADOR, correr, guionDePrueba, juegoDePrueba, revisar } from "./apoyo-juego.mjs";

test("estado: encuentra números rotos y dice qué cambió", () => {
  assert.deepEqual(numerosRotos({ x: 1, r: [{ vida: NaN }], t: Infinity, n: null }), ["r.0.vida", "t"]);
  assert.equal(primeraDiferencia({ a: { b: 1 } }, { a: { b: 1 } }), null);
  assert.match(primeraDiferencia({ a: { b: 1 } }, { a: { b: 2 } }), /^a\.b: 1 contra 2/);
  assert.notEqual(huella({ x: NaN }), huella({ x: null }));
  assert.equal(huella({ x: 1, pasos: 4 }, ["pasos"]), huella({ x: 1, pasos: 9 }, ["pasos"]));
});

test("atasco: solo cuenta si empuja en tres direcciones y no sale", () => {
  const m = (f) => Array.from({ length: 20 }, (_, i) => ({ t: i / 2, ...f(i) }));
  assert.ok(buscarAtasco(m((i) => ({ e: { x: 1, z: 1 }, dir: i % 4 }))));
  assert.equal(buscarAtasco(m((i) => ({ e: { x: i, z: 1 }, dir: i % 4 }))), null);
  assert.equal(buscarAtasco(m(() => ({ e: { x: 1, z: 1 }, dir: null }))), null, "quieto por gusto no es atasco");
  assert.equal(buscarAtasco(m(() => ({ e: { puntos: 1 }, dir: 1 }))), undefined);
});

test("fuga: geometrías por una, escuchas solo si crecen con cada reinicio", () => {
  assert.deepEqual(buscarFuga([{ geometrias: 5, texturas: 1, escuchas: 10 }, { geometrias: 5, texturas: 1, escuchas: 13 }], 10), []);
  assert.equal(buscarFuga([{ geometrias: 5, escuchas: 10 }, { geometrias: 6, escuchas: 20 }], 10).length, 2);
});

test("nombres, tamaños, azar, dibujante y salida", () => {
  assert.equal(nombreDeFoto("../../Ñandú y más"), "nandu-y-mas"); assert.equal(nombreDeFoto("../"), "");
  assert.equal(leerTamanos("1280x720,390x844").length, 2); assert.throws(() => leerTamanos("grande"), /inválido/); assert.throws(() => leerTamanos("9999x720"), /rango/);
  const a = azar(3), b = azar(3); assert.equal(a(), b()); assert.notEqual(azar(3)(), azar(4)());
  assert.ok(sinTarjeta("ANGLE (Google, Vulkan (SwiftShader Device))")); assert.ok(sinTarjeta("llvmpipe (LLVM 15)")); assert.ok(sinTarjeta("")); assert.ok(!sinTarjeta("ANGLE (Apple, Metal Renderer: Apple M2)"));
  const sm = { resultado: "NO MEDIDO", bloquea: true }; assert.equal(codigoDe([sm]), 0); assert.equal(codigoDe([sm], { todo: true }), 1); assert.equal(codigoDe([{ resultado: "NO PASA", bloquea: false }]), 0);
});

test("servidor: solo entrega lo de la carpeta", async () => {
  const d = juegoDePrueba(), fuera = path.join(path.dirname(d), `fuera-${path.basename(d)}.txt`); fs.writeFileSync(fuera, "secreto"); fs.symlinkSync(fuera, path.join(d, "enlace.txt")); fs.writeFileSync(path.join(d, ".env"), "x");
  assert.ok(rutaSegura(d, "/")); for (const u of ["/../x", "/%2e%2e/x", "/..%2f..%2fetc/passwd", "/enlace.txt", "/.env", "/%", "/no-esta.js", "/a%00b"]) assert.equal(rutaSegura(d, u), null, u);
  const s = await servir(d); try { assert.match(s.url, /^http:\/\/127\.0\.0\.1:\d+\/$/); assert.equal((await fetch(s.url)).status, 200); assert.equal((await fetch(`${s.url}enlace.txt`)).status, 404); assert.equal((await fetch(s.url, { method: "POST" })).status, 404); } finally { await s.cerrar(); }
});

test("Playwright: lo busca hacia arriba y acepta la ruta dada", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "pw-")), q = path.join(d, "node_modules", "playwright"), hondo = path.join(d, "a", "b"); fs.mkdirSync(q, { recursive: true }); fs.mkdirSync(hondo, { recursive: true }); fs.writeFileSync(path.join(q, "package.json"), "{}"); fs.writeFileSync(path.join(q, "index.mjs"), "");
  assert.equal(buscarPlaywright(hondo), path.join(q, "index.mjs")); for (const r of [d, path.join(d, "node_modules"), q]) assert.equal(buscarPlaywright("/", r), path.join(q, "index.mjs")); assert.throws(() => buscarPlaywright("/", hondo), /no está Playwright/);
});

test("uso: ayuda sale 0; lo mal escrito sale 2 con mensaje y sin traza", () => {
  const d = juegoDePrueba(), vacia = fs.mkdtempSync(path.join(os.tmpdir(), "vacia-"));
  assert.equal(correr("jugar.mjs", ["--help"]).codigo, 0);
  for (const a of [[], ["--juego"], ["--juego", "/no/existe"], ["--juego", vacia], ["--juego", d, "--rara"], ["--juego", d, "suelto"], ["--juego", d, "--azar", "mucho"], ["--juego", d, "--tamano", "x"], ["--juego", d, "--solo", "nada"], ["--juego", d, "--guion", "/no/hay.mjs"], ["--juego", d, "--guion", guionDePrueba("export default null")], ["--juego", d, "--guion", guionDePrueba("esto no es código {")], ["--juego", d, "--guion", guionDePrueba("export default { fotos: [null] }")], ["--juego", d, "--playwright", vacia]]) {
    const r = correr("jugar.mjs", a); assert.equal(r.codigo, 2, `${a.join(" ")} → ${r.codigo} ${r.error}`); assert.ok(r.error.length > 10); assert.doesNotMatch(r.error, /\n\s+at /);
  }
  assert.equal(JSON.parse(correr("jugar.mjs", ["--juego", "/no/existe", "--json"]).salida).ok, false);
});

test("un juego sano pasa todo y deja fotos", { skip: SIN_NAVEGADOR }, () => {
  const fotos = fs.mkdtempSync(path.join(os.tmpdir(), "fotos-")), { codigo, json, r } = revisar("jugar.mjs", juegoDePrueba(), ["--guion", guionDePrueba(), "--fotos", fotos, "--tamano", "1280x720,390x844", "--exigir-todo"]);
  assert.equal(codigo, 0, JSON.stringify(json.revisiones.filter((q) => q.resultado !== "PASA"))); assert.equal(Object.keys(r).length, 12); assert.ok(json.revisiones.every((q) => q.resultado === "PASA"));
  assert.equal(json.fotos.length, 12); assert.ok(fs.existsSync(path.join(fotos, "cerca-de-la-meta-390x844.png")));
});

test("sin guion: ganar y perder quedan sin medir, y --exigir-todo lo detiene", { skip: SIN_NAVEGADOR }, () => {
  const d = juegoDePrueba(), a = revisar("jugar.mjs", d, ["--solo", "gana,pierde"]); assert.equal(a.codigo, 0); assert.equal(a.r.gana.resultado, "NO MEDIDO"); assert.equal(revisar("jugar.mjs", d, ["--solo", "gana,pierde", "--exigir-todo"]).codigo, 1);
});

// Cada falla debe reprobar SU revisión: un verificador que siempre dice que sí no sirve.
for (const [falla, id, dice] of [["error", "consola", /se rompió algo/], ["fuga", "reinicio", /geometrias 11 → |geometrias \d+ → \d+.*escuchas/], ["sinSalida", "gana", /ninguno/], ["azarReal", "semilla", /Math\.random/], ["sordo", "controles", /mismo estado/], ["nan", "azar", /NaN.*z/], ["atasco", "azar", /atorado/], ["pausaRota", "pausa", /en pausa el juego siguió/], ["sinPausa", "pausa", /ni Escape ni el botón/], ["olvida", "ajustes", /no se recordaron/], ["otraRota", "otra", /dejó pantalla «fin»/], ["finMudo", "gana", /no se entera/], ["noCarga", "abre", /pantalla de carga/]]) {
  test(`reprueba el juego con «${falla}» en «${id}»`, { skip: SIN_NAVEGADOR }, () => {
    const { codigo, r } = revisar("jugar.mjs", juegoDePrueba({ [falla]: true }), ["--guion", guionDePrueba(), "--solo", id === "consola" ? "azar,consola" : id, "--espera", falla === "noCarga" ? "3" : "45"]);
    assert.equal(r[id].resultado, "NO PASA", JSON.stringify(r)); assert.equal(codigo, 1); assert.match(r[id].detalle, dice);
  });
}

test("reprueba un archivo que falta", { skip: SIN_NAVEGADOR }, () => {
  const a = juegoDePrueba(); fs.appendFileSync(path.join(a, "index.html"), '<script src="./falta.js"></script>'); const x = revisar("jugar.mjs", a, ["--solo", "consola"]); assert.equal(x.r.consola.resultado, "NO PASA"); assert.match(x.r.consola.detalle, /falta\.js/);
});

test("un ciclo infinito no cuelga la prueba", { skip: SIN_NAVEGADOR }, () => {
  const { codigo, json } = revisar("jugar.mjs", juegoDePrueba({ trabado: true }), ["--solo", "semilla", "--espera", "4"]); assert.equal(codigo, 1); assert.match(JSON.stringify(json), /trabado/);
});

test("el esqueleto gana, pierde y reinicia con la partida de ejemplo", { skip: SIN_NAVEGADOR }, async (t) => {
  if (!(await fetch("https://cdn.jsdelivr.net/npm/three@0.187.0/package.json", { signal: AbortSignal.timeout(5000) }).then((r) => r.ok, () => false))) return t.skip("sin internet: el esqueleto baja three.js");
  for (const s of ["3", "7"]) { const { codigo, json } = revisar("jugar.mjs", ESQUELETO, ["--guion", path.join(PROBAR, "assets", "partida.mjs"), "--semilla", s]); assert.equal(codigo, 0, JSON.stringify(json.revisiones.filter((q) => q.resultado === "NO PASA"))); }
});
