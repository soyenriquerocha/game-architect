// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// Todas las SKILL.md: formato de la serie, enlaces vivos y lo crítico al principio (al compactar solo vuelve el comienzo).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKILLS = path.join(RAIZ, "skills");
const ESPERADAS = ["construir-fase", "corregir", "diversion", "empacar", "empezar", "escena", "evolucionar", "exportar", "godot", "historia-y-misiones", "modelos-y-texturas",
  "mundo", "palabras-exactas", "plan-del-juego", "probar-juego", "reglas-y-niveles", "sensacion", "sonido"];
const CAMPOS = new Set(["name", "description", "license", "metadata", "allowed-tools", "disable-model-invocation"]);

/** Lee el encabezado YAML: claves de primer nivel y sus renglones, con los textos plegados (>-) en una línea. */
function encabezado(texto) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(texto);
  assert.ok(m, "no empieza con un encabezado ---");
  const campos = {};
  let clave = null;
  for (const l of m[1].split("\n")) {
    const k = /^([\w-]+):\s*(.*)$/.exec(l);
    if (k) { clave = k[1]; campos[clave] = k[2].replace(/^[>|]-?$/, ""); }
    else if (clave) campos[clave] = `${campos[clave]} ${l.trim()}`.trim();
  }
  return { campos, cuerpo: texto.slice(m[0].length) };
}
const sinBloques = (t) => t.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");

test("están las 18 skills y ninguna de más", () => {
  assert.deepEqual(fs.readdirSync(SKILLS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(), ESPERADAS);
});

for (const s of ESPERADAS) {
  test(`skills/${s}/SKILL.md cumple el formato`, () => {
    const texto = fs.readFileSync(path.join(SKILLS, s, "SKILL.md"), "utf8");
    const { campos, cuerpo } = encabezado(texto);
    assert.equal(campos.name, s, "el nombre no es el de la carpeta");
    assert.doesNotMatch(s, /claude|anthropic/i);
    assert.ok(campos.description.length <= 1024, `la descripción mide ${campos.description.length}`);
    assert.match(campos.description, /ES:[\s\S]*EN:/, "la descripción va en ES y EN");
    assert.match(campos.description, /Úsala cuando/i);
    for (const k of Object.keys(campos)) assert.ok(CAMPOS.has(k), `campo no portable: ${k}`);
    const lineas = texto.split("\n");
    assert.ok(lineas.length < 500, `${lineas.length} líneas`);
    const regla = lineas.findIndex((l) => /^## Reglas/.test(l));
    assert.ok(regla >= 0 && regla < 40, "«## Reglas» va en las primeras 40 líneas");
    const orden = ["## Reglas", "## Pasos", "## Cuándo leer más", "## Qué NO hace"].map((h) => cuerpo.indexOf(`\n${h}`));
    assert.ok(orden.every((x, i) => x >= 0 && (i === 0 || x > orden[i - 1])), `secciones o su orden: ${orden}`);
    assert.match(cuerpo, /Listo cuando/);
    assert.doesNotMatch(texto, /\p{Extended_Pictographic}\uFE0F?(?<![©®™\u2000-\u22FF])/u, "tiene un emoji");
    assert.doesNotMatch(texto, /«…|«(?:SLUG|NOMBRE_BONITO|DOMINIO|ESPECIALISTA)»|\bH\d{1,3}\b/, "quedó un hueco o una cita interna");
  });
}

test("los enlaces de skills/ y agents/ llevan a archivos que existen", () => {
  const rotos = [];
  const recorrer = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== "node_modules") recorrer(r); continue; }
      if (!e.name.endsWith(".md")) continue;
      for (const m of sinBloques(fs.readFileSync(r, "utf8")).matchAll(/\]\((?!https?:|mailto:|#)([^)#\s]+)(?:#[^)]*)?\)/g))
        if (!fs.existsSync(path.resolve(dir, decodeURIComponent(m[1])))) rotos.push(`${path.relative(RAIZ, r)} → ${m[1]}`);
    }
  };
  recorrer(SKILLS);
  recorrer(path.join(RAIZ, "agents"));
  assert.deepEqual(rotos, []);
});

test("los scripts que nombran las skills existen", () => {
  const faltan = [];
  for (const s of ESPERADAS) {
    const texto = fs.readFileSync(path.join(SKILLS, s, "SKILL.md"), "utf8");
    for (const m of texto.matchAll(/\$\{CLAUDE_(SKILL_DIR|PLUGIN_ROOT)\}\/([\w./-]+\.\w+)/g))
      if (!fs.existsSync(path.join(m[1] === "SKILL_DIR" ? path.join(SKILLS, s) : RAIZ, m[2]))) faltan.push(`${s}: ${m[2]}`);
  }
  assert.deepEqual(faltan, []);
});
