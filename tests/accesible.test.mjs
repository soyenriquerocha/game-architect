// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// accesible.mjs: cuentas de luz, contraste y destellos; un juego sano que pasa y uno estropeado por cada revisión.
import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { contarDestellos, contraste, contrasteDeTexto, leerPng, luminancia, saltos, variacion } from "../skills/probar-juego/scripts/lib/imagen.mjs";
import { contrasteMinimo, masActivo, reducir } from "../skills/probar-juego/scripts/accesible.mjs";
import { SIN_NAVEGADOR, correr, juegoDePrueba, revisar } from "./apoyo-juego.mjs";

const CELDAS = 32 * 18, cuadro = (f) => { const q = new Uint8Array(CELDAS * 3); for (let c = 0; c < CELDAS; c++) q.set(f(c), c * 3); return q; };
const video = (f, n = 60) => Array.from({ length: n }, (_, i) => cuadro((c) => f(i, c))), gris = (v) => [v, v, v];
const parpadeo = (hz, area = 1) => video((i, c) => gris(c < CELDAS * area && (i / 30 * hz) % 1 < .5 ? 230 : 20));

test("destellos: cuenta los rápidos, incluso uno por cuadro, y perdona lo lento, lo chico y lo tenue", () => {
  for (const hz of [5, 10, 15]) assert.ok(contarDestellos(parpadeo(hz), 30).porSegundo > 3, `${hz} por segundo`);
  assert.equal(contarDestellos(parpadeo(3), 30).porSegundo, 3); assert.equal(contarDestellos(parpadeo(1), 30).porSegundo, 1);
  assert.equal(contarDestellos(parpadeo(10, .1), 30).porSegundo, 0, "diez por ciento de la pantalla");
  assert.equal(contarDestellos(video((i) => gris(i % 2 ? 100 : 110)), 30).porSegundo, 0, "cambio tenue");
  assert.equal(contarDestellos(video((i) => gris(i * 4)), 30).porSegundo, 0, "amanecer"); assert.equal(contarDestellos([], 30).porSegundo, 0);
});
test("destellos: el rojo saturado cuenta aparte", () => { const d = contarDestellos(video((i) => (i % 6 < 3 ? [150, 0, 0] : [0, 0, 0])), 30); assert.ok(d.rojos > 3); assert.ok(d.porSegundo > 3); });
test("saltos y momento más activo", () => {
  assert.deepEqual(saltos([0, .5, 0], .1, .8), [{ i: 1, sube: true }, { i: 2, sube: false }]); assert.deepEqual(saltos([.85, 1, .85], .1, .8), []);
  const v = video((i) => gris(i >= 60 && i % 2 ? 200 : 20), 120); assert.ok(masActivo(v, 30) >= 55);
});
test("contraste: valores conocidos y texto sobre su fondo real", () => {
  assert.equal(Math.round(contraste(luminancia(255, 255, 255), luminancia(0, 0, 0))), 21); assert.equal(contrasteMinimo({ px: 24, peso: 400 }), 3); assert.equal(contrasteMinimo({ px: 18, peso: 700 }), 4.5);
  const img = (f) => { const datos = new Uint8Array(20 * 10 * 3); for (let i = 0; i < 200; i++) datos.set(f(i % 20, i / 20 | 0), i * 3); return { ancho: 20, alto: 10, canales: 3, datos }; }, letra = (x, y) => y === 5, caja = { x: 0, y: 0, ancho: 20, alto: 10 };
  const mide = (fondo, color) => contrasteDeTexto(img((x, y) => (letra(x, y) ? color : fondo(x))), img((x) => fondo(x)), caja, [...color, 1]);
  assert.ok(mide(() => [0, 0, 0], [255, 255, 255]).contraste > 20); assert.ok(mide((x) => (x < 8 ? [240, 240, 240] : [0, 0, 0]), [255, 255, 255]).contraste < 2, "la mitad ilegible no se esconde en el promedio");
  assert.equal(mide(() => [255, 255, 255], [255, 255, 255]).pintados, 0);
});
test("PNG: lee filtros, reduce y rechaza basura", () => {
  const an = 40, al = 30, cru = Buffer.alloc((an * 3 + 1) * al); for (let y = 0; y < al; y++) { cru[y * (an * 3 + 1)] = y ? 2 : 1; if (!y) cru.fill(200, 1, 4); } // fila 0 «izquierda», las demás «arriba»: todo queda en 200
  const trozo = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length); b.write(t, 4, "latin1"); d.copy(b, 8); return b; }, cab = Buffer.alloc(13); cab.writeUInt32BE(an); cab.writeUInt32BE(al, 4); cab[8] = 8; cab[9] = 2;
  const f = leerPng(Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), trozo("IHDR", cab), trozo("IDAT", zlib.deflateSync(cru))])); assert.ok(f.datos.every((v) => v === 200)); assert.ok(variacion(f) < 1e-6); assert.ok(reducir(f, 4, 3).every((v) => v === 200)); assert.throws(() => leerPng(Buffer.from("hola")), /PNG/);
});
test("uso: ayuda 0, errores 2", () => { const a = correr("accesible.mjs", ["--help"]); assert.equal(a.codigo, 0); assert.match(a.salida, /no es un certificado/); for (const x of [[], ["--juego", "/no/existe"], ["--juego", juegoDePrueba(), "--segundos", "0"]]) assert.equal(correr("accesible.mjs", x).codigo, 2); });

test("un juego sano pasa", { skip: SIN_NAVEGADOR }, () => { const { codigo, json } = revisar("accesible.mjs", juegoDePrueba(), ["--segundos", "4"]); assert.equal(codigo, 0); assert.deepEqual(json.revisiones.filter((q) => q.resultado !== "PASA"), []); });

for (const [que, id, roto, css, bloquea] of [
  ["destellos rápidos en el dibujo", "destellos", { destellos: 6 }, "", true], ["un velo de la página que parpadea", "destellos", { velo: 6 }, "", true],
  ["texto gris sobre gris", "contraste", {}, "p{color:#456}", true], ["letra chica", "letra", {}, "p{font-size:11px}", true], ["botón chico", "botones", {}, "#pausar{min-width:0;min-height:0;width:28px;height:28px;overflow:hidden}", true],
  ["una capa invisible sobre los botones", "botones", {}, "#velo{pointer-events:auto;z-index:9}", true], ["foco escondido", "foco", {}, "button:focus-visible{outline:none}", false],
  ["pantalla más ancha que el celular", "pantalla", {}, "section{width:700px}", false], ["preferencia ignorada", "movimiento", { ignoraPreferencia: true }, "", false], ["controles sordos", "teclado", { sordo: true }, "", false],
]) test(`reprueba: ${que}`, { skip: SIN_NAVEGADOR }, () => { const { codigo, r } = revisar("accesible.mjs", juegoDePrueba(roto, css), ["--segundos", "4"]); assert.equal(r[id].resultado, "NO PASA", JSON.stringify(r)); assert.equal(r[id].bloquea, bloquea); if (bloquea) assert.equal(codigo, 1); else if (id !== "pantalla") assert.equal(codigo, 0); });
