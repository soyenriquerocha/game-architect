// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// Integridad del vocabulario: forma de cada ficha, nombres únicos, choques simétricos, nombres reales de three y recetas.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { cargar, normalizar } from "../skills/palabras-exactas/scripts/buscar-palabras.mjs";
import { revisar } from "../skills/palabras-exactas/scripts/revisar-pila.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.join(AQUI, "..", "skills", "palabras-exactas");
const datos = cargar();
const L = datos.palabras;
const ids = new Set(L.map((e) => e.id));
const leer = (...r) => fs.readFileSync(path.join(SKILL, ...r), "utf8");
const { recetas } = JSON.parse(leer("assets", "recetas.json"));

test("cada ficha está completa y con fuente https", () => {
  const texto = ["termino", "nombre", "familia", "que_es", "se_ve", "prompt", "error"];
  for (const e of L) {
    assert.match(e.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, e.id);
    for (const k of texto) assert.ok(typeof e[k] === "string" && e[k].trim(), `${e.id}: falta ${k}`);
    assert.ok(Array.isArray(e.alias) && Array.isArray(e.conflictos) && Array.isArray(e.donde) && e.donde.length, e.id);
    assert.ok(e.costo in datos.costos, `${e.id}: costo «${e.costo}»`);
    assert.equal(new URL(e.fuente).protocol, "https:", e.id);
    assert.equal(e.verificado, true, `${e.id}: sin fuente comprobada`);
    assert.ok(["webgl", "webgpu", "ambas", "ninguna"].includes(e.ruta), e.id);
    for (const k of ["desde", "hasta"]) assert.ok(e[k] === null || /^0\.\d{3}\.\d$/.test(e[k]), `${e.id}: ${k}`);
    for (const m of [e.three, e.godot]) {
      if (m === null) continue;
      assert.ok(["nativo", "addon", "shader", "codigo", "no"].includes(m.nivel) && m.como, e.id);
    }
    assert.equal(e.ruta === "ninguna", !e.three || e.three.nivel === "no", `${e.id}: ruta y three no cuadran`);
  }
});

test("una ficha por línea", () => {
  const lineas = leer("assets", "palabras.json").split("\n").filter((l) => l.startsWith('{"id"'));
  assert.equal(lineas.length, L.length);
});

test("ningún id, término, nombre o alias lleva a dos fichas", () => {
  const dueno = new Map();
  for (const e of L)
    for (const n of new Set([e.id, e.termino, e.nombre, ...e.alias].map(normalizar))) {
      assert.ok(!dueno.has(n), `«${n}» está en ${dueno.get(n)} y en ${e.id}`);
      dueno.set(n, e.id);
    }
});

test("los choques existen y son de ida y vuelta", () => {
  const mapa = new Map(L.map((e) => [e.id, e]));
  for (const e of L)
    for (const c of e.conflictos) {
      assert.ok(mapa.has(c) && c !== e.id, `${e.id} choca con «${c}»`);
      assert.ok(mapa.get(c).conflictos.includes(e.id), `${c} no regresa a ${e.id}`);
    }
});

test("los nombres de three existen en la versión fijada", () => {
  const t = JSON.parse(fs.readFileSync(path.join(AQUI, "datos", "three-0.187.0.json"), "utf8"));
  assert.equal(datos.three, t.version);
  const conocidos = new Set([t.exportados, t.addons, t.miembros, t.ejemplos, t.navegador, t.otras_bibliotecas].flat());
  const futuros = new Set(t.desde_0_188);
  // Parece código: mayúscula a media palabra (InstancedMesh, aoMap) o guion bajo (nombre de un ejemplo).
  const pareceCodigo = (w) => /[a-z][A-Z]|^[A-Z]+[a-z]+[A-Z]|^[A-Z]{2,}[a-z]|_/.test(w);
  for (const e of L)
    for (const w of (e.three?.como ?? "").match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []) {
      if (!pareceCodigo(w) || conocidos.has(w)) continue;
      assert.ok(futuros.has(w) && /0\.188/.test(e.three.como), `${e.id}: «${w}» no existe en three ${t.version}`);
    }
  for (const w of ["SSAOPass", "GTAOPass", "SSRPass", "Water2", "Refractor", "Sky", "Reflector"]) assert.ok(conocidos.has(w), w);
  for (const w of futuros) assert.ok(!conocidos.has(w), w);
});

test("las recetas caben en su tope, suman bien y no chocan", () => {
  assert.equal(recetas.length, 14);
  for (const r of recetas) {
    const normal = revisar(r.ids, datos, "artefacto");
    assert.ok(normal.pasa, `${r.id}: ${normal.problemas.join(" ")}`);
    assert.equal(normal.total, r.costo, r.id);
    assert.deepEqual(r.orden.flatMap((c) => c.ids), r.ids, r.id);
    assert.ok(r.ids.length >= 8 && r.ids.length <= 12, `${r.id}: ${r.ids.length} palabras`);
    const barata = revisar(r.barata.ids, datos, "celular");
    assert.ok(barata.pasa, `${r.id} barata: ${barata.problemas.join(" ")}`);
    assert.equal(barata.total, r.barata.costo, r.id);
    assert.ok(r.barata.costo <= r.costo, r.id);
  }
});

test("las intenciones y las guías solo nombran fichas que existen", () => {
  for (const i of datos.intenciones) for (const id of i.ids) assert.ok(ids.has(id), `${i.frase}: ${id}`);
  const traductor = leer("references", "traductor.md");
  assert.ok(datos.intenciones.length >= 40);
  for (const i of datos.intenciones) assert.ok(traductor.includes(`| «${i.frase}» | ${i.ids.map((x) => `\`${x}\``).join(", ")} |`), i.frase);
  const familias = new Set(L.map((e) => e.familia));
  const guia = leer("references", "familias.md");
  for (const f of familias) assert.ok(guia.includes(`\`${f}\``), `familias.md no explica ${f}`);
  for (const [, id] of guia.matchAll(/`([a-z0-9-]+)`/g)) assert.ok(ids.has(id) || familias.has(id), `familias.md nombra «${id}»`);
});
