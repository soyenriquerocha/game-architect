// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cargarMotor, leerHistoria } from "../skills/historia-y-misiones/scripts/revisar-historia.mjs";

const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "historia-y-misiones", "assets");
const { crearHistoria } = await cargarMotor();
const HISTORIA = leerHistoria(fs.readFileSync(path.join(ASSETS, "historia-ejemplo.js"), "utf8"));
const jugar = (h, ...ids) => ids.map((id) => h.evento(id));

test("historia: el módulo cumple las reglas de módulos del motor", () => {
  const s = fs.readFileSync(path.join(ASSETS, "historia-motor.js"), "utf8");
  assert.doesNotMatch(s, /export\s+default|import\s*\(|^\s*import\b|Math\.random|Date\b|performance|^await/m);
});

test("historia: misiones, pistas, conclusión y final", () => {
  const h = crearHistoria(HISTORIA);
  assert.equal(h.misionActual.id, "repartir");
  assert.equal(h.evento("costal-abierto").motivo, "cerrado");
  assert.equal(h.evento("costal-abierto").texto, "La puerta del sótano pide llave.");
  assert.deepEqual(h.falta("costal-abierto"), ["llave-del-sotano", "calle-baja"]);
  const [, segundo] = jugar(h, "pan-a-pilo", "pan-al-borde");
  assert.deepEqual(segundo.misiones.map((m) => m.id), ["repartir"]);
  assert.ok(h.tiene("llave-del-sotano"));
  jugar(h, "marca-vista", "huellas-seguidas");
  assert.equal(h.tiene("dorna-la-baja"), false);
  const r = h.evento("costal-abierto");
  assert.deepEqual([r.pistas[0].id, r.conclusiones[0].id, r.misiones[0].id], ["pista-carta", "dorna-la-baja", "saber-quien"]);
  assert.equal(h.misionActual.id, "decidir");
  const f = h.evento("echar-sal");
  assert.equal(f.final.id, "final-abajo"); assert.deepEqual(f.cambia, { altura: 0 });
  assert.deepEqual(h.mundo, { hora: "amanecer", altura: 0 });
  assert.equal(h.misionActual, null);
  assert.equal(h.evento("dar-brasa").motivo, "terminada"); assert.equal(h.dialogo("pilo"), null);
});

test("historia: repetir o inventar eventos no cambia nada", () => {
  const h = crearHistoria(HISTORIA); h.evento("pan-a-pilo"); const antes = JSON.stringify(h.serializar());
  assert.equal(h.evento("pan-a-pilo").motivo, "repetido");
  for (const id of ["no-existe", "constructor", "__proto__", undefined, null, {}]) assert.equal(h.evento(id).motivo, "desconocido");
  assert.equal(JSON.stringify(h.serializar()), antes);
});

test("historia: el diálogo prefiere lo específico y alterna variantes", () => {
  const h = crearHistoria(HISTORIA), dice = () => h.dialogo("dorna");
  assert.deepEqual([dice().texto, dice().texto, dice().texto, dice().texto].map((t) => HISTORIA.dialogos[0].variantes.indexOf(t)), [0, 1, 2, 0]);
  jugar(h, "pan-a-pilo", "pan-al-borde", "marca-vista");
  const r = dice(); assert.equal(r.id, "dorna-se-delata"); assert.equal(r.nombre, "Dorna"); assert.equal(r.pistas[0].id, "pista-dorna");
  assert.equal(h.dialogo("nadie"), null);
});

test("historia: una frase «una» sale una sola vez y los empates se turnan", () => {
  const h = crearHistoria({ personajes: { a: { nombre: "A" } }, dialogos: [
    { id: "x", quien: "a", variantes: ["x"] }, { id: "y", quien: "a", variantes: ["y"] }, { id: "z", quien: "a", una: true, variantes: ["z"] }] });
  assert.deepEqual([1, 2, 3, 4, 5].map(() => h.dialogo("a").texto), ["x", "y", "z", "x", "y"]);
});

test("historia: serializar y cargar deja la partida igual", () => {
  const a = crearHistoria(HISTORIA); jugar(a, "pan-a-pilo", "pan-al-borde", "marca-vista"); a.dialogo("dorna");
  const b = crearHistoria(HISTORIA); assert.equal(b.cargar(JSON.parse(JSON.stringify(a.serializar()))), true);
  assert.deepEqual(b.serializar(), a.serializar()); assert.equal(b.misionActual.id, a.misionActual.id);
  assert.deepEqual(b.dialogo("dorna"), a.dialogo("dorna"));
  const antes = b.serializar();
  for (const malo of [null, [], "x", 3, {}, { v: 2, banderas: [] }, { v: 1, banderas: "x" }]) assert.equal(b.cargar(malo), false);
  assert.deepEqual(b.serializar(), antes);
  assert.equal(b.cargar({ v: 1, banderas: ["ya-no-existe", "pan-a-pilo"], vistos: { raro: 3, "dorna-saluda": -2 } }), true);
  assert.deepEqual(b.banderas, ["pan-a-pilo"]);
  b.reiniciar(); assert.deepEqual(b.serializar(), crearHistoria(HISTORIA).serializar());
});

test("historia: no modifica los datos y avisa solo cuando algo cambia", () => {
  const copia = structuredClone(HISTORIA); let avisos = 0;
  const h = crearHistoria(HISTORIA, { alCambiar: () => avisos++ });
  jugar(h, "pan-a-pilo", "pan-a-pilo", "echar-sal"); h.dialogo("pilo"); h.dialogo("pilo");
  assert.equal(avisos, 2); assert.deepEqual(HISTORIA, copia);
});
