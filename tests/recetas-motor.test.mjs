// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha) · tododeia.com
// SPDX-License-Identifier: MIT
// La guía del motor y las recetas no se quedan atrás del código: nombres reales, sintaxis válida, sin azar suelto.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "skills", "construir-fase");
const MOTOR = path.join(SKILL, "assets", "juego", "motor"), leer = (...p) => fs.readFileSync(path.join(SKILL, ...p), "utf8");
const exporta = (t) => new Set([...t.matchAll(/^export (?:async )?(?:const|function|class) ([\p{L}\w$]+)/gmu)].map((m) => m[1]).concat([...t.matchAll(/^export \{([^}]*)\}/gm)].flatMap((m) => m[1].split(",").map((x) => x.trim()))));
const modulos = new Map(fs.readdirSync(MOTOR).filter((f) => f.endsWith(".js")).map((f) => [f, exporta(fs.readFileSync(path.join(MOTOR, f), "utf8"))]));

test("motor.md nombra cada módulo y todo lo que exporta", () => {
  const md = leer("references", "motor.md");
  for (const [f, nombres] of modulos) {
    assert.ok(md.includes(`\n## ${f}\n`), f);
    for (const n of nombres) assert.match(md, new RegExp(`(?<![\\w$])${n}(?![\\w$])`), `${f}: ${n}`);
  }
});

test("las recetas tienen sintaxis válida e importan nombres que existen", () => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), "recetas ")), md = leer("references", "recetas-de-codigo.md");
  const recetas = [...md.matchAll(/```js\n(\/\/ ([a-z-]+)\.js: [\s\S]*?)\n```/g)];
  assert.equal(recetas.length, 6);
  for (const [, codigo, nombre] of recetas) {
    const a = path.join(t, `${nombre}.mjs`); fs.writeFileSync(a, codigo);
    const r = spawnSync(process.execPath, ["--check", a], { encoding: "utf8" });
    assert.equal(r.status, 0, `${nombre}: ${r.stderr}`);
    assert.doesNotMatch(codigo, /Math\.random|Date\.now|new Date|export default/);
    for (const [, lista, de] of codigo.matchAll(/^import \{([^}]*)\} from '\.\/motor\/([a-z]+\.js)'/gm)) for (const n of lista.split(",").map((x) => x.trim())) assert.ok(modulos.get(de)?.has(n), `${nombre}: ${n} no está en ${de}`);
  }
});

test("los módulos del motor usan el cielo del mundo, no una variable suelta", () => {
  for (const f of modulos.keys()) {
    const t = fs.readFileSync(path.join(MOTOR, f), "utf8");
    if (/\$\{SKY\}/.test(t)) assert.match(t, /const SKY =|const \{ SKY \} = world/, `${f}: usa SKY sin definirlo`);
  }
});
