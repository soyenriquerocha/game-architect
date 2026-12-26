// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// Los evals tienen el formato de la serie, cubren todas las skills y no le soplan la respuesta al modelo.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const EVALS = path.join(RAIZ, "evals");
const skills = fs.readdirSync(path.join(RAIZ, "skills"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const carpetas = fs.readdirSync(EVALS, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "results").map((d) => d.name);
const leer = (...r) => fs.readFileSync(path.join(EVALS, ...r), "utf8");
const pedido = (c) => leer(c, "prompt.md").replace(/^---\n[\s\S]*?\n---\n/, "").trim();
const patron = (c) => new RegExp(/input_match: '(.*)'/.exec(leer(c, "graders", "uso-la-skill.md"))[1]);

test("cada skill tiene sus evals: 6 para empezar, 2 para las demás, 8 que no disparan y 4 de calidad", () => {
  const cuenta = (re) => carpetas.filter((c) => re.test(c)).length;
  for (const s of skills) assert.ok(cuenta(new RegExp(`^dispara-${s}-\\d\\d$`)) >= (s === "empezar" ? 6 : 2), s);
  assert.ok(cuenta(/^no-dispara-\d\d$/) >= 8);
  assert.ok(cuenta(/^calidad-\d\d$/) >= 4);
});

test("cada eval trae su pedido y su revisor, con un encabezado bien cerrado", () => {
  for (const c of carpetas) {
    assert.match(leer(c, "prompt.md"), /^---\nmax_turns: \d+\n(?:timeout_seconds: \d+\n)?allowed_tools: \[[\w, ]+\]\n---\n\n\S/, c);
    for (const g of fs.readdirSync(path.join(EVALS, c, "graders"))) assert.match(leer(c, "graders", g), /^---\ntype: (?:tool_used|llm|file_exists|regex)\n[\s\S]*?---\n/, `${c}/${g}`);
  }
});

test("el revisor busca la skill de su carpeta, con o sin el nombre del plugin", () => {
  for (const c of carpetas) {
    const s = /^dispara-(.+)-\d\d$/.exec(c)?.[1];
    if (!s) continue;
    assert.ok(skills.includes(s), `${c}: no hay skill «${s}»`);
    assert.ok(patron(c).test(`{"skill":"game-architect:${s}"}`) && patron(c).test(`{"skill": "${s}"}`), c);
  }
});

test("los que no disparan vigilan todas las skills", () => {
  for (const c of carpetas.filter((x) => x.startsWith("no-dispara-"))) {
    for (const s of skills) assert.ok(patron(c).test(`{"skill":"game-architect:${s}"}`), `${c}: ${s}`);
    assert.match(leer(c, "graders", "uso-la-skill.md"), /min: 0\nmax: 0/);
  }
});

test("los pedidos no nombran la skill ni se repiten", () => {
  const vistos = new Set();
  for (const c of carpetas) {
    const t = pedido(c).toLowerCase();
    assert.ok(!vistos.has(t), `${c} repetido`);
    vistos.add(t);
    const s = /^dispara-(.+)-\d\d$/.exec(c)?.[1];
    if (s?.includes("-")) assert.ok(!t.includes(s), `${c} nombra la skill`);
    assert.ok(!t.includes("game-architect"), c);
  }
});
