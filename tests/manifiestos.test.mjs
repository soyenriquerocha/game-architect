// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// Manifiestos, avisos y README: lo que ve quien instala el plugin.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = (r) => fs.readFileSync(path.join(RAIZ, r), "utf8");
const json = (r) => JSON.parse(leer(r));

test("plugin.json: identidad, versión, ícono y direcciones", () => {
  const p = json(".claude-plugin/plugin.json");
  assert.equal(p.name, "game-architect");
  assert.match(p.version, /^\d+\.\d+\.\d+$/);
  assert.equal(p.license, "MIT");
  assert.equal(p.repository, "https://github.com/soyenriquerocha/game-architect");
  assert.deepEqual([...p.network.hosts].sort(), ["cdn.jsdelivr.net", "registry.npmjs.org"]);
  const png = fs.readFileSync(path.join(RAIZ, p.icon));
  assert.equal(png.toString("latin1", 1, 4), "PNG");
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [512, 512]);
});

test("el juego de base usa la dirección declarada", () => {
  const html = leer("skills/construir-fase/assets/juego/index.html");
  const hosts = new Set([...html.matchAll(/https:\/\/([\w.-]+)/g)].map((m) => m[1]));
  for (const h of hosts) assert.ok(json(".claude-plugin/plugin.json").network.hosts.includes(h), h);
});

test("marketplace.json apunta a este mismo repo", () => {
  const m = json(".claude-plugin/marketplace.json");
  assert.equal(m.name, "game-architect");
  assert.deepEqual(m.plugins.map((p) => [p.name, p.source]), [["game-architect", "./"]]);
});

test("la versión de plugin.json está en el CHANGELOG", () => {
  assert.ok(leer("CHANGELOG.md").includes(`## [${json(".claude-plugin/plugin.json").version}]`));
});

test("LICENSE y NOTICE llevan al autor correcto y el aviso de no afiliación", () => {
  assert.match(leer("LICENSE"), /MIT License[\s\S]*Enrique Rocha \(@soyenriquerocha\)/);
  const n = leer("NOTICE");
  for (const u of n.matchAll(/github\.com\/([\w-]+)/g)) assert.equal(u[1], "soyenriquerocha");
  for (const texto of [n, leer("README.md"), leer("README.en.md")])
    for (const marca of ["Anthropic", "Godot", "itch.io", "Steam", "Apple", "Google"]) assert.match(texto.match(/(?:No está afiliado|Not affiliated)[^\n]*/)[0], new RegExp(marca.replace(".", "\\.")));
});

test("README en español y en inglés son espejo: mismas secciones, tablas, bloques y enlaces", () => {
  const forma = (md) => {
    const t = md.replace(/<!--[\s\S]*?-->/g, "");
    return {
      niveles: [...t.matchAll(/^(#+) /gm)].map((m) => m[1].length),
      filas: (t.match(/^\|/gm) ?? []).length,
      vinetas: (t.match(/^- /gm) ?? []).length,
      bloques: (t.match(/^```/gm) ?? []).length,
      preguntas: (t.match(/^\*\*.+\?\*\*$/gm) ?? []).length,
      enlaces: [...t.matchAll(/\]\((https?:[^)]+)\)/g)].map((m) => m[1]),
      skills: [...t.matchAll(/^\|[^|]+\| `([a-z-]+)`/gm)].map((m) => m[1]),
    };
  };
  assert.deepEqual(forma(leer("README.en.md")), forma(leer("README.md")));
});

test("las anclas y los archivos que enlaza cada README existen", () => {
  const ancla = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s/g, "-");
  for (const f of ["README.md", "README.en.md"]) {
    const md = leer(f);
    const hay = new Set([...md.matchAll(/^#+ (.+)$/gm)].map((m) => ancla(m[1])));
    for (const m of md.matchAll(/href="#([^"]+)"/g)) assert.ok(hay.has(decodeURIComponent(m[1])), `${f}: #${m[1]}`);
    for (const m of md.matchAll(/\]\((?!https?:|#)([^)]+)\)/g)) assert.ok(fs.existsSync(path.join(RAIZ, m[1])), `${f}: ${m[1]}`);
  }
});

test("la tabla de skills del README nombra todas las que hay, y ninguna de más", () => {
  const tabla = [...leer("README.md").matchAll(/^\|[^|]+\| `([a-z-]+)`/gm)].map((m) => m[1]).sort();
  const hay = fs.readdirSync(path.join(RAIZ, "skills"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  assert.deepEqual(tabla, hay);
});

test("no quedan huecos de la plantilla de la serie en los archivos de la raíz", () => {
  for (const f of ["README.md", "README.en.md", "SECURITY.md", "CHANGELOG.md", "NOTICE"]) assert.doesNotMatch(leer(f), /«…|«[A-Z_]{3,}»/, f);
});
